import { getSupabaseOrThrow, productImagesBucket, supabase } from "../lib/supabase";
import { assertAdminAal2, isLocalAdminActive } from "../admin/adminAuthorization";
import { CATEGORY_DEPARTMENTS } from "../components/store/category/categoryData";
import { broadcastPublishedUpdate } from "../utils/imageVersioning";
import { getAllVerifiedColorGalleryAssets } from "../utils/productColorGallery";
import { normalizeDisplayColorName } from "../utils/productColors";
import {
  getAllDraftBuyGalleriesSync,
  getAllPublishedBuyGalleriesSync,
  invalidateBuyGalleriesCache,
  removeImageUrlFromBuyGalleries,
  type ProductBuyGallery,
} from "./buyGalleryRepository";
import {
  extractManagedProductImagesStoragePath,
  formatStorageUploadError,
  validateImageUploadFile,
} from "./imageUploadValidation";
import { getMediaItemConditionLane } from "./mediaLane";
import type { Product } from "../types/product";
import {
  inferLegacyMediaAttributesForUrl,
  repairHomepageCampaignActions,
} from "./homepageBuilderUtils";
import { sanitizeHeroImageTransformForStorage } from "./heroImageTransform";
import { sanitizeImagePresentationForStorage } from "./imagePresentation";
import {
  getLocalStagedMediaRecord,
  isLocalMediaUri,
  validateLocalMediaFile,
  type LocalMediaKind,
  type LocalStagedMediaRecord,
} from "./localMediaStore";
import {
  defaultFaqs,
  defaultHomepageBentoTiles,
  defaultHomepageCarouselCards,
  defaultHomepageContent,
  defaultHomepageFootnotes,
  defaultHomepagePromoPanels,
  defaultHomepageSections,
  defaultMainStoreConfig,
  defaultMediaItems,
  defaultPageContent,
  defaultSiteSettings,
  defaultStorePageSections,
} from "./defaultCmsData";
import {
  CURRENT_MAC_DESIGN_VERSION,
  defaultMacPageConfig,
  defaultMacPageSections,
} from "./macPageDefaults";
import {
  CURRENT_IPAD_DESIGN_VERSION,
  defaultIpadPageConfig,
  defaultIpadPageSections,
} from "./ipadPageDefaults";
import {
  CURRENT_IPHONE_DESIGN_VERSION,
  defaultIphonePageConfig,
  defaultIphonePageSections,
} from "./iphonePageDefaults";
import {
  CURRENT_WATCH_DESIGN_VERSION,
  defaultWatchPageConfig,
  defaultWatchPageSections,
} from "./watchPageDefaults";
import {
  CURRENT_AIRPODS_DESIGN_VERSION,
  defaultAirpodsPageConfig,
  defaultAirpodsPageSections,
} from "./airpodsPageDefaults";
import {
  CURRENT_ACCESSORIES_DESIGN_VERSION,
  defaultAccessoriesPageConfig,
  defaultAccessoriesPageSections,
} from "./accessoriesPageDefaults";
import {
  CURRENT_SHOP_EXPERIENCE_VERSION,
  defaultHomeViewShopConfig,
  defaultShopExperienceConfig,
} from "./shopExperienceDefaults";
import { createCategoryPageCmsStore } from "./categoryPageCmsFactory";
import { editorialStories } from "../catalog/editorialStories";
import { macStudioStory } from "../data/macStudioStory";
import { extractAllLearnMoreImages } from "./learnMoreMedia";
import {
  getPublishedLearnMoreSync,
  mergeLearnMoreWithBundled,
  type LearnMoreContent,
} from "./learnMoreRepository";
import type {
  CategoryDepartmentConfig,
  FaqItem,
  HomepageBentoTile,
  HomepageCarouselCard,
  HomepageContent,
  HomepageLayoutMode,
  HomepagePromoPanel,
  HomepageSection,
  IpadPageConfig,
  IpadPageSection,
  IphonePageConfig,
  IphonePageSection,
  WatchPageConfig,
  WatchPageSection,
  AirpodsPageConfig,
  AirpodsPageSection,
  AccessoriesPageConfig,
  AccessoriesPageSection,
  ShopCategoryKey,
  ShopExperienceConfig,
  MacPageConfig,
  MacPageSection,
  MainStoreConfig,
  MediaItem,
  PageContentRegistry,
  PromotionFlyerPresentationMap,
  SiteSettings,
  StorePageSection,
} from "./types";

const CMS_STORAGE_KEY_SETTINGS = "buyandsell_cms_settings_v1";
const CMS_STORAGE_KEY_PROMOTION_PRESENTATIONS = "buyandsell_cms_promotion_presentations_v1";
const CMS_STORAGE_KEY_HOMEPAGE = "buyandsell_cms_homepage_v1";
export const CMS_STORAGE_KEY_HOMEPAGE_DRAFT = "buyandsell_cms_homepage_draft_v1";
export const CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT = "buyandsell_cms_homepage_legacy_draft_v1";
const CMS_STORAGE_KEY_HOMEPAGE_VERIFIED = "buyandsell_cms_homepage_verified_v1";
const CMS_STORAGE_KEY_MEDIA = "buyandsell_cms_media_v1";
const CMS_STORAGE_KEY_FAQS = "buyandsell_cms_faqs_v1";
const CMS_STORAGE_KEY_PAGES = "buyandsell_cms_pages_v1";
const CMS_STORAGE_KEY_STOREFRONT = "buyandsell_cms_storefront_v1";
const CMS_STORAGE_KEY_MAIN_STORE = "buyandsell_cms_main_store_v1";
const CMS_STORAGE_KEY_MAIN_STORE_DRAFT = "buyandsell_cms_main_store_draft_v1";
const CMS_STORAGE_KEY_MAIN_STORE_LOCAL_PUB = "buyandsell_cms_main_store_local_pub_v1";
const CMS_STORAGE_KEY_MAC_PAGE = "buyandsell_cms_mac_page_v2";
const CMS_STORAGE_KEY_MAC_PAGE_DRAFT = "buyandsell_cms_mac_page_draft_v2";
const CMS_STORAGE_KEY_MAC_PAGE_LOCAL_PUB = "buyandsell_cms_mac_page_local_pub_v2";
const CMS_STORAGE_KEY_IPAD_PAGE = "buyandsell_cms_ipad_page_v1";
const CMS_STORAGE_KEY_IPAD_PAGE_DRAFT = "buyandsell_cms_ipad_page_draft_v1";
const CMS_STORAGE_KEY_IPAD_PAGE_LOCAL_PUB = "buyandsell_cms_ipad_page_local_pub_v1";

// Cache listeners for reactive UI across tabs and components
type CmsListener = () => void;
const listeners: Set<CmsListener> = new Set();
export const subscribeToCms = (listener: CmsListener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const notifyListeners = () => {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
};

// Safe LocalStorage helpers (used as client cache only, never authoritative over Supabase)
const readLocal = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const writeLocal = <T>(key: string, data: T) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore
  }
};

const sanitizeSiteSettings = (settings: SiteSettings): SiteSettings => {
  const oldPhoneDigits = "0244182149";
  const oldWaDigits = "233244182149";
  const newPhone = "055 197 5451";
  const newWa = "233551975451";

  const rawPhones = Array.isArray(settings.phones) ? settings.phones : [];
  const phones = rawPhones
    .map((p) => (p.replace(/\s+/g, "") === oldPhoneDigits ? newPhone : p))
    .filter((p, i, arr) => arr.indexOf(p) === i);
  if (phones.length === 0) phones.push(newPhone);

  const primary = (settings.whatsapp?.primary || "").replace(/\s+/g, "").replace(/^\+/, "");
  const secondary = (settings.whatsapp?.secondary || "").replace(/\s+/g, "").replace(/^\+/, "");

  return {
    ...settings,
    phones,
    whatsapp: {
      primary: primary === oldWaDigits || !primary ? newWa : primary,
      secondary: secondary === oldWaDigits || !secondary ? newWa : secondary,
    },
  };
};

// 1. SITE SETTINGS
export const getInitialSiteSettings = (): SiteSettings =>
  sanitizeSiteSettings(readLocal<SiteSettings>(CMS_STORAGE_KEY_SETTINGS, defaultSiteSettings));

export const fetchSiteSettings = async (): Promise<SiteSettings> => {
  const local = getInitialSiteSettings();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("settings")
      .eq("id", "global")
      .maybeSingle();

    if (!error && data?.settings) {
      const merged = sanitizeSiteSettings({ ...defaultSiteSettings, ...(data.settings as Partial<SiteSettings>) });
      writeLocal(CMS_STORAGE_KEY_SETTINGS, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback to default/local cache
  }

  return local;
};

export const saveSiteSettings = async (settings: Partial<SiteSettings>): Promise<SiteSettings> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const current = await fetchSiteSettings();
  const updated: SiteSettings = {
    ...current,
    ...settings,
    whatsapp: {
      ...current.whatsapp,
      ...(settings.whatsapp ?? {}),
    },
    social: {
      ...current.social,
      ...(settings.social ?? {}),
    },
  };

  const { error } = await client.from("site_settings").upsert({
    id: "global",
    settings: updated,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(
      `Failed to save site settings to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  // Only update client cache after authoritative Supabase write succeeds
  writeLocal(CMS_STORAGE_KEY_SETTINGS, updated);
  broadcastPublishedUpdate("homepage");
  notifyListeners();
  return updated;
};

// 2. HOMEPAGE CONTENT
const APPROVED_IPHONE_18_PRO_DESKTOP_HERO = "/products/homepage/iphone-18-pro-hero-2x.webp";
const APPROVED_IPHONE_18_PRO_MOBILE_HERO = "/products/homepage/iphone-18-pro-hero-mobile.jpg";

const normalizeHomepageBentoTile = (
  tile: Partial<HomepageBentoTile>,
  idx: number
): HomepageBentoTile => {
  const def = defaultHomepageBentoTiles.find((d) => d.id === tile.id) || defaultHomepageBentoTiles[idx];
  return {
    id: tile.id || def?.id || `promo-tile-${idx + 1}`,
    eyebrow: tile.eyebrow !== undefined ? tile.eyebrow : (def?.eyebrow || ""),
    title: tile.title !== undefined ? tile.title : (def?.title || `Campaign Tile ${idx + 1}`),
    subtitle: tile.subtitle !== undefined ? tile.subtitle : (def?.subtitle || ""),
    description: tile.description !== undefined ? tile.description : (def?.description || ""),
    tone: tile.tone || def?.tone || "light",
    backgroundColor: tile.backgroundColor || def?.backgroundColor || (tile.tone === "dark" ? "#000000" : "#f5f5f7"),
    mediaMode: tile.mediaMode || def?.mediaMode,
    desktopImage: tile.desktopImage !== undefined ? tile.desktopImage : (def?.desktopImage ?? ""),
    mobileImage: tile.mobileImage !== undefined ? tile.mobileImage : (def?.mobileImage ?? ""),
    videoUrl: tile.videoUrl !== undefined ? tile.videoUrl : (def?.videoUrl ?? ""),
    mobileVideoUrl: tile.mobileVideoUrl !== undefined ? tile.mobileVideoUrl : (def?.mobileVideoUrl ?? ""),
    posterUrl: tile.posterUrl !== undefined ? tile.posterUrl : (def?.posterUrl ?? ""),
    mobilePosterUrl: tile.mobilePosterUrl !== undefined ? tile.mobilePosterUrl : (def?.mobilePosterUrl ?? ""),
    videoAutoplay: tile.videoAutoplay !== undefined ? tile.videoAutoplay : def?.videoAutoplay,
    videoMuted: tile.videoMuted !== undefined ? tile.videoMuted : def?.videoMuted,
    videoLoop: tile.videoLoop !== undefined ? tile.videoLoop : def?.videoLoop,
    imageAlt: tile.imageAlt !== undefined ? tile.imageAlt : (def?.imageAlt || tile.title || "Campaign tile image"),
    focalPoint: tile.focalPoint || def?.focalPoint || "bottom",
    objectFit: tile.objectFit || def?.objectFit || "contain",
    imageTransform: sanitizeHeroImageTransformForStorage(
      tile.imageTransform !== undefined ? tile.imageTransform : def?.imageTransform
    ),
    imagePresentation: sanitizeImagePresentationForStorage(
      tile.imagePresentation !== undefined ? tile.imagePresentation : def?.imagePresentation
    ),
    caption: tile.caption !== undefined ? tile.caption : (def?.caption || ""),
    copyPlacement: tile.copyPlacement || def?.copyPlacement || "top",
    primaryLabel: tile.primaryLabel !== undefined ? tile.primaryLabel : (def?.primaryLabel || "Learn more"),
    primaryDestination: tile.primaryDestination !== undefined ? tile.primaryDestination : (def?.primaryDestination || "/store"),
    secondaryLabel: tile.secondaryLabel !== undefined ? tile.secondaryLabel : (def?.secondaryLabel || ""),
    secondaryDestination: tile.secondaryDestination !== undefined ? tile.secondaryDestination : (def?.secondaryDestination || ""),
    productIds: Array.isArray(tile.productIds) ? tile.productIds : (def?.productIds || []),
    visible: tile.visible !== false,
    order: typeof tile.order === "number" ? tile.order : idx + 1,
  };
};

const normalizeHomepageCarouselCard = (
  card: Partial<HomepageCarouselCard>,
  idx: number
): HomepageCarouselCard => {
  const def = defaultHomepageCarouselCards.find((d) => d.id === card.id) || defaultHomepageCarouselCards[idx];
  return {
    id: card.id || def?.id || `story-card-${idx + 1}`,
    categoryLabel: card.categoryLabel !== undefined ? card.categoryLabel : (def?.categoryLabel || "Spotlight"),
    title: card.title !== undefined ? card.title : (def?.title || `Story Card ${idx + 1}`),
    caption: card.caption !== undefined ? card.caption : (def?.caption || ""),
    mediaMode: card.mediaMode || def?.mediaMode,
    desktopImage: card.desktopImage !== undefined ? card.desktopImage : (def?.desktopImage ?? ""),
    mobileImage: card.mobileImage !== undefined ? card.mobileImage : (def?.mobileImage ?? ""),
    videoUrl: card.videoUrl !== undefined ? card.videoUrl : (def?.videoUrl ?? ""),
    mobileVideoUrl: card.mobileVideoUrl !== undefined ? card.mobileVideoUrl : (def?.mobileVideoUrl ?? ""),
    posterUrl: card.posterUrl !== undefined ? card.posterUrl : (def?.posterUrl ?? ""),
    mobilePosterUrl: card.mobilePosterUrl !== undefined ? card.mobilePosterUrl : (def?.mobilePosterUrl ?? ""),
    videoAutoplay: card.videoAutoplay !== undefined ? card.videoAutoplay : def?.videoAutoplay,
    videoMuted: card.videoMuted !== undefined ? card.videoMuted : def?.videoMuted,
    videoLoop: card.videoLoop !== undefined ? card.videoLoop : def?.videoLoop,
    imageAlt: card.imageAlt !== undefined ? card.imageAlt : (def?.imageAlt || card.title || "Storytelling card image"),
    focalPoint: card.focalPoint || def?.focalPoint || "center",
    objectFit: card.objectFit || def?.objectFit || "cover",
    imageTransform: sanitizeHeroImageTransformForStorage(
      card.imageTransform !== undefined ? card.imageTransform : def?.imageTransform
    ),
    imagePresentation: sanitizeImagePresentationForStorage(
      card.imagePresentation !== undefined ? card.imagePresentation : def?.imagePresentation
    ),
    tone: card.tone || def?.tone || "dark",
    backgroundColor: card.backgroundColor || def?.backgroundColor || "#000000",
    ctaLabel: card.ctaLabel !== undefined ? card.ctaLabel : (def?.ctaLabel || "Explore"),
    ctaDestination: card.ctaDestination !== undefined ? card.ctaDestination : (def?.ctaDestination || "/store"),
    visible: card.visible !== false,
    order: typeof card.order === "number" ? card.order : idx + 1,
  };
};

const normalizeHomepagePromoPanel = (
  panel: Partial<HomepagePromoPanel>,
  idx: number
): HomepagePromoPanel => {
  const def = defaultHomepagePromoPanels.find((d) => d.id === panel.id) || defaultHomepagePromoPanels[idx];
  return {
    id: panel.id || def?.id || `promo-panel-${idx + 1}`,
    label: panel.label !== undefined ? panel.label : (def?.label || `Campaign Panel ${idx + 1}`),
    mediaMode: panel.mediaMode || def?.mediaMode,
    desktopImage: panel.desktopImage !== undefined ? panel.desktopImage : (def?.desktopImage ?? ""),
    mobileImage: panel.mobileImage !== undefined ? panel.mobileImage : (def?.mobileImage ?? ""),
    videoUrl: panel.videoUrl !== undefined ? panel.videoUrl : (def?.videoUrl ?? ""),
    mobileVideoUrl: panel.mobileVideoUrl !== undefined ? panel.mobileVideoUrl : (def?.mobileVideoUrl ?? ""),
    posterUrl: panel.posterUrl !== undefined ? panel.posterUrl : (def?.posterUrl ?? ""),
    mobilePosterUrl: panel.mobilePosterUrl !== undefined ? panel.mobilePosterUrl : (def?.mobilePosterUrl ?? ""),
    videoAutoplay: panel.videoAutoplay !== undefined ? panel.videoAutoplay : def?.videoAutoplay,
    videoMuted: panel.videoMuted !== undefined ? panel.videoMuted : def?.videoMuted,
    videoLoop: panel.videoLoop !== undefined ? panel.videoLoop : def?.videoLoop,
    imageAlt: panel.imageAlt !== undefined ? panel.imageAlt : (def?.imageAlt || panel.label || "Campaign panel visual"),
    focalPoint: panel.focalPoint || def?.focalPoint || "bottom",
    objectFit: panel.objectFit || def?.objectFit || "contain",
    imageTransform: sanitizeHeroImageTransformForStorage(
      panel.imageTransform !== undefined ? panel.imageTransform : def?.imageTransform
    ),
    imagePresentation: sanitizeImagePresentationForStorage(
      panel.imagePresentation !== undefined ? panel.imagePresentation : def?.imagePresentation
    ),
    backgroundColor: panel.backgroundColor || def?.backgroundColor,
    destination: panel.destination !== undefined ? panel.destination : (def?.destination || "/store"),
    visible: panel.visible !== false,
    order: typeof panel.order === "number" ? panel.order : idx + 1,
  };
};

const normalizeHomepageSection = (
  section: Partial<HomepageSection>,
  idx: number
): HomepageSection => {
  const def = section.builtInKey
    ? defaultHomepageSections.find((d) => d.builtInKey === section.builtInKey)
    : defaultHomepageSections.find((d) => d.id === section.id);

  const resolvedType = section.type || def?.type || "apple-hero";

  const resolvedTiles =
    Array.isArray(section.tiles) && section.tiles.length > 0
      ? section.tiles.map((t, i) => normalizeHomepageBentoTile(t, i))
      : resolvedType === "apple-bento-grid"
      ? (def?.tiles || defaultHomepageBentoTiles).map((t, i) => normalizeHomepageBentoTile(t, i))
      : undefined;

  const resolvedCarouselCards =
    Array.isArray(section.carouselCards) && section.carouselCards.length > 0
      ? section.carouselCards.map((c, i) => normalizeHomepageCarouselCard(c, i))
      : resolvedType === "story-carousel"
      ? (def?.carouselCards || defaultHomepageCarouselCards).map((c, i) => normalizeHomepageCarouselCard(c, i))
      : undefined;

  const resolvedPromoPanels =
    Array.isArray(section.promoPanels) && section.promoPanels.length > 0
      ? section.promoPanels.map((p, i) => normalizeHomepagePromoPanel(p, i))
      : resolvedType === "multi-promo-strip"
      ? (def?.promoPanels || defaultHomepagePromoPanels).map((p, i) => normalizeHomepagePromoPanel(p, i))
      : undefined;

  const resolvedFootnotes =
    Array.isArray(section.footnoteItems) && section.footnoteItems.length > 0
      ? section.footnoteItems.map((item) => String(item))
      : resolvedType === "footnotes"
      ? [...(def?.footnoteItems || defaultHomepageFootnotes)]
      : undefined;

  return {
    id: section.id || def?.id || `homepage-section-${idx + 1}`,
    type: resolvedType,
    builtInKey: section.builtInKey ?? def?.builtInKey,
    eyebrow: section.eyebrow !== undefined ? section.eyebrow : (def?.eyebrow || ""),
    heading: section.heading !== undefined ? section.heading : (def?.heading || "Section Heading"),
    subtitle: section.subtitle !== undefined ? section.subtitle : (def?.subtitle || ""),
    description: section.description !== undefined ? section.description : (def?.description || ""),
    tone: section.tone || def?.tone || "dark",
    mediaMode: section.mediaMode || def?.mediaMode,
    desktopImage: section.desktopImage !== undefined ? section.desktopImage : (def?.desktopImage ?? ""),
    mobileImage: section.mobileImage !== undefined ? section.mobileImage : (def?.mobileImage ?? ""),
    videoUrl: section.videoUrl !== undefined ? section.videoUrl : (def?.videoUrl ?? ""),
    mobileVideoUrl: section.mobileVideoUrl !== undefined ? section.mobileVideoUrl : (def?.mobileVideoUrl ?? ""),
    posterUrl: section.posterUrl !== undefined ? section.posterUrl : (def?.posterUrl ?? ""),
    mobilePosterUrl: section.mobilePosterUrl !== undefined ? section.mobilePosterUrl : (def?.mobilePosterUrl ?? ""),
    videoAutoplay: section.videoAutoplay !== undefined ? section.videoAutoplay : def?.videoAutoplay,
    videoMuted: section.videoMuted !== undefined ? section.videoMuted : def?.videoMuted,
    videoLoop: section.videoLoop !== undefined ? section.videoLoop : def?.videoLoop,
    imageAlt: section.imageAlt !== undefined ? section.imageAlt : (def?.imageAlt || section.heading || "Homepage section image"),
    focalPoint: section.focalPoint || def?.focalPoint || "bottom",
    objectFit: section.objectFit || def?.objectFit || "contain",
    imageTransform: sanitizeHeroImageTransformForStorage(
      section.imageTransform !== undefined ? section.imageTransform : def?.imageTransform
    ),
    imagePresentation: sanitizeImagePresentationForStorage(
      section.imagePresentation !== undefined ? section.imagePresentation : def?.imagePresentation
    ),
    caption: section.caption !== undefined ? section.caption : (def?.caption || ""),
    copyPlacement: section.copyPlacement || def?.copyPlacement || "top",
    backgroundColor: section.backgroundColor || def?.backgroundColor || "#000000",
    textAlignment: section.textAlignment || def?.textAlignment || "center",
    productIds: Array.isArray(section.productIds) ? section.productIds : (def?.productIds || []),
    tiles: resolvedTiles,
    carouselCards: resolvedCarouselCards,
    promoPanels: resolvedPromoPanels,
    footnoteItems: resolvedFootnotes,
    buttonLabel: section.buttonLabel !== undefined ? section.buttonLabel : (def?.buttonLabel || ""),
    buttonDestination: section.buttonDestination !== undefined ? section.buttonDestination : (def?.buttonDestination || ""),
    secondaryButtonLabel: section.secondaryButtonLabel !== undefined ? section.secondaryButtonLabel : (def?.secondaryButtonLabel || ""),
    secondaryButtonDestination: section.secondaryButtonDestination !== undefined ? section.secondaryButtonDestination : (def?.secondaryButtonDestination || ""),
    layoutStyle: section.layoutStyle || def?.layoutStyle || "full-bleed",
    visible: section.visible !== false,
    order: typeof section.order === "number" ? section.order : idx,
  };
};

export const normalizeHomepageContent = (savedContent?: Partial<HomepageContent> | null): HomepageContent => {
  const source = savedContent || defaultHomepageContent;
  const layoutMode: HomepageLayoutMode = source.layoutMode === "modular" ? "modular" : "legacy";

  const resolveFallbackBg = (tone: "dark" | "light" | "mist", idDefaultBg?: string) => {
    if (idDefaultBg) return idDefaultBg;
    if (tone === "dark") return "#000000";
    if (tone === "mist") return "#e9f5fa";
    return "#ffffff";
  };

  const mergedHeroes = (source.heroes || defaultHomepageContent.heroes).map((h, idx) => {
    const def = defaultHomepageContent.heroes.find((d) => d.id === h.id);
    const hasExplicitBackground = h.backgroundColor !== undefined;
    const rawImage = h.image !== undefined ? h.image : (def?.image || "");
    const hasExplicitMobileKey = "mobileImage" in h;
    const rawMobileImage = hasExplicitMobileKey ? h.mobileImage : def?.mobileImage;

    const isDeprecatedIphone18Desktop =
      !hasExplicitBackground &&
      ((h.id === "iphone-18-pro" && !rawImage) ||
        rawImage.includes("1792586241422-iphone-18-pro-the-new-features-you-should-try-1.jpg") ||
        rawImage === "/products/homepage/iphone-18-pro-hero.webp" ||
        rawImage === "/products/homepage/iphone-18-pro-hero.jpg");

    const finalImage = isDeprecatedIphone18Desktop ? APPROVED_IPHONE_18_PRO_DESKTOP_HERO : rawImage;
    const isUsingApprovedIphone18Desktop = finalImage === APPROVED_IPHONE_18_PRO_DESKTOP_HERO;

    const isDeprecatedIphone18Mobile =
      isUsingApprovedIphone18Desktop &&
      ((!hasExplicitMobileKey && !rawMobileImage) ||
        rawMobileImage?.includes("1792004900948-iphone-18-promax-1.jpg") ||
        rawMobileImage === "/products/homepage/iphone-18-pro-hero-mobile.webp");

    const inferredFromImage = !hasExplicitBackground
      ? inferLegacyMediaAttributesForUrl(finalImage)
      : null;

    const finalTone =
      h.backgroundColor !== undefined
        ? h.tone || inferredFromImage?.tone || def?.tone || "dark"
        : inferredFromImage?.tone || h.tone || def?.tone || "dark";
    const finalBackground =
      h.backgroundColor !== undefined
        ? h.backgroundColor
        : inferredFromImage?.backgroundColor || resolveFallbackBg(finalTone, def?.backgroundColor);
    const finalBlend =
      finalTone === "dark"
        ? "normal"
        : h.mediaBlendMode !== undefined
        ? h.mediaBlendMode
        : inferredFromImage?.mediaBlendMode || def?.mediaBlendMode || "normal";

    const finalTitle = h.title !== undefined ? h.title : (def?.title || "Featured Campaign");
    const finalDeviceName =
      h.deviceName !== undefined ? h.deviceName : finalTitle;

    return repairHomepageCampaignActions({
      ...def,
      ...h,
      id: h.id || def?.id || `hero-${idx + 1}`,
      deviceName: finalDeviceName,
      title: finalTitle,
      subtitle: h.subtitle !== undefined ? h.subtitle : (def?.subtitle || ""),
      tone: finalTone,
      backgroundColor: finalBackground,
      backgroundGradient:
        "backgroundGradient" in h ? h.backgroundGradient : def?.backgroundGradient,
      mediaFit: h.mediaFit || def?.mediaFit || "contain",
      mediaPosition: h.mediaPosition || def?.mediaPosition || "bottom",
      mediaBlendMode: finalBlend,
      imageTransform: sanitizeHeroImageTransformForStorage(
        "imageTransform" in h ? h.imageTransform : def?.imageTransform
      ),
      mediaMode: h.mediaMode || (h.videoUrl ? "video" : "image"),
      image: finalImage,
      mobileImage: isDeprecatedIphone18Mobile
        ? APPROVED_IPHONE_18_PRO_MOBILE_HERO
        : rawMobileImage || undefined,
      placement: "top" as const,
      order: typeof h.order === "number" ? h.order : idx + 1,
    });
  });

  const mergedTiles = (source.tiles || defaultHomepageContent.tiles).map((t, idx) => {
    const rawDef = defaultHomepageContent.tiles.find((d) => d.id === t.id);
    const isReplacedProduct = Boolean(
      (t.productId && rawDef?.productId && t.productId !== rawDef.productId) ||
        (t.title &&
          rawDef?.title &&
          t.title.trim().toLowerCase() !== rawDef.title.trim().toLowerCase() &&
          t.image &&
          t.image !== rawDef.image)
    );
    const def = isReplacedProduct ? undefined : rawDef;
    const hasExplicitBackground = t.backgroundColor !== undefined;
    const rawTileImage = t.image !== undefined ? t.image : (def?.image || "");
    const inferredFromImage = !hasExplicitBackground
      ? inferLegacyMediaAttributesForUrl(rawTileImage)
      : null;
    const finalTone =
      hasExplicitBackground
        ? t.tone || inferredFromImage?.tone || def?.tone || "light"
        : inferredFromImage?.tone || t.tone || def?.tone || "light";
    const finalBackground = hasExplicitBackground
      ? t.backgroundColor
      : inferredFromImage?.backgroundColor || resolveFallbackBg(finalTone, def?.backgroundColor);
    const finalBlend =
      finalTone === "dark"
        ? "normal"
        : t.mediaBlendMode !== undefined
        ? t.mediaBlendMode
        : inferredFromImage?.mediaBlendMode || def?.mediaBlendMode || "normal";

    const finalTitle = t.title !== undefined ? t.title : (def?.title || "Promotional Tile");
    const finalDeviceName =
      t.deviceName !== undefined ? t.deviceName : finalTitle;

    const isAirpodsCampaign =
      t.id === "airpods-pro-3" ||
      t.productId === "airpods-pro-3" ||
      rawTileImage.includes("airpods-pro-3") ||
      finalTitle.toLowerCase().includes("airpods") ||
      finalDeviceName.toLowerCase().includes("airpods");

    const normalizedMediaPosition =
      isAirpodsCampaign && (t.mediaPosition === "top" || !t.mediaPosition)
        ? "bottom"
        : t.mediaPosition || def?.mediaPosition || "bottom";

    return repairHomepageCampaignActions({
      ...def,
      ...t,
      id: t.id || def?.id || `tile-${idx + 1}`,
      deviceName: finalDeviceName,
      title: finalTitle,
      subtitle: t.subtitle !== undefined ? t.subtitle : (def?.subtitle || ""),
      tone: finalTone,
      backgroundColor: finalBackground,
      backgroundGradient:
        "backgroundGradient" in t ? t.backgroundGradient : def?.backgroundGradient,
      mediaFit: t.mediaFit || def?.mediaFit || "contain",
      mediaPosition: normalizedMediaPosition,
      mediaBlendMode: finalBlend,
      imageTransform: sanitizeHeroImageTransformForStorage(
        "imageTransform" in t ? t.imageTransform : def?.imageTransform
      ),
      mediaMode: t.mediaMode || (t.videoUrl ? "video" : "image"),
      mobileImage: "mobileImage" in t ? t.mobileImage || undefined : def?.mobileImage,
      placement: "top" as const,
      order: typeof t.order === "number" ? t.order : idx + 1,
    });
  });

  const mergedCustomSections = Array.isArray(source.customSections)
    ? source.customSections.map((cs, idx) => {
        const finalTone = cs.tone || "light";
        const finalBackground =
          cs.backgroundColor !== undefined
            ? cs.backgroundColor
            : resolveFallbackBg(finalTone);
        const finalTitle = cs.title || cs.deviceName || `Custom Section ${idx + 1}`;
        return repairHomepageCampaignActions({
          ...cs,
          id: cs.id || `custom-section-${idx + 1}`,
          internalName: cs.internalName || finalTitle,
          deviceName: cs.deviceName !== undefined ? cs.deviceName : finalTitle,
          title: finalTitle,
          subtitle: cs.subtitle || "",
          image: cs.image || "",
          alt: cs.alt || finalTitle,
          tone: finalTone,
          backgroundColor: finalBackground,
          mediaFit: cs.mediaFit || "contain",
          mediaPosition: cs.mediaPosition || "bottom",
          mediaBlendMode:
            finalTone === "dark" ? "normal" : cs.mediaBlendMode || "normal",
          imageTransform: sanitizeHeroImageTransformForStorage(cs.imageTransform),
          mediaMode: cs.mediaMode || (cs.videoUrl ? "video" : "image"),
          layoutVariant: cs.layoutVariant || "full-hero",
          sectionPlacement: cs.sectionPlacement || "after-heroes",
          primary: cs.primary || { label: "Learn more", to: "/store" },
          placement: "top" as const,
          enabled: cs.enabled ?? true,
          order: typeof cs.order === "number" ? cs.order : idx + 1,
        });
      })
    : [];

  const sections =
    Array.isArray(source.sections) && source.sections.length > 0
      ? source.sections.map((sec, idx) => normalizeHomepageSection(sec, idx))
      : defaultHomepageSections.map((sec, idx) => normalizeHomepageSection(sec, idx));

  return {
    ...defaultHomepageContent,
    ...source,
    layoutMode,
    heroes: mergedHeroes,
    tiles: mergedTiles,
    customSections: mergedCustomSections,
    sections,
    hasDraft: Boolean(source.hasDraft),
    updatedAt: source.updatedAt,
  };
};

export const hasVerifiedLocalHomepageContent = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(CMS_STORAGE_KEY_HOMEPAGE_VERIFIED) === "true";
  } catch {
    return false;
  }
};

export const getInitialHomepageContent = (): HomepageContent =>
  normalizeHomepageContent(readLocal<HomepageContent>(CMS_STORAGE_KEY_HOMEPAGE, defaultHomepageContent));

export const getInitialHomepageDraft = (): HomepageContent | null => {
  try {
    const raw = localStorage.getItem(CMS_STORAGE_KEY_HOMEPAGE_DRAFT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HomepageContent>;
    return normalizeHomepageContent({
      ...parsed,
      layoutMode: parsed.layoutMode || "modular",
      hasDraft: true,
    });
  } catch {
    return null;
  }
};

export const fetchHomepageContent = async (): Promise<HomepageContent> => {
  const local = getInitialHomepageContent();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from("homepage_content")
      .select("content")
      .eq("id", "main")
      .maybeSingle();

    if (!error && data?.content) {
      const merged = normalizeHomepageContent(data.content as Partial<HomepageContent>);
      writeLocal(CMS_STORAGE_KEY_HOMEPAGE, merged);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(CMS_STORAGE_KEY_HOMEPAGE_VERIFIED, "true");
        } catch {}
      }
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return local;
};

export const fetchHomepageDraft = async (): Promise<HomepageContent | null> => {
  return getInitialHomepageDraft();
};

export const saveHomepageDraft = async (
  content: HomepageContent
): Promise<HomepageContent> => {
  const normalized = normalizeHomepageContent({
    ...content,
    layoutMode: content.layoutMode || "modular",
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  });

  writeLocal(CMS_STORAGE_KEY_HOMEPAGE_DRAFT, normalized);
  notifyListeners();
  return normalized;
};

export const discardHomepageDraft = async (): Promise<void> => {
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_HOMEPAGE_DRAFT);
  } catch {
    // ignore
  }
  notifyListeners();
};

export const getInitialHomepageLegacyDraft = (): HomepageContent | null => {
  try {
    const raw = localStorage.getItem(CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HomepageContent>;
    return normalizeHomepageContent({
      ...parsed,
      layoutMode: "legacy",
      hasDraft: true,
    });
  } catch {
    return null;
  }
};

const CMS_HOMEPAGE_LEGACY_DRAFT_REMOTE_KEY = "homepage_legacy_draft";

export const fetchHomepageLegacyDraft = async (): Promise<HomepageContent | null> => {
  const localDraft = getInitialHomepageLegacyDraft();
  if (isLocalAdminActive() || !supabase) {
    return localDraft;
  }

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", CMS_HOMEPAGE_LEGACY_DRAFT_REMOTE_KEY)
      .maybeSingle();

    if (!error && data?.config) {
      const remoteDraft = normalizeHomepageContent({
        ...(data.config as Partial<HomepageContent>),
        layoutMode: "legacy",
        hasDraft: true,
      });
      const localTs = localDraft?.updatedAt ? Date.parse(localDraft.updatedAt) : 0;
      const remoteTs = remoteDraft.updatedAt ? Date.parse(remoteDraft.updatedAt) : 0;
      if (!localDraft || remoteTs >= localTs) {
        writeLocal(CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT, remoteDraft);
        return remoteDraft;
      }
      return localDraft;
    }
  } catch {
    // Non-blocking fallback to local draft
  }

  return localDraft;
};

export const saveHomepageLegacyDraft = async (
  content: HomepageContent
): Promise<HomepageContent> => {
  const normalized = normalizeHomepageContent({
    ...content,
    layoutMode: "legacy",
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  });

  writeLocal(CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT, normalized);

  // Best-effort cross-device draft sync to storefront_content without touching live homepage_content
  if (!isLocalAdminActive() && supabase) {
    try {
      await supabase.from("storefront_content").upsert({
        key: CMS_HOMEPAGE_LEGACY_DRAFT_REMOTE_KEY,
        config: normalized,
        updated_at: normalized.updatedAt,
      });
    } catch {
      // Non-blocking: localStorage draft remains safely persisted
    }
  }

  notifyListeners();
  return normalized;
};

export const discardHomepageLegacyDraft = async (): Promise<void> => {
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT);
  } catch {
    // ignore
  }
  if (!isLocalAdminActive() && supabase) {
    try {
      await supabase
        .from("storefront_content")
        .delete()
        .eq("key", CMS_HOMEPAGE_LEGACY_DRAFT_REMOTE_KEY);
    } catch {
      // ignore
    }
  }
  notifyListeners();
};

export const HOMEPAGE_VIDEO_BUCKET = "learn-more-media";

type StagedSlotRef = {
  uri: string;
  expectedKind: LocalMediaKind;
};

const MEDIA_IMAGE_FIELDS = [
  "src",
  "image",
  "desktopImage",
  "mobileImage",
  "posterUrl",
  "mobilePosterUrl",
  "backgroundImage",
] as const;
const MEDIA_VIDEO_FIELDS = ["videoUrl", "mobileVideoUrl"] as const;

function collectFromMediaFields(
  entity: Record<string, unknown> | undefined | null,
  localRefs: Map<string, StagedSlotRef>,
  transientBlobs: Set<string>
) {
  if (!entity) return;
  const inspect = (raw: unknown, expectedKind: LocalMediaKind) => {
    if (typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (isLocalMediaUri(trimmed)) {
      if (!localRefs.has(trimmed)) {
        localRefs.set(trimmed, { uri: trimmed, expectedKind });
      }
    } else if (trimmed.startsWith("blob:")) {
      transientBlobs.add(trimmed);
    }
  };

  for (const field of MEDIA_IMAGE_FIELDS) {
    inspect(entity[field], "image");
  }
  for (const field of MEDIA_VIDEO_FIELDS) {
    inspect(entity[field], "video");
  }
}

export function collectHomepageMediaReferences(content: HomepageContent): {
  localRefs: StagedSlotRef[];
  transientBlobUris: string[];
} {
  const localRefs = new Map<string, StagedSlotRef>();
  const transientBlobs = new Set<string>();

  for (const hero of content.heroes || []) {
    collectFromMediaFields(hero as unknown as Record<string, unknown>, localRefs, transientBlobs);
  }
  for (const tile of content.tiles || []) {
    collectFromMediaFields(tile as unknown as Record<string, unknown>, localRefs, transientBlobs);
  }
  for (const customSec of content.customSections || []) {
    collectFromMediaFields(customSec as unknown as Record<string, unknown>, localRefs, transientBlobs);
    for (const galItem of customSec.galleryImages || []) {
      collectFromMediaFields(galItem as unknown as Record<string, unknown>, localRefs, transientBlobs);
    }
  }
  for (const flyer of content.serviceFlyers || []) {
    collectFromMediaFields(flyer as unknown as Record<string, unknown>, localRefs, transientBlobs);
  }
  for (const section of content.sections || []) {
    collectFromMediaFields(section as unknown as Record<string, unknown>, localRefs, transientBlobs);
    for (const panel of section.promoPanels || []) {
      collectFromMediaFields(panel as unknown as Record<string, unknown>, localRefs, transientBlobs);
    }
    for (const tile of section.tiles || []) {
      collectFromMediaFields(tile as unknown as Record<string, unknown>, localRefs, transientBlobs);
    }
    for (const card of section.carouselCards || []) {
      collectFromMediaFields(card as unknown as Record<string, unknown>, localRefs, transientBlobs);
    }
  }

  return {
    localRefs: Array.from(localRefs.values()),
    transientBlobUris: Array.from(transientBlobs),
  };
}

function replaceFieldsInObject<T extends object>(obj: T, urlMap: Map<string, string>): T {
  const clone = { ...obj } as Record<string, unknown>;
  for (const field of [...MEDIA_IMAGE_FIELDS, ...MEDIA_VIDEO_FIELDS]) {
    const val = clone[field];
    if (typeof val === "string") {
      const mapped = urlMap.get(val.trim());
      if (mapped) clone[field] = mapped;
    }
  }
  return clone as T;
}

export function replaceHomepageMediaReferences(
  content: HomepageContent,
  urlMap: Map<string, string>
): HomepageContent {
  return {
    ...content,
    heroes: (content.heroes || []).map((hero) => replaceFieldsInObject(hero, urlMap)),
    tiles: (content.tiles || []).map((tile) => replaceFieldsInObject(tile, urlMap)),
    customSections: content.customSections
      ? content.customSections.map((cs) => {
          const nextCs = replaceFieldsInObject(cs, urlMap);
          if (cs.galleryImages) {
            nextCs.galleryImages = cs.galleryImages.map((galItem) =>
              replaceFieldsInObject(galItem, urlMap)
            );
          }
          return nextCs;
        })
      : undefined,
    serviceFlyers: (content.serviceFlyers || []).map((flyer) =>
      replaceFieldsInObject(flyer, urlMap)
    ),
    sections: content.sections
      ? content.sections.map((section) => {
          const nextSection = replaceFieldsInObject(section, urlMap);
          if (section.promoPanels) {
            nextSection.promoPanels = section.promoPanels.map((p) =>
              replaceFieldsInObject(p, urlMap)
            );
          }
          if (section.tiles) {
            nextSection.tiles = section.tiles.map((t) => replaceFieldsInObject(t, urlMap));
          }
          if (section.carouselCards) {
            nextSection.carouselCards = section.carouselCards.map((c) =>
              replaceFieldsInObject(c, urlMap)
            );
          }
          return nextSection;
        })
      : undefined,
  };
}

const toBase64Utf8 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

async function uploadResumableTusWithFetch({
  projectId,
  token,
  bucket,
  storagePath,
  contentType,
  blob,
}: {
  projectId: string;
  token: string;
  bucket: string;
  storagePath: string;
  contentType: string;
  blob: Blob;
}): Promise<void> {
  const endpoint = `https://${projectId}.storage.supabase.co/storage/v1/upload/resumable`;
  const metadata = [
    `bucketName ${toBase64Utf8(bucket)}`,
    `objectName ${toBase64Utf8(storagePath)}`,
    `contentType ${toBase64Utf8(contentType)}`,
    `cacheControl ${toBase64Utf8("31536000")}`,
  ].join(",");

  const createRes = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "x-upsert": "false",
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(blob.size),
      "Upload-Metadata": metadata,
    },
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => createRes.statusText);
    throw new Error(`Resumable video upload initialization failed (${createRes.status}): ${errText}`);
  }

  const locationHeader = createRes.headers.get("Location");
  if (!locationHeader) {
    throw new Error("Resumable video upload did not return an upload Location URL.");
  }
  const uploadUrl = locationHeader.startsWith("http")
    ? locationHeader
    : `https://${projectId}.storage.supabase.co${locationHeader}`;

  const chunkSize = 6 * 1024 * 1024;
  let offset = 0;
  while (offset < blob.size) {
    const nextEnd = Math.min(offset + chunkSize, blob.size);
    const chunk = blob.slice(offset, nextEnd);
    const patchRes = await fetch(uploadUrl, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Tus-Resumable": "1.0.0",
        "Upload-Offset": String(offset),
        "Content-Type": "application/offset+octet-stream",
      },
      body: chunk,
    });
    if (!patchRes.ok) {
      const errText = await patchRes.text().catch(() => patchRes.statusText);
      throw new Error(`Video chunk upload failed at offset ${offset} (${patchRes.status}): ${errText}`);
    }
    const serverOffset = Number(patchRes.headers.get("Upload-Offset"));
    offset = Number.isFinite(serverOffset) && serverOffset > offset ? serverOffset : nextEnd;
  }
}

async function uploadHomepageStagedRecordToSupabase(
  record: LocalStagedMediaRecord,
  expectedKind: LocalMediaKind
): Promise<string> {
  const client = getSupabaseOrThrow();
  const fileLike = {
    name: record.filename,
    type: record.mimeType,
    size: record.blob?.size ?? record.size,
    slice: (start?: number, end?: number) => record.blob.slice(start, end),
  };

  const validated = await validateLocalMediaFile(fileLike, expectedKind);

  const uniqueToken =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const cleanBase =
    (record.filename || "media")
      .toLowerCase()
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "homepage-media";

  const isVideo = validated.kind === "video";
  const bucket = isVideo ? HOMEPAGE_VIDEO_BUCKET : productImagesBucket;
  const folder = isVideo ? "videos" : "media/homepage/images";
  const storagePath = `${folder}/${uniqueToken}-${cleanBase}.${validated.extension}`;

  const uploadBlob =
    record.blob instanceof Blob
      ? new File([record.blob], `${cleanBase}.${validated.extension}`, {
          type: validated.normalizedMimeType,
        })
      : record.blob;

  if (isVideo && record.blob.size > 6 * 1024 * 1024) {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      throw new Error("Admin session expired before uploading video. Sign in with AAL2 MFA again.");
    }
    const projectUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const projectId = new URL(projectUrl).hostname.split(".")[0];
    if (typeof XMLHttpRequest !== "undefined") {
      const tus = await import("tus-js-client");
      await new Promise<void>((resolve, reject) => {
        const upload = new tus.Upload(uploadBlob, {
          endpoint: `https://${projectId}.storage.supabase.co/storage/v1/upload/resumable`,
          headers: { authorization: `Bearer ${token}`, "x-upsert": "false" },
          metadata: {
            bucketName: bucket,
            objectName: storagePath,
            contentType: validated.normalizedMimeType,
            cacheControl: "31536000",
          },
          chunkSize: 6 * 1024 * 1024,
          retryDelays: [0, 3000, 5000, 10000, 20000],
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          onError: reject,
          onSuccess: () => resolve(),
        });
        void upload
          .findPreviousUploads()
          .then((previous) => {
            if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
            upload.start();
          })
          .catch(reject);
      });
    } else {
      await uploadResumableTusWithFetch({
        projectId,
        token,
        bucket,
        storagePath,
        contentType: validated.normalizedMimeType,
        blob: uploadBlob,
      });
    }
  } else {
    const { error: uploadErr } = await client.storage.from(bucket).upload(storagePath, uploadBlob, {
      cacheControl: "31536000",
      upsert: false,
      contentType: validated.normalizedMimeType,
    });
    if (uploadErr) {
      throw new Error(
        `Failed to upload "${record.filename}" to Supabase Storage (${uploadErr.message}). Your local draft was preserved.`
      );
    }
  }

  const { data: urlData } = client.storage.from(bucket).getPublicUrl(storagePath);
  const publicUrl = (urlData?.publicUrl || "").trim();
  if (!publicUrl || (!publicUrl.startsWith("https://") && !publicUrl.startsWith("http://"))) {
    throw new Error(`Could not obtain a public URL for "${record.filename}". Publish cancelled.`);
  }

  // Verify the uploaded permanent media URL is publicly retrievable before committing CMS record
  if (typeof fetch === "function") {
    let headStatus = 0;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(publicUrl, { method: "HEAD", cache: "no-store" });
        headStatus = res.status;
        if (res.ok) break;
      } catch {
        headStatus = 0;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    if (headStatus >= 400) {
      throw new Error(
        `Uploaded media "${record.filename}" returned HTTP ${headStatus} from public storage (${publicUrl}). Publish cancelled and draft preserved.`
      );
    }
  }

  return publicUrl;
}

export async function promoteHomepageLocalMediaForPublish(
  content: HomepageContent,
  deps?: {
    assertAuth?: () => Promise<unknown>;
    getStagedRecord?: (uri: string) => Promise<LocalStagedMediaRecord | null>;
    uploadStagedRecord?: (
      record: LocalStagedMediaRecord,
      expectedKind: LocalMediaKind
    ) => Promise<string>;
  }
): Promise<HomepageContent> {
  await (deps?.assertAuth ? deps.assertAuth() : assertAdminAal2());

  const { localRefs, transientBlobUris } = collectHomepageMediaReferences(content);
  if (transientBlobUris.length > 0) {
    throw new Error(
      "Cannot publish temporary browser blob URLs. Re-upload the affected image or video before publishing."
    );
  }

  if (localRefs.length === 0) {
    return content;
  }

  const resolveRecord = deps?.getStagedRecord ?? getLocalStagedMediaRecord;
  const uploadRecord = deps?.uploadStagedRecord ?? uploadHomepageStagedRecordToSupabase;
  const uploadedUrlMap = new Map<string, string>();

  for (const ref of localRefs) {
    const stagedRecord = await resolveRecord(ref.uri);
    if (!stagedRecord || !stagedRecord.blob || stagedRecord.blob.size <= 0) {
      throw new Error(
        `Staged local media "${ref.uri}" could not be read from browser storage. Re-upload it before publishing; your draft remains saved.`
      );
    }
    const permanentUrl = await uploadRecord(stagedRecord, ref.expectedKind);
    if (!permanentUrl || isLocalMediaUri(permanentUrl) || permanentUrl.startsWith("blob:")) {
      throw new Error(
        `Media upload for "${stagedRecord.filename}" did not return a permanent public URL.`
      );
    }
    uploadedUrlMap.set(ref.uri, permanentUrl);
  }

  const resolvedContent = replaceHomepageMediaReferences(content, uploadedUrlMap);
  const remaining = collectHomepageMediaReferences(resolvedContent);
  if (remaining.localRefs.length > 0 || remaining.transientBlobUris.length > 0) {
    throw new Error(
      "Publish blocked: unresolved local-media references remained after upload. Your local draft has not been altered."
    );
  }

  return resolvedContent;
}

export function validateHomepagePayloadForPublish(content: HomepageContent): void {
  const remaining = collectHomepageMediaReferences(content);
  if (remaining.localRefs.length > 0 || remaining.transientBlobUris.length > 0) {
    throw new Error(
      "Publish blocked: unresolved local media or temporary blob URLs remain in payload. Your draft was preserved."
    );
  }

  if (content.layoutMode !== "modular") {
    const activeHeroes = (content.heroes || []).filter((h) => h.enabled);
    const activeCustom = (content.customSections || []).filter((s) => s.enabled);
    if (activeHeroes.length === 0 && activeCustom.length === 0) {
      throw new Error(
        "At least one active Hero Slide is required before publishing the legacy homepage."
      );
    }
    for (const hero of activeHeroes) {
      if (!hero.title?.trim() && !hero.deviceName?.trim()) {
        throw new Error("Every active Hero Slide must have a non-empty Headline Title.");
      }
      const hasMedia =
        Boolean(hero.image?.trim()) ||
        (hero.mediaMode === "video" && Boolean(hero.videoUrl?.trim()));
      if (!hasMedia) {
        throw new Error(
          `Hero Slide "${hero.title || hero.deviceName}" is missing a Desktop Hero Image or Video.`
        );
      }
    }
    for (const cs of activeCustom) {
      if (!cs.title?.trim() && !cs.deviceName?.trim()) {
        throw new Error("Every active Custom Section must have a non-empty Heading.");
      }
      const hasMedia =
        Boolean(cs.image?.trim()) ||
        (cs.mediaMode === "video" && Boolean(cs.videoUrl?.trim()));
      if (!hasMedia) {
        throw new Error(
          `Custom Section "${cs.title || cs.internalName}" is missing an Image or Video.`
        );
      }
    }
  }
}

export const saveHomepageContent = async (
  content: HomepageContent
): Promise<HomepageContent> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const resolvedContent = await promoteHomepageLocalMediaForPublish(content);
  const cleanContent: HomepageContent = normalizeHomepageContent({
    ...resolvedContent,
    layoutMode: resolvedContent.layoutMode === "modular" ? "modular" : "legacy",
    hasDraft: false,
    updatedAt: new Date().toISOString(),
  });

  validateHomepagePayloadForPublish(cleanContent);

  const { error } = await client.from("homepage_content").upsert({
    id: "main",
    content: cleanContent,
    updated_at: cleanContent.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save homepage changes to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  // Verify the published record is readable after upsert and contains no local media references
  const { data: verifyRow, error: verifyErr } = await client
    .from("homepage_content")
    .select("id, updated_at, content")
    .eq("id", "main")
    .maybeSingle();

  if (verifyErr) {
    throw new Error(
      `Published write succeeded, but public verification read failed (${verifyErr.message}). Check Supabase availability.`
    );
  }
  if (!verifyRow) {
    throw new Error("Published homepage verification returned empty row.");
  }
  const expectedHomepageTs = cleanContent.updatedAt ? Date.parse(cleanContent.updatedAt) : NaN;
  const actualHomepageTs = verifyRow.updated_at ? Date.parse(String(verifyRow.updated_at)) : NaN;
  if (
    Number.isFinite(expectedHomepageTs) &&
    Number.isFinite(actualHomepageTs) &&
    Math.abs(actualHomepageTs - expectedHomepageTs) > 5000
  ) {
    throw new Error(
      "Published homepage verification failed: live record timestamp does not match saved payload."
    );
  }
  if (verifyRow.content) {
    const verifyMedia = collectHomepageMediaReferences(verifyRow.content as HomepageContent);
    if (verifyMedia.localRefs.length > 0 || verifyMedia.transientBlobUris.length > 0) {
      throw new Error(
        "Published record verification failed: local media references were found in the saved record."
      );
    }
  }

  // Clear matching unpublished local & remote draft only AFTER authoritative Supabase write & verify succeed
  try {
    if (cleanContent.layoutMode === "modular") {
      localStorage.removeItem(CMS_STORAGE_KEY_HOMEPAGE_DRAFT);
    } else {
      localStorage.removeItem(CMS_STORAGE_KEY_HOMEPAGE_LEGACY_DRAFT);
    }
  } catch {
    // ignore
  }
  if (cleanContent.layoutMode !== "modular") {
    try {
      await client
        .from("storefront_content")
        .delete()
        .eq("key", CMS_HOMEPAGE_LEGACY_DRAFT_REMOTE_KEY);
    } catch {
      // non-blocking remote draft cleanup
    }
  }

  // Only update client cache after authoritative Supabase write succeeds
  writeLocal(CMS_STORAGE_KEY_HOMEPAGE, cleanContent);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(CMS_STORAGE_KEY_HOMEPAGE_VERIFIED, "true");
    } catch {}
  }
  broadcastPublishedUpdate("homepage");
  notifyListeners();
  return cleanContent;
};

// 3. MEDIA LIBRARY
const CMS_STORAGE_KEY_DELETED_MEDIA = "buyandsellgh_cms_deleted_media_ids_v1";

export const getDeletedMediaIds = (): Set<string> => {
  const local = readLocal<string[]>(CMS_STORAGE_KEY_DELETED_MEDIA, []);
  return new Set(local);
};

export const recordDeletedMediaId = async (id: string): Promise<void> => {
  const current = getDeletedMediaIds();
  current.add(id);
  const arr = Array.from(current);
  writeLocal(CMS_STORAGE_KEY_DELETED_MEDIA, arr);

  // Best-effort sync to site_settings so deletion persists across devices
  try {
    const settings = await fetchSiteSettings();
    const updated = Array.from(new Set([...(settings.deletedMediaIds || []), id]));
    await saveSiteSettings({ ...settings, deletedMediaIds: updated });
  } catch {
    // Non-blocking fallback
  }
};

export interface MediaAssetUsage {
  location: string;
  type: "hero" | "tile" | "flyer" | "storefront" | "brand" | "settings" | "learn-more" | "product-gallery" | "product" | "promotion" | "page";
  identifier: string;
  /** Authoritative product ID when usage belongs to a product record or product gallery. */
  productId?: string;
  /** Authoritative product slug when usage belongs to a product record or product gallery. */
  productSlug?: string;
  /** Gallery slug key when usage belongs to a Buy Page gallery. */
  gallerySlug?: string;
}

export interface DeleteMediaAssetOptions {
  /**
   * When true, removes references across matching products, galleries, and CMS before deleting.
   * When false/omitted, preserves strict safety blocking if any live reference exists.
   */
  unlinkReferences?: boolean;
  /**
   * Optional list of product IDs to unlink (protects unrelated products sharing the same asset).
   * When other products/CMS still use the asset, the Storage object and Media Library row stay intact.
   */
  onlyProductIds?: string[];
  /** Whether to also clear CMS/homepage/page/Learn More references when unlinking everywhere (default true). */
  includeCms?: boolean;
}

export interface DeleteMediaAssetResult {
  unlinkedProducts: number;
  unlinkedGalleries: number;
  unlinkedCmsRecords: number;
  deletedStorage: boolean;
  deletedFromLibrary: boolean;
  remainingUsages: number;
}

export const createMediaUrlMatcher = (
  item: Pick<MediaItem, "url" | "storagePath">
): ((candidate?: string | null) => boolean) => {
  const normalizeComparableUrl = (raw?: string | null): string => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    const withoutQuery = trimmed.split("?")[0].split("#")[0];
    try {
      return decodeURIComponent(withoutQuery).toLowerCase();
    } catch {
      return withoutQuery.toLowerCase();
    }
  };

  const extractPathname = (raw?: string | null): string => {
    const cleaned = normalizeComparableUrl(raw);
    if (!cleaned) return "";
    try {
      if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
        return new URL(cleaned).pathname.replace(/\/+$/, "");
      }
    } catch {
      // Fall through to relative normalization
    }
    return cleaned.startsWith("/") ? cleaned.replace(/\/+$/, "") : `/${cleaned.replace(/\/+$/, "")}`;
  };

  const itemUrl = normalizeComparableUrl(item.url);
  const itemPathname = extractPathname(item.url);
  const itemStoragePath = (
    extractManagedProductImagesStoragePath(item.storagePath, item.url) || ""
  ).toLowerCase();

  return (candidate?: string | null): boolean => {
    if (!candidate) return false;
    const c = normalizeComparableUrl(candidate);
    if (!c) return false;
    if (itemUrl && c === itemUrl) return true;

    const candidateStoragePath = (
      extractManagedProductImagesStoragePath(undefined, candidate) || ""
    ).toLowerCase();
    if (itemStoragePath && candidateStoragePath && itemStoragePath === candidateStoragePath) {
      return true;
    }
    if (itemStoragePath && c === itemStoragePath) {
      return true;
    }

    const candidatePathname = extractPathname(candidate);
    if (
      itemPathname &&
      candidatePathname &&
      itemPathname.length > 5 &&
      candidatePathname === itemPathname
    ) {
      return true;
    }
    return false;
  };
};

/**
 * Recursively strips any image URL matching `urlMatches` from a CMS JSON structure:
 * - Clears string image fields (`image`, `src`, `mobileImage`, `desktopImage`, `backgroundImage`, `posterUrl`, `emblemImage`, `logoUrl`, `bannerImage`, `processedImageUrl`) to `""`.
 * - Removes array elements that are image objects (`{ src, ... }`) whose `src` matches so galleries never leave broken empty slots.
 */
export function stripMatchingMediaFromCmsTree<T>(
  node: T,
  urlMatches: (candidate?: string | null) => boolean
): { value: T; changed: boolean } {
  if (node === null || node === undefined) {
    return { value: node, changed: false };
  }
  if (typeof node === "string") {
    if (urlMatches(node)) {
      return { value: "" as unknown as T, changed: true };
    }
    return { value: node, changed: false };
  }
  if (Array.isArray(node)) {
    let changed = false;
    const nextArr: unknown[] = [];
    for (const el of node) {
      if (
        el &&
        typeof el === "object" &&
        !Array.isArray(el) &&
        typeof (el as { src?: unknown }).src === "string" &&
        (urlMatches((el as { src?: string }).src) ||
          urlMatches((el as { imagePresentation?: { processedImageUrl?: string } }).imagePresentation?.processedImageUrl))
      ) {
        // Drop matching gallery image entry cleanly instead of leaving a broken placeholder
        changed = true;
        continue;
      }
      const child = stripMatchingMediaFromCmsTree(el, urlMatches);
      if (child.changed) changed = true;
      nextArr.push(child.value);
    }
    return { value: (changed ? nextArr : node) as T, changed };
  }
  if (typeof node === "object") {
    let changed = false;
    const obj = node as Record<string, unknown>;
    const nextObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      const child = stripMatchingMediaFromCmsTree(v, urlMatches);
      if (child.changed) changed = true;
      nextObj[k] = child.value;
    }
    return { value: (changed ? nextObj : node) as T, changed };
  }
  return { value: node, changed: false };
}

export interface PromotionUsageRecord {
  id?: string;
  title?: string;
  name?: string;
  banner_image?: string | null;
  bannerImage?: string | null;
  image?: string | null;
  image_url?: string | null;
  flyer_image?: string | null;
  flyerImage?: string | null;
}

export interface ExtraCmsUsageSlices {
  homepageDraft?: HomepageContent | null;
  homepageLegacyDraft?: HomepageContent | null;
  pages?: PageContentRegistry | null;
  mainStore?: MainStoreConfig | null;
  macPage?: MacPageConfig | null;
  ipadPage?: IpadPageConfig | null;
  iphonePage?: IphonePageConfig | null;
  watchPage?: WatchPageConfig | null;
  airpodsPage?: AirpodsPageConfig | null;
  accessoriesPage?: AccessoriesPageConfig | null;
  shopExperience?: ShopExperienceConfig | null;
  products?: Array<Pick<Product, "id" | "slug" | "name" | "images" | "colorImages" | "thumbnail">> | null;
  buyGalleriesPublished?: Record<string, ProductBuyGallery> | null;
  buyGalleriesDrafts?: Record<string, ProductBuyGallery> | null;
  learnMorePublished?: LearnMoreContent[] | null;
  learnMoreDrafts?: LearnMoreContent[] | null;
  promotions?: PromotionUsageRecord[] | null;
}

export const getMediaAssetUsages = (
  item: MediaItem,
  homepage?: HomepageContent | null,
  storefront?: Record<string, CategoryDepartmentConfig> | null,
  settings?: SiteSettings | null,
  extraSlices?: ExtraCmsUsageSlices | null
): MediaAssetUsage[] => {
  const usages: MediaAssetUsage[] = [];
  if (!item) return usages;

  const urlMatches = createMediaUrlMatcher(item);

  // 1. Homepage Heroes
  if (homepage?.heroes) {
    for (const hero of homepage.heroes) {
      const desktopMatch =
        urlMatches(hero.image) ||
        (item.id === "media-hero-iphone18" && hero.id === "iphone-18-pro") ||
        (item.id.startsWith("media-hero-") && !item.id.endsWith("-mobile") && hero.id === item.id.replace("media-hero-", ""));

      const mobileMatch =
        urlMatches(hero.mobileImage) ||
        (item.id === "media-hero-iphone18-mobile" && hero.id === "iphone-18-pro") ||
        (item.id.startsWith("media-hero-") && item.id.endsWith("-mobile") && hero.id === item.id.replace("media-hero-", "").replace("-mobile", ""));

      if (desktopMatch) {
        usages.push({
          location: `Homepage Hero Banner (Desktop): "${hero.title || hero.id}"`,
          type: "hero",
          identifier: `${hero.id}-desktop`,
        });
      }
      if (mobileMatch) {
        usages.push({
          location: `Homepage Hero Banner (Mobile): "${hero.title || hero.id}"`,
          type: "hero",
          identifier: `${hero.id}-mobile`,
        });
      }
    }
  }

  // 2. Promotional Tiles
  if (homepage?.tiles) {
    for (const tile of homepage.tiles) {
      const matches =
        urlMatches(tile.image) ||
        (item.id.startsWith("media-tile-") && tile.id === item.id.replace("media-tile-", "")) ||
        (item.id === "media-tile-ipad-air" && tile.id === "ipad-air") ||
        (item.id === "media-product-ipad-air-white" && tile.id === "ipad-air");
      if (matches) {
        usages.push({
          location: `Promotional Tile: "${tile.title || tile.id}"`,
          type: "tile",
          identifier: tile.id,
        });
      }
    }
  }

  // 3. Service Flyers
  if (homepage?.serviceFlyers) {
    for (const flyer of homepage.serviceFlyers) {
      const matches =
        urlMatches(flyer.image) ||
        (item.id.startsWith("media-flyer-") && flyer.id === item.id.replace("media-flyer-", "")) ||
        (item.id === "media-flyer-repairs" && flyer.id === "flyer-repairs") ||
        (item.id === "media-flyer-installment" && flyer.id === "flyer-installment") ||
        (item.id === "media-flyer-tradein" && flyer.id === "flyer-tradein") ||
        (item.id === "media-flyer-sell" && flyer.id === "flyer-sell") ||
        (item.id === "media-flyer-refer" && flyer.id === "flyer-refer");
      if (matches) {
        usages.push({
          location: `Service Flyer: "${flyer.title || flyer.id}"`,
          type: "flyer",
          identifier: flyer.id,
        });
      }
    }
  }

  // 3b. Homepage Custom Sections & Modular Sections
  if (homepage?.customSections) {
    for (const cs of homepage.customSections) {
      if (urlMatches(cs.image) || urlMatches(cs.mobileImage) || urlMatches(cs.backgroundImage) || urlMatches(cs.posterUrl)) {
        usages.push({
          location: `Homepage Custom Section: "${cs.title || cs.internalName || cs.id}"`,
          type: "hero",
          identifier: `custom-${cs.id}`,
        });
      }
      (cs.galleryImages || []).forEach((gi, giIdx) => {
        if (urlMatches(gi.src)) {
          usages.push({
            location: `Homepage Section Gallery: "${cs.title || cs.id}"`,
            type: "hero",
            identifier: `custom-gal-${cs.id}-${giIdx}`,
          });
        }
      });
    }
  }

  // 4. Storefront Featured Cards & Accessories Overrides
  if (storefront) {
    for (const [deptKey, dept] of Object.entries(storefront)) {
      if (dept?.featuredCards) {
        for (const card of dept.featuredCards) {
          const matches =
            urlMatches(card.image) ||
            (item.id === "media-tile-ipad-air" && card.id?.includes("ipad-air")) ||
            (item.id === "media-product-ipad-air-colors" && (urlMatches(card.image) || card.id?.includes("ipad-air")));
          if (matches) {
            usages.push({
              location: `Storefront [${dept.label || deptKey}] Featured Card: "${card.title || card.id}"`,
              type: "storefront",
              identifier: card.id || deptKey,
            });
          }
        }
      }
      if (dept?.accessoryOverrides) {
        for (const [slug, ov] of Object.entries(dept.accessoryOverrides)) {
          if (urlMatches(ov?.image)) {
            usages.push({
              location: `Storefront [${dept.label || deptKey}] Accessory Override: "${ov.name || slug}"`,
              type: "storefront",
              identifier: `acc-ov-${deptKey}-${slug}`,
            });
          }
        }
      }
    }
  }

  // 4b. Main Store Page (/store) & All 6 Category Pages + Shop/UK Used CMS Slices
  const ms = extraSlices?.mainStore;
  if (ms) {
    const pushMainStore = (label: string, id: string) =>
      usages.push({ location: `Main Store (/store) — ${label}`, type: "storefront", identifier: `ms-${id}` });
    if (urlMatches(ms.heroConfig?.emblemImage)) {
      pushMainStore("Hero Center Emblem", "hero-emblem");
    }
    for (const sec of ms.sections || []) {
      if (urlMatches(sec.desktopImage) || urlMatches(sec.mobileImage)) {
        pushMainStore(`Section "${sec.heading || sec.id}"`, `sec-${sec.id}`);
      }
    }
    for (const fam of ms.productFamilies || []) {
      if (urlMatches(fam.image)) pushMainStore(`Family Strip "${fam.name}"`, `fam-${fam.id}`);
    }
    for (const c of ms.latestCards || []) {
      if (urlMatches(c.image)) pushMainStore(`The Latest "${c.name}"`, `latest-${c.id}`);
    }
    for (const c of ms.categoryCards || []) {
      if (urlMatches(c.image)) pushMainStore(`Category Card "${c.title}"`, `cat-${c.id}`);
    }
    for (const c of [
      ...(ms.featuredEditorialCards || []),
      ...(ms.accessoriesEditorialCards || []),
      ...(ms.audioEditorialCards || []),
      ...(ms.colorfulEditorialCards || []),
    ]) {
      if (urlMatches(c.image)) pushMainStore(`Editorial Tile "${c.title}"`, `ed-${c.id}`);
    }
    for (const c of [
      ...(ms.featuredProductItems || []),
      ...(ms.accessories || []),
      ...(ms.audioItems || []),
      ...(ms.colorfulItems || []),
    ]) {
      if (urlMatches(c.image)) pushMainStore(`Shelf Product "${c.name || c.id}"`, `shelf-${c.id}`);
    }
    for (const d of ms.differenceItems || []) {
      if (urlMatches(d.image)) pushMainStore(`Difference Card "${d.title || d.id}"`, `diff-${d.id}`);
    }
    for (const h of ms.helpCards || []) {
      if (urlMatches(h.image)) pushMainStore(`Support Card "${h.title}"`, `help-${h.id}`);
    }
  }

  const scanCategoryPageImages = (pageLabel: string, pageObj: unknown) => {
    if (!pageObj || typeof pageObj !== "object") return;
    const seenKeys = new Set<string>();
    const walk = (node: unknown, pathLabel: string) => {
      if (!node) return;
      if (Array.isArray(node)) {
        node.forEach((entry, i) => walk(entry, `${pathLabel}[${i}]`));
        return;
      }
      if (typeof node === "object") {
        const rec = node as Record<string, unknown>;
        const title =
          typeof rec.title === "string" && rec.title.trim()
            ? rec.title.trim()
            : typeof rec.heading === "string" && rec.heading.trim()
            ? rec.heading.trim()
            : typeof rec.label === "string" && rec.label.trim()
            ? rec.label.trim()
            : typeof rec.headline === "string" && rec.headline.trim()
            ? rec.headline.trim()
            : "";
        for (const field of ["image", "desktopImage", "mobileImage", "src"]) {
          const val = rec[field];
          if (typeof val === "string" && urlMatches(val)) {
            const uid = `${pageLabel}-${pathLabel}-${field}`;
            if (!seenKeys.has(uid)) {
              seenKeys.add(uid);
              usages.push({
                location: `${pageLabel}${title ? ` — "${title}"` : ""}`,
                type: "storefront",
                identifier: uid,
              });
            }
          }
        }
        for (const [k, v] of Object.entries(rec)) {
          if (v && typeof v === "object") {
            walk(v, pathLabel ? `${pathLabel}.${k}` : k);
          }
        }
      }
    };
    walk(pageObj, "");
  };

  if (extraSlices?.macPage) scanCategoryPageImages("Mac Page (/mac)", extraSlices.macPage);
  if (extraSlices?.ipadPage) scanCategoryPageImages("iPad Page (/ipad)", extraSlices.ipadPage);
  if (extraSlices?.iphonePage) scanCategoryPageImages("iPhone Page (/iphone)", extraSlices.iphonePage);
  if (extraSlices?.watchPage) scanCategoryPageImages("Apple Watch Page (/watch)", extraSlices.watchPage);
  if (extraSlices?.airpodsPage) scanCategoryPageImages("AirPods Page (/airpods)", extraSlices.airpodsPage);
  if (extraSlices?.accessoriesPage) scanCategoryPageImages("Accessories Page (/accessories)", extraSlices.accessoriesPage);
  if (extraSlices?.shopExperience) scanCategoryPageImages("Shop & UK Used CMS", extraSlices.shopExperience);

  // 5. Brand Identity Assets
  if (
    item.category === "brand" ||
    item.id === "media-brand-logo" ||
    item.id === "media-brand-owner" ||
    item.id === "media-brand-rollup"
  ) {
    usages.push({
      location: `Brand Identity Asset (${item.title || "Primary Brand Logo / Seal"})`,
      type: "brand",
      identifier: item.id,
    });
  }

  // 6. Learn More Pages (Published overrides, Drafts, + Bundled Editorial & Mac Studio pages)
  const seenLearnMoreIds = new Set<string>();
  const inspectLearnMoreContent = (content: LearnMoreContent, scopeLabel = "") => {
    const slots = extractAllLearnMoreImages(content);
    for (const slot of slots) {
      if (urlMatches(slot.url) || (slot.mobileUrl && urlMatches(slot.mobileUrl))) {
        const usageId = `lm-${scopeLabel || "pub"}-${content.story.slug}-${slot.id}`;
        if (seenLearnMoreIds.has(usageId)) continue;
        seenLearnMoreIds.add(usageId);
        usages.push({
          location: `Learn More${scopeLabel ? ` ${scopeLabel}` : ""} [${content.story.name}] — ${slot.sectionGroup}: ${slot.roleLabel}`,
          type: "learn-more",
          identifier: usageId,
        });
      }
    }
  };

  for (const story of Object.values(editorialStories)) {
    const cached = getPublishedLearnMoreSync(story.slug);
    const resolved: LearnMoreContent = cached
      ? mergeLearnMoreWithBundled(cached, story.slug)
      : { kind: "editorial", story, sections: [] };
    inspectLearnMoreContent(resolved);
  }
  const cachedMacStudio = getPublishedLearnMoreSync("mac-studio");
  inspectLearnMoreContent(
    cachedMacStudio
      ? mergeLearnMoreWithBundled(cachedMacStudio, "mac-studio")
      : { kind: "mac-studio", story: macStudioStory, sections: [] }
  );
  for (const lmPub of extraSlices?.learnMorePublished || []) {
    if (lmPub?.story?.slug) inspectLearnMoreContent(lmPub);
  }
  for (const lmDraft of extraSlices?.learnMoreDrafts || []) {
    if (lmDraft?.story?.slug) inspectLearnMoreContent(lmDraft, "(Draft)");
  }

  // 6b. Homepage Drafts & CMS Pages (page_content)
  const scanHomepageDraft = (draftLabel: string, draftObj?: HomepageContent | null) => {
    if (!draftObj) return;
    scanCategoryPageImages(draftLabel, {
      heroes: draftObj.heroes,
      tiles: draftObj.tiles,
      serviceFlyers: draftObj.serviceFlyers,
      customSections: draftObj.customSections,
      sections: draftObj.sections,
    });
  };
  scanHomepageDraft("Homepage Draft", extraSlices?.homepageDraft);
  scanHomepageDraft("Homepage Legacy Draft", extraSlices?.homepageLegacyDraft);

  if (extraSlices?.pages) {
    for (const [pageKey, pageData] of Object.entries(extraSlices.pages)) {
      if (!pageData) continue;
      scanCategoryPageImages(`CMS Page [${pageKey}]`, pageData);
    }
  }

  if (settings && typeof settings === "object") {
    scanCategoryPageImages("Site Settings", settings);
  }

  // 7. Product Buy Page Colour Galleries (Published CMS, Draft CMS, + Verified Studio Colour Sets)
  const seenProductUsageIds = new Set<string>();
  const inspectBuyGalleriesMap = (
    galleriesMap: Record<string, ProductBuyGallery> | null | undefined,
    scopeLabel: string
  ) => {
    if (!galleriesMap) return;
    for (const [prodSlug, gal] of Object.entries(galleriesMap)) {
      if (!gal) continue;
      const prodLabel = gal.productName || prodSlug;
      const laneTag = gal.conditionLane === "uk-used" ? " (UK Used)" : "";
      for (const it of gal.items || []) {
        if (urlMatches(it.src) || urlMatches(it.imagePresentation?.processedImageUrl)) {
          const uid = `pg-${scopeLabel}-${prodSlug}-universal`;
          if (!seenProductUsageIds.has(uid)) {
            seenProductUsageIds.add(uid);
            usages.push({
              location: `Product Buy Gallery${scopeLabel ? ` ${scopeLabel}` : ""} [${prodLabel}${laneTag}]${it.colorFinish ? ` — ${it.colorFinish}` : ""}`,
              type: "product-gallery",
              identifier: uid,
              productId: gal.productId,
              productSlug: gal.slug || prodSlug.split("::")[0],
              gallerySlug: prodSlug,
            });
          }
        }
      }
      for (const [fKey, list] of Object.entries(gal.finishItems || {})) {
        if (list.some((it) => urlMatches(it.src) || urlMatches(it.imagePresentation?.processedImageUrl))) {
          const finishLabel = normalizeDisplayColorName(fKey) || fKey;
          const uid = `pg-${scopeLabel}-${prodSlug}-finish-${fKey}`;
          if (!seenProductUsageIds.has(uid)) {
            seenProductUsageIds.add(uid);
            usages.push({
              location: `Product Buy Gallery${scopeLabel ? ` ${scopeLabel}` : ""} [${prodLabel}${laneTag}] — Finish: ${finishLabel}`,
              type: "product-gallery",
              identifier: uid,
              productId: gal.productId,
              productSlug: gal.slug || prodSlug.split("::")[0],
              gallerySlug: prodSlug,
            });
          }
        }
      }
      for (const [cvKey, list] of Object.entries(gal.colorVariantGalleries || {})) {
        if (list.some((it) => urlMatches(it.src) || urlMatches(it.imagePresentation?.processedImageUrl))) {
          const rawFinish = list[0]?.colorFinish || cvKey.split("::").pop()?.replace(/-/g, " ") || "Colour";
          const finishLabel = normalizeDisplayColorName(rawFinish) || rawFinish;
          const uid = `pg-${scopeLabel}-${prodSlug}-${cvKey}`;
          if (!seenProductUsageIds.has(uid)) {
            seenProductUsageIds.add(uid);
            usages.push({
              location: `Product Buy Gallery${scopeLabel ? ` ${scopeLabel}` : ""} [${prodLabel}${laneTag}] — Finish: ${finishLabel}`,
              type: "product-gallery",
              identifier: uid,
              productId: gal.productId,
              productSlug: gal.slug || prodSlug.split("::")[0],
              gallerySlug: prodSlug,
            });
          }
        }
      }
    }
  };

  inspectBuyGalleriesMap(extraSlices?.buyGalleriesPublished ?? getAllPublishedBuyGalleriesSync(), "");
  inspectBuyGalleriesMap(extraSlices?.buyGalleriesDrafts ?? getAllDraftBuyGalleriesSync(), "(Draft)");

  for (const asset of getAllVerifiedColorGalleryAssets()) {
    if (urlMatches(asset.src)) {
      const uid = `pg-verified-${asset.familyKey}-${asset.colorKey}`;
      if (!seenProductUsageIds.has(uid)) {
        seenProductUsageIds.add(uid);
        const formattedColor = normalizeDisplayColorName(asset.colorKey.replace(/-/g, " ")) || asset.colorKey;
        usages.push({
          location: `Product Colour Gallery [${asset.familyKey.replace(/-/g, " ")}] — ${formattedColor}`,
          type: "product-gallery",
          identifier: uid,
        });
      }
    }
  }

  // 8. Catalogue Products & Variant-Assigned Product Images
  for (const prod of extraSlices?.products || []) {
    if (!prod) continue;
    const prodName = prod.name || prod.slug || prod.id;
    const seenForProduct = new Set<string>();

    if (urlMatches(prod.thumbnail)) {
      const uid = `prod-${prod.id}-thumb`;
      if (!seenForProduct.has(uid)) {
        seenForProduct.add(uid);
        usages.push({
          location: `Product [${prodName}] — Primary Thumbnail`,
          type: "product",
          identifier: uid,
          productId: prod.id,
          productSlug: prod.slug,
        });
      }
    }

    for (const img of prod.images || []) {
      if (urlMatches(img?.src) || urlMatches(img?.imagePresentation?.processedImageUrl)) {
        const laneText = img.conditionLane === "uk-used" ? "UK Used" : "Brand New";
        const variantCount = Array.isArray(img.variantIds) ? img.variantIds.length : 0;
        const finishSuffix = img.colorFinish ? ` · ${img.colorFinish}` : "";
        const variantSuffix = variantCount > 0 ? ` (${variantCount} variant${variantCount === 1 ? "" : "s"})` : "";
        const uid = `prod-${prod.id}-img-${img.conditionLane || "brand-new"}-${img.colorFinish || "all"}`;
        if (!seenForProduct.has(uid)) {
          seenForProduct.add(uid);
          usages.push({
            location: `Product [${prodName}] — ${laneText} Gallery${finishSuffix}${variantSuffix}`,
            type: "product",
            identifier: uid,
            productId: prod.id,
            productSlug: prod.slug,
          });
        }
      }
    }

    for (const [colorName, colorSrc] of Object.entries(prod.colorImages || {})) {
      if (urlMatches(colorSrc)) {
        const uid = `prod-${prod.id}-color-${colorName}`;
        if (!seenForProduct.has(uid)) {
          seenForProduct.add(uid);
          usages.push({
            location: `Product [${prodName}] — Colour Image (${colorName})`,
            type: "product",
            identifier: uid,
            productId: prod.id,
            productSlug: prod.slug,
          });
        }
      }
    }
  }

  // 9. Promotions & Campaign Flyers
  for (const promo of extraSlices?.promotions || []) {
    if (!promo) continue;
    if (
      urlMatches(promo.banner_image) ||
      urlMatches(promo.bannerImage) ||
      urlMatches(promo.image) ||
      urlMatches(promo.image_url) ||
      urlMatches(promo.flyer_image) ||
      urlMatches(promo.flyerImage)
    ) {
      usages.push({
        location: `Promotion Campaign: "${promo.title || promo.name || promo.id || "Promotion"}"`,
        type: "promotion",
        identifier: `promo-${promo.id || promo.title || "item"}`,
      });
    }
  }

  return usages;
};

function buildLearnMoreDerivedMediaItems(
  existingItems: MediaItem[],
  deletedIds?: Set<string>,
  extraPublishedPages: LearnMoreContent[] = []
): MediaItem[] {
  const existingUrls = new Set(existingItems.map((m) => (m.url || "").trim().toLowerCase()));
  const derived: MediaItem[] = [];

  const registerFromContent = (content: LearnMoreContent) => {
    const slots = extractAllLearnMoreImages(content);
    for (const slot of slots) {
      const url = (slot.url || "").trim();
      if (!url || url.startsWith("local-media://") || url.startsWith("blob:")) continue;
      const lowerUrl = url.toLowerCase();
      if (existingUrls.has(lowerUrl)) continue;
      const id = `media-lm-${content.story.slug}-${slot.id}`;
      if (deletedIds && deletedIds.has(id)) continue;

      existingUrls.add(lowerUrl);
      const filename = url.split("/").pop()?.split("?")[0] || `${content.story.slug}.webp`;
      const category: MediaItem["category"] =
        slot.sectionGroup === "Hero"
          ? "hero"
          : slot.sectionGroup === "Custom Section"
          ? "storefront"
          : "product";
      derived.push({
        id,
        title: `${content.story.name} — ${slot.roleLabel}`,
        filename,
        url,
        mimeType: filename.endsWith(".png")
          ? "image/png"
          : filename.endsWith(".jpg") || filename.endsWith(".jpeg")
          ? "image/jpeg"
          : "image/webp",
        category,
        alt: slot.alt || `${content.story.name} ${slot.roleLabel}`,
        fit: "contain",
        position: "center",
        createdAt: "2026-11-30T00:00:00.000Z",
        updatedAt: "2026-11-30T00:00:00.000Z",
      });
    }
  };

  for (const pub of extraPublishedPages) {
    registerFromContent(mergeLearnMoreWithBundled(pub, pub.story?.slug));
  }
  for (const story of Object.values(editorialStories)) {
    const cached = getPublishedLearnMoreSync(story.slug);
    const resolved: LearnMoreContent = cached
      ? mergeLearnMoreWithBundled(cached, story.slug)
      : { kind: "editorial", story, sections: [] };
    registerFromContent(resolved);
  }
  registerFromContent({ kind: "mac-studio", story: macStudioStory, sections: [] });

  return derived;
}

function buildProductColorGalleryDerivedMediaItems(
  existingItems: MediaItem[],
  deletedIds?: Set<string>
): MediaItem[] {
  const existingUrls = new Set(existingItems.map((m) => (m.url || "").trim().toLowerCase()));
  const derived: MediaItem[] = [];

  const registerAsset = (id: string, title: string, url: string, alt: string) => {
    const clean = (url || "").trim();
    if (!clean || clean.startsWith("local-media://") || clean.startsWith("blob:")) return;
    const lowerUrl = clean.toLowerCase();
    if (existingUrls.has(lowerUrl)) return;
    if (deletedIds && deletedIds.has(id)) return;
    existingUrls.add(lowerUrl);

    const filename = clean.split("/").pop()?.split("?")[0] || "product-color.jpg";
    derived.push({
      id,
      title,
      filename,
      url: clean,
      mimeType: filename.endsWith(".png")
        ? "image/png"
        : filename.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg",
      category: "product",
      alt: alt || title,
      fit: "contain",
      position: "center",
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-03T00:00:00.000Z",
    });
  };

  // 1. Register all verified colour studio & Apple Watch band photos
  for (const asset of getAllVerifiedColorGalleryAssets()) {
    const safeId = `media-color-${asset.familyKey}-${asset.colorKey}-${(asset.src.split("/").pop() || "img").replace(/[^a-z0-9]/gi, "-")}`;
    registerAsset(safeId, asset.title, asset.src, asset.alt);
  }

  // 2. Register any published custom Buy Page Gallery photos
  const publishedBuyGalleries = getAllPublishedBuyGalleriesSync();
  for (const [slug, gal] of Object.entries(publishedBuyGalleries)) {
    for (const it of gal.items || []) {
      registerAsset(
        `media-buygal-${slug}-${it.id}`,
        `${gal.productName || slug} — ${it.title || it.colorFinish || "Gallery Photo"}`,
        it.src,
        it.alt || gal.productName || slug
      );
    }
    for (const [cvKey, list] of Object.entries(gal.colorVariantGalleries || {})) {
      for (const it of list) {
        registerAsset(
          `media-buygal-${slug}-${cvKey}-${it.id}`,
          `${gal.productName || slug} (${it.colorFinish || cvKey}) — ${it.title || "Finish Photo"}`,
          it.src,
          it.alt || `${gal.productName || slug} in ${it.colorFinish || ""}`
        );
      }
    }
  }

  return derived;
}

export const mergeMediaItems = (
  primary: MediaItem[],
  defaults: MediaItem[],
  deletedIds?: Set<string>
): MediaItem[] => {
  const map = new Map<string, MediaItem>();
  // 1. Seed defaults first (skipping deleted)
  for (const item of defaults) {
    if (!deletedIds || !deletedIds.has(item.id)) {
      map.set(item.id, item);
    }
  }
  // 2. Overlay primary (skipping deleted)
  for (const item of primary) {
    if (!deletedIds || !deletedIds.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
};

export const hasAuthenticatedSupabaseSession = async (
  client: typeof supabase = supabase
): Promise<boolean> => {
  if (!client) return false;
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return false;
    return Boolean(data?.session?.user && data?.session?.access_token);
  } catch {
    return false;
  }
};

export const syncMissingMediaToSupabase = async (missingItems: MediaItem[]): Promise<void> => {
  if (!supabase || missingItems.length === 0) return;
  if (!(await hasAuthenticatedSupabaseSession(supabase))) return;
  try {
    const deletedIds = getDeletedMediaIds();
    const toInsert = missingItems.filter((item) => !deletedIds.has(item.id));
    if (toInsert.length === 0) return;

    const rows = toInsert.map((item) => ({
      id: item.id,
      title: item.title,
      filename: item.filename,
      url: item.url,
      storage_path: item.storagePath || null,
      file_size: item.fileSize || null,
      mime_type: item.mimeType || "image/webp",
      category: item.category,
      alt: item.alt || "",
      fit: item.fit || "contain",
      position: item.position || "center",
      created_at: item.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    await supabase.from("media_library").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  } catch {
    // Non-blocking fallback if unauthenticated
  }
};

export const getInitialMediaLibrary = (): MediaItem[] => {
  const deletedIds = getDeletedMediaIds();
  const rawLocal = readLocal<MediaItem[]>(CMS_STORAGE_KEY_MEDIA, defaultMediaItems);
  const merged = mergeMediaItems(rawLocal, defaultMediaItems, deletedIds);
  const withLearnMore = [...merged, ...buildLearnMoreDerivedMediaItems(merged, deletedIds)];
  return [...withLearnMore, ...buildProductColorGalleryDerivedMediaItems(withLearnMore, deletedIds)];
};

export const fetchMediaLibrary = async (): Promise<MediaItem[]> => {
  const deletedIds = getDeletedMediaIds();
  const localSettings = readLocal<SiteSettings>(CMS_STORAGE_KEY_SETTINGS, defaultSiteSettings);
  if (localSettings?.deletedMediaIds) {
    localSettings.deletedMediaIds.forEach((id) => deletedIds.add(id));
  }

  const rawLocal = readLocal<MediaItem[]>(CMS_STORAGE_KEY_MEDIA, defaultMediaItems);
  const localBase = mergeMediaItems(rawLocal, defaultMediaItems, deletedIds);
  const localWithLm = [...localBase, ...buildLearnMoreDerivedMediaItems(localBase, deletedIds)];
  const local = [...localWithLm, ...buildProductColorGalleryDerivedMediaItems(localWithLm, deletedIds)];
  if (!supabase) return local;
  if (!(await hasAuthenticatedSupabaseSession(supabase))) return local;

  try {
    const [{ data, error }, pubLmRes, ukProductsRes] = await Promise.all([
      supabase
        .from("media_library")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("learn_more_published").select("id, content"),
      supabase
        .from("products")
        .select("id, slug, name, condition, images, tags, archived, updated_at"),
    ]);

    const publishedLearnMorePages: LearnMoreContent[] = [];
    if (!pubLmRes.error && Array.isArray(pubLmRes.data)) {
      for (const row of pubLmRes.data) {
        if (row?.content && typeof row.content === "object" && (row.content as LearnMoreContent).story?.slug) {
          publishedLearnMorePages.push(row.content as LearnMoreContent);
        }
      }
    }

    if (!error && data) {
      const mapped: MediaItem[] = data.map((row) => ({
        id: row.id,
        title: row.title || row.filename,
        filename: row.filename,
        url: row.url,
        storagePath: row.storage_path,
        fileSize: row.file_size,
        mimeType: row.mime_type || "image/jpeg",
        category: row.category || "other",
        alt: row.alt || "",
        fit: row.fit || "cover",
        position: row.position || "center",
        createdAt: row.created_at || new Date().toISOString(),
        updatedAt: row.updated_at || new Date().toISOString(),
      }));

      // Filter out deleted IDs from database records as well
      const activeMapped = mapped.filter((m) => !deletedIds.has(m.id));
      const completeBase = mergeMediaItems(activeMapped, defaultMediaItems, deletedIds);
      const learnMoreDerived = buildLearnMoreDerivedMediaItems(
        completeBase,
        deletedIds,
        publishedLearnMorePages
      );
      const withLearnMore = [...completeBase, ...learnMoreDerived];
      const productColorDerived = buildProductColorGalleryDerivedMediaItems(
        withLearnMore,
        deletedIds
      );
      const baseAndDerived = [...withLearnMore, ...productColorDerived];

      // Surface existing UK Used product photos directly in the UK Used Media Library
      // (strictly tagged conditionLane: "uk-used" so they never leak into Brand New pickers).
      const existingUrlSet = new Set(
        baseAndDerived.map((m) => (m.url || "").trim().toLowerCase().split("?")[0])
      );
      const ukUsedProductDerived: MediaItem[] = [];
      if (!ukProductsRes.error && Array.isArray(ukProductsRes.data)) {
        for (const prodRow of ukProductsRes.data) {
          const imgs = Array.isArray(prodRow.images)
            ? (prodRow.images as Array<{ id?: string; src?: string; alt?: string; conditionLane?: string }>)
            : [];
          const condLower = String(prodRow.condition || "").trim().toLowerCase();
          const tagsArr = Array.isArray(prodRow.tags) ? (prodRow.tags as string[]) : [];
          const prodIsUkUsed =
            condLower === "uk used" ||
            condLower === "excellent" ||
            condLower === "very good" ||
            tagsArr.includes("inventory:uk-used");

          imgs.forEach((img, idx) => {
            const rawSrc = (img?.src || "").trim();
            if (!rawSrc || rawSrc.startsWith("local-media://") || rawSrc.startsWith("blob:")) return;
            const imgIsUkUsed = img?.conditionLane === "uk-used" || prodIsUkUsed;
            if (!imgIsUkUsed) return;
            const normUrl = rawSrc.toLowerCase().split("?")[0];
            if (existingUrlSet.has(normUrl)) return;
            const derivedId = `media-ukprod-${prodRow.id}-${idx}`;
            if (deletedIds.has(derivedId)) return;
            existingUrlSet.add(normUrl);
            const filename = rawSrc.split("/").pop()?.split("?")[0] || `${prodRow.slug || prodRow.id}.jpg`;
            const managedPath = extractManagedProductImagesStoragePath(undefined, rawSrc) || undefined;
            ukUsedProductDerived.push({
              id: derivedId,
              title: `${prodRow.name || prodRow.slug || prodRow.id} (UK Used)`,
              filename,
              url: rawSrc,
              storagePath: managedPath,
              mimeType: filename.endsWith(".png")
                ? "image/png"
                : filename.endsWith(".webp")
                  ? "image/webp"
                  : filename.endsWith(".avif")
                    ? "image/avif"
                    : "image/jpeg",
              category: "product",
              conditionLane: "uk-used",
              alt: img?.alt || `${prodRow.name || prodRow.slug} UK Used`,
              fit: "contain",
              position: "center",
              createdAt: prodRow.updated_at || new Date().toISOString(),
              updatedAt: prodRow.updated_at || new Date().toISOString(),
            });
          });
        }
      }

      const completeList = [...ukUsedProductDerived, ...baseAndDerived];
      writeLocal(CMS_STORAGE_KEY_MEDIA, completeBase);

      // Check if any default items are missing from Supabase (excluding deleted items)
      const dbIds = new Set(mapped.map((m) => m.id));
      const missingFromDb = defaultMediaItems.filter(
        (d) => !dbIds.has(d.id) && !deletedIds.has(d.id)
      );

      if (missingFromDb.length > 0) {
        syncMissingMediaToSupabase(missingFromDb).catch(() => {});
      }

      return completeList;
    }
  } catch {
    // Non-blocking fallback
  }

  writeLocal(CMS_STORAGE_KEY_MEDIA, localBase);
  return local;
};

export const saveMediaItem = async (item: MediaItem): Promise<MediaItem> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const { error } = await client.from("media_library").upsert({
    id: item.id,
    title: item.title,
    filename: item.filename,
    url: item.url,
    storage_path: item.storagePath,
    file_size: item.fileSize,
    mime_type: item.mimeType,
    category: item.category,
    alt: item.alt,
    fit: item.fit,
    position: item.position,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(
      `Failed to save media asset to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  const current = await fetchMediaLibrary();
  const existingIndex = current.findIndex((m) => m.id === item.id);
  const updatedList =
    existingIndex >= 0
      ? current.map((m) => (m.id === item.id ? item : m))
      : [item, ...current];

  writeLocal(CMS_STORAGE_KEY_MEDIA, updatedList);
  notifyListeners();
  return item;
};

/**
 * Registers an already-uploaded Storage image (such as a UK Used product photo uploaded
 * from Product Manager, Buy Gallery, or Shop Experience Editor) into `media_library` so
 * it immediately appears in the lane-isolated Admin Media Library.
 */
export const registerUploadedMediaRecord = async (item: MediaItem): Promise<MediaItem> => {
  if (isLocalAdminActive()) {
    const current = getInitialMediaLibrary();
    const filtered = current.filter((m) => m.id !== item.id && m.url !== item.url);
    writeLocal(CMS_STORAGE_KEY_MEDIA, [item, ...filtered]);
    notifyListeners();
    return item;
  }
  return saveMediaItem(item);
};

export const removeMediaItemFromLibrary = async (id: string): Promise<void> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const current = await fetchMediaLibrary();
  const target = current.find((m) => m.id === id);

  if (!target) {
    throw new Error(`Media asset with ID "${id}" was not found.`);
  }

  // Remove metadata row from Supabase media_library table (verified)
  const { data: existingRow } = await client
    .from("media_library")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (existingRow) {
    const { data: deletedRows, error: deleteErr } = await client
      .from("media_library")
      .delete()
      .eq("id", id)
      .select();

    if (deleteErr) {
      throw new Error(`Failed to remove media asset from Supabase: ${deleteErr.message}`);
    }

    if (!deletedRows || deletedRows.length === 0) {
      throw new Error(
        "Supabase security policy prevented removing this media asset. Ensure you are signed in with an active AAL2 administrator session."
      );
    }
  }

  // Record deleted ID to prevent resurrection from defaultMediaItems or database sync
  await recordDeletedMediaId(id);

  // Update local cache and notify listeners without touching storage files or public references
  const updatedList = current.filter((m) => m.id !== id);
  writeLocal(CMS_STORAGE_KEY_MEDIA, updatedList);
  notifyListeners();
};

/**
 * Queries live Supabase tables and published/draft CMS slices to verify every reference
 * to a media asset before permanent deletion (products, variants, buy galleries,
 * homepage, drafts, storefront slices, Learn More pages, CMS pages, and promotions).
 */
export const fetchLiveMediaAssetUsages = async (
  item: MediaItem,
  fallbackProducts?: Product[] | null
): Promise<MediaAssetUsage[]> => {
  const [homepage, homepageDraft, homepageLegacyDraft, storefrontSlices, settings, pages] =
    await Promise.all([
      fetchHomepageContent().catch(() => getInitialHomepageContent()),
      fetchHomepageDraft().catch(() => getInitialHomepageDraft()),
      fetchHomepageLegacyDraft().catch(() => getInitialHomepageLegacyDraft()),
      fetchAllPublicStorefrontSlices().catch(() => getInitialPublicStorefrontSlices()),
      fetchSiteSettings().catch(() => getInitialSiteSettings()),
      fetchPageContent().catch(() => getInitialPageContent()),
    ]);

  let liveProducts: Array<Pick<Product, "id" | "slug" | "name" | "images" | "colorImages" | "thumbnail">> = fallbackProducts ? [...fallbackProducts] : [];
  let buyGalleriesPublished: Record<string, ProductBuyGallery> | null = null;
  let buyGalleriesDrafts: Record<string, ProductBuyGallery> | null = null;
  let learnMorePublished: LearnMoreContent[] = [];
  let learnMoreDrafts: LearnMoreContent[] = [];
  let promotions: PromotionUsageRecord[] = [];

  if (supabase && !isLocalAdminActive()) {
    const [
      productsRes,
      buyGalRes,
      lmPubRes,
      lmDraftRes,
      promosRes,
    ] = await Promise.all([
      supabase.from("products").select("id, slug, name, images, tags, primary_image"),
      supabase
        .from("storefront_content")
        .select("key, config")
        .in("key", ["buy_galleries", "buy_galleries_drafts"]),
      supabase.from("learn_more_published").select("id, content"),
      supabase.from("learn_more_drafts").select("id, content"),
      supabase.from("promotions").select("*"),
    ]);

    if (!productsRes.error && Array.isArray(productsRes.data)) {
      liveProducts = productsRes.data.map((row) => {
        const parsedColorImages: Record<string, string> = {};
        if (Array.isArray(row.tags)) {
          for (const tag of row.tags as string[]) {
            if (typeof tag === "string" && tag.startsWith("finish-img:")) {
              const eqIdx = tag.indexOf("=");
              if (eqIdx > 11) {
                const cName = tag.slice(11, eqIdx);
                try {
                  parsedColorImages[cName] = decodeURIComponent(tag.slice(eqIdx + 1));
                } catch {
                  parsedColorImages[cName] = tag.slice(eqIdx + 1);
                }
              }
            }
          }
        }
        const imgs = Array.isArray(row.images) ? (row.images as Product["images"]) : [];
        const primaryIdx = typeof row.primary_image === "number" ? row.primary_image : 0;
        return {
          id: String(row.id),
          slug: String(row.slug || row.id),
          name: String(row.name || row.slug || row.id),
          images: imgs,
          thumbnail: imgs[primaryIdx]?.src || imgs[0]?.src,
          colorImages: parsedColorImages,
        };
      });
    }

    if (!buyGalRes.error && Array.isArray(buyGalRes.data)) {
      for (const row of buyGalRes.data) {
        if (row.key === "buy_galleries" && row.config && typeof row.config === "object") {
          buyGalleriesPublished = row.config as Record<string, ProductBuyGallery>;
        } else if (
          row.key === "buy_galleries_drafts" &&
          row.config &&
          typeof row.config === "object"
        ) {
          buyGalleriesDrafts = row.config as Record<string, ProductBuyGallery>;
        }
      }
    }

    if (!lmPubRes.error && Array.isArray(lmPubRes.data)) {
      learnMorePublished = lmPubRes.data
        .map((row) => row?.content as LearnMoreContent)
        .filter((content) => Boolean(content?.story?.slug));
    }
    if (!lmDraftRes.error && Array.isArray(lmDraftRes.data)) {
      learnMoreDrafts = lmDraftRes.data
        .map((row) => row?.content as LearnMoreContent)
        .filter((content) => Boolean(content?.story?.slug));
    }
    if (!promosRes.error && Array.isArray(promosRes.data)) {
      promotions = promosRes.data as PromotionUsageRecord[];
    }
  }

  return getMediaAssetUsages(item, homepage, storefrontSlices.departments, settings, {
    homepageDraft,
    homepageLegacyDraft,
    pages,
    mainStore: storefrontSlices.mainStore,
    macPage: storefrontSlices.macPage,
    ipadPage: storefrontSlices.ipadPage,
    iphonePage: storefrontSlices.iphonePage,
    watchPage: storefrontSlices.watchPage,
    airpodsPage: storefrontSlices.airpodsPage,
    accessoriesPage: storefrontSlices.accessoriesPage,
    shopExperience: storefrontSlices.shopExperience,
    products: liveProducts,
    buyGalleriesPublished,
    buyGalleriesDrafts,
    learnMorePublished,
    learnMoreDrafts,
    promotions,
  });
};

/**
 * Unlinks a media asset from referencing products, Buy Page galleries, UK Used overrides,
 * and (when requested) storefront/homepage/page/Learn More CMS records, then invalidates
 * caches and broadcasts live storefront refreshes.
 *
 * Strictly preserves product `stock_quantity`, `price`, `available`, and unrelated galleries.
 */
export const unlinkMediaAssetReferences = async (
  target: MediaItem,
  options?: { onlyProductIds?: string[]; includeCms?: boolean }
): Promise<{
  unlinkedProducts: number;
  unlinkedGalleries: number;
  unlinkedCmsRecords: number;
}> => {
  await assertAdminAal2();
  const urlMatches = createMediaUrlMatcher(target);
  const onlyProductIdSet = options?.onlyProductIds?.length
    ? new Set(options.onlyProductIds.map((id) => id.trim()))
    : null;
  const includeCms = options?.includeCms !== false && !onlyProductIdSet;
  const now = new Date().toISOString();

  let unlinkedProducts = 0;
  let unlinkedGalleries = 0;
  let unlinkedCmsRecords = 0;
  const affectedSlugs: string[] = [];

  if (supabase && !isLocalAdminActive()) {
    const client = getSupabaseOrThrow();

    // 1. Unlink from `public.products` (NEVER touches stock_quantity, price, or available!)
    const { data: prodRows, error: prodFetchErr } = await client
      .from("products")
      .select("id, slug, images, primary_image, tags");

    if (prodFetchErr) {
      throw new Error(`Could not inspect products while unlinking image: ${prodFetchErr.message}`);
    }

    for (const row of prodRows || []) {
      const prodId = String(row.id);
      const prodSlug = String(row.slug || row.id);
      if (onlyProductIdSet && !onlyProductIdSet.has(prodId) && !onlyProductIdSet.has(prodSlug)) {
        continue;
      }

      const rawImages = Array.isArray(row.images)
        ? (row.images as Array<{ src?: string; imagePresentation?: { processedImageUrl?: string } }>)
        : [];
      const nextImages = rawImages.filter(
        (img) => !urlMatches(img?.src) && !urlMatches(img?.imagePresentation?.processedImageUrl)
      );

      const rawTags = Array.isArray(row.tags) ? (row.tags as string[]) : [];
      const nextTags = rawTags.filter((tag) => {
        if (typeof tag !== "string" || !tag.startsWith("finish-img:")) return true;
        const eqIdx = tag.indexOf("=");
        if (eqIdx <= 11) return true;
        let urlPart = tag.slice(eqIdx + 1);
        try {
          urlPart = decodeURIComponent(urlPart);
        } catch {
          // Keep raw value
        }
        return !urlMatches(urlPart);
      });

      const imagesChanged = nextImages.length !== rawImages.length;
      const tagsChanged = nextTags.length !== rawTags.length;
      if (!imagesChanged && !tagsChanged) continue;

      const prevPrimary = typeof row.primary_image === "number" ? row.primary_image : 0;
      const nextPrimary = nextImages.length > 0 ? Math.min(Math.max(0, prevPrimary), nextImages.length - 1) : 0;

      const { error: prodUpdateErr } = await client
        .from("products")
        .update({
          images: nextImages,
          primary_image: nextPrimary,
          tags: nextTags,
          updated_at: now,
        })
        .eq("id", prodId);

      if (prodUpdateErr) {
        throw new Error(`Could not remove deleted image from product "${prodSlug}": ${prodUpdateErr.message}`);
      }
      unlinkedProducts += 1;
      affectedSlugs.push(prodSlug);
    }

    // 2. Unlink from Buy Galleries (published + drafts)
    const galRes = await removeImageUrlFromBuyGalleries(
      urlMatches,
      onlyProductIdSet
        ? { onlySlugs: Array.from(new Set([...affectedSlugs, ...Array.from(onlyProductIdSet)])) }
        : undefined
    );
    unlinkedGalleries = galRes.updatedGalleries;

    // 3. Unlink from `shop_experience.ukUsedOverrides` (and when includeCms is true, all other storefront_content slices)
    const { data: sfRows, error: sfErr } = await client
      .from("storefront_content")
      .select("key, config");

    if (!sfErr && Array.isArray(sfRows)) {
      for (const sfRow of sfRows) {
        const key = String(sfRow.key);
        if (key === "buy_galleries" || key === "buy_galleries_drafts") continue;
        if (key === "shop_experience") {
          const cfg = sfRow.config as ShopExperienceConfig | null;
          if (cfg?.ukUsedOverrides && typeof cfg.ukUsedOverrides === "object") {
            let overridesChanged = false;
            const nextOverrides = { ...cfg.ukUsedOverrides };
            for (const [ovKey, entry] of Object.entries(cfg.ukUsedOverrides)) {
              if (
                onlyProductIdSet &&
                !onlyProductIdSet.has(ovKey) &&
                !affectedSlugs.includes(ovKey)
              ) {
                continue;
              }
              const origImgs = Array.isArray(entry?.customImages) ? entry.customImages : [];
              const nextImgs = origImgs.filter((img) => {
                const processed = (
                  img as { imagePresentation?: { processedImageUrl?: string } } | null | undefined
                )?.imagePresentation?.processedImageUrl;
                return !urlMatches(img?.src) && !urlMatches(processed);
              });
              if (nextImgs.length !== origImgs.length) {
                overridesChanged = true;
                nextOverrides[ovKey] = {
                  ...entry,
                  customImages: nextImgs,
                  updatedAt: now,
                };
              }
            }
            if (overridesChanged) {
              const nextCfg = { ...cfg, ukUsedOverrides: nextOverrides };
              const { error: upErr } = await client.from("storefront_content").upsert({
                key: "shop_experience",
                config: nextCfg,
                updated_at: now,
              });
              if (upErr) throw new Error(`Failed to sync shop_experience override: ${upErr.message}`);
              writeLocal("buyandsell_cms_shop_experience_v1", nextCfg);
              unlinkedCmsRecords += 1;
            }
          }
          continue;
        }

        if (!includeCms) continue;
        const stripped = stripMatchingMediaFromCmsTree(sfRow.config, urlMatches);
        if (stripped.changed) {
          const { error: upErr } = await client.from("storefront_content").upsert({
            key,
            config: stripped.value,
            updated_at: now,
          });
          if (upErr) throw new Error(`Failed to clear deleted image from storefront slice "${key}": ${upErr.message}`);
          unlinkedCmsRecords += 1;
        }
      }
    }

    // 4. Unlink from homepage_content, page_content, learn_more_published, learn_more_drafts when deleting globally
    if (includeCms) {
      const [hpRes, pageRes, lmPubRes, lmDraftRes] = await Promise.all([
        client.from("homepage_content").select("id, content"),
        client.from("page_content").select("page_key, content"),
        client.from("learn_more_published").select("id, content"),
        client.from("learn_more_drafts").select("id, content"),
      ]);

      if (!hpRes.error && Array.isArray(hpRes.data)) {
        for (const row of hpRes.data) {
          const stripped = stripMatchingMediaFromCmsTree(row.content, urlMatches);
          if (stripped.changed) {
            const { error: upErr } = await client
              .from("homepage_content")
              .update({ content: stripped.value, updated_at: now })
              .eq("id", row.id);
            if (upErr) throw new Error(`Failed to clear deleted image from homepage (${row.id}): ${upErr.message}`);
            unlinkedCmsRecords += 1;
          }
        }
      }

      if (!pageRes.error && Array.isArray(pageRes.data)) {
        for (const row of pageRes.data) {
          const stripped = stripMatchingMediaFromCmsTree(row.content, urlMatches);
          if (stripped.changed) {
            const { error: upErr } = await client
              .from("page_content")
              .update({ content: stripped.value, updated_at: now })
              .eq("page_key", row.page_key);
            if (upErr) throw new Error(`Failed to clear deleted image from page "${row.page_key}": ${upErr.message}`);
            unlinkedCmsRecords += 1;
          }
        }
      }

      if (!lmPubRes.error && Array.isArray(lmPubRes.data)) {
        for (const row of lmPubRes.data) {
          const stripped = stripMatchingMediaFromCmsTree(row.content, urlMatches);
          if (stripped.changed) {
            const { error: upErr } = await client
              .from("learn_more_published")
              .update({ content: stripped.value, updated_at: now })
              .eq("id", row.id);
            if (upErr) throw new Error(`Failed to clear deleted image from Learn More "${row.id}": ${upErr.message}`);
            unlinkedCmsRecords += 1;
          }
        }
      }

      if (!lmDraftRes.error && Array.isArray(lmDraftRes.data)) {
        for (const row of lmDraftRes.data) {
          const stripped = stripMatchingMediaFromCmsTree(row.content, urlMatches);
          if (stripped.changed) {
            const { error: upErr } = await client
              .from("learn_more_drafts")
              .update({ content: stripped.value, updated_at: now })
              .eq("id", row.id);
            if (upErr) throw new Error(`Failed to clear deleted image from Learn More draft "${row.id}": ${upErr.message}`);
            unlinkedCmsRecords += 1;
          }
        }
      }
    }
  } else if (typeof localStorage !== "undefined") {
    // Local/preview cache cleanup
    try {
      const rawProducts = localStorage.getItem("buyandsell-gh-products-v1");
      if (rawProducts) {
        const parsed = JSON.parse(rawProducts) as Product[];
        if (Array.isArray(parsed)) {
          const next = parsed.map((prod) => {
            if (onlyProductIdSet && !onlyProductIdSet.has(prod.id) && !onlyProductIdSet.has(prod.slug)) {
              return prod;
            }
            const nextImgs = (prod.images || []).filter(
              (img) => !urlMatches(img?.src) && !urlMatches(img?.imagePresentation?.processedImageUrl)
            );
            if (nextImgs.length !== (prod.images || []).length) {
              unlinkedProducts += 1;
              return { ...prod, images: nextImgs, primaryImageIndex: 0 };
            }
            return prod;
          });
          localStorage.setItem("buyandsell-gh-products-v1", JSON.stringify(next));
        }
      }
    } catch {
      // Ignore storage error
    }
    const galRes = await removeImageUrlFromBuyGalleries(
      urlMatches,
      onlyProductIdSet ? { onlySlugs: Array.from(onlyProductIdSet) } : undefined
    );
    unlinkedGalleries = galRes.updatedGalleries;
  }

  // Invalidate local caches and broadcast updates across all storefront tabs
  invalidateBuyGalleriesCache();
  if (unlinkedProducts > 0 || unlinkedGalleries > 0) {
    broadcastPublishedUpdate("product");
  }
  if (unlinkedGalleries > 0 || unlinkedCmsRecords > 0) {
    broadcastPublishedUpdate("storefront");
    broadcastPublishedUpdate("homepage");
    broadcastPublishedUpdate("learn-more");
  }
  broadcastPublishedUpdate("media", target.id);

  return { unlinkedProducts, unlinkedGalleries, unlinkedCmsRecords };
};

export const deleteMediaItemPermanently = async (
  id: string,
  options?: DeleteMediaAssetOptions
): Promise<DeleteMediaAssetResult> => {
  await assertAdminAal2();
  const current = await fetchMediaLibrary();
  const target = current.find((m) => m.id === id);

  if (!target) {
    throw new Error(`Media asset with ID "${id}" was not found.`);
  }

  let unlinkedProducts = 0;
  let unlinkedGalleries = 0;
  let unlinkedCmsRecords = 0;

  if (options?.unlinkReferences) {
    const unlinkRes = await unlinkMediaAssetReferences(target, {
      onlyProductIds: options.onlyProductIds,
      includeCms: options.includeCms,
    });
    unlinkedProducts = unlinkRes.unlinkedProducts;
    unlinkedGalleries = unlinkRes.unlinkedGalleries;
    unlinkedCmsRecords = unlinkRes.unlinkedCmsRecords;

    // Re-check live usages after unlinking: if another unrelated product/CMS still uses it,
    // protect those unrelated galleries and preserve Storage + Media Library record!
    const remaining = await fetchLiveMediaAssetUsages(target);
    if (remaining.length > 0) {
      notifyListeners();
      return {
        unlinkedProducts,
        unlinkedGalleries,
        unlinkedCmsRecords,
        deletedStorage: false,
        deletedFromLibrary: false,
        remainingUsages: remaining.length,
      };
    }
  } else {
    // Safety Check: Live In-Use Protection across ALL products, galleries, drafts, pages, promotions & CMS slices
    const usages = await fetchLiveMediaAssetUsages(target);
    if (usages.length > 0) {
      const locationsSummary = usages.map((u) => u.location).join("; ");
      throw new Error(
        `Cannot permanently delete "${target.title}": this asset is still referenced in ${usages.length} location${usages.length === 1 ? "" : "s"} (${locationsSummary}). Remove or replace those references first.`
      );
    }
  }

  if (isLocalAdminActive()) {
    const updatedList = current.filter((m) => m.id !== id);
    writeLocal(CMS_STORAGE_KEY_MEDIA, updatedList);
    notifyListeners();
    broadcastPublishedUpdate("media", id);
    return {
      unlinkedProducts,
      unlinkedGalleries,
      unlinkedCmsRecords,
      deletedStorage: true,
      deletedFromLibrary: true,
      remainingUsages: 0,
    };
  }

  const client = getSupabaseOrThrow();
  let deletedStorage = false;

  // Safe Storage Deletion: Remove managed uploads in product-images bucket (media/, uk-used/, <slug>/)
  // only when no other media_library record shares the same Storage path.
  const managedStoragePath = extractManagedProductImagesStoragePath(target.storagePath, target.url);
  if (managedStoragePath) {
    const normalizedTargetPath = managedStoragePath.toLowerCase();
    const isShared = current.some((m) => {
      if (m.id === id) return false;
      const otherPath = extractManagedProductImagesStoragePath(m.storagePath, m.url);
      return Boolean(otherPath && otherPath.toLowerCase() === normalizedTargetPath);
    });
    if (!isShared) {
      const { error: removeErr } = await client.storage
        .from(productImagesBucket)
        .remove([managedStoragePath]);
      if (removeErr) {
        const lowerMsg = (removeErr.message || "").toLowerCase();
        const isAlreadyMissing =
          lowerMsg.includes("not found") || lowerMsg.includes("no such");
        if (!isAlreadyMissing) {
          throw new Error(
            `Could not delete Storage file "${managedStoragePath}" (${removeErr.message}). The Media Library record was preserved so no orphaned file is left behind.`
          );
        }
      } else {
        deletedStorage = true;
      }
    }
  }

  // Delete from Supabase media_library table with read-back verification
  const { data: existingRow } = await client
    .from("media_library")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (existingRow) {
    const { data: deletedRows, error: deleteErr } = await client
      .from("media_library")
      .delete()
      .eq("id", id)
      .select();

    if (deleteErr) {
      throw new Error(`Failed to delete media asset from Supabase: ${deleteErr.message}`);
    }

    if (!deletedRows || deletedRows.length === 0) {
      throw new Error(
        "Supabase security policy prevented deleting this media asset. Ensure you are signed in with an active AAL2 administrator session."
      );
    }
  }

  // Record deleted ID to prevent resurrection from defaultMediaItems / derived catalogs
  await recordDeletedMediaId(id);

  const updatedList = current.filter((m) => m.id !== id);
  writeLocal(CMS_STORAGE_KEY_MEDIA, updatedList);
  notifyListeners();
  broadcastPublishedUpdate("media", id);

  return {
    unlinkedProducts,
    unlinkedGalleries,
    unlinkedCmsRecords,
    deletedStorage,
    deletedFromLibrary: true,
    remainingUsages: 0,
  };
};

export const deleteMediaItemById = deleteMediaItemPermanently;

const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/**
 * Verifies an uploaded image file by binary header signature and returns its canonical MIME type
 * so PNG / WebP / AVIF alpha transparency is always preserved untouched even when an OS or
 * browser reports an empty or non-standard `file.type` (e.g. `image/x-png`).
 */
export const detectVerifiedImageMime = async (
  file: File
): Promise<"image/jpeg" | "image/png" | "image/webp" | "image/avif" | null> => {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const isPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v);
  if (isPng) return "image/png";

  const isWebp =
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (isWebp) return "image/webp";

  const isAvif =
    String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" &&
    ["avif", "avis"].includes(String.fromCharCode(...bytes.slice(8, 12)));
  if (isAvif) return "image/avif";

  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (isJpeg) return "image/jpeg";

  return null;
};

export const uploadMediaAsset = async (
  file: File,
  category: MediaItem["category"] = "other",
  customTitle?: string,
  conditionLane?: "brand-new" | "uk-used"
): Promise<MediaItem> => {
  await assertAdminAal2();
  const { mime: verifiedMime, extension: ext } = await validateImageUploadFile(file, {
    label: `"${file.name}"`,
  });

  if (isLocalAdminActive()) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read uploaded image."));
      reader.readAsDataURL(file);
    });
    const localStoragePath =
      conditionLane === "uk-used"
        ? `uk-used/media/${Date.now()}-${file.name}`
        : `media/${category}/${Date.now()}-${file.name}`;
    const localMediaItem: MediaItem = {
      id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: customTitle || file.name.replace(/\.[^.]+$/, ""),
      filename: file.name,
      url: dataUrl,
      storagePath: localStoragePath,
      fileSize: file.size,
      mimeType: verifiedMime,
      category: conditionLane === "uk-used" ? "product" : category,
      alt: customTitle || `${file.name} asset`,
      fit: "cover",
      position: "center",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const current = getInitialMediaLibrary();
    writeLocal(CMS_STORAGE_KEY_MEDIA, [localMediaItem, ...current]);
    notifyListeners();
    return localMediaItem;
  }

  const client = getSupabaseOrThrow();
  const cleanBase = file.name
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "asset";
  const safeFilename = `${cleanBase}.${ext}`;
  const storagePath =
    conditionLane === "uk-used"
      ? `uk-used/media/${Date.now()}-${safeFilename}`
      : `media/${category}/${Date.now()}-${safeFilename}`;

  const { error: uploadErr } = await client.storage
    .from(productImagesBucket)
    .upload(storagePath, file, {
      cacheControl: "31536000",
      upsert: false,
      contentType: verifiedMime,
    });

  if (uploadErr) {
    throw formatStorageUploadError(
      uploadErr,
      conditionLane === "uk-used" ? "UK Used photo" : "media image"
    );
  }

  const { data: urlData } = client.storage
    .from(productImagesBucket)
    .getPublicUrl(storagePath);

  const newMediaItem: MediaItem = {
    id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: customTitle || file.name.replace(/\.[^.]+$/, ""),
    filename: file.name,
    url: urlData.publicUrl,
    storagePath,
    fileSize: file.size,
    mimeType: verifiedMime,
    category: conditionLane === "uk-used" ? "product" : category,
    alt: customTitle || `${file.name} asset`,
    fit: "cover",
    position: "center",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await saveMediaItem(newMediaItem);
  return newMediaItem;
};

export const updateMediaAsset = async (
  id: string,
  updates: {
    title?: string;
    alt?: string;
    category?: MediaItem["category"];
    fit?: "cover" | "contain";
    position?: "center" | "top" | "bottom";
  },
  replacementFile?: File
): Promise<MediaItem> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const currentList = await fetchMediaLibrary();
  const existing = currentList.find((m) => m.id === id);
  if (!existing) {
    throw new Error(`Media asset with ID "${id}" was not found.`);
  }

  const isExistingUkUsed = getMediaItemConditionLane(existing) === "uk-used";
  let finalUrl = existing.url;
  let finalStoragePath = existing.storagePath;
  let finalFileSize = existing.fileSize;
  let finalMimeType = existing.mimeType;
  let finalFilename = existing.filename;

  if (replacementFile) {
    const { mime: verifiedMime, extension: ext } = await validateImageUploadFile(replacementFile, {
      label: `Replacement image "${replacementFile.name}"`,
    });

    const cat = isExistingUkUsed ? "product" : (updates.category || existing.category || "other");
    const cleanBase = replacementFile.name
      .toLowerCase()
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "asset";
    const safeFilename = `${cleanBase}.${ext}`;
    const storagePath = isExistingUkUsed
      ? `uk-used/media/${Date.now()}-${safeFilename}`
      : `media/${cat}/${Date.now()}-${safeFilename}`;

    const { error: uploadErr } = await client.storage
      .from(productImagesBucket)
      .upload(storagePath, replacementFile, {
        cacheControl: "31536000",
        upsert: false,
        contentType: verifiedMime,
      });

    if (uploadErr) {
      throw formatStorageUploadError(
        uploadErr,
        isExistingUkUsed ? "UK Used replacement photo" : "replacement image"
      );
    }

    const { data: urlData } = client.storage
      .from(productImagesBucket)
      .getPublicUrl(storagePath);

    finalUrl = urlData.publicUrl;
    finalStoragePath = storagePath;
    finalFileSize = replacementFile.size;
    finalMimeType = verifiedMime;
    finalFilename = replacementFile.name;
  }

  const updatedItem: MediaItem = {
    ...existing,
    title: updates.title !== undefined ? updates.title.trim() : existing.title,
    alt: updates.alt !== undefined ? updates.alt.trim() : existing.alt,
    category: isExistingUkUsed ? "product" : (updates.category || existing.category),
    fit: updates.fit || existing.fit || "cover",
    position: updates.position || existing.position || "center",
    url: finalUrl,
    filename: finalFilename,
    storagePath: finalStoragePath,
    fileSize: finalFileSize,
    mimeType: finalMimeType,
    updatedAt: new Date().toISOString(),
  };

  const { error: dbErr } = await client.from("media_library").upsert({
    id: updatedItem.id,
    title: updatedItem.title,
    filename: updatedItem.filename,
    url: updatedItem.url,
    storage_path: updatedItem.storagePath,
    file_size: updatedItem.fileSize,
    mime_type: updatedItem.mimeType,
    category: updatedItem.category,
    alt: updatedItem.alt,
    fit: updatedItem.fit,
    position: updatedItem.position,
    updated_at: updatedItem.updatedAt,
  });

  if (dbErr) {
    throw new Error(`Failed to save asset updates to Supabase (${dbErr.message}).`);
  }

  const updatedList = currentList.map((m) => (m.id === id ? updatedItem : m));
  writeLocal(CMS_STORAGE_KEY_MEDIA, updatedList);
  notifyListeners();

  if (finalUrl !== existing.url) {
    await cascadeMediaUrlUpdate(existing, updatedItem, updates);

    // Only remove the old managed storage object AFTER cascade succeeds and ONLY if no other asset shares it
    const oldManagedPath = extractManagedProductImagesStoragePath(existing.storagePath, existing.url);
    if (oldManagedPath) {
      const normalizedOldPath = oldManagedPath.toLowerCase();
      const isShared = currentList.some((m) => {
        if (m.id === id) return false;
        const otherPath = extractManagedProductImagesStoragePath(m.storagePath, m.url);
        return Boolean(otherPath && otherPath.toLowerCase() === normalizedOldPath);
      });
      if (!isShared) {
        await client.storage.from(productImagesBucket).remove([oldManagedPath]).catch(() => {});
      }
    }
  }

  return updatedItem;
};

// 4. FAQS
export const getInitialFaqs = (): FaqItem[] =>
  readLocal<FaqItem[]>(CMS_STORAGE_KEY_FAQS, defaultFaqs);

export const fetchFaqs = async (): Promise<FaqItem[]> => {
  const local = getInitialFaqs();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from("site_faqs")
      .select("*")
      .order("order", { ascending: true });

    if (!error && data && data.length > 0) {
      writeLocal(CMS_STORAGE_KEY_FAQS, data);
      return data as FaqItem[];
    }
  } catch {
    // Non-blocking fallback
  }

  return local;
};

export const saveFaqs = async (faqs: FaqItem[]): Promise<FaqItem[]> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const { error } = await client.from("site_faqs").upsert(faqs);
  if (error) {
    throw new Error(
      `Failed to save FAQs to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  writeLocal(CMS_STORAGE_KEY_FAQS, faqs);
  broadcastPublishedUpdate("homepage");
  notifyListeners();
  return faqs;
};

// 5. PAGE CONTENT (About, Repairs, Trade-In)
export const getInitialPageContent = (): PageContentRegistry =>
  readLocal<PageContentRegistry>(CMS_STORAGE_KEY_PAGES, defaultPageContent);

export const fetchPageContent = async (): Promise<PageContentRegistry> => {
  const local = getInitialPageContent();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from("page_content")
      .select("id, content");

    if (!error && data && data.length > 0) {
      const merged: PageContentRegistry = { ...defaultPageContent, ...local };
      data.forEach((row) => {
        if (row.id in merged && row.content) {
          (merged as unknown as Record<string, unknown>)[row.id] = {
            ...((defaultPageContent as unknown as Record<string, unknown>)[row.id] || {}),
            ...row.content,
          };
        }
      });
      writeLocal(CMS_STORAGE_KEY_PAGES, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return local;
};

export const savePageContent = async <K extends keyof PageContentRegistry>(
  key: K,
  content: PageContentRegistry[K]
): Promise<PageContentRegistry[K]> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const savedAt = new Date().toISOString();
  const { error } = await client.from("page_content").upsert({
    id: key,
    content,
    updated_at: savedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save ${String(key)} page content to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  const { data: verifyPage, error: verifyPageErr } = await client
    .from("page_content")
    .select("id, updated_at")
    .eq("id", key)
    .maybeSingle();

  const expectedPageTs = Date.parse(savedAt);
  const actualPageTs = verifyPage?.updated_at ? Date.parse(String(verifyPage.updated_at)) : NaN;
  const pageTsMismatch =
    Number.isFinite(expectedPageTs) &&
    Number.isFinite(actualPageTs) &&
    Math.abs(actualPageTs - expectedPageTs) > 5000;

  if (verifyPageErr || !verifyPage || pageTsMismatch) {
    throw new Error(
      `Page content write completed for ${String(key)}, but live verification read failed (${
        verifyPageErr?.message || (pageTsMismatch ? "stale timestamp readback" : "empty row")
      }).`
    );
  }

  const current = await fetchPageContent();
  const updated = { ...current, [key]: content };
  writeLocal(CMS_STORAGE_KEY_PAGES, updated);
  broadcastPublishedUpdate("homepage");
  notifyListeners();
  return content;
};

// 6. STOREFRONT CONTENT (Category Departments & Showcase Collections)
const mergeStorefrontWithDefaults = (source: Record<string, CategoryDepartmentConfig>) => {
  const res: Record<string, CategoryDepartmentConfig> = { ...CATEGORY_DEPARTMENTS };
  for (const [key, def] of Object.entries(CATEGORY_DEPARTMENTS)) {
    const s = source[key];
    if (s) {
      res[key] = {
        ...def,
        ...s,
        featuredCards: s.featuredCards && s.featuredCards.length > 0 ? s.featuredCards : def.featuredCards,
        accessoryOverrides: {
          ...(def.accessoryOverrides || {}),
          ...(s.accessoryOverrides || {}),
        },
      };
    }
  }
  return res;
};

export const getInitialStorefrontContent = (): Record<string, CategoryDepartmentConfig> => {
  const local = readLocal<Record<string, CategoryDepartmentConfig>>(CMS_STORAGE_KEY_STOREFRONT, CATEGORY_DEPARTMENTS);
  return mergeStorefrontWithDefaults(local);
};

export const fetchStorefrontContent = async (): Promise<Record<string, CategoryDepartmentConfig>> => {
  const mergedLocal = getInitialStorefrontContent();
  if (!supabase) return mergedLocal;

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "departments")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeStorefrontWithDefaults(data.config as Record<string, CategoryDepartmentConfig>);
      writeLocal(CMS_STORAGE_KEY_STOREFRONT, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return mergedLocal;
};

export const saveStorefrontContent = async (
  departments: Record<string, CategoryDepartmentConfig>
): Promise<Record<string, CategoryDepartmentConfig>> => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  const savedAt = new Date().toISOString();
  assertNoTransientStorefrontUrls(departments, "Storefront Departments");

  const { error } = await client.from("storefront_content").upsert({
    key: "departments",
    config: departments,
    updated_at: savedAt,
  });

  if (error) {
    if (isLocalAdminActive()) {
      writeLocal(CMS_STORAGE_KEY_STOREFRONT, departments);
      broadcastPublishedUpdate("storefront");
      notifyListeners();
      return departments;
    }
    throw new Error(
      `Failed to save storefront departments to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor.`
    );
  }

  if (!isLocalAdminActive()) {
    const { data: verifyDept, error: verifyDeptErr } = await client
      .from("storefront_content")
      .select("key, updated_at")
      .eq("key", "departments")
      .maybeSingle();
    const expectedTs = Date.parse(savedAt);
    const actualTs = verifyDept?.updated_at ? Date.parse(String(verifyDept.updated_at)) : NaN;
    const tsMismatch =
      Number.isFinite(expectedTs) && Number.isFinite(actualTs) && Math.abs(actualTs - expectedTs) > 5000;
    if (verifyDeptErr || !verifyDept || tsMismatch) {
      throw new Error(
        `Storefront departments write completed, but live verification read failed (${
          verifyDeptErr?.message || (tsMismatch ? "stale timestamp readback" : "empty row")
        }).`
      );
    }
  }

  writeLocal(CMS_STORAGE_KEY_STOREFRONT, departments);
  broadcastPublishedUpdate("storefront");
  notifyListeners();
  return departments;
};

const assertNoTransientStorefrontUrls = (payload: unknown, label: string): void => {
  try {
    const serialized = JSON.stringify(payload);
    if (serialized.includes('"blob:') || serialized.includes('"local-media://')) {
      throw new Error(
        `Publish blocked for ${label}: temporary browser blob or unstaged local-media URLs were detected. Re-upload the image before publishing.`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Publish blocked")) {
      throw err;
    }
  }
};

// 7. MAIN STORE PAGE CONTENT (Store Landing Page & Section Builder)
export const normalizeStorePageSection = (section: Partial<StorePageSection>, idx: number): StorePageSection => {
  const def = section.builtInKey
    ? defaultStorePageSections.find((d) => d.builtInKey === section.builtInKey)
    : defaultStorePageSections.find((d) => d.id === section.id);

  return {
    id: section.id || def?.id || `store-section-${idx + 1}`,
    type: section.type || def?.type || "featured-products",
    builtInKey: section.builtInKey ?? def?.builtInKey,
    eyebrow: section.eyebrow !== undefined ? section.eyebrow : (def?.eyebrow || ""),
    heading: section.heading !== undefined ? section.heading : (def?.heading || "Store Section"),
    subtitle: section.subtitle !== undefined ? section.subtitle : (def?.subtitle || ""),
    description: section.description !== undefined ? section.description : (def?.description || ""),
    desktopImage: section.desktopImage !== undefined ? section.desktopImage : (def?.desktopImage || ""),
    mobileImage: section.mobileImage !== undefined ? section.mobileImage : (def?.mobileImage || ""),
    imageAlt: section.imageAlt !== undefined ? section.imageAlt : (def?.imageAlt || section.heading || "Store section image"),
    imagePresentation: sanitizeImagePresentationForStorage(
      section.imagePresentation !== undefined ? section.imagePresentation : def?.imagePresentation
    ),
    backgroundColor: section.backgroundColor || def?.backgroundColor || "#ffffff",
    textAlignment: section.textAlignment || def?.textAlignment || "left",
    productIds: Array.isArray(section.productIds) ? section.productIds : (def?.productIds || []),
    buttonLabel: section.buttonLabel !== undefined ? section.buttonLabel : (def?.buttonLabel || ""),
    buttonDestination: section.buttonDestination !== undefined ? section.buttonDestination : (def?.buttonDestination || ""),
    secondaryButtonLabel: section.secondaryButtonLabel ?? def?.secondaryButtonLabel ?? "",
    secondaryButtonDestination: section.secondaryButtonDestination ?? def?.secondaryButtonDestination ?? "",
    layoutStyle: section.layoutStyle || def?.layoutStyle || "standard",
    visible: section.visible !== false,
    order: typeof section.order === "number" ? section.order : idx,
  };
};

const BROKEN_MAC_MINI_LEGACY_PATH = "/assets/homepage/homepage-mac-mini-white.webp";
const SAFE_MAC_MINI_PUBLIC_PATH = "/products/store-redesign/latest-mac-mini-rose.webp";
const CURRENT_STORE_DESIGN_VERSION = 3;

function sanitizeStoreImageUrl(url?: string): string {
  if (!url) return "";
  return url.trim() === BROKEN_MAC_MINI_LEGACY_PATH ? SAFE_MAC_MINI_PUBLIC_PATH : url;
}

export const mergeMainStoreWithDefaults = (source?: Partial<MainStoreConfig> | null): MainStoreConfig => {
  if (!source) return defaultMainStoreConfig;

  const isLegacyPreV3 = (source.storeDesignVersion ?? 0) < CURRENT_STORE_DESIGN_VERSION;

  // Upgrade pre-v3 legacy Store rows cleanly to the screenshot-accurate v3 Store rebuild
  // (replacing obsolete pre-rebuild image URLs & old 8-section defaults) while preserving
  // any custom Admin-created sections (!sec.builtInKey). Once saved at v3, every Admin edit
  // across sections, cards, images, themes, and order persists 100% verbatim.
  if (isLegacyPreV3) {
    const preservedCustomSections = (source.sections || [])
      .filter((sec) => !sec.builtInKey)
      .map((sec, idx) =>
        normalizeStorePageSection(
          {
            ...sec,
            desktopImage: sanitizeStoreImageUrl(sec.desktopImage),
            mobileImage: sanitizeStoreImageUrl(sec.mobileImage),
            order: defaultStorePageSections.length + idx,
          },
          defaultStorePageSections.length + idx
        )
      );

    return {
      ...defaultMainStoreConfig,
      sections: [...defaultStorePageSections, ...preservedCustomSections],
      sectionOrderVersion: CURRENT_STORE_DESIGN_VERSION,
      storeDesignVersion: CURRENT_STORE_DESIGN_VERSION,
      hasDraft: Boolean(source.hasDraft),
      updatedAt: source.updatedAt,
    };
  }

  // v3+ config: preserve exact Admin customizations, order, additions, deletions, and visibility
  const rawSections =
    Array.isArray(source.sections) && source.sections.length > 0
      ? source.sections.map((sec, idx) => {
          const normalized = normalizeStorePageSection(sec, idx);
          return {
            ...normalized,
            desktopImage: sanitizeStoreImageUrl(normalized.desktopImage),
            mobileImage: sanitizeStoreImageUrl(normalized.mobileImage),
          };
        })
      : defaultStorePageSections.map((sec, idx) => normalizeStorePageSection(sec, idx));

  // Ensure any newly introduced built-in sections exist if absent
  const existingKeys = new Set(rawSections.map((s) => s.builtInKey).filter(Boolean));
  const missingBuiltIns = defaultStorePageSections
    .filter((def) => def.builtInKey && !existingKeys.has(def.builtInKey))
    .map((def, idx) => ({ ...def, order: rawSections.length + idx }));
  const sections = [...rawSections, ...missingBuiltIns];

  const productFamilies =
    Array.isArray(source.productFamilies) && source.productFamilies.length > 0
      ? source.productFamilies.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.productFamilies;

  const latestCards =
    Array.isArray(source.latestCards) && source.latestCards.length > 0
      ? source.latestCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.latestCards;

  const featuredEditorialCards =
    Array.isArray(source.featuredEditorialCards)
      ? source.featuredEditorialCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.featuredEditorialCards;

  const featuredProductItems =
    Array.isArray(source.featuredProductItems) && source.featuredProductItems.length > 0
      ? source.featuredProductItems.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.featuredProductItems;

  const categoryCards =
    Array.isArray(source.categoryCards) && source.categoryCards.length > 0
      ? source.categoryCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.categoryCards;

  const moreToLoveCards =
    Array.isArray(source.moreToLoveCards) && source.moreToLoveCards.length > 0
      ? source.moreToLoveCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.moreToLoveCards;

  const accessoriesEditorialCards =
    Array.isArray(source.accessoriesEditorialCards)
      ? source.accessoriesEditorialCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.accessoriesEditorialCards;

  const accessories =
    Array.isArray(source.accessories) && source.accessories.length > 0
      ? source.accessories.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.accessories;

  const differenceItems =
    Array.isArray(source.differenceItems) && source.differenceItems.length > 0
      ? source.differenceItems.map((item) => ({
          ...item,
          image: item.image ? sanitizeStoreImageUrl(item.image) : item.image,
        }))
      : defaultMainStoreConfig.differenceItems;

  const audioEditorialCards =
    Array.isArray(source.audioEditorialCards)
      ? source.audioEditorialCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.audioEditorialCards;

  const audioItems =
    Array.isArray(source.audioItems) && source.audioItems.length > 0
      ? source.audioItems.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.audioItems;

  const colorfulEditorialCards =
    Array.isArray(source.colorfulEditorialCards)
      ? source.colorfulEditorialCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.colorfulEditorialCards;

  const colorfulItems =
    Array.isArray(source.colorfulItems) && source.colorfulItems.length > 0
      ? source.colorfulItems.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.colorfulItems;

  const helpCards =
    Array.isArray(source.helpCards) && source.helpCards.length > 0
      ? source.helpCards.map((item) => ({
          ...item,
          image: sanitizeStoreImageUrl(item.image),
        }))
      : defaultMainStoreConfig.helpCards;

  const promoRibbonSlides =
    Array.isArray(source.promoRibbonSlides) && source.promoRibbonSlides.length > 0
      ? source.promoRibbonSlides
      : defaultMainStoreConfig.promoRibbonSlides;

  const heroConfig = source.heroConfig
    ? {
        ...(defaultMainStoreConfig.heroConfig!),
        ...source.heroConfig,
        emblemImage: sanitizeStoreImageUrl(
          source.heroConfig.emblemImage ?? defaultMainStoreConfig.heroConfig?.emblemImage
        ),
      }
    : defaultMainStoreConfig.heroConfig;

  const quickLinks =
    Array.isArray(source.quickLinks) && source.quickLinks.length > 0
      ? source.quickLinks
      : defaultMainStoreConfig.quickLinks;

  return {
    sections,
    sectionOrderVersion: source.sectionOrderVersion ?? CURRENT_STORE_DESIGN_VERSION,
    storeDesignVersion: CURRENT_STORE_DESIGN_VERSION,
    promoRibbonSlides,
    heroConfig,
    productFamilies,
    latestCards,
    featuredEditorialCards,
    featuredProductItems,
    categoryCards,
    moreToLoveCards,
    accessoriesEditorialCards,
    accessories,
    differenceItems,
    audioEditorialCards,
    audioItems,
    colorfulEditorialCards,
    colorfulItems,
    helpCards,
    quickLinks,
    hasDraft: Boolean(source.hasDraft),
    updatedAt: source.updatedAt,
  };
};

export const getInitialMainStoreContent = (): MainStoreConfig => {
  try {
    if (typeof window !== "undefined" && isLocalAdminActive()) {
      const localPubRaw = localStorage.getItem(CMS_STORAGE_KEY_MAIN_STORE_LOCAL_PUB);
      if (localPubRaw && localPubRaw.startsWith("{")) {
        return mergeMainStoreWithDefaults(JSON.parse(localPubRaw) as Partial<MainStoreConfig>);
      }
    }
  } catch {
    // ignore
  }
  const local = readLocal<MainStoreConfig>(CMS_STORAGE_KEY_MAIN_STORE, defaultMainStoreConfig);
  return mergeMainStoreWithDefaults(local);
};

export const getInitialMainStoreDraft = (): MainStoreConfig | null => {
  try {
    const raw = localStorage.getItem(CMS_STORAGE_KEY_MAIN_STORE_DRAFT);
    if (!raw) return null;
    return mergeMainStoreWithDefaults(JSON.parse(raw) as Partial<MainStoreConfig>);
  } catch {
    return null;
  }
};

export const fetchMainStoreContent = async (): Promise<MainStoreConfig> => {
  const mergedLocal = getInitialMainStoreContent();
  try {
    if (
      typeof window !== "undefined" &&
      Boolean(localStorage.getItem(CMS_STORAGE_KEY_MAIN_STORE_LOCAL_PUB)) &&
      isLocalAdminActive()
    ) {
      return mergedLocal;
    }
  } catch {
    // ignore
  }
  if (!supabase) return mergedLocal;

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "main_store")
      .maybeSingle();

    if (!error && data?.config) {
      if (
        typeof window !== "undefined" &&
        Boolean(localStorage.getItem(CMS_STORAGE_KEY_MAIN_STORE_LOCAL_PUB)) &&
        isLocalAdminActive()
      ) {
        return getInitialMainStoreContent();
      }
      const merged = mergeMainStoreWithDefaults(data.config as Partial<MainStoreConfig>);
      writeLocal(CMS_STORAGE_KEY_MAIN_STORE, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return getInitialMainStoreContent();
};

export const fetchMainStoreDraft = async (): Promise<MainStoreConfig | null> => {
  const localDraft = getInitialMainStoreDraft();
  if (isLocalAdminActive() || !supabase) {
    return localDraft;
  }

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "main_store_draft")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeMainStoreWithDefaults({
        ...(data.config as Partial<MainStoreConfig>),
        hasDraft: true,
      });
      writeLocal(CMS_STORAGE_KEY_MAIN_STORE_DRAFT, merged);
      return merged;
    }
    if (!error && !data?.config) {
      try {
        localStorage.removeItem(CMS_STORAGE_KEY_MAIN_STORE_DRAFT);
      } catch {
        // ignore
      }
      return null;
    }
  } catch {
    // Non-blocking fallback
  }

  return localDraft;
};

export const saveMainStoreDraft = async (
  config: MainStoreConfig
): Promise<MainStoreConfig> => {
  await assertAdminAal2();
  const normalized = mergeMainStoreWithDefaults({
    ...config,
    sectionOrderVersion: CURRENT_STORE_DESIGN_VERSION,
    storeDesignVersion: CURRENT_STORE_DESIGN_VERSION,
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  });

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_MAIN_STORE_DRAFT, normalized);
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "main_store_draft",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save Store Page draft to Supabase (${error.message}, code: ${error.code || "ERR"}).`
    );
  }

  writeLocal(CMS_STORAGE_KEY_MAIN_STORE_DRAFT, normalized);
  notifyListeners();
  return normalized;
};

export const discardMainStoreDraft = async (): Promise<void> => {
  await assertAdminAal2();
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_MAIN_STORE_DRAFT);
  } catch {
    // ignore
  }
  if (!isLocalAdminActive() && supabase) {
    try {
      await supabase.from("storefront_content").delete().eq("key", "main_store_draft");
    } catch {
      // ignore
    }
  }
  notifyListeners();
};

export const saveMainStoreContent = async (
  config: MainStoreConfig
): Promise<MainStoreConfig> => {
  await assertAdminAal2();
  const normalized = mergeMainStoreWithDefaults({
    ...config,
    sectionOrderVersion: CURRENT_STORE_DESIGN_VERSION,
    storeDesignVersion: CURRENT_STORE_DESIGN_VERSION,
    hasDraft: false,
    updatedAt: new Date().toISOString(),
  });
  assertNoTransientStorefrontUrls(normalized, "Main Store Page");

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_MAIN_STORE, normalized);
    writeLocal(CMS_STORAGE_KEY_MAIN_STORE_LOCAL_PUB, normalized);
    try {
      localStorage.removeItem(CMS_STORAGE_KEY_MAIN_STORE_DRAFT);
    } catch {
      // ignore
    }
    broadcastPublishedUpdate("main-store");
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "main_store",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to publish Store Page configuration to Supabase (${error.message}, code: ${error.code || "ERR"}). Ensure migration 016 has been run in Supabase SQL Editor. Your draft was preserved.`
    );
  }

  const { data: verifyRow, error: verifyErr } = await client
    .from("storefront_content")
    .select("key, updated_at")
    .eq("key", "main_store")
    .maybeSingle();

  const expectedMainTs = normalized.updatedAt ? Date.parse(normalized.updatedAt) : NaN;
  const actualMainTs = verifyRow?.updated_at ? Date.parse(String(verifyRow.updated_at)) : NaN;
  const mainTsMismatch =
    Number.isFinite(expectedMainTs) &&
    Number.isFinite(actualMainTs) &&
    Math.abs(actualMainTs - expectedMainTs) > 5000;

  if (verifyErr || !verifyRow || mainTsMismatch) {
    throw new Error(
      `Store Page write completed, but live verification read failed (${
        verifyErr?.message || (mainTsMismatch ? "stale timestamp readback" : "empty row")
      }). Your draft was preserved.`
    );
  }

  try {
    await client.from("storefront_content").delete().eq("key", "main_store_draft");
  } catch {
    // ignore
  }

  writeLocal(CMS_STORAGE_KEY_MAIN_STORE, normalized);
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_MAIN_STORE_DRAFT);
  } catch {
    // ignore
  }
  broadcastPublishedUpdate("main-store");
  notifyListeners();
  return normalized;
};

/* ============================================================================
   MAC PAGE REDESIGN CMS PERSISTENCE (storefront_content key = 'mac_page')
   ============================================================================ */

export const mergeMacPageWithDefaults = (
  incoming?: Partial<MacPageConfig> | null
): MacPageConfig => {
  if (!incoming || typeof incoming !== "object") {
    return defaultMacPageConfig;
  }

  const incomingVersion = Number(incoming.macDesignVersion ?? 0);
  if (incomingVersion < CURRENT_MAC_DESIGN_VERSION) {
    return {
      ...defaultMacPageConfig,
      macDesignVersion: CURRENT_MAC_DESIGN_VERSION,
      hasDraft: Boolean(incoming.hasDraft),
      updatedAt: incoming.updatedAt,
    };
  }

  const rawSections: MacPageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections
          .filter((sec) => sec.builtInKey !== "all-mac-catalog")
          .map((sec, idx) => ({
            ...sec,
            visible: sec.visible !== false,
            order: typeof sec.order === "number" ? sec.order : idx,
          }))
      : defaultMacPageSections;

  const existingBuiltIns = new Set(rawSections.map((s) => s.builtInKey).filter(Boolean));
  const missingBuiltIns = defaultMacPageSections
    .filter((def) => def.builtInKey && !existingBuiltIns.has(def.builtInKey))
    .map((def, idx) => ({ ...def, order: rawSections.length + idx }));

  const sections = [...rawSections, ...missingBuiltIns].sort((a, b) => a.order - b.order);

  return {
    macDesignVersion: CURRENT_MAC_DESIGN_VERSION,
    seoTitle: incoming.seoTitle || defaultMacPageConfig.seoTitle,
    seoDescription: incoming.seoDescription || defaultMacPageConfig.seoDescription,
    promoRibbon: {
      ...defaultMacPageConfig.promoRibbon,
      ...(incoming.promoRibbon || {}),
    },
    hero: {
      ...defaultMacPageConfig.hero,
      ...(incoming.hero || {}),
    },
    sections,
    chapterNavItems:
      Array.isArray(incoming.chapterNavItems) && incoming.chapterNavItems.length > 0
        ? incoming.chapterNavItems
        : defaultMacPageConfig.chapterNavItems,
    lineupSection: {
      heading: incoming.lineupSection?.heading || defaultMacPageConfig.lineupSection.heading,
      tabs:
        Array.isArray(incoming.lineupSection?.tabs) && incoming.lineupSection.tabs.length > 0
          ? incoming.lineupSection.tabs
          : defaultMacPageConfig.lineupSection.tabs,
      cards:
        Array.isArray(incoming.lineupSection?.cards) && incoming.lineupSection.cards.length > 0
          ? incoming.lineupSection.cards
          : defaultMacPageConfig.lineupSection.cards,
    },
    whyShopSection: {
      heading: incoming.whyShopSection?.heading || defaultMacPageConfig.whyShopSection.heading,
      actionLabel: incoming.whyShopSection?.actionLabel || defaultMacPageConfig.whyShopSection.actionLabel,
      actionTo: incoming.whyShopSection?.actionTo || defaultMacPageConfig.whyShopSection.actionTo,
      cards:
        Array.isArray(incoming.whyShopSection?.cards) && incoming.whyShopSection.cards.length > 0
          ? incoming.whyShopSection.cards
          : defaultMacPageConfig.whyShopSection.cards,
    },
    helpMeChoose: {
      ...defaultMacPageConfig.helpMeChoose,
      ...(incoming.helpMeChoose || {}),
    },
    switchToMacSection: {
      heading: incoming.switchToMacSection?.heading || defaultMacPageConfig.switchToMacSection.heading,
      cards:
        Array.isArray(incoming.switchToMacSection?.cards) && incoming.switchToMacSection.cards.length > 0
          ? incoming.switchToMacSection.cards
          : defaultMacPageConfig.switchToMacSection.cards,
    },
    macEssentialsSection: {
      heading: incoming.macEssentialsSection?.heading || defaultMacPageConfig.macEssentialsSection.heading,
      cards:
        Array.isArray(incoming.macEssentialsSection?.cards) && incoming.macEssentialsSection.cards.length > 0
          ? incoming.macEssentialsSection.cards
          : defaultMacPageConfig.macEssentialsSection.cards,
    },
    ecosystemSection: {
      heading: incoming.ecosystemSection?.heading || defaultMacPageConfig.ecosystemSection.heading,
      actionLabel: incoming.ecosystemSection?.actionLabel || defaultMacPageConfig.ecosystemSection.actionLabel,
      actionTo: incoming.ecosystemSection?.actionTo || defaultMacPageConfig.ecosystemSection.actionTo,
      items:
        Array.isArray(incoming.ecosystemSection?.items) && incoming.ecosystemSection.items.length > 0
          ? incoming.ecosystemSection.items
          : defaultMacPageConfig.ecosystemSection.items,
    },
    allCatalogSection: {
      ...defaultMacPageConfig.allCatalogSection,
      ...(incoming.allCatalogSection || {}),
    },
    directoryFooter: {
      heading: incoming.directoryFooter?.heading || defaultMacPageConfig.directoryFooter.heading,
      tagline: incoming.directoryFooter?.tagline || defaultMacPageConfig.directoryFooter.tagline,
      columns:
        Array.isArray(incoming.directoryFooter?.columns) && incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultMacPageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) && incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultMacPageConfig.directoryFooter.footnotes,
    },
    hasDraft: Boolean(incoming.hasDraft),
    updatedAt: incoming.updatedAt,
  };
};

export const getInitialMacPageContent = (): MacPageConfig => {
  try {
    if (typeof window !== "undefined" && isLocalAdminActive()) {
      const localPubRaw = localStorage.getItem(CMS_STORAGE_KEY_MAC_PAGE_LOCAL_PUB);
      if (localPubRaw && localPubRaw.startsWith("{")) {
        return mergeMacPageWithDefaults(JSON.parse(localPubRaw) as Partial<MacPageConfig>);
      }
    }
  } catch {
    // ignore
  }
  const local = readLocal<MacPageConfig>(CMS_STORAGE_KEY_MAC_PAGE, defaultMacPageConfig);
  return mergeMacPageWithDefaults(local);
};

export const getInitialMacPageDraft = (): MacPageConfig | null => {
  try {
    const raw = localStorage.getItem(CMS_STORAGE_KEY_MAC_PAGE_DRAFT);
    if (!raw) return null;
    return mergeMacPageWithDefaults(JSON.parse(raw) as Partial<MacPageConfig>);
  } catch {
    return null;
  }
};

export const fetchMacPageContent = async (): Promise<MacPageConfig> => {
  const mergedLocal = getInitialMacPageContent();
  try {
    if (
      typeof window !== "undefined" &&
      Boolean(localStorage.getItem(CMS_STORAGE_KEY_MAC_PAGE_LOCAL_PUB)) &&
      isLocalAdminActive()
    ) {
      return mergedLocal;
    }
  } catch {
    // ignore
  }
  if (!supabase) return mergedLocal;

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "mac_page")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeMacPageWithDefaults(data.config as Partial<MacPageConfig>);
      writeLocal(CMS_STORAGE_KEY_MAC_PAGE, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return mergedLocal;
};

export const fetchMacPageDraft = async (): Promise<MacPageConfig | null> => {
  const localDraft = getInitialMacPageDraft();
  if (isLocalAdminActive() || !supabase) {
    return localDraft;
  }

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "mac_page_draft")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeMacPageWithDefaults({
        ...(data.config as Partial<MacPageConfig>),
        hasDraft: true,
      });
      writeLocal(CMS_STORAGE_KEY_MAC_PAGE_DRAFT, merged);
      return merged;
    }
    if (!error && !data?.config) {
      try {
        localStorage.removeItem(CMS_STORAGE_KEY_MAC_PAGE_DRAFT);
      } catch {
        // ignore
      }
      return null;
    }
  } catch {
    // Non-blocking fallback
  }

  return localDraft;
};

export const saveMacPageDraft = async (config: MacPageConfig): Promise<MacPageConfig> => {
  await assertAdminAal2();
  const normalized = mergeMacPageWithDefaults({
    ...config,
    macDesignVersion: CURRENT_MAC_DESIGN_VERSION,
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  });

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_MAC_PAGE_DRAFT, normalized);
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "mac_page_draft",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save Mac Page draft to Supabase (${error.message}, code: ${error.code || "ERR"}).`
    );
  }

  writeLocal(CMS_STORAGE_KEY_MAC_PAGE_DRAFT, normalized);
  notifyListeners();
  return normalized;
};

export const discardMacPageDraft = async (): Promise<void> => {
  await assertAdminAal2();
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_MAC_PAGE_DRAFT);
  } catch {
    // ignore
  }
  if (!isLocalAdminActive() && supabase) {
    try {
      await supabase.from("storefront_content").delete().eq("key", "mac_page_draft");
    } catch {
      // ignore
    }
  }
  notifyListeners();
};

export const saveMacPageContent = async (config: MacPageConfig): Promise<MacPageConfig> => {
  await assertAdminAal2();
  const normalized = mergeMacPageWithDefaults({
    ...config,
    macDesignVersion: CURRENT_MAC_DESIGN_VERSION,
    hasDraft: false,
    updatedAt: new Date().toISOString(),
  });
  assertNoTransientStorefrontUrls(normalized, "Mac Page");

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_MAC_PAGE, normalized);
    writeLocal(CMS_STORAGE_KEY_MAC_PAGE_LOCAL_PUB, normalized);
    try {
      localStorage.removeItem(CMS_STORAGE_KEY_MAC_PAGE_DRAFT);
    } catch {
      // ignore
    }
    broadcastPublishedUpdate("mac-page");
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "mac_page",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to publish Mac Page configuration to Supabase (${error.message}, code: ${error.code || "ERR"}). Your draft was preserved.`
    );
  }

  const { data: verifyMac, error: verifyMacErr } = await client
    .from("storefront_content")
    .select("key, updated_at")
    .eq("key", "mac_page")
    .maybeSingle();

  const expectedMacTs = normalized.updatedAt ? Date.parse(normalized.updatedAt) : NaN;
  const actualMacTs = verifyMac?.updated_at ? Date.parse(String(verifyMac.updated_at)) : NaN;
  const macTsMismatch =
    Number.isFinite(expectedMacTs) &&
    Number.isFinite(actualMacTs) &&
    Math.abs(actualMacTs - expectedMacTs) > 5000;

  if (verifyMacErr || !verifyMac || macTsMismatch) {
    throw new Error(
      `Mac Page write completed, but live verification read failed (${
        verifyMacErr?.message || (macTsMismatch ? "stale timestamp readback" : "empty row")
      }). Your draft was preserved.`
    );
  }

  try {
    await client.from("storefront_content").delete().eq("key", "mac_page_draft");
  } catch {
    // ignore
  }

  writeLocal(CMS_STORAGE_KEY_MAC_PAGE, normalized);
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_MAC_PAGE_DRAFT);
  } catch {
    // ignore
  }
  broadcastPublishedUpdate("mac-page");
  notifyListeners();
  return normalized;
};

/* ============================================================================
   IPAD PAGE REDESIGN CMS PERSISTENCE (storefront_content key = 'ipad_page')
   ============================================================================ */

export const mergeIpadPageWithDefaults = (
  incoming?: Partial<IpadPageConfig> | null
): IpadPageConfig => {
  if (!incoming || typeof incoming !== "object") {
    return defaultIpadPageConfig;
  }

  const incomingVersion = Number(incoming.ipadDesignVersion ?? 0);
  if (incomingVersion < CURRENT_IPAD_DESIGN_VERSION) {
    return {
      ...defaultIpadPageConfig,
      ipadDesignVersion: CURRENT_IPAD_DESIGN_VERSION,
      hasDraft: Boolean(incoming.hasDraft),
      updatedAt: incoming.updatedAt,
    };
  }

  const rawSections: IpadPageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections.map((sec, idx) => ({
          ...sec,
          visible: sec.visible !== false,
          order: typeof sec.order === "number" ? sec.order : idx,
        }))
      : defaultIpadPageSections;

  const existingBuiltIns = new Set(rawSections.map((s) => s.builtInKey).filter(Boolean));
  const missingBuiltIns = defaultIpadPageSections
    .filter((def) => def.builtInKey && !existingBuiltIns.has(def.builtInKey))
    .map((def, idx) => ({ ...def, order: rawSections.length + idx }));

  const sections = [...rawSections, ...missingBuiltIns].sort((a, b) => a.order - b.order);

  return {
    ipadDesignVersion: CURRENT_IPAD_DESIGN_VERSION,
    seoTitle: incoming.seoTitle || defaultIpadPageConfig.seoTitle,
    seoDescription: incoming.seoDescription || defaultIpadPageConfig.seoDescription,
    promoRibbon: {
      ...defaultIpadPageConfig.promoRibbon,
      ...(incoming.promoRibbon || {}),
    },
    hero: {
      ...defaultIpadPageConfig.hero,
      ...(incoming.hero || {}),
    },
    sections,
    chapterNavItems:
      Array.isArray(incoming.chapterNavItems) && incoming.chapterNavItems.length > 0
        ? incoming.chapterNavItems
        : defaultIpadPageConfig.chapterNavItems,
    lineupSection: {
      heading: incoming.lineupSection?.heading || defaultIpadPageConfig.lineupSection.heading,
      compareLabel:
        incoming.lineupSection?.compareLabel !== undefined
          ? incoming.lineupSection.compareLabel
          : defaultIpadPageConfig.lineupSection.compareLabel,
      shopAllLabel:
        incoming.lineupSection?.shopAllLabel || defaultIpadPageConfig.lineupSection.shopAllLabel,
      shopAllTo: incoming.lineupSection?.shopAllTo || defaultIpadPageConfig.lineupSection.shopAllTo,
      cards:
        Array.isArray(incoming.lineupSection?.cards) && incoming.lineupSection.cards.length > 0
          ? incoming.lineupSection.cards
          : defaultIpadPageConfig.lineupSection.cards,
    },
    whyShopSection: {
      heading: incoming.whyShopSection?.heading || defaultIpadPageConfig.whyShopSection.heading,
      actionLabel:
        incoming.whyShopSection?.actionLabel || defaultIpadPageConfig.whyShopSection.actionLabel,
      actionTo: incoming.whyShopSection?.actionTo || defaultIpadPageConfig.whyShopSection.actionTo,
      cards:
        Array.isArray(incoming.whyShopSection?.cards) && incoming.whyShopSection.cards.length > 0
          ? incoming.whyShopSection.cards
          : defaultIpadPageConfig.whyShopSection.cards,
    },
    essentialsSection: {
      heading:
        incoming.essentialsSection?.heading || defaultIpadPageConfig.essentialsSection.heading,
      cards:
        Array.isArray(incoming.essentialsSection?.cards) &&
        incoming.essentialsSection.cards.length > 0
          ? incoming.essentialsSection.cards
          : defaultIpadPageConfig.essentialsSection.cards,
    },
    ecosystemSection: {
      heading:
        incoming.ecosystemSection?.heading || defaultIpadPageConfig.ecosystemSection.heading,
      actionLabel:
        incoming.ecosystemSection?.actionLabel ||
        defaultIpadPageConfig.ecosystemSection.actionLabel,
      actionTo:
        incoming.ecosystemSection?.actionTo || defaultIpadPageConfig.ecosystemSection.actionTo,
      items:
        Array.isArray(incoming.ecosystemSection?.items) &&
        incoming.ecosystemSection.items.length > 0
          ? incoming.ecosystemSection.items
          : defaultIpadPageConfig.ecosystemSection.items,
    },
    directoryFooter: {
      heading: incoming.directoryFooter?.heading || defaultIpadPageConfig.directoryFooter.heading,
      tagline: incoming.directoryFooter?.tagline || defaultIpadPageConfig.directoryFooter.tagline,
      columns:
        Array.isArray(incoming.directoryFooter?.columns) &&
        incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultIpadPageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) &&
        incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultIpadPageConfig.directoryFooter.footnotes,
    },
    hasDraft: Boolean(incoming.hasDraft),
    updatedAt: incoming.updatedAt,
  };
};

export const getInitialIpadPageContent = (): IpadPageConfig => {
  try {
    if (typeof window !== "undefined" && isLocalAdminActive()) {
      const localPubRaw = localStorage.getItem(CMS_STORAGE_KEY_IPAD_PAGE_LOCAL_PUB);
      if (localPubRaw && localPubRaw.startsWith("{")) {
        return mergeIpadPageWithDefaults(JSON.parse(localPubRaw) as Partial<IpadPageConfig>);
      }
    }
  } catch {
    // ignore
  }
  const local = readLocal<IpadPageConfig>(CMS_STORAGE_KEY_IPAD_PAGE, defaultIpadPageConfig);
  return mergeIpadPageWithDefaults(local);
};

export const getInitialIpadPageDraft = (): IpadPageConfig | null => {
  try {
    const raw = localStorage.getItem(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT);
    if (!raw) return null;
    return mergeIpadPageWithDefaults(JSON.parse(raw) as Partial<IpadPageConfig>);
  } catch {
    return null;
  }
};

export const fetchIpadPageContent = async (): Promise<IpadPageConfig> => {
  const mergedLocal = getInitialIpadPageContent();
  try {
    if (
      typeof window !== "undefined" &&
      Boolean(localStorage.getItem(CMS_STORAGE_KEY_IPAD_PAGE_LOCAL_PUB)) &&
      isLocalAdminActive()
    ) {
      return mergedLocal;
    }
  } catch {
    // ignore
  }
  if (!supabase) return mergedLocal;

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "ipad_page")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeIpadPageWithDefaults(data.config as Partial<IpadPageConfig>);
      writeLocal(CMS_STORAGE_KEY_IPAD_PAGE, merged);
      return merged;
    }
  } catch {
    // Non-blocking fallback
  }

  return mergedLocal;
};

export const fetchIpadPageDraft = async (): Promise<IpadPageConfig | null> => {
  const localDraft = getInitialIpadPageDraft();
  if (isLocalAdminActive() || !supabase) {
    return localDraft;
  }

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "ipad_page_draft")
      .maybeSingle();

    if (!error && data?.config) {
      const merged = mergeIpadPageWithDefaults({
        ...(data.config as Partial<IpadPageConfig>),
        hasDraft: true,
      });
      writeLocal(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT, merged);
      return merged;
    }
    if (!error && !data?.config) {
      try {
        localStorage.removeItem(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT);
      } catch {
        // ignore
      }
      return null;
    }
  } catch {
    // Non-blocking fallback
  }

  return localDraft;
};

export const saveIpadPageDraft = async (config: IpadPageConfig): Promise<IpadPageConfig> => {
  await assertAdminAal2();
  const normalized = mergeIpadPageWithDefaults({
    ...config,
    ipadDesignVersion: CURRENT_IPAD_DESIGN_VERSION,
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  });

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT, normalized);
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "ipad_page_draft",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save iPad Page draft to Supabase (${error.message}, code: ${error.code || "ERR"}).`
    );
  }

  writeLocal(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT, normalized);
  notifyListeners();
  return normalized;
};

export const discardIpadPageDraft = async (): Promise<void> => {
  await assertAdminAal2();
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT);
  } catch {
    // ignore
  }
  if (!isLocalAdminActive() && supabase) {
    try {
      await supabase.from("storefront_content").delete().eq("key", "ipad_page_draft");
    } catch {
      // ignore
    }
  }
  notifyListeners();
};

export const saveIpadPageContent = async (config: IpadPageConfig): Promise<IpadPageConfig> => {
  await assertAdminAal2();
  const normalized = mergeIpadPageWithDefaults({
    ...config,
    ipadDesignVersion: CURRENT_IPAD_DESIGN_VERSION,
    hasDraft: false,
    updatedAt: new Date().toISOString(),
  });
  assertNoTransientStorefrontUrls(normalized, "iPad Page");

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_IPAD_PAGE, normalized);
    writeLocal(CMS_STORAGE_KEY_IPAD_PAGE_LOCAL_PUB, normalized);
    try {
      localStorage.removeItem(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT);
    } catch {
      // ignore
    }
    broadcastPublishedUpdate("ipad-page");
    notifyListeners();
    return normalized;
  }

  const client = getSupabaseOrThrow();
  const { error } = await client.from("storefront_content").upsert({
    key: "ipad_page",
    config: normalized,
    updated_at: normalized.updatedAt,
  });

  if (error) {
    throw new Error(
      `Failed to publish iPad Page configuration to Supabase (${error.message}, code: ${error.code || "ERR"}). Your draft was preserved.`
    );
  }

  const { data: verifyIpad, error: verifyIpadErr } = await client
    .from("storefront_content")
    .select("key, updated_at")
    .eq("key", "ipad_page")
    .maybeSingle();

  const expectedIpadTs = normalized.updatedAt ? Date.parse(normalized.updatedAt) : NaN;
  const actualIpadTs = verifyIpad?.updated_at ? Date.parse(String(verifyIpad.updated_at)) : NaN;
  const ipadTsMismatch =
    Number.isFinite(expectedIpadTs) &&
    Number.isFinite(actualIpadTs) &&
    Math.abs(actualIpadTs - expectedIpadTs) > 5000;

  if (verifyIpadErr || !verifyIpad || ipadTsMismatch) {
    throw new Error(
      `iPad Page write completed, but live verification read failed (${
        verifyIpadErr?.message || (ipadTsMismatch ? "stale timestamp readback" : "empty row")
      }). Your draft was preserved.`
    );
  }

  try {
    await client.from("storefront_content").delete().eq("key", "ipad_page_draft");
  } catch {
    // ignore
  }

  writeLocal(CMS_STORAGE_KEY_IPAD_PAGE, normalized);
  try {
    localStorage.removeItem(CMS_STORAGE_KEY_IPAD_PAGE_DRAFT);
  } catch {
    // ignore
  }
  broadcastPublishedUpdate("ipad-page");
  notifyListeners();
  return normalized;
};

// ============================================================================
// IPHONE PAGE CMS REPOSITORY
// ============================================================================

/**
 * Non-destructive upgrade map for built-in legacy local iPhone studio assets
 * that had baked rectangular white/grey backgrounds or mismatched device visuals.
 * Custom Admin uploads (https://... or any non-listed path) are never touched.
 */
export const UPGRADED_IPHONE_LOCAL_ASSET_MAP: Readonly<Record<string, string>> = {
  "/products/iphone-redesign/nav-iphone-duo.webp": "/products/iphone-redesign/nav-iphone-duo-clean.png",
  "/products/iphone-redesign/nav-iphone-18-pro.webp": "/products/iphone-redesign/nav-iphone-18-pro-clean.png",
  "/products/iphone-redesign/nav-iphone-air.webp": "/products/iphone-redesign/nav-iphone-air-clean.png",
  "/products/iphone-redesign/nav-iphone-17.webp": "/products/iphone-redesign/nav-iphone-17-clean.png",
  "/products/iphone-redesign/nav-iphone-16.webp": "/products/iphone-redesign/nav-iphone-16-clean.png",
  "/products/iphone-redesign/nav-iphone-16e.webp": "/products/iphone-redesign/nav-iphone-16e-clean.png",
  "/products/iphone-redesign/nav-compare.webp": "/products/iphone-redesign/nav-compare-clean.png",
  "/products/iphone-redesign/nav-accessories.webp": "/products/iphone-redesign/nav-accessories-clean.png",
  "/products/iphone-redesign/nav-shop-iphone.webp": "/products/iphone-redesign/nav-shop-iphone-clean.png",
  "/products/iphone-redesign/nav-trade-in.webp": "/products/iphone-redesign/nav-trade-in-clean.png",
  "/products/iphone-redesign/hero-iphone-duo.webp": "/products/iphone-redesign/hero-iphone-duo-clean.png",
  "/products/iphone-redesign/lineup-iphone-duo.webp": "/products/iphone-redesign/hero-iphone-duo-clean.png",
  "/products/iphone-redesign/why-trade-in.webp": "/products/iphone-redesign/why-trade-in-clean.png",
  "/products/iphone-redesign/why-setup.webp": "/products/iphone-redesign/why-setup-clean.png",
  "/products/iphone-redesign/why-guidance.webp": "/products/iphone-redesign/why-guidance-clean.png",
  "/products/iphone-redesign/why-repairs.webp": "/products/iphone-redesign/why-repairs-clean.png",
  "/products/iphone-redesign/essentials-magsafe-cases.webp": "/products/iphone-redesign/essentials-magsafe-cases-clean.png",
  "/products/iphone-redesign/essentials-charging.webp": "/products/iphone-redesign/essentials-charging-clean.png",
};

const upgradeLegacyIphoneLocalAsset = (url?: string): string => {
  if (!url) return "";
  return UPGRADED_IPHONE_LOCAL_ASSET_MAP[url.trim()] || url;
};

export const mergeIphonePageWithDefaults = (incoming?: Partial<IphonePageConfig> | null): IphonePageConfig => {
  if (!incoming || (incoming.iphoneDesignVersion || 0) < CURRENT_IPHONE_DESIGN_VERSION) {
    return { ...defaultIphonePageConfig, updatedAt: incoming?.updatedAt };
  }
  const sections: IphonePageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections
      : defaultIphonePageSections;
  const chapterNavItems = (
    Array.isArray(incoming.chapterNavItems) && incoming.chapterNavItems.length > 0
      ? incoming.chapterNavItems
      : defaultIphonePageConfig.chapterNavItems
  ).map((item) => ({
    ...item,
    image: upgradeLegacyIphoneLocalAsset(item.image),
  }));
  const heroSlides = (
    Array.isArray(incoming.heroGallery?.slides) && incoming.heroGallery.slides.length > 0
      ? incoming.heroGallery.slides
      : defaultIphonePageConfig.heroGallery.slides
  ).map((slide) => ({
    ...slide,
    image: upgradeLegacyIphoneLocalAsset(slide.image),
  }));
  const lineupCards = (
    Array.isArray(incoming.lineupSection?.cards) && incoming.lineupSection.cards.length > 0
      ? incoming.lineupSection.cards
      : defaultIphonePageConfig.lineupSection.cards
  ).map((card) => ({
    ...card,
    image: upgradeLegacyIphoneLocalAsset(card.image),
  }));
  const whyCards = (
    Array.isArray(incoming.whyShopSection?.cards) && incoming.whyShopSection.cards.length > 0
      ? incoming.whyShopSection.cards
      : defaultIphonePageConfig.whyShopSection.cards
  ).map((card) => ({
    ...card,
    image: upgradeLegacyIphoneLocalAsset(card.image),
  }));
  const essentialCards = (
    Array.isArray(incoming.essentialsSection?.cards) && incoming.essentialsSection.cards.length > 0
      ? incoming.essentialsSection.cards
      : defaultIphonePageConfig.essentialsSection.cards
  ).map((card) => ({
    ...card,
    image: upgradeLegacyIphoneLocalAsset(card.image),
  }));
  return {
    ...defaultIphonePageConfig,
    ...incoming,
    iphoneDesignVersion: CURRENT_IPHONE_DESIGN_VERSION,
    promoRibbon: { ...defaultIphonePageConfig.promoRibbon, ...(incoming.promoRibbon || {}) },
    hero: { ...defaultIphonePageConfig.hero, ...(incoming.hero || {}) },
    sections,
    chapterNavItems,
    heroGallery: {
      ...defaultIphonePageConfig.heroGallery,
      ...(incoming.heroGallery || {}),
      slides: heroSlides,
    },
    lineupSection: {
      ...defaultIphonePageConfig.lineupSection,
      ...(incoming.lineupSection || {}),
      cards: lineupCards,
    },
    whyShopSection: {
      ...defaultIphonePageConfig.whyShopSection,
      ...(incoming.whyShopSection || {}),
      cards: whyCards,
    },
    essentialsSection: {
      ...defaultIphonePageConfig.essentialsSection,
      ...(incoming.essentialsSection || {}),
      cards: essentialCards,
    },
    ecosystemSection: {
      ...defaultIphonePageConfig.ecosystemSection,
      ...(incoming.ecosystemSection || {}),
      items:
        Array.isArray(incoming.ecosystemSection?.items) && incoming.ecosystemSection.items.length > 0
          ? incoming.ecosystemSection.items
          : defaultIphonePageConfig.ecosystemSection.items,
    },
    directoryFooter: {
      ...defaultIphonePageConfig.directoryFooter,
      ...(incoming.directoryFooter || {}),
      columns:
        Array.isArray(incoming.directoryFooter?.columns) && incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultIphonePageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) && incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultIphonePageConfig.directoryFooter.footnotes,
    },
  };
};

const iphonePageStore = createCategoryPageCmsStore<IphonePageConfig>({
  label: "iPhone Page",
  supabaseKey: "iphone_page",
  supabaseDraftKey: "iphone_page_draft",
  storageKey: "buyandsell_cms_iphone_page_v1",
  storageDraftKey: "buyandsell_cms_iphone_page_draft_v1",
  storageLocalPubKey: "buyandsell_cms_iphone_page_local_pub_v1",
  broadcastType: "iphone-page",
  defaultConfig: defaultIphonePageConfig,
  mergeWithDefaults: mergeIphonePageWithDefaults,
  notifyListeners,
});

export const getInitialIphonePageContent = iphonePageStore.getInitial;
export const getInitialIphonePageDraft = iphonePageStore.getInitialDraft;
export const fetchIphonePageContent = iphonePageStore.fetchContent;
export const fetchIphonePageDraft = iphonePageStore.fetchDraft;
export const saveIphonePageDraft = iphonePageStore.saveDraft;
export const discardIphonePageDraft = iphonePageStore.discardDraft;
export const saveIphonePageContent = iphonePageStore.saveContent;

// ============================================================================
// APPLE WATCH PAGE CMS REPOSITORY
// ============================================================================
export const mergeWatchPageWithDefaults = (incoming?: Partial<WatchPageConfig> | null): WatchPageConfig => {
  if (!incoming || (incoming.watchDesignVersion || 0) < CURRENT_WATCH_DESIGN_VERSION) {
    return { ...defaultWatchPageConfig, updatedAt: incoming?.updatedAt };
  }
  const sections: WatchPageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections
      : defaultWatchPageSections;
  return {
    ...defaultWatchPageConfig,
    ...incoming,
    watchDesignVersion: CURRENT_WATCH_DESIGN_VERSION,
    promoRibbon: { ...defaultWatchPageConfig.promoRibbon, ...(incoming.promoRibbon || {}) },
    hero: { ...defaultWatchPageConfig.hero, ...(incoming.hero || {}) },
    sections,
    chapterNavItems:
      Array.isArray(incoming.chapterNavItems) && incoming.chapterNavItems.length > 0
        ? incoming.chapterNavItems
        : defaultWatchPageConfig.chapterNavItems,
    lineupSection: {
      ...defaultWatchPageConfig.lineupSection,
      ...(incoming.lineupSection || {}),
      cards:
        Array.isArray(incoming.lineupSection?.cards) && incoming.lineupSection.cards.length > 0
          ? incoming.lineupSection.cards
          : defaultWatchPageConfig.lineupSection.cards,
    },
    whyShopSection: {
      ...defaultWatchPageConfig.whyShopSection,
      ...(incoming.whyShopSection || {}),
      cards:
        Array.isArray(incoming.whyShopSection?.cards) && incoming.whyShopSection.cards.length > 0
          ? incoming.whyShopSection.cards
          : defaultWatchPageConfig.whyShopSection.cards,
    },
    essentialsBanner: {
      ...defaultWatchPageConfig.essentialsBanner,
      ...(incoming.essentialsBanner || {}),
    },
    ecosystemSection: {
      ...defaultWatchPageConfig.ecosystemSection,
      ...(incoming.ecosystemSection || {}),
      items:
        Array.isArray(incoming.ecosystemSection?.items) && incoming.ecosystemSection.items.length > 0
          ? incoming.ecosystemSection.items
          : defaultWatchPageConfig.ecosystemSection.items,
    },
    directoryFooter: {
      ...defaultWatchPageConfig.directoryFooter,
      ...(incoming.directoryFooter || {}),
      columns:
        Array.isArray(incoming.directoryFooter?.columns) && incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultWatchPageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) && incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultWatchPageConfig.directoryFooter.footnotes,
    },
  };
};

const watchPageStore = createCategoryPageCmsStore<WatchPageConfig>({
  label: "Apple Watch Page",
  supabaseKey: "watch_page",
  supabaseDraftKey: "watch_page_draft",
  storageKey: "buyandsell_cms_watch_page_v1",
  storageDraftKey: "buyandsell_cms_watch_page_draft_v1",
  storageLocalPubKey: "buyandsell_cms_watch_page_local_pub_v1",
  broadcastType: "watch-page",
  defaultConfig: defaultWatchPageConfig,
  mergeWithDefaults: mergeWatchPageWithDefaults,
  notifyListeners,
});

export const getInitialWatchPageContent = watchPageStore.getInitial;
export const getInitialWatchPageDraft = watchPageStore.getInitialDraft;
export const fetchWatchPageContent = watchPageStore.fetchContent;
export const fetchWatchPageDraft = watchPageStore.fetchDraft;
export const saveWatchPageDraft = watchPageStore.saveDraft;
export const discardWatchPageDraft = watchPageStore.discardDraft;
export const saveWatchPageContent = watchPageStore.saveContent;

// ============================================================================
// AIRPODS PAGE CMS REPOSITORY
// ============================================================================
export const mergeAirpodsPageWithDefaults = (incoming?: Partial<AirpodsPageConfig> | null): AirpodsPageConfig => {
  if (!incoming || (incoming.airpodsDesignVersion || 0) < CURRENT_AIRPODS_DESIGN_VERSION) {
    return { ...defaultAirpodsPageConfig, updatedAt: incoming?.updatedAt };
  }
  const sections: AirpodsPageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections
      : defaultAirpodsPageSections;
  return {
    ...defaultAirpodsPageConfig,
    ...incoming,
    airpodsDesignVersion: CURRENT_AIRPODS_DESIGN_VERSION,
    sections,
    chapterNavItems:
      Array.isArray(incoming.chapterNavItems) && incoming.chapterNavItems.length > 0
        ? incoming.chapterNavItems
        : defaultAirpodsPageConfig.chapterNavItems,
    promoRibbon: { ...defaultAirpodsPageConfig.promoRibbon, ...(incoming.promoRibbon || {}) },
    heroShowcases:
      Array.isArray(incoming.heroShowcases) && incoming.heroShowcases.length > 0
        ? incoming.heroShowcases
        : defaultAirpodsPageConfig.heroShowcases,
    compareSection: {
      ...defaultAirpodsPageConfig.compareSection,
      ...(incoming.compareSection || {}),
      models:
        Array.isArray(incoming.compareSection?.models) && incoming.compareSection.models.length > 0
          ? incoming.compareSection.models
          : defaultAirpodsPageConfig.compareSection.models,
    },
    featureCarouselSection: {
      ...defaultAirpodsPageConfig.featureCarouselSection,
      ...(incoming.featureCarouselSection || {}),
      cards:
        Array.isArray(incoming.featureCarouselSection?.cards) && incoming.featureCarouselSection.cards.length > 0
          ? incoming.featureCarouselSection.cards
          : defaultAirpodsPageConfig.featureCarouselSection.cards,
    },
    assuranceBanner: { ...defaultAirpodsPageConfig.assuranceBanner, ...(incoming.assuranceBanner || {}) },
    valueStrip:
      Array.isArray(incoming.valueStrip) && incoming.valueStrip.length > 0
        ? incoming.valueStrip
        : defaultAirpodsPageConfig.valueStrip,
    directoryFooter: {
      ...defaultAirpodsPageConfig.directoryFooter,
      ...(incoming.directoryFooter || {}),
      columns:
        Array.isArray(incoming.directoryFooter?.columns) && incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultAirpodsPageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) && incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultAirpodsPageConfig.directoryFooter.footnotes,
    },
  };
};

const airpodsPageStore = createCategoryPageCmsStore<AirpodsPageConfig>({
  label: "AirPods Page",
  supabaseKey: "airpods_page",
  supabaseDraftKey: "airpods_page_draft",
  storageKey: "buyandsell_cms_airpods_page_v1",
  storageDraftKey: "buyandsell_cms_airpods_page_draft_v1",
  storageLocalPubKey: "buyandsell_cms_airpods_page_local_pub_v1",
  broadcastType: "airpods-page",
  defaultConfig: defaultAirpodsPageConfig,
  mergeWithDefaults: mergeAirpodsPageWithDefaults,
  notifyListeners,
});

export const getInitialAirpodsPageContent = airpodsPageStore.getInitial;
export const getInitialAirpodsPageDraft = airpodsPageStore.getInitialDraft;
export const fetchAirpodsPageContent = airpodsPageStore.fetchContent;
export const fetchAirpodsPageDraft = airpodsPageStore.fetchDraft;
export const saveAirpodsPageDraft = airpodsPageStore.saveDraft;
export const discardAirpodsPageDraft = airpodsPageStore.discardDraft;
export const saveAirpodsPageContent = airpodsPageStore.saveContent;

// ============================================================================
// ACCESSORIES PAGE CMS REPOSITORY
// ============================================================================
export const mergeAccessoriesPageWithDefaults = (
  incoming?: Partial<AccessoriesPageConfig> | null
): AccessoriesPageConfig => {
  if (!incoming || (incoming.accessoriesDesignVersion || 0) < CURRENT_ACCESSORIES_DESIGN_VERSION) {
    return { ...defaultAccessoriesPageConfig, updatedAt: incoming?.updatedAt };
  }
  const sections: AccessoriesPageSection[] =
    Array.isArray(incoming.sections) && incoming.sections.length > 0
      ? incoming.sections
      : defaultAccessoriesPageSections;
  return {
    ...defaultAccessoriesPageConfig,
    ...incoming,
    accessoriesDesignVersion: CURRENT_ACCESSORIES_DESIGN_VERSION,
    hero: { ...defaultAccessoriesPageConfig.hero, ...(incoming.hero || {}) },
    sections,
    categoryNavItems:
      Array.isArray(incoming.categoryNavItems) && incoming.categoryNavItems.length > 0
        ? incoming.categoryNavItems
        : defaultAccessoriesPageConfig.categoryNavItems,
    whatsNewSection: {
      ...defaultAccessoriesPageConfig.whatsNewSection,
      ...(incoming.whatsNewSection || {}),
      slides:
        Array.isArray(incoming.whatsNewSection?.slides) && incoming.whatsNewSection.slides.length > 0
          ? incoming.whatsNewSection.slides
          : defaultAccessoriesPageConfig.whatsNewSection.slides,
    },
    topPicksSection: {
      ...defaultAccessoriesPageConfig.topPicksSection,
      ...(incoming.topPicksSection || {}),
      tabs:
        Array.isArray(incoming.topPicksSection?.tabs) && incoming.topPicksSection.tabs.length > 0
          ? incoming.topPicksSection.tabs
          : defaultAccessoriesPageConfig.topPicksSection.tabs,
    },
    whyBuySection: {
      ...defaultAccessoriesPageConfig.whyBuySection,
      ...(incoming.whyBuySection || {}),
      cards:
        Array.isArray(incoming.whyBuySection?.cards) && incoming.whyBuySection.cards.length > 0
          ? incoming.whyBuySection.cards
          : defaultAccessoriesPageConfig.whyBuySection.cards,
    },
    directoryFooter: {
      ...defaultAccessoriesPageConfig.directoryFooter,
      ...(incoming.directoryFooter || {}),
      columns:
        Array.isArray(incoming.directoryFooter?.columns) && incoming.directoryFooter.columns.length > 0
          ? incoming.directoryFooter.columns
          : defaultAccessoriesPageConfig.directoryFooter.columns,
      footnotes:
        Array.isArray(incoming.directoryFooter?.footnotes) && incoming.directoryFooter.footnotes.length > 0
          ? incoming.directoryFooter.footnotes
          : defaultAccessoriesPageConfig.directoryFooter.footnotes,
    },
  };
};

const accessoriesPageStore = createCategoryPageCmsStore<AccessoriesPageConfig>({
  label: "Accessories Page",
  supabaseKey: "accessories_page",
  supabaseDraftKey: "accessories_page_draft",
  storageKey: "buyandsell_cms_accessories_page_v1",
  storageDraftKey: "buyandsell_cms_accessories_page_draft_v1",
  storageLocalPubKey: "buyandsell_cms_accessories_page_local_pub_v1",
  broadcastType: "accessories-page",
  defaultConfig: defaultAccessoriesPageConfig,
  mergeWithDefaults: mergeAccessoriesPageWithDefaults,
  notifyListeners,
});

export const getInitialAccessoriesPageContent = accessoriesPageStore.getInitial;
export const getInitialAccessoriesPageDraft = accessoriesPageStore.getInitialDraft;
export const fetchAccessoriesPageContent = accessoriesPageStore.fetchContent;
export const fetchAccessoriesPageDraft = accessoriesPageStore.fetchDraft;
export const saveAccessoriesPageDraft = accessoriesPageStore.saveDraft;
export const discardAccessoriesPageDraft = accessoriesPageStore.discardDraft;
export const saveAccessoriesPageContent = accessoriesPageStore.saveContent;

// ============================================================================
// APPLE-STYLE SHOP EXPERIENCE & INDEPENDENT UK USED CMS PERSISTENCE
// ============================================================================

export const mergeShopExperienceWithDefaults = (
  incoming?: Partial<ShopExperienceConfig> | null
): ShopExperienceConfig => {
  const src = incoming || {};
  const cats = {} as ShopExperienceConfig["categories"];
  for (const key of ["mac", "ipad", "iphone", "watch"] as ShopCategoryKey[]) {
    const defCat = defaultShopExperienceConfig.categories[key];
    const inCat = src.categories?.[key];
    cats[key] = {
      ...defCat,
      ...(inCat || {}),
      familyOrder:
        Array.isArray(inCat?.familyOrder) && inCat.familyOrder.length > 0
          ? inCat.familyOrder
          : defCat.familyOrder,
      hiddenFamilyIds: Array.isArray(inCat?.hiddenFamilyIds)
        ? inCat.hiddenFamilyIds
        : defCat.hiddenFamilyIds,
      curatedAccessorySlugs:
        Array.isArray(inCat?.curatedAccessorySlugs) && inCat.curatedAccessorySlugs.length > 0
          ? inCat.curatedAccessorySlugs
          : defCat.curatedAccessorySlugs,
      waysToBuyCards:
        Array.isArray(inCat?.waysToBuyCards) && inCat.waysToBuyCards.length > 0
          ? inCat.waysToBuyCards
          : defCat.waysToBuyCards,
    };
  }
  const inHv = src.homeViewShop;
  const mergedHomeViewShop = {
    ...defaultHomeViewShopConfig,
    ...(inHv || {}),
    dedicatedProductSlugs: Array.isArray(inHv?.dedicatedProductSlugs)
      ? inHv.dedicatedProductSlugs
      : defaultHomeViewShopConfig.dedicatedProductSlugs,
    ecosystemProductSlugs:
      Array.isArray(inHv?.ecosystemProductSlugs) && inHv.ecosystemProductSlugs.length > 0
        ? inHv.ecosystemProductSlugs
        : defaultHomeViewShopConfig.ecosystemProductSlugs,
    waysToBuyCards:
      Array.isArray(inHv?.waysToBuyCards) && inHv.waysToBuyCards.length > 0
        ? inHv.waysToBuyCards
        : defaultHomeViewShopConfig.waysToBuyCards,
  };
  return {
    version: Math.max(CURRENT_SHOP_EXPERIENCE_VERSION, Number(src.version || 0)),
    categories: cats,
    ukUsedOverrides:
      src.ukUsedOverrides && typeof src.ukUsedOverrides === "object"
        ? src.ukUsedOverrides
        : {},
    homeViewShop: mergedHomeViewShop,
    hasDraft: Boolean(src.hasDraft),
    updatedAt: src.updatedAt,
  };
};

const shopExperienceStore = createCategoryPageCmsStore<ShopExperienceConfig>({
  label: "Shop Experience & UK Used",
  supabaseKey: "shop_experience",
  supabaseDraftKey: "shop_experience_draft",
  storageKey: "buyandsell_cms_shop_experience_v1",
  storageDraftKey: "buyandsell_cms_shop_experience_draft_v1",
  storageLocalPubKey: "buyandsell_cms_shop_experience_local_pub_v1",
  broadcastType: "shop-experience",
  defaultConfig: defaultShopExperienceConfig,
  mergeWithDefaults: mergeShopExperienceWithDefaults,
  notifyListeners,
});

export const getInitialShopExperienceContent = shopExperienceStore.getInitial;
export const getInitialShopExperienceDraft = shopExperienceStore.getInitialDraft;
export const fetchShopExperienceContent = shopExperienceStore.fetchContent;
export const fetchShopExperienceDraft = shopExperienceStore.fetchDraft;
export const saveShopExperienceDraft = shopExperienceStore.saveDraft;
export const discardShopExperienceDraft = shopExperienceStore.discardDraft;
export const saveShopExperienceContent = shopExperienceStore.saveContent;

// ============================================================================
// PROMOTION FLYER IMAGE PRESENTATIONS (storefront_content key = 'promotion_presentations')
// ============================================================================
const sanitizePromotionPresentations = (
  raw?: PromotionFlyerPresentationMap | null
): PromotionFlyerPresentationMap => {
  if (!raw || typeof raw !== "object") return {};
  const next: PromotionFlyerPresentationMap = {};
  for (const [promoId, entry] of Object.entries(raw)) {
    if (!promoId || !entry || typeof entry !== "object") continue;
    const desktop = sanitizeImagePresentationForStorage(entry.desktop);
    const mobile = sanitizeImagePresentationForStorage(entry.mobile);
    if (desktop || mobile) {
      next[promoId] = {
        ...(desktop ? { desktop } : {}),
        ...(mobile ? { mobile } : {}),
      };
    }
  }
  return next;
};

export const getInitialPromotionPresentations = (): PromotionFlyerPresentationMap =>
  sanitizePromotionPresentations(
    readLocal<PromotionFlyerPresentationMap>(CMS_STORAGE_KEY_PROMOTION_PRESENTATIONS, {})
  );

export const savePromotionPresentations = async (
  map: PromotionFlyerPresentationMap
): Promise<PromotionFlyerPresentationMap> => {
  await assertAdminAal2();
  const clean = sanitizePromotionPresentations(map);
  assertNoTransientStorefrontUrls(clean, "Promotion Flyer Presentations");

  if (isLocalAdminActive()) {
    writeLocal(CMS_STORAGE_KEY_PROMOTION_PRESENTATIONS, clean);
    broadcastPublishedUpdate("storefront");
    notifyListeners();
    return clean;
  }

  const client = getSupabaseOrThrow();
  const savedAt = new Date().toISOString();
  const { error } = await client.from("storefront_content").upsert({
    key: "promotion_presentations",
    config: clean,
    updated_at: savedAt,
  });

  if (error) {
    throw new Error(
      `Failed to save promotion flyer image settings to Supabase (${error.message}, code: ${error.code || "ERR"}).`
    );
  }

  const { data: verifyPromoPres, error: verifyErr } = await client
    .from("storefront_content")
    .select("key, updated_at")
    .eq("key", "promotion_presentations")
    .maybeSingle();

  const expectedTs = Date.parse(savedAt);
  const actualTs = verifyPromoPres?.updated_at ? Date.parse(String(verifyPromoPres.updated_at)) : NaN;
  const tsMismatch =
    Number.isFinite(expectedTs) && Number.isFinite(actualTs) && Math.abs(actualTs - expectedTs) > 5000;

  if (verifyErr || !verifyPromoPres || tsMismatch) {
    throw new Error(
      `Promotion image settings write completed, but verification read failed (${
        verifyErr?.message || (tsMismatch ? "stale timestamp readback" : "empty row")
      }).`
    );
  }

  writeLocal(CMS_STORAGE_KEY_PROMOTION_PRESENTATIONS, clean);
  broadcastPublishedUpdate("storefront");
  notifyListeners();
  return clean;
};

export interface PublicStorefrontSlices {
  departments: Record<string, CategoryDepartmentConfig>;
  mainStore: MainStoreConfig;
  macPage: MacPageConfig;
  ipadPage: IpadPageConfig;
  iphonePage: IphonePageConfig;
  watchPage: WatchPageConfig;
  airpodsPage: AirpodsPageConfig;
  accessoriesPage: AccessoriesPageConfig;
  shopExperience: ShopExperienceConfig;
  promotionPresentations: PromotionFlyerPresentationMap;
}

const PUBLIC_STOREFRONT_KEYS = [
  "departments",
  "main_store",
  "mac_page",
  "ipad_page",
  "iphone_page",
  "watch_page",
  "airpods_page",
  "accessories_page",
  "shop_experience",
  "promotion_presentations",
] as const;

export const getInitialPublicStorefrontSlices = (): PublicStorefrontSlices => ({
  departments: getInitialStorefrontContent(),
  mainStore: getInitialMainStoreContent(),
  macPage: getInitialMacPageContent(),
  ipadPage: getInitialIpadPageContent(),
  iphonePage: getInitialIphonePageContent(),
  watchPage: getInitialWatchPageContent(),
  airpodsPage: getInitialAirpodsPageContent(),
  accessoriesPage: getInitialAccessoriesPageContent(),
  shopExperience: getInitialShopExperienceContent(),
  promotionPresentations: getInitialPromotionPresentations(),
});

/**
 * Fetches ALL 9 published storefront_content rows in ONE single Supabase query
 * instead of 9 concurrent requests (cutting HTTP/CORS roundtrips by ~9x and
 * preventing timeout fallbacks to stale localStorage).
 */
export const fetchAllPublicStorefrontSlices = async (): Promise<PublicStorefrontSlices> => {
  const initial = getInitialPublicStorefrontSlices();
  if (!supabase || isLocalAdminActive()) {
    return initial;
  }

  try {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("key, config")
      .in("key", [...PUBLIC_STOREFRONT_KEYS]);

    if (error || !Array.isArray(data)) {
      return initial;
    }

    const byKey = new Map<string, unknown>();
    for (const row of data) {
      if (row && typeof row.key === "string" && row.config) {
        byKey.set(row.key, row.config);
      }
    }

    const departments = byKey.has("departments")
      ? (() => {
          const merged = mergeStorefrontWithDefaults(
            byKey.get("departments") as Record<string, CategoryDepartmentConfig>
          );
          writeLocal(CMS_STORAGE_KEY_STOREFRONT, merged);
          return merged;
        })()
      : initial.departments;

    const mainStore = byKey.has("main_store")
      ? (() => {
          const merged = mergeMainStoreWithDefaults(
            byKey.get("main_store") as Partial<MainStoreConfig>
          );
          writeLocal(CMS_STORAGE_KEY_MAIN_STORE, merged);
          return merged;
        })()
      : initial.mainStore;

    const macPage = byKey.has("mac_page")
      ? (() => {
          const merged = mergeMacPageWithDefaults(
            byKey.get("mac_page") as Partial<MacPageConfig>
          );
          writeLocal(CMS_STORAGE_KEY_MAC_PAGE, merged);
          return merged;
        })()
      : initial.macPage;

    const ipadPage = byKey.has("ipad_page")
      ? (() => {
          const merged = mergeIpadPageWithDefaults(
            byKey.get("ipad_page") as Partial<IpadPageConfig>
          );
          writeLocal(CMS_STORAGE_KEY_IPAD_PAGE, merged);
          return merged;
        })()
      : initial.ipadPage;

    const iphonePage = byKey.has("iphone_page")
      ? iphonePageStore.applyRemoteConfig(byKey.get("iphone_page") as Partial<IphonePageConfig>)
      : initial.iphonePage;

    const watchPage = byKey.has("watch_page")
      ? watchPageStore.applyRemoteConfig(byKey.get("watch_page") as Partial<WatchPageConfig>)
      : initial.watchPage;

    const airpodsPage = byKey.has("airpods_page")
      ? airpodsPageStore.applyRemoteConfig(byKey.get("airpods_page") as Partial<AirpodsPageConfig>)
      : initial.airpodsPage;

    const accessoriesPage = byKey.has("accessories_page")
      ? accessoriesPageStore.applyRemoteConfig(
          byKey.get("accessories_page") as Partial<AccessoriesPageConfig>
        )
      : initial.accessoriesPage;

    const shopExperience = byKey.has("shop_experience")
      ? shopExperienceStore.applyRemoteConfig(
          byKey.get("shop_experience") as Partial<ShopExperienceConfig>
        )
      : initial.shopExperience;

    const promotionPresentations = byKey.has("promotion_presentations")
      ? (() => {
          const clean = sanitizePromotionPresentations(
            byKey.get("promotion_presentations") as PromotionFlyerPresentationMap
          );
          writeLocal(CMS_STORAGE_KEY_PROMOTION_PRESENTATIONS, clean);
          return clean;
        })()
      : initial.promotionPresentations;

    return {
      departments,
      mainStore,
      macPage,
      ipadPage,
      iphonePage,
      watchPage,
      airpodsPage,
      accessoriesPage,
      shopExperience,
      promotionPresentations,
    };
  } catch {
    return initial;
  }
};

// Cascades replaced media URLs to homepage content and storefront departments
async function cascadeMediaUrlUpdate(
  oldItem: MediaItem,
  newItem: MediaItem,
  updates: { alt?: string }
): Promise<void> {
  if (newItem.url === oldItem.url) return;

  try {
    // 1. Homepage content cascade (heroes, tiles, service flyers)
    const currentHomepage = await fetchHomepageContent();
    let homepageChanged = false;

    const updatedHeroes = currentHomepage.heroes.map((hero) => {
      let heroUpdated = false;
      let newImage = hero.image;
      let newMobile = hero.mobileImage;

      const isDesktopMatch =
        hero.image === oldItem.url ||
        (oldItem.id === "media-hero-iphone18" && hero.id === "iphone-18-pro") ||
        (oldItem.id.startsWith("media-hero-") && !oldItem.id.endsWith("-mobile") && hero.id === oldItem.id.replace("media-hero-", ""));

      const isMobileMatch =
        hero.mobileImage === oldItem.url ||
        (oldItem.id === "media-hero-iphone18-mobile" && hero.id === "iphone-18-pro") ||
        (oldItem.id.startsWith("media-hero-") && oldItem.id.endsWith("-mobile") && hero.id === oldItem.id.replace("media-hero-", "").replace("-mobile", ""));

      if (isDesktopMatch) {
        newImage = newItem.url;
        heroUpdated = true;
      }
      if (isMobileMatch) {
        newMobile = newItem.url;
        heroUpdated = true;
      }
      if (heroUpdated) {
        homepageChanged = true;
        return {
          ...hero,
          image: newImage,
          mobileImage: newMobile,
          alt: updates.alt !== undefined ? updates.alt.trim() : hero.alt,
        };
      }
      return hero;
    });

    const updatedTiles = currentHomepage.tiles.map((tile) => {
      if (
        tile.image === oldItem.url ||
        (oldItem.id === "media-tile-ipad-air" && tile.id === "ipad-air") ||
        (oldItem.id === "media-product-ipad-air-white" && tile.id === "ipad-air") ||
        (oldItem.id.startsWith("media-tile-") && tile.id === oldItem.id.replace("media-tile-", ""))
      ) {
        homepageChanged = true;
        return {
          ...tile,
          image: newItem.url,
          alt: updates.alt !== undefined ? updates.alt.trim() : tile.alt,
        };
      }
      return tile;
    });

    const updatedFlyers = (currentHomepage.serviceFlyers || []).map((flyer) => {
      if (
        flyer.image === oldItem.url ||
        (oldItem.id.startsWith("media-flyer-") && flyer.id === oldItem.id.replace("media-flyer-", ""))
      ) {
        homepageChanged = true;
        return {
          ...flyer,
          image: newItem.url,
          alt: updates.alt !== undefined ? updates.alt.trim() : flyer.alt,
        };
      }
      return flyer;
    });

    const updatedCustomSections = (currentHomepage.customSections || []).map((cs) => {
      let csChanged = false;
      const image = cs.image === oldItem.url ? ((csChanged = true), newItem.url) : cs.image;
      const mobileImage = cs.mobileImage === oldItem.url ? ((csChanged = true), newItem.url) : cs.mobileImage;
      const backgroundImage = cs.backgroundImage === oldItem.url ? ((csChanged = true), newItem.url) : cs.backgroundImage;
      const galleryImages = cs.galleryImages?.map((gi) => {
        if (gi.src === oldItem.url) {
          csChanged = true;
          return { ...gi, src: newItem.url, alt: updates.alt !== undefined ? updates.alt.trim() : gi.alt };
        }
        return gi;
      });
      if (csChanged) {
        homepageChanged = true;
        return { ...cs, image, mobileImage, backgroundImage, galleryImages };
      }
      return cs;
    });

    if (homepageChanged) {
      await saveHomepageContent({
        ...currentHomepage,
        heroes: updatedHeroes,
        tiles: updatedTiles,
        customSections: updatedCustomSections,
        serviceFlyers: updatedFlyers,
      });
    }

    // 2. Storefront content cascade (department featured cards and accessory overrides)
    const currentStorefront = await fetchStorefrontContent();
    let storefrontChanged = false;
    const updatedStorefront: Record<string, CategoryDepartmentConfig> = {};

    for (const [deptKey, dept] of Object.entries(currentStorefront)) {
      const updatedCards = dept.featuredCards.map((card) => {
        if (
          card.image === oldItem.url ||
          (oldItem.id === "media-tile-ipad-air" && card.id.includes("ipad-air")) ||
          (oldItem.id === "media-product-ipad-air-colors" && (card.image.includes("ipad-air-colors") || card.id.includes("ipad-air"))) ||
          (oldItem.id && card.id && (card.id === oldItem.id || oldItem.id.endsWith(card.id)))
        ) {
          storefrontChanged = true;
          return {
            ...card,
            image: newItem.url,
            alt: updates.alt !== undefined ? updates.alt.trim() : card.alt,
          };
        }
        return card;
      });

      const updatedOverrides = { ...(dept.accessoryOverrides || {}) };
      for (const [accSlug, override] of Object.entries(updatedOverrides)) {
        if (override.image === oldItem.url || oldItem.id.includes(accSlug) || oldItem.filename.includes(accSlug)) {
          storefrontChanged = true;
          updatedOverrides[accSlug] = {
            ...override,
            image: newItem.url,
            alt: updates.alt !== undefined ? updates.alt.trim() : override.alt,
          };
        }
      }

      updatedStorefront[deptKey] = {
        ...dept,
        featuredCards: updatedCards,
        accessoryOverrides: updatedOverrides,
      };
    }

    if (storefrontChanged) {
      await saveStorefrontContent(updatedStorefront);
    }

    // 2b. Main Store page content cascade (all built-in & v3 editorial slots)
    const currentMainStore = await fetchMainStoreContent();
    let mainStoreChanged = false;
    const replaceImageField = <T extends { image?: string; alt?: string }>(items?: T[]): T[] | undefined =>
      items?.map((item) => {
        if (item.image === oldItem.url) {
          mainStoreChanged = true;
          return {
            ...item,
            image: newItem.url,
            alt: updates.alt !== undefined ? updates.alt.trim() : item.alt,
          };
        }
        return item;
      });

    const nextHeroConfig = currentMainStore.heroConfig
      ? currentMainStore.heroConfig.emblemImage === oldItem.url
        ? ((mainStoreChanged = true),
          {
            ...currentMainStore.heroConfig,
            emblemImage: newItem.url,
            emblemAlt:
              updates.alt !== undefined ? updates.alt.trim() : currentMainStore.heroConfig.emblemAlt,
          })
        : currentMainStore.heroConfig
      : undefined;

    const nextFamilies = replaceImageField(currentMainStore.productFamilies) || currentMainStore.productFamilies;
    const nextLatest = replaceImageField(currentMainStore.latestCards) || currentMainStore.latestCards;
    const nextFeaturedEd = replaceImageField(currentMainStore.featuredEditorialCards);
    const nextFeaturedProducts = replaceImageField(currentMainStore.featuredProductItems);
    const nextCategories = replaceImageField(currentMainStore.categoryCards) || currentMainStore.categoryCards;
    const nextMore = replaceImageField(currentMainStore.moreToLoveCards) || currentMainStore.moreToLoveCards;
    const nextAccEd = replaceImageField(currentMainStore.accessoriesEditorialCards);
    const nextAccessories = replaceImageField(currentMainStore.accessories) || currentMainStore.accessories;
    const nextDiffItems = replaceImageField(currentMainStore.differenceItems);
    const nextAudioEd = replaceImageField(currentMainStore.audioEditorialCards);
    const nextAudioItems = replaceImageField(currentMainStore.audioItems);
    const nextColorEd = replaceImageField(currentMainStore.colorfulEditorialCards);
    const nextColorItems = replaceImageField(currentMainStore.colorfulItems);
    const nextHelpCards = replaceImageField(currentMainStore.helpCards);
    const nextSections = currentMainStore.sections?.map((sec) => {
      let changed = false;
      const desktopImage = sec.desktopImage === oldItem.url ? ((changed = true), newItem.url) : sec.desktopImage;
      const mobileImage = sec.mobileImage === oldItem.url ? ((changed = true), newItem.url) : sec.mobileImage;
      if (changed) {
        mainStoreChanged = true;
        return { ...sec, desktopImage, mobileImage };
      }
      return sec;
    });

    if (mainStoreChanged) {
      await saveMainStoreContent({
        ...currentMainStore,
        heroConfig: nextHeroConfig,
        sections: nextSections,
        productFamilies: nextFamilies,
        latestCards: nextLatest,
        featuredEditorialCards: nextFeaturedEd,
        featuredProductItems: nextFeaturedProducts,
        categoryCards: nextCategories,
        moreToLoveCards: nextMore,
        accessoriesEditorialCards: nextAccEd,
        accessories: nextAccessories,
        differenceItems: nextDiffItems,
        audioEditorialCards: nextAudioEd,
        audioItems: nextAudioItems,
        colorfulEditorialCards: nextColorEd,
        colorfulItems: nextColorItems,
        helpCards: nextHelpCards,
      });
    }

    // 2c. Mac Page content cascade
    try {
      const currentMacPage = await fetchMacPageContent();
      let macPageChanged = false;
      const replaceMacImg = <T extends { image?: string; alt?: string }>(items: T[]): T[] =>
        items.map((item) => {
          if (item.image === oldItem.url) {
            macPageChanged = true;
            return {
              ...item,
              image: newItem.url,
              alt: updates.alt !== undefined ? updates.alt.trim() : item.alt,
            };
          }
          return item;
        });

      const nextChapterNav = replaceMacImg(currentMacPage.chapterNavItems);
      const nextLineupCards = replaceMacImg(currentMacPage.lineupSection.cards);
      const nextWhyCards = replaceMacImg(currentMacPage.whyShopSection.cards);
      const nextSwitchCards = replaceMacImg(currentMacPage.switchToMacSection.cards);
      const nextEssentialCards = replaceMacImg(currentMacPage.macEssentialsSection.cards);
      const nextEcoItems = replaceMacImg(currentMacPage.ecosystemSection.items);
      const nextHelpChoose =
        currentMacPage.helpMeChoose.image === oldItem.url
          ? ((macPageChanged = true),
            {
              ...currentMacPage.helpMeChoose,
              image: newItem.url,
              alt: updates.alt !== undefined ? updates.alt.trim() : currentMacPage.helpMeChoose.alt,
            })
          : currentMacPage.helpMeChoose;
      const nextMacSections = currentMacPage.sections.map((sec) => {
        let changed = false;
        const desktopImage = sec.desktopImage === oldItem.url ? ((changed = true), newItem.url) : sec.desktopImage;
        const mobileImage = sec.mobileImage === oldItem.url ? ((changed = true), newItem.url) : sec.mobileImage;
        if (changed) {
          macPageChanged = true;
          return { ...sec, desktopImage, mobileImage };
        }
        return sec;
      });

      if (macPageChanged) {
        await saveMacPageContent({
          ...currentMacPage,
          sections: nextMacSections,
          chapterNavItems: nextChapterNav,
          lineupSection: { ...currentMacPage.lineupSection, cards: nextLineupCards },
          whyShopSection: { ...currentMacPage.whyShopSection, cards: nextWhyCards },
          helpMeChoose: nextHelpChoose,
          switchToMacSection: { ...currentMacPage.switchToMacSection, cards: nextSwitchCards },
          macEssentialsSection: { ...currentMacPage.macEssentialsSection, cards: nextEssentialCards },
          ecosystemSection: { ...currentMacPage.ecosystemSection, items: nextEcoItems },
        });
      }
    } catch {
      // Non-blocking cascade
    }

    // 2d. iPad Page content cascade
    try {
      const currentIpadPage = await fetchIpadPageContent();
      let ipadPageChanged = false;
      const replaceIpadImg = <T extends { image?: string; alt?: string }>(items: T[]): T[] =>
        items.map((item) => {
          if (item.image === oldItem.url) {
            ipadPageChanged = true;
            return {
              ...item,
              image: newItem.url,
              alt: updates.alt !== undefined ? updates.alt.trim() : item.alt,
            };
          }
          return item;
        });

      const nextChapterNav = replaceIpadImg(currentIpadPage.chapterNavItems);
      const nextLineupCards = replaceIpadImg(currentIpadPage.lineupSection.cards);
      const nextWhyCards = replaceIpadImg(currentIpadPage.whyShopSection.cards);
      const nextEssentialCards = replaceIpadImg(currentIpadPage.essentialsSection.cards);
      const nextEcoItems = replaceIpadImg(currentIpadPage.ecosystemSection.items);
      const nextIpadSections = currentIpadPage.sections.map((sec) => {
        let changed = false;
        const desktopImage = sec.desktopImage === oldItem.url ? ((changed = true), newItem.url) : sec.desktopImage;
        const mobileImage = sec.mobileImage === oldItem.url ? ((changed = true), newItem.url) : sec.mobileImage;
        if (changed) {
          ipadPageChanged = true;
          return { ...sec, desktopImage, mobileImage };
        }
        return sec;
      });

      if (ipadPageChanged) {
        await saveIpadPageContent({
          ...currentIpadPage,
          sections: nextIpadSections,
          chapterNavItems: nextChapterNav,
          lineupSection: { ...currentIpadPage.lineupSection, cards: nextLineupCards },
          whyShopSection: { ...currentIpadPage.whyShopSection, cards: nextWhyCards },
          essentialsSection: { ...currentIpadPage.essentialsSection, cards: nextEssentialCards },
          ecosystemSection: { ...currentIpadPage.ecosystemSection, items: nextEcoItems },
        });
      }
    } catch {
      // Non-blocking cascade
    }

    // 2e. Deep URL cascade for iPhone, Watch, AirPods, Accessories, and Shop Experience pages
    const replaceDeepUrl = <T,>(node: T): { value: T; changed: boolean } => {
      let changed = false;
      const walk = (curr: unknown): unknown => {
        if (typeof curr === "string") {
          if (curr === oldItem.url) {
            changed = true;
            return newItem.url;
          }
          return curr;
        }
        if (Array.isArray(curr)) {
          return curr.map(walk);
        }
        if (curr && typeof curr === "object") {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(curr as Record<string, unknown>)) {
            out[k] = walk(v);
          }
          return out;
        }
        return curr;
      };
      return { value: walk(node) as T, changed };
    };

    try {
      const cur = await fetchIphonePageContent();
      const res = replaceDeepUrl(cur);
      if (res.changed) await saveIphonePageContent(res.value);
    } catch {
      // Non-blocking cascade
    }
    try {
      const cur = await fetchWatchPageContent();
      const res = replaceDeepUrl(cur);
      if (res.changed) await saveWatchPageContent(res.value);
    } catch {
      // Non-blocking cascade
    }
    try {
      const cur = await fetchAirpodsPageContent();
      const res = replaceDeepUrl(cur);
      if (res.changed) await saveAirpodsPageContent(res.value);
    } catch {
      // Non-blocking cascade
    }
    try {
      const cur = await fetchAccessoriesPageContent();
      const res = replaceDeepUrl(cur);
      if (res.changed) await saveAccessoriesPageContent(res.value);
    } catch {
      // Non-blocking cascade
    }
    try {
      const cur = await fetchShopExperienceContent();
      const res = replaceDeepUrl(cur);
      if (res.changed) await saveShopExperienceContent(res.value);
    } catch {
      // Non-blocking cascade
    }

    // 3. Products table cascade (update any product referencing this image in Supabase)
    if (supabase) {
      try {
        const { data: dbProducts } = await supabase
          .from("products")
          .select("id, images");

        if (dbProducts) {
          for (const prod of dbProducts) {
            const rawImages = Array.isArray(prod.images) ? prod.images : [];
            let prodChanged = false;
            const nextImages = rawImages.map((img: { src?: string; alt?: string }) => {
              if (img?.src === oldItem.url) {
                prodChanged = true;
                return {
                  ...img,
                  src: newItem.url,
                  alt: updates.alt !== undefined ? updates.alt.trim() : img.alt,
                };
              }
              return img;
            });

            if (prodChanged) {
              await supabase
                .from("products")
                .update({ images: nextImages, updated_at: new Date().toISOString() })
                .eq("id", prod.id);
            }
          }
        }
      } catch (prodCascadeErr) {
        console.warn("Product image cascade update failed:", prodCascadeErr);
      }
    }
  } catch (cascadeErr) {
    console.warn("Cascade URL update to content failed:", cascadeErr);
  }
}

