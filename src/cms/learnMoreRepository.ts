import { assertAdminAal2, isLocalAdminActive, isPreviewMode } from "../admin/adminAuthorization";
import { editorialStories, type EditorialStory } from "../catalog/editorialStories";
import { getLearnMoreInteractiveExperience, learnMoreInteractiveExperiences, type LearnMoreInteractiveExperience } from "../catalog/learnMoreModules";
import { defaultEditorialShowcases } from "../catalog/minimalEditorialSections";
import { getProductFamily, productBuyPath, productStories, type ProductFamilyKey, type ProductStoryDefinition } from "../catalog/productExperience";
import { seedCatalog } from "../catalog/productCatalog";
import { iphone18ProEducation, type IphoneEducationContent } from "../data/iphone18ProEducation";
import { macStudioStory, type MacStudioStory } from "../data/macStudioStory";
import {
  getLocalStagedMediaRecord,
  isLocalMediaUri,
  validateLocalMediaFile,
  type LocalMediaKind,
  type LocalStagedMediaRecord,
} from "./localMediaStore";
import { getSupabaseOrThrow, supabase } from "../lib/supabase";
import type { Product } from "../types/product";
import { localCatalogueImageBySlug } from "../utils/catalogueProductImages";
import { broadcastPublishedUpdate } from "../utils/imageVersioning";
import { localPremiumImageBySlug, resolveAdminProductImage } from "../utils/productImages";
import type { ImagePresentationConfig } from "./types";

export type LearnMoreSectionType =
  | "text-image"
  | "large-image"
  | "gallery"
  | "video"
  | "highlights"
  | "finishes"
  | "camera"
  | "performance"
  | "battery"
  | "specifications"
  | "comparison"
  | "cta"
  | "feature-cards"
  | "hardware-close-up"
  | "scroll-reveal"
  | "sticky-story"
  | "full-bleed";

export interface LearnMoreSectionItem {
  label: string;
  value: string;
  description?: string;
  image?: string;
}

export interface LearnMoreSection {
  id: string;
  internalName?: string;
  type: LearnMoreSectionType;
  enabled: boolean;
  placement?: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  body: string;
  supportingText?: string;
  backgroundColor?: "white" | "soft-gray" | "dark" | string;
  backgroundGradient?: string;
  tone?: "light" | "dark";
  spacing?: "compact" | "normal" | "spacious";
  containerMode?: "contained" | "full-width";
  textAlignment?: "left" | "center" | "right";
  layout?: "split-left" | "split-right" | "stacked" | "grid-2" | "grid-3" | "carousel" | "full-width";
  animationPreset?: "fade" | "slide-up" | "zoom" | "none";
  image?: string;
  mobileImage?: string;
  images?: string[];
  galleryCaptions?: string[];
  galleryImagePresentations?: Array<ImagePresentationConfig | undefined>;
  galleryAutoplay?: boolean;
  galleryAutoplayMs?: number;
  galleryShowThumbnails?: boolean;
  galleryShowCounter?: boolean;
  galleryShowDots?: boolean;
  alt?: string;
  fit?: "contain" | "cover";
  position?: string;
  mobilePosition?: string;
  frameAspectRatio?: number;
  imagePresentation?: ImagePresentationConfig;
  video?: string;
  mobileVideo?: string;
  poster?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  buttonLabel?: string;
  buttonTo?: string;
  items?: LearnMoreSectionItem[];
  itemImagePresentations?: Array<ImagePresentationConfig | undefined>;
}

export function sectionsAt(
  sections: LearnMoreSection[],
  placement: string,
  handledPlacements?: string[]
): LearnMoreSection[] {
  if (placement === "end" && handledPlacements && handledPlacements.length > 0) {
    const handledSet = new Set(handledPlacements);
    return sections.filter((section) => {
      const p = section.placement || "end";
      return p === "end" || !handledSet.has(p);
    });
  }
  return sections.filter((section) => (section.placement || "end") === placement);
}

export type LearnMoreContent =
  | { kind: "editorial"; story: EditorialStory; sections: LearnMoreSection[]; education?: IphoneEducationContent; isEmptyPage?: boolean; heroPresentation?: ImagePresentationConfig }
  | { kind: "catalog"; story: ProductStoryDefinition; sections: LearnMoreSection[]; isEmptyPage?: boolean; heroPresentation?: ImagePresentationConfig }
  | { kind: "mac-studio"; story: MacStudioStory; sections: LearnMoreSection[]; isEmptyPage?: boolean; heroPresentation?: ImagePresentationConfig };

const validContent = (value: unknown, id: string): value is LearnMoreContent => {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LearnMoreContent>;
  return (item.kind === "editorial" || item.kind === "catalog" || item.kind === "mac-studio") &&
    item.story?.slug === id && Array.isArray(item.sections);
};

export function refreshBundledStoryAssets<T>(published: T, current: T): T {
  if (Array.isArray(published) && Array.isArray(current)) {
    return published.map((item, index) => {
      const record = item && typeof item === "object" ? item as Record<string, unknown> : null;
      const identity = record?.id ?? record?.label;
      const match = identity === undefined ? current[index] : current.find((candidate) =>
        candidate && typeof candidate === "object" &&
        ((candidate as Record<string, unknown>).id ?? (candidate as Record<string, unknown>).label) === identity);
      return refreshBundledStoryAssets(item, match);
    }) as T;
  }
  if (published && current && typeof published === "object" && typeof current === "object") {
    return Object.fromEntries(Object.entries(published).map(([key, value]) => {
      if (
        (key === "src" || key === "image" || key === "mobileImage" || key === "poster" || key === "video" || key === "mobileVideo") &&
        typeof value === "string" &&
        value.trim() !== ""
      ) {
        const publishedStr = value.trim();
        const currentStr = typeof (current as Record<string, unknown>)?.[key] === "string"
          ? ((current as Record<string, unknown>)[key] as string).trim() : "";
        const isStaleBundledHash =
          (published as Record<string, unknown>).cmsAssetOverride !== true &&
          publishedStr.startsWith("/assets/") &&
          Boolean(currentStr);
        if (isStaleBundledHash) {
          return [key, currentStr];
        }
        const isLegacyWatch12Poster =
          key === "poster" &&
          (publishedStr === "/products/homepage/watch-series-12.webp" ||
            publishedStr === "/products/campaigns/watch-series-12-product.webp" ||
            publishedStr.includes("watch-series-12.webp"));
        if (isLegacyWatch12Poster && currentStr) {
          return [key, currentStr];
        }
        const isExplicitCmsMedia =
          (published as Record<string, unknown>).cmsAssetOverride === true ||
          publishedStr.startsWith("http://") ||
          publishedStr.startsWith("https://") ||
          publishedStr.startsWith("data:") ||
          publishedStr.startsWith("local-media://") ||
          publishedStr.includes("/storage/v1/object/");
        if (isExplicitCmsMedia) {
          return [key, publishedStr];
        }
        const isUpgradedBundledStatic =
          Boolean(currentStr) &&
          publishedStr !== currentStr &&
          (publishedStr.startsWith("/products/") || publishedStr.startsWith("/assets/"));
        if (isUpgradedBundledStatic) {
          return [key, currentStr];
        }
        if (publishedStr !== currentStr) {
          return [key, publishedStr];
        }
      }
      return [
        key,
        key === "src" && (published as Record<string, unknown>).cmsAssetOverride === true
          ? value
          : refreshBundledStoryAssets(value, (current as Record<string, unknown>)[key]),
      ];
    })) as T;
  }
  if (typeof published === "string" && published.startsWith("/assets/") && typeof current === "string" && current.startsWith("/assets/")) {
    return current as T;
  }
  return published;
}

export function mergeLearnMoreWithBundled(
  saved: LearnMoreContent,
  resolvedSlug?: string
): LearnMoreContent {
  if (!saved) return saved;
  const slug = (resolvedSlug || saved.story?.slug || "").trim().toLowerCase();

  if (saved.kind === "editorial") {
    const bundled = editorialStories[slug] || editorialStories[saved.story.slug];
    if (!bundled) return saved;

    const refreshed = refreshBundledStoryAssets(saved.story, bundled);

    const hasCmsHighlights =
      Boolean(saved.story.cmsHighlightsManaged) ||
      (saved.story.highlights || []).some(
        (h) =>
          h?.image?.cmsAssetOverride === true ||
          Boolean(h?.image?.src && (h.image.src.includes("/storage/v1/object/") || isLocalMediaUri(h.image.src)))
      );

    const hasCmsChapters =
      Boolean(saved.story.cmsChaptersManaged) ||
      (saved.story.chapters || []).some(
        (ch) =>
          ch?.image?.cmsAssetOverride === true ||
          Boolean(ch?.image?.src && (ch.image.src.includes("/storage/v1/object/") || isLocalMediaUri(ch.image.src)))
      );

    const mergedHighlights =
      hasCmsHighlights && Array.isArray(refreshed.highlights) && refreshed.highlights.length > 0
        ? refreshed.highlights
        : bundled.highlights.length > 0
        ? bundled.highlights
        : refreshed.highlights || [];

    const mergedChapters =
      hasCmsChapters && Array.isArray(refreshed.chapters) && refreshed.chapters.length > 0
        ? refreshed.chapters
        : bundled.chapters.length > 0
        ? bundled.chapters
        : refreshed.chapters || [];

    const mergedFinalImage =
      refreshed.finalImage?.cmsAssetOverride === true || refreshed.finalImage?.src
        ? refreshed.finalImage
        : bundled.finalImage;

    const mergedInformation =
      (saved.story.cmsInformationManaged || hasCmsChapters) && refreshed.information?.items?.length
        ? refreshed.information
        : bundled.information?.items?.length
        ? bundled.information
        : refreshed.information;

    const bundledInteractive = getLearnMoreInteractiveExperience(slug);
    const mergedInteractive: LearnMoreInteractiveExperience | undefined =
      saved.story.cmsInteractiveManaged
        ? saved.story.interactive
          ? bundledInteractive
            ? refreshBundledStoryAssets(saved.story.interactive, bundledInteractive)
            : saved.story.interactive
          : undefined
        : saved.story.interactive
        ? bundledInteractive
          ? {
              ...structuredClone(bundledInteractive),
              ...refreshBundledStoryAssets(saved.story.interactive, bundledInteractive),
            }
          : saved.story.interactive
        : bundledInteractive
        ? structuredClone(bundledInteractive)
        : undefined;

    return {
      ...saved,
      story: {
        ...refreshed,
        highlights: mergedHighlights,
        chapters: mergedChapters,
        finalImage: mergedFinalImage,
        information: mergedInformation,
        ...(mergedInteractive ? { interactive: mergedInteractive } : {}),
      },
    };
  }

  if (saved.kind === "mac-studio") {
    const refreshedMac = refreshBundledStoryAssets(saved.story, macStudioStory);
    const mergedPanels = (refreshedMac.panels || []).map((panel, idx) => {
      const bundledPanel =
        macStudioStory.panels.find((bp) => bp.id === panel.id) || macStudioStory.panels[idx];
      if (!panel.image?.src && bundledPanel?.image) {
        return { ...panel, image: structuredClone(bundledPanel.image) };
      }
      return panel;
    });
    return {
      ...saved,
      story: {
        ...refreshedMac,
        panels: mergedPanels,
      },
    };
  }

  if (saved.kind === "catalog") {
    const bundledCatalog = productStories.find((s) => s.slug === slug || s.slug === saved.story.slug);
    if (!bundledCatalog) return saved;
    return {
      ...saved,
      story: refreshBundledStoryAssets(saved.story, bundledCatalog),
    };
  }

  return saved;
}

export function isUnwantedAiAsset(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const lower = url.toLowerCase();
  return (
    lower.includes("iphone-18-pro-coffee.webp") ||
    lower.includes("macbook-pro-cinematic.webp") ||
    lower.includes("macbook-air-cinematic.webp") ||
    lower.includes("ipad-pro-cinematic.webp")
  );
}

export function normalizeLearnMoreContent(content: LearnMoreContent, id?: string): LearnMoreContent {
  if (!content) return content;
  const pageId = id || content.story?.slug;
  const normalized = structuredClone(content);

  if (normalized.kind === "editorial" && normalized.story) {
    // Upgrade legacy Apple Home View pre-order buy path to the new dedicated /shop/buy-home-view route
    if (
      (pageId === "apple-home-view" || normalized.story.slug === "apple-home-view") &&
      (!normalized.story.buyPath ||
        normalized.story.buyPath.toLowerCase().startsWith("/pre-order?device=apple%20homeview") ||
        normalized.story.buyPath.toLowerCase().includes("buy-home view"))
    ) {
      normalized.story.buyPath = "/shop/buy-home-view";
      if (normalized.story.buyLabel === "Reserve / Buy") {
        normalized.story.buyLabel = "Buy";
      }
    }
    // TASK 4: Apple Watch Series 12 cinematic showcase is strictly removed from Admin and Public
    if (pageId === "apple-watch-series-12" || normalized.story.slug === "apple-watch-series-12") {
      delete normalized.story.cinematicVideo;
    }
    // Cleanse any legacy unwanted AI imagery from story hero, highlights, chapters, and finalImage
    const cleanFallbackAsset = (fallbackSlug: string): string => {
      if (fallbackSlug === "macbook-pro") return "/products/catalogue/macbook-pro-14-m4.webp";
      if (fallbackSlug === "macbook-air") return "/products/catalogue/macbook-air-13-m4.webp";
      if (fallbackSlug === "ipad-pro") return "/products/catalogue/ipad-pro-11-m4.webp";
      return localCatalogueImageBySlug[fallbackSlug] || "";
    };
    if (normalized.story.hero?.src && isUnwantedAiAsset(normalized.story.hero.src)) {
      normalized.story.hero.src = cleanFallbackAsset(pageId);
    }
    if (normalized.story.finalImage?.src && isUnwantedAiAsset(normalized.story.finalImage.src)) {
      normalized.story.finalImage.src = cleanFallbackAsset(pageId);
    }
    if (Array.isArray(normalized.story.highlights)) {
      for (const hl of normalized.story.highlights) {
        if (hl?.image?.src && isUnwantedAiAsset(hl.image.src)) {
          hl.image.src = cleanFallbackAsset(pageId);
        }
      }
    }
    if (Array.isArray(normalized.story.chapters)) {
      for (const ch of normalized.story.chapters) {
        if (ch?.image?.src && isUnwantedAiAsset(ch.image.src)) {
          ch.image.src = cleanFallbackAsset(pageId);
        }
      }
    }
  }

  if (Array.isArray(normalized.sections)) {
    // Safeguard: never allow accidental Mac Neo / "MEET MAC NEO" sections to leak onto the iPhone Learn More page
    if (pageId === "iphone" || normalized.story?.slug === "iphone") {
      normalized.sections = normalized.sections.filter((section) => {
        const hay = `${section.eyebrow || ""} ${section.title || ""} ${section.internalName || ""} ${section.buttonTo || ""}`.toLowerCase();
        const isAccidentalMacNeo =
          hay.includes("meet mac neo") ||
          hay.includes("macbook-neo") ||
          hay.includes("macbook neo") ||
          hay.includes("mac neo");
        return !isAccidentalMacNeo;
      });
    }
    for (const section of normalized.sections) {
      if (typeof section.title === "string" && /\s+\(Copy\)$/i.test(section.title)) {
        section.title = section.title.replace(/\s+\(Copy\)$/i, "").trim();
      }
      if (pageId === "apple-watch-series-12" || normalized.story?.slug === "apple-watch-series-12") {
        if (
          section.poster === "/products/homepage/watch-series-12.webp" ||
          section.poster === "/products/campaigns/watch-series-12-product.webp" ||
          (typeof section.poster === "string" && section.poster.includes("watch-series-12.webp"))
        ) {
          section.poster = "/products/campaigns/watch-series-12-cinematic.webp";
        }
      }
      // Cleanse any legacy unwanted AI imagery from section image
      if (section.image && isUnwantedAiAsset(section.image)) {
        if (pageId === "macbook-pro") section.image = "/products/catalogue/macbook-pro-14-m4.webp";
        else if (pageId === "macbook-air") section.image = "/products/catalogue/macbook-air-13-m4.webp";
        else if (pageId === "ipad-pro") section.image = "/products/catalogue/ipad-pro-11-m4.webp";
        else section.image = localCatalogueImageBySlug[pageId] || "";
      }
    }
  }

  return normalized;
}

export interface LearnMoreRevision {
  id: string;
  page_id: string;
  revision_number: number;
  content: LearnMoreContent;
  notes?: string;
  author_id?: string;
  author_email?: string;
  created_at: string;
}

interface CacheEntry {
  content: LearnMoreContent | null;
  fetchedAt: number;
  isNetworkFresh?: boolean;
}
const publicCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000; // 60s TTL
const FAST_CACHE_PREFIX = "buyandsell_learn_more_pub_v2_";

/**
 * Synchronously retrieves cached published Learn More content to prevent
 * flash of default bundled content during page mount or refresh.
 */
export function getPublishedLearnMoreSync(id: string): LearnMoreContent | null {
  const memory = publicCache.get(id);
  if (memory && memory.content) {
    return normalizeLearnMoreContent(memory.content, id);
  }
  if (typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem(`${FAST_CACHE_PREFIX}${id}`) || localStorage.getItem(`${FAST_CACHE_PREFIX}${id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (validContent(parsed, id)) {
          const norm = normalizeLearnMoreContent(parsed, id);
          // Do not mark as network fresh so fetchPublishedLearnMore still revalidates from Supabase
          publicCache.set(id, { content: norm, fetchedAt: Date.now(), isNetworkFresh: false });
          return norm;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export function savePublishedLearnMoreToFastCache(id: string, content: LearnMoreContent | null): void {
  if (typeof window === "undefined") return;
  const key = `${FAST_CACHE_PREFIX}${id}`;
  try {
    if (content) {
      const norm = normalizeLearnMoreContent(content, id);
      const json = JSON.stringify(norm);
      sessionStorage.setItem(key, json);
      localStorage.setItem(key, json);
    } else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function invalidateLearnMoreCache(id?: string) {
  if (id) {
    publicCache.delete(id);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(`${FAST_CACHE_PREFIX}${id}`);
        localStorage.removeItem(`${FAST_CACHE_PREFIX}${id}`);
      } catch {}
    }
    broadcastPublishedUpdate("learn-more", id);
  } else {
    publicCache.clear();
    if (typeof window !== "undefined") {
      try {
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(FAST_CACHE_PREFIX)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));

        const toRemoveSession: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(FAST_CACHE_PREFIX)) toRemoveSession.push(k);
        }
        toRemoveSession.forEach((k) => sessionStorage.removeItem(k));
      } catch {}
    }
    broadcastPublishedUpdate("learn-more");
  }
}

export async function fetchPublishedLearnMore(id: string, forceRefresh = false): Promise<LearnMoreContent | null> {
  const syncCached = getPublishedLearnMoreSync(id);
  const memory = publicCache.get(id);
  const now = Date.now();
  if (!forceRefresh && memory && memory.isNetworkFresh && now - memory.fetchedAt < CACHE_TTL_MS && memory.content) {
    return normalizeLearnMoreContent(memory.content, id);
  }

  // In preview mode, preserve local fast-cached changes if present and not force-refreshed
  if (isPreviewMode() && syncCached && !forceRefresh) {
    return syncCached;
  }

  if (!supabase) return syncCached;
  const { data, error } = await supabase.from("learn_more_published")
    .select("content").eq("id", id).maybeSingle();
  if (error || !data?.content) return syncCached;
  const content = validContent(data?.content, id) ? normalizeLearnMoreContent(data.content, id) : null;
  publicCache.set(id, { content, fetchedAt: now, isNetworkFresh: true });
  savePublishedLearnMoreToFastCache(id, content);
  return content;
}

const isOfflinePreviewDraftMode = (): boolean =>
  !supabase && (isLocalAdminActive() || isPreviewMode());

export async function fetchDraftLearnMore(id: string): Promise<LearnMoreContent | null> {
  if (!isOfflinePreviewDraftMode()) {
    await assertAdminAal2();
  }
  if (typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem(`buyandsell_learn_more_draft_${id}`) || localStorage.getItem(`buyandsell_learn_more_draft_${id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (validContent(parsed, id)) return normalizeLearnMoreContent(parsed, id);
      }
    } catch {}
  }
  if (isOfflinePreviewDraftMode()) {
    return null;
  }
  try {
    const { data, error } = await getSupabaseOrThrow().from("learn_more_drafts")
      .select("content").eq("id", id).maybeSingle();
    if (!error && validContent(data?.content, id)) {
      return normalizeLearnMoreContent(data.content, id);
    }
  } catch {}
  return null;
}

export async function saveDraftLearnMore(content: LearnMoreContent): Promise<void> {
  const offlinePreview = isOfflinePreviewDraftMode();
  if (!offlinePreview) {
    await assertAdminAal2();
  }
  const normalized = normalizeLearnMoreContent(content);
  const pageId = normalized.story.slug;

  let savedToSupabase = false;
  if (!offlinePreview) {
    const client = getSupabaseOrThrow();
    try {
      const { error } = await client.from("learn_more_drafts").upsert({
        id: pageId, content: normalized, updated_at: new Date().toISOString(),
      });
      if (!error) {
        savedToSupabase = true;
      } else if (!isPreviewMode()) {
        throw error;
      }
    } catch (err) {
      if (!isPreviewMode()) throw err;
    }
  }

  // Always mirror draft to local storage
  if (typeof window !== "undefined") {
    try {
      const json = JSON.stringify(normalized);
      sessionStorage.setItem(`buyandsell_learn_more_draft_${pageId}`, json);
      localStorage.setItem(`buyandsell_learn_more_draft_${pageId}`, json);
    } catch {}
  }

  if (savedToSupabase) {
    // Read-back verification for live Supabase drafts
    const { data: verifyDraft, error: verifyErr } = await getSupabaseOrThrow()
      .from("learn_more_drafts")
      .select("content")
      .eq("id", pageId)
      .single();

    if (verifyErr || !verifyDraft?.content) {
      throw new Error(
        `Draft persistence verification failed: could not confirm saved draft in Supabase (${verifyErr?.message || "empty response"}).`
      );
    }

    const persistedDraft = normalizeLearnMoreContent(verifyDraft.content as LearnMoreContent, pageId);
    const expectedSectionIds = (normalized.sections || []).map((s) => s.id);
    const persistedSectionIds = new Set((persistedDraft.sections || []).map((s) => s.id));

    for (const expectedId of expectedSectionIds) {
      if (!persistedSectionIds.has(expectedId)) {
        throw new Error(
          `Draft persistence verification failed: newly created section ID "${expectedId}" was not preserved in Supabase draft.`
        );
      }
    }
  }
}

export async function fetchLearnMoreRevisions(id: string): Promise<LearnMoreRevision[]> {
  if (isOfflinePreviewDraftMode()) return [];
  await assertAdminAal2();
  try {
    const { data, error } = await getSupabaseOrThrow()
      .from("learn_more_revisions")
      .select("id, page_id, revision_number, content, notes, author_id, author_email, created_at")
      .eq("page_id", id)
      .order("revision_number", { ascending: false });
    if (error) {
      console.warn("Could not fetch revisions:", error.message);
      return [];
    }
    return (data || []).map((row) => ({
      ...row,
      content: validContent(row.content, id) ? row.content : (row.content as LearnMoreContent),
    }));
  } catch {
    return [];
  }
}

export interface LearnMoreMediaRef {
  uri: string;
  expectedKind: LocalMediaKind;
}

export function collectLearnMoreMediaReferences(content: LearnMoreContent): {
  localRefs: LearnMoreMediaRef[];
  transientBlobUris: string[];
} {
  const localRefs = new Map<string, LearnMoreMediaRef>();
  const transientBlobs = new Set<string>();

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

  const inspectPres = (pres?: ImagePresentationConfig | null) => {
    if (!pres) return;
    inspect(pres.processedImageUrl, "image");
    inspect(pres.originalImageUrl, "image");
  };

  inspectPres(content.heroPresentation);

  if (content.kind === "editorial" && content.story) {
    inspect(content.story.hero?.src, "image");
    inspect(content.story.hero?.mobileSrc, "image");
    inspect(content.story.hero?.posterSrc, "image");
    inspect(content.story.hero?.videoSrc, "video");
    inspect(content.story.hero?.mobileVideoSrc, "video");
    inspectPres(content.story.hero?.imagePresentation);
    if (content.story.cinematicVideo) {
      inspect(content.story.cinematicVideo.src, "video");
      inspect(content.story.cinematicVideo.mobileSrc, "video");
      inspect(content.story.cinematicVideo.poster, "image");
    }
    for (const hl of content.story.highlights || []) {
      inspect(hl?.image?.src, "image");
      inspect(hl?.image?.mobileSrc, "image");
      inspectPres(hl?.image?.imagePresentation);
    }
    for (const ch of content.story.chapters || []) {
      inspect(ch?.image?.src, "image");
      inspect(ch?.image?.mobileSrc, "image");
      inspectPres(ch?.image?.imagePresentation);
    }
    inspect(content.story.finalImage?.src, "image");
    inspect(content.story.finalImage?.mobileSrc, "image");
    inspectPres(content.story.finalImage?.imagePresentation);

    const inter = content.story.interactive;
    if (inter?.finishShowcase) {
      for (const fin of inter.finishShowcase.finishes || []) {
        inspect(fin?.image, "image");
        inspectPres(fin?.imagePresentation);
        for (const ang of fin?.gallery || []) {
          inspect(ang?.src, "image");
          inspectPres(ang?.imagePresentation);
        }
        for (const szImg of Object.values(fin?.sizeImages || {})) {
          inspect(szImg?.src, "image");
          inspectPres(szImg?.imagePresentation);
        }
      }
    }
    if (inter?.featureTabs) {
      for (const tab of inter.featureTabs.tabs || []) {
        inspect(tab?.image?.src, "image");
        inspect(tab?.image?.mobileSrc, "image");
        inspectPres(tab?.image?.imagePresentation);
      }
    }
    if (inter?.comparison) {
      for (const col of inter.comparison.columns || []) {
        inspect(col?.image, "image");
        inspectPres(col?.imagePresentation);
      }
    }
    if (inter?.curatedShowcase) {
      for (const item of inter.curatedShowcase.items || []) {
        inspect(item?.fallbackImage, "image");
        inspectPres(item?.imagePresentation);
      }
    }
  } else if (content.kind === "mac-studio" && content.story) {
    inspect(content.story.image?.src, "image");
    inspect(content.story.image?.mobileSrc, "image");
    for (const panel of content.story.panels || []) {
      inspect(panel?.image?.src, "image");
      inspectPres(panel?.image?.imagePresentation);
    }
  } else if (content.kind === "catalog" && content.story) {
    inspect(
      content.story.media?.src,
      content.story.media?.type === "video" ? "video" : "image"
    );
    for (const hl of content.story.highlights || []) {
      inspect(hl?.media?.src, "image");
    }
    inspect(content.story.designMedia?.src, "image");
    inspect(content.story.colorStory?.media?.src, "image");
    for (const g of content.story.galleryMedia || []) {
      inspect(g?.src, "image");
    }
  }

  for (const section of content.sections || []) {
    inspect(section.image, "image");
    inspect(section.mobileImage, "image");
    inspect(section.poster, "image");
    inspect(section.video, "video");
    inspect(section.mobileVideo, "video");
    inspectPres(section.imagePresentation);
    for (const img of section.images || []) {
      inspect(img, "image");
    }
    for (const gp of section.galleryImagePresentations || []) {
      inspectPres(gp);
    }
    for (const item of section.items || []) {
      inspect(item?.image, "image");
    }
    for (const ip of section.itemImagePresentations || []) {
      inspectPres(ip);
    }
  }

  return {
    localRefs: Array.from(localRefs.values()),
    transientBlobUris: Array.from(transientBlobs),
  };
}

export function replaceLearnMoreMediaReferences(
  content: LearnMoreContent,
  urlMap: Map<string, string>
): LearnMoreContent {
  const next = structuredClone(content);
  const sub = (val?: string): string | undefined => {
    if (!val) return val;
    const mapped = urlMap.get(val.trim());
    return mapped || val;
  };

  const subPres = (pres?: ImagePresentationConfig): ImagePresentationConfig | undefined => {
    if (!pres) return pres;
    return {
      ...pres,
      ...(pres.processedImageUrl ? { processedImageUrl: sub(pres.processedImageUrl) } : {}),
      ...(pres.originalImageUrl ? { originalImageUrl: sub(pres.originalImageUrl) } : {}),
    };
  };

  if (next.heroPresentation) {
    next.heroPresentation = subPres(next.heroPresentation);
  }

  if (next.kind === "editorial" && next.story) {
    if (next.story.hero) {
      next.story.hero.src = sub(next.story.hero.src) || "";
      next.story.hero.mobileSrc = sub(next.story.hero.mobileSrc);
      next.story.hero.posterSrc = sub(next.story.hero.posterSrc);
      next.story.hero.videoSrc = sub(next.story.hero.videoSrc);
      next.story.hero.mobileVideoSrc = sub(next.story.hero.mobileVideoSrc);
      next.story.hero.imagePresentation = subPres(next.story.hero.imagePresentation);
    }
    if (next.story.cinematicVideo) {
      next.story.cinematicVideo.src = sub(next.story.cinematicVideo.src) || "";
      next.story.cinematicVideo.mobileSrc = sub(next.story.cinematicVideo.mobileSrc);
      next.story.cinematicVideo.poster = sub(next.story.cinematicVideo.poster) || "";
    }
    if (Array.isArray(next.story.highlights)) {
      next.story.highlights = next.story.highlights.map((hl) =>
        hl?.image
          ? {
              ...hl,
              image: {
                ...hl.image,
                src: sub(hl.image.src) || "",
                mobileSrc: sub(hl.image.mobileSrc),
                imagePresentation: subPres(hl.image.imagePresentation),
              },
            }
          : hl
      );
    }
    if (Array.isArray(next.story.chapters)) {
      next.story.chapters = next.story.chapters.map((ch) =>
        ch?.image
          ? {
              ...ch,
              image: {
                ...ch.image,
                src: sub(ch.image.src) || "",
                mobileSrc: sub(ch.image.mobileSrc),
                imagePresentation: subPres(ch.image.imagePresentation),
              },
            }
          : ch
      );
    }
    if (next.story.finalImage) {
      next.story.finalImage.src = sub(next.story.finalImage.src) || "";
      next.story.finalImage.mobileSrc = sub(next.story.finalImage.mobileSrc);
      next.story.finalImage.imagePresentation = subPres(next.story.finalImage.imagePresentation);
    }
    if (next.story.interactive) {
      const inter = next.story.interactive;
      if (inter.finishShowcase?.finishes) {
        inter.finishShowcase.finishes = inter.finishShowcase.finishes.map((fin) => ({
          ...fin,
          image: sub(fin.image) || "",
          imagePresentation: subPres(fin.imagePresentation),
          gallery: fin.gallery?.map((ang) => ({
            ...ang,
            src: sub(ang.src) || "",
            imagePresentation: subPres(ang.imagePresentation),
          })),
          sizeImages: fin.sizeImages
            ? Object.fromEntries(
                Object.entries(fin.sizeImages).map(([k, v]) => [
                  k,
                  {
                    ...v,
                    src: sub(v.src) || "",
                    imagePresentation: subPres(v.imagePresentation),
                  },
                ])
              )
            : undefined,
        }));
      }
      if (inter.featureTabs?.tabs) {
        inter.featureTabs.tabs = inter.featureTabs.tabs.map((tab) => ({
          ...tab,
          image: {
            ...tab.image,
            src: sub(tab.image.src) || "",
            mobileSrc: sub(tab.image.mobileSrc),
            imagePresentation: subPres(tab.image.imagePresentation),
          },
        }));
      }
      if (inter.comparison?.columns) {
        inter.comparison.columns = inter.comparison.columns.map((col) => ({
          ...col,
          image: sub(col.image) || "",
          imagePresentation: subPres(col.imagePresentation),
        }));
      }
      if (inter.curatedShowcase?.items) {
        inter.curatedShowcase.items = inter.curatedShowcase.items.map((item) => ({
          ...item,
          fallbackImage: sub(item.fallbackImage),
          imagePresentation: subPres(item.imagePresentation),
        }));
      }
    }
  } else if (next.kind === "mac-studio" && next.story) {
    if (next.story.image) {
      next.story.image.src = sub(next.story.image.src) || "";
      next.story.image.mobileSrc = sub(next.story.image.mobileSrc) || "";
    }
    if (Array.isArray(next.story.panels)) {
      next.story.panels = next.story.panels.map((panel) =>
        panel?.image
          ? {
              ...panel,
              image: {
                ...panel.image,
                src: sub(panel.image.src) || "",
                imagePresentation: subPres(panel.image.imagePresentation),
              },
            }
          : panel
      );
    }
  } else if (next.kind === "catalog" && next.story) {
    if (next.story.media) {
      next.story.media.src = sub(next.story.media.src) || "";
    }
    if (Array.isArray(next.story.highlights)) {
      next.story.highlights = next.story.highlights.map((hl) =>
        hl?.media
          ? { ...hl, media: { ...hl.media, src: sub(hl.media.src) || "" } }
          : hl
      );
    }
    if (next.story.designMedia) {
      next.story.designMedia.src = sub(next.story.designMedia.src) || "";
    }
    if (next.story.colorStory?.media) {
      next.story.colorStory.media.src = sub(next.story.colorStory.media.src) || "";
    }
    if (next.story.galleryMedia) {
      next.story.galleryMedia = next.story.galleryMedia.map((g) => ({
        ...g,
        src: sub(g.src) || "",
      }));
    }
  }

  if (Array.isArray(next.sections)) {
    next.sections = next.sections.map((section) => ({
      ...section,
      image: sub(section.image),
      mobileImage: sub(section.mobileImage),
      poster: sub(section.poster),
      video: sub(section.video),
      mobileVideo: sub(section.mobileVideo),
      imagePresentation: subPres(section.imagePresentation),
      images: section.images?.map((img) => sub(img) || ""),
      galleryImagePresentations: section.galleryImagePresentations?.map((p) => subPres(p)),
      items: section.items?.map((item) => ({
        ...item,
        image: sub(item.image),
      })),
      itemImagePresentations: section.itemImagePresentations?.map((p) => subPres(p)),
    }));
  }

  return next;
}

async function uploadLearnMoreStagedRecordToSupabase(
  record: LocalStagedMediaRecord,
  expectedKind: LocalMediaKind
): Promise<string> {
  const fileLike = {
    name: record.filename,
    type: record.mimeType,
    size: record.blob?.size ?? record.size,
    slice: (start?: number, end?: number) => record.blob.slice(start, end),
  };
  const validated = await validateLocalMediaFile(fileLike, expectedKind);
  const uploadFile =
    record.blob instanceof File
      ? record.blob
      : new File([record.blob], record.filename || `media.${validated.extension}`, {
          type: validated.normalizedMimeType,
        });
  const publicUrl = await uploadLearnMoreMedia(uploadFile);
  if (typeof fetch === "function" && publicUrl.startsWith("http")) {
    const res = await fetch(publicUrl, { method: "HEAD", cache: "no-store" }).catch(() => null);
    if (res && res.status >= 400) {
      throw new Error(
        `Uploaded Learn More media "${record.filename}" returned HTTP ${res.status}. Publish cancelled and draft preserved.`
      );
    }
  }
  return publicUrl;
}

export async function promoteLearnMoreLocalMediaForPublish(
  content: LearnMoreContent,
  deps?: {
    assertAuth?: () => Promise<unknown>;
    getStagedRecord?: (uri: string) => Promise<LocalStagedMediaRecord | null>;
    uploadStagedRecord?: (
      record: LocalStagedMediaRecord,
      expectedKind: LocalMediaKind
    ) => Promise<string>;
  }
): Promise<LearnMoreContent> {
  await (deps?.assertAuth ? deps.assertAuth() : assertAdminAal2());

  const { localRefs, transientBlobUris } = collectLearnMoreMediaReferences(content);
  if (transientBlobUris.length > 0) {
    throw new Error(
      "Cannot publish temporary browser blob URLs on Learn More pages. Re-upload the affected image or video before publishing."
    );
  }
  if (localRefs.length === 0) {
    return content;
  }

  const resolveRecord = deps?.getStagedRecord ?? getLocalStagedMediaRecord;
  const uploadRecord = deps?.uploadStagedRecord ?? uploadLearnMoreStagedRecordToSupabase;
  const uploadedUrlMap = new Map<string, string>();

  for (const ref of localRefs) {
    const stagedRecord = await resolveRecord(ref.uri);
    if (!stagedRecord || !stagedRecord.blob || stagedRecord.blob.size <= 0) {
      throw new Error(
        `Staged local Learn More media "${ref.uri}" could not be read from browser storage. Re-upload it before publishing; your draft remains saved.`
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

  const resolvedContent = replaceLearnMoreMediaReferences(content, uploadedUrlMap);
  const remaining = collectLearnMoreMediaReferences(resolvedContent);
  if (remaining.localRefs.length > 0 || remaining.transientBlobUris.length > 0) {
    throw new Error(
      "Publish blocked: unresolved local Learn More media references remained after upload. Your draft has not been altered."
    );
  }

  return resolvedContent;
}

export interface PublishResult {
  revisionNumber: number;
  verifiedContent: LearnMoreContent;
  persistedSectionIds: string[];
}

export async function publishLearnMore(content: LearnMoreContent, notes?: string): Promise<PublishResult> {
  await assertAdminAal2();
  const normalizedInput = normalizeLearnMoreContent(content);
  const promoted = await promoteLearnMoreLocalMediaForPublish(normalizedInput);
  const normalized = normalizeLearnMoreContent(promoted);
  const remainingMedia = collectLearnMoreMediaReferences(normalized);
  if (remainingMedia.localRefs.length > 0 || remainingMedia.transientBlobUris.length > 0) {
    throw new Error("Publish blocked: unresolved local media references remain in Learn More payload.");
  }

  const pageId = normalized.story.slug;
  const client = getSupabaseOrThrow();
  let nextRev = 1;
  let savedToSupabase = false;

  // 1. Attempt atomic RPC call if available
  try {
    const { data: revNum, error: rpcError } = await client.rpc("publish_learn_more_page", {
      p_page_id: pageId,
      p_content: normalized,
      p_notes: notes || "Published via Visual Admin Editor",
    });
    if (!rpcError && typeof revNum === "number") {
      nextRev = revNum;
      savedToSupabase = true;
    }
  } catch {}

  // 2. Direct fallback if RPC did not succeed
  if (!savedToSupabase) {
    let pubError: any = null;
    try {
      const res = await client.from("learn_more_published").upsert({
        id: pageId, content: normalized, updated_at: new Date().toISOString(),
      });
      pubError = res.error;
    } catch (err) {
      pubError = err;
    }

    if (!pubError) {
      // Insert revision record (do NOT delete draft until read-back verification succeeds)
      try {
        const { data: revData } = await client
          .from("learn_more_revisions")
          .select("revision_number")
          .eq("page_id", pageId)
          .order("revision_number", { ascending: false })
          .limit(1);
        nextRev = (((revData?.[0]?.revision_number as number) || 0) + 1);
        await client.from("learn_more_revisions").insert({
          page_id: pageId,
          revision_number: nextRev,
          content: normalized,
          notes: notes || "Published via Visual Admin Editor",
          created_at: new Date().toISOString(),
        });
      } catch {
        nextRev = 1;
      }
    } else if (!isPreviewMode()) {
      throw pubError;
    }
  }

  // 3. READ-BACK VERIFICATION (preserve draft until verification passes!):
  let persistedContent = normalized;
  const expectedSectionIds = (normalized.sections || []).map((s) => s.id);
  let persistedSectionIds = expectedSectionIds;

  if (!isPreviewMode()) {
    const { data: readBack, error: readBackErr } = await client
      .from("learn_more_published")
      .select("content, updated_at")
      .eq("id", pageId)
      .single();

    if (readBackErr || !readBack?.content) {
      throw new Error(
        `Publish verification failed: could not confirm published record in Supabase (${readBackErr?.message || "empty response"}). Your draft was preserved.`
      );
    }

    const rawPersisted = readBack.content as LearnMoreContent;
    if (!validContent(rawPersisted, pageId)) {
      throw new Error(
        `Publish verification failed: persisted content in Supabase does not match valid Learn More schema.`
      );
    }

    const readBackMedia = collectLearnMoreMediaReferences(rawPersisted);
    if (readBackMedia.localRefs.length > 0 || readBackMedia.transientBlobUris.length > 0) {
      throw new Error(
        "Publish verification failed: local media references remained in the saved Learn More record."
      );
    }

    persistedContent = normalizeLearnMoreContent(rawPersisted, pageId);
    persistedSectionIds = (persistedContent.sections || []).map((s) => s.id);
    const persistedIdSet = new Set(persistedSectionIds);

    for (const expectedId of expectedSectionIds) {
      if (!persistedIdSet.has(expectedId)) {
        throw new Error(
          `Publish verification failed: newly created section ID "${expectedId}" is missing from the persisted Supabase record.`
        );
      }
    }
  }

  // 4. Only AFTER read-back verification passes: clear draft and update published fast-cache
  try {
    await client.from("learn_more_drafts").delete().eq("id", pageId);
  } catch {}
  if (typeof window !== "undefined") {
    sessionStorage.removeItem(`buyandsell_learn_more_draft_${pageId}`);
    localStorage.removeItem(`buyandsell_learn_more_draft_${pageId}`);
  }

  invalidateLearnMoreCache(pageId);
  savePublishedLearnMoreToFastCache(pageId, persistedContent);
  publicCache.set(pageId, { content: persistedContent, fetchedAt: Date.now(), isNetworkFresh: true });
  broadcastPublishedUpdate("learn-more", pageId);

  return {
    revisionNumber: nextRev,
    verifiedContent: persistedContent,
    persistedSectionIds,
  };
}

export async function rollbackLearnMoreRevision(pageId: string, revisionNumber: number): Promise<number> {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  try {
    const { data: newRev, error: rpcError } = await client.rpc("rollback_learn_more_revision", {
      p_page_id: pageId,
      p_target_revision: revisionNumber,
    });
    if (!rpcError && typeof newRev === "number") {
      invalidateLearnMoreCache(pageId);
      return newRev;
    }
  } catch (err) {
    console.warn("RPC rollback_learn_more_revision fallback to direct operations:", err);
  }

  // Direct fallback
  const { data: rev, error: fetchErr } = await client
    .from("learn_more_revisions")
    .select("content")
    .eq("page_id", pageId)
    .eq("revision_number", revisionNumber)
    .single();
  if (fetchErr || !rev) throw new Error(`Could not find revision ${revisionNumber}`);

  const content = rev.content as LearnMoreContent;
  const { error: pubErr } = await client.from("learn_more_published").upsert({
    id: pageId, content, updated_at: new Date().toISOString(),
  });
  if (pubErr) throw pubErr;

  await client.from("learn_more_drafts").delete().eq("id", pageId);
  savePublishedLearnMoreToFastCache(pageId, content);
  invalidateLearnMoreCache(pageId);
  return revisionNumber;
}

export async function unpublishLearnMore(pageId: string): Promise<void> {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { error } = await client.from("learn_more_published").delete().eq("id", pageId);
  if (error) throw error;
  savePublishedLearnMoreToFastCache(pageId, null);
  invalidateLearnMoreCache(pageId);
}

export async function uploadLearnMoreMedia(
  file: File, onProgress?: (percentage: number) => void
): Promise<string> {
  await assertAdminAal2();
  const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  const videoTypes = ["video/mp4", "video/webm"];
  const isImage = imageTypes.includes(file.type);
  const isVideo = videoTypes.includes(file.type);
  if (!isImage && !isVideo) throw new Error("Use JPG, PNG, WebP, AVIF, MP4 or WebM media.");
  if (file.size > (isImage ? 5 : 200) * 1024 * 1024) {
    throw new Error(isImage ? "Images must be 5 MB or less." : "Videos must be 200 MB or less.");
  }
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (start: number, end: number) => String.fromCharCode(...signature.slice(start, end));
  const validSignature = file.type === "image/jpeg" ? signature[0] === 0xff && signature[1] === 0xd8 :
    file.type === "image/png" ? signature[0] === 0x89 && ascii(1, 4) === "PNG" :
    file.type === "image/webp" ? ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP" :
    file.type === "image/avif" ? ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12)) :
    file.type === "video/mp4" ? ascii(4, 8) === "ftyp" :
    signature[0] === 0x1a && signature[1] === 0x45 && signature[2] === 0xdf && signature[3] === 0xa3;
  if (!validSignature) throw new Error("The file signature does not match its media format.");
  const client = getSupabaseOrThrow();
  const extension = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${isImage ? "images" : "videos"}/${crypto.randomUUID()}.${extension}`;
  if (isImage || file.size <= 6 * 1024 * 1024) {
    const { error } = await client.storage.from("learn-more-media").upload(path, file, {
      contentType: file.type, cacheControl: "31536000", upsert: false,
    });
    if (error) throw error;
  } else {
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Your admin session expired. Sign in again.");
    const projectUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const projectId = new URL(projectUrl).hostname.split(".")[0];
    const tus = await import("tus-js-client");
    await new Promise<void>((resolve, reject) => {
      const upload = new tus.Upload(file, {
        endpoint: `https://${projectId}.storage.supabase.co/storage/v1/upload/resumable`,
        headers: { authorization: `Bearer ${token}`, "x-upsert": "false" },
        metadata: { bucketName: "learn-more-media", objectName: path, contentType: file.type, cacheControl: "31536000" },
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        onError: reject,
        onSuccess: () => resolve(),
        onProgress: (sent, total) => onProgress?.(Math.round(sent / total * 100)),
      });
      void upload.findPreviousUploads().then((previous) => {
        if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
        upload.start();
      }).catch(reject);
    });
  }
  return client.storage.from("learn-more-media").getPublicUrl(path).data.publicUrl;
}

export async function listLearnMoreMedia(): Promise<string[]> {
  if (isOfflinePreviewDraftMode()) return [];
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const folders = await Promise.all(["images", "videos"].map(async (folder) => {
    const { data, error } = await client.storage.from("learn-more-media").list(folder, { limit: 1000 });
    if (error) throw error;
    return (data || []).filter((file) => file.name && file.metadata).map((file) =>
      client.storage.from("learn-more-media").getPublicUrl(`${folder}/${file.name}`).data.publicUrl);
  }));
  return folders.flat();
}

export interface LearnMorePageStatus {
  published: boolean;
  hasDraft: boolean;
  updatedAt?: string;
}

export async function fetchLearnMoreStatusMap(): Promise<Record<string, LearnMorePageStatus>> {
  if (!supabase) return {};
  try {
    const [pubRes, draftRes] = await Promise.all([
      supabase.from("learn_more_published").select("id, updated_at"),
      supabase.from("learn_more_drafts").select("id, updated_at"),
    ]);
    const map: Record<string, LearnMorePageStatus> = {};
    for (const row of pubRes.data || []) {
      map[row.id] = {
        published: true,
        hasDraft: false,
        updatedAt: row.updated_at,
      };
    }
    for (const row of draftRes.data || []) {
      map[row.id] = {
        published: map[row.id]?.published ?? false,
        hasDraft: true,
        updatedAt: row.updated_at || map[row.id]?.updatedAt,
      };
    }
    return map;
  } catch {
    return {};
  }
}

export type LearnMoreFamilyKey = ProductFamilyKey | "custom";

export const CUSTOM_LEARN_MORE_REGISTRY_KEY = "buyandsell_learn_more_custom_pages_v1";

export function getCustomLearnMoreRegistryEntries(): LearnMoreContent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_LEARN_MORE_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LearnMoreContent =>
        Boolean(item && typeof item === "object" && (item as LearnMoreContent).story?.slug)
    );
  } catch {
    return [];
  }
}

export function saveCustomLearnMoreRegistryEntry(entry: LearnMoreContent): void {
  if (typeof window === "undefined" || !entry?.story?.slug) return;
  try {
    const current = getCustomLearnMoreRegistryEntries();
    const filtered = current.filter((c) => c.story.slug !== entry.story.slug);
    const updated = [normalizeLearnMoreContent(entry, entry.story.slug), ...filtered];
    localStorage.setItem(CUSTOM_LEARN_MORE_REGISTRY_KEY, JSON.stringify(updated));
  } catch {
    // non-blocking
  }
}

export function createCustomEditorialLearnMorePage(opts: {
  slug: string;
  name: string;
  eyebrow?: string;
  tagline?: string;
  introText?: string;
  buyPath?: string;
  buyLabel?: string;
  customRoute?: string;
  heroTone?: "ink" | "light" | "blue" | "plum" | "sage";
  heroImage?: string;
  heroVideo?: string;
  posterImage?: string;
}): LearnMoreContent {
  const cleanSlug =
    opts.slug
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || `campaign-${Date.now()}`;

  const defaultRoute = opts.customRoute || `/learn-more/${cleanSlug}`;
  const isVideo = Boolean(opts.heroVideo?.trim());
  const tone = opts.heroTone || "ink";

  return {
    kind: "editorial",
    story: {
      slug: cleanSlug,
      name: opts.name || "Featured Campaign",
      eyebrow: opts.eyebrow || "BUY & SELL GH FEATURED STORY",
      tagline: opts.tagline || "Original hardware and curated offers in Accra.",
      introText: opts.introText || "",
      buyPath: opts.buyPath || "/store",
      buyLabel: opts.buyLabel || "Shop now",
      customRoute: defaultRoute,
      heroTone: tone,
      hero: {
        src: opts.heroImage || opts.posterImage || "",
        posterSrc: opts.posterImage || opts.heroImage || "",
        videoSrc: opts.heroVideo || undefined,
        mediaMode: isVideo ? "video" : "image",
        autoplay: true,
        muted: true,
        loop: true,
        controls: false,
        layout: "contained",
        fit: "contain",
        position: "center",
        alt: `${opts.name || "Featured Campaign"} showcase`,
        cmsAssetOverride: true,
      },
      highlights: [],
      chapters: [],
      information: {
        eyebrow: "BUY & SELL GH GUARANTEE",
        title: "Verified quality and trusted local support.",
        intro: "Every device is tested for genuine hardware, verified battery health, and backed by Buy & Sell GH warranty in Accra.",
        items: [],
      },
    },
    sections: [],
  };
}

export function getLearnMoreFamily(content: LearnMoreContent): LearnMoreFamilyKey {
  if (content.kind === "catalog") {
    return content.story.family;
  }
  if (content.kind === "mac-studio") {
    return "mac";
  }
  const slug = content.story.slug.toLowerCase();
  const buyPath = (content.story.buyPath || "").toLowerCase();
  // Ensure flagship family editorial pages (like /learn-more/iphone) appear under their true product family filter
  if (buyPath.includes("/buy-iphone") || slug === "iphone" || slug.includes("iphone")) return "iphone";
  if (buyPath.includes("/buy-mac") || slug.includes("mac")) return "mac";
  if (buyPath.includes("/buy-ipad") || slug.includes("ipad")) return "ipad";
  if (buyPath.includes("/buy-watch") || slug.includes("watch")) return "watch";
  if (buyPath.includes("/buy-airpods") || slug.includes("airpod")) return "airpods";
  if (buyPath.includes("/buy-accessory") || slug.includes("adapter") || slug.includes("charger") || slug.includes("airtag")) {
    return "accessories";
  }
  if (content.story.customRoute?.startsWith("/learn-more/") || content.story.customRoute?.startsWith("/campaigns/")) {
    return "custom";
  }
  return "custom";
}

export function getLearnMorePublicPath(content: LearnMoreContent): string {
  const slug = content.story.slug;
  if (content.kind === "editorial" && content.story.customRoute?.trim()) {
    return content.story.customRoute.trim();
  }
  if (slug === "mac-mini") return "/mac-mini";
  if (slug === "mac-studio") return "/mac-studio";
  const family = getLearnMoreFamily(content);
  if (family === "custom") {
    return `/learn-more/${slug}`;
  }
  return `/${family}/${slug}`;
}

export function getLearnMoreHeroThumbnail(content: LearnMoreContent): string {
  if (content.kind === "editorial") {
    return (
      content.story.hero.posterSrc ||
      content.story.hero.src ||
      content.story.cinematicVideo?.poster ||
      ""
    );
  }
  if (content.kind === "mac-studio") {
    return content.story.image.src || "";
  }
  if (content.story.media.type === "image") {
    return content.story.media.src || "";
  }
  return content.story.designMedia?.src || content.story.galleryMedia?.[0]?.src || "";
}

export function createEmptyLearnMorePage(product: Product): LearnMoreContent {
  const family = getProductFamily(product);
  const buyPath = productBuyPath(family, product.slug);
  const primaryImg = resolveAdminProductImage(product)?.src || "";

  return {
    kind: "editorial",
    story: {
      slug: product.slug,
      name: product.name,
      eyebrow: product.generation || product.subcategory || product.category || "BUY & SELL GH",
      tagline: product.shortDescription || `Explore ${product.name}.`,
      introText: product.description || "",
      buyPath,
      buyLabel: "Buy",
      heroTone: family === "mac" || family === "watch" ? "ink" : "light",
      hero: {
        src: primaryImg,
        posterSrc: primaryImg,
        mediaMode: "image",
        autoplay: true,
        muted: true,
        loop: true,
        layout: "contained",
        fit: "contain",
        position: "center",
        alt: product.name,
        cmsAssetOverride: true,
      },
      highlights: [],
      chapters: [],
      information: {
        eyebrow: "BUY & SELL GH",
        title: `${product.name} Details`,
        intro: product.shortDescription || "Original certified hardware available at Buy & Sell GH.",
        items: [],
      },
    },
    sections: [],
    isEmptyPage: true,
  };
}

export function resolveApprovedProductThumbnail(
  slug: string,
  content?: LearnMoreContent | null,
  catalogProduct?: Product | null
): string {
  // 1. If catalogProduct is provided and has images, use latest product catalog image
  if (catalogProduct) {
    const adminImg = resolveAdminProductImage(catalogProduct);
    if (adminImg?.src && !isUnwantedAiAsset(adminImg.src)) return adminImg.src;
    if (Array.isArray(catalogProduct.images) && catalogProduct.images.length > 0) {
      const idx = catalogProduct.primaryImageIndex ?? 0;
      const primary = catalogProduct.images[idx]?.src || catalogProduct.images[0]?.src;
      if (primary && !isUnwantedAiAsset(primary)) return primary;
    }
  }

  // 2. Check local clean catalog images
  const cleanCatalogue = localCatalogueImageBySlug[slug];
  if (cleanCatalogue && !isUnwantedAiAsset(cleanCatalogue)) return cleanCatalogue;

  // 3. If content has an active/published hero or visual asset
  if (content) {
    if (content.kind === "editorial" && (content.story.hero?.posterSrc || content.story.hero?.src) && !isUnwantedAiAsset(content.story.hero.posterSrc || content.story.hero.src)) {
      return content.story.hero.posterSrc || content.story.hero.src;
    }
    if (content.kind === "mac-studio" && content.story.image?.src && !isUnwantedAiAsset(content.story.image.src)) {
      return content.story.image.src;
    }
    if (content.kind === "catalog" && content.story.media?.src && !isUnwantedAiAsset(content.story.media.src)) {
      return content.story.media.src;
    }
    if (Array.isArray(content.sections)) {
      for (const s of content.sections) {
        if (s.image && !isUnwantedAiAsset(s.image)) return s.image;
        if (s.poster && !isUnwantedAiAsset(s.poster)) return s.poster;
      }
    }
  }

  const cleanPremium = localPremiumImageBySlug[slug];
  if (cleanPremium && !isUnwantedAiAsset(cleanPremium)) return cleanPremium;

  // 4. Check editorial stories
  const edStory = editorialStories[slug];
  if (edStory?.hero?.src && !isUnwantedAiAsset(edStory.hero.src)) return edStory.hero.src;

  return "";
}

export function hasUsableLearnMoreContent(
  slug: string,
  publishedContent?: LearnMoreContent | null
): boolean {
  const content = publishedContent ?? getPublishedLearnMoreSync(slug);
  if (content) {
    if (content.sections && content.sections.some((s) => s.enabled)) return true;
    if (content.kind === "editorial" && (content.story.hero?.src || content.story.hero?.videoSrc)) return true;
    if (content.kind === "catalog" && !content.isEmptyPage && content.story.introduction) return true;
  }

  // Editorial stories that have approved content
  if (editorialStories[slug]) return true;
  if (slug === "mac-studio") return true;

  return false;
}

export const HOMEPAGE_PRIORITY_LEARN_MORE_SLUGS: string[] = [
  "iphone",
  "macbook-neo",
  "apple-watch-series-12",
  "iphone-duo",
  "apple-home-view",
  "gifts-they-will-love",
  "ipad-air",
  "macbook-air",
  "airpods-pro-3",
];

/**
 * Returns Learn More page configurations for every product in the catalog,
 * custom campaigns, and any dynamically registered Learn More pages.
 */
export function getEligibleLearnMoreProducts(
  catalogProducts: Product[] = [],
  extraRegistered: LearnMoreContent[] = []
): LearnMoreContent[] {
  const priorityOrder = new Map<string, number>(
    HOMEPAGE_PRIORITY_LEARN_MORE_SLUGS.map((s, idx) => [s, idx])
  );
  const orderedEditorialStories = Object.values(editorialStories).sort((a, b) => {
    const pa = priorityOrder.get(a.slug) ?? 999;
    const pb = priorityOrder.get(b.slug) ?? 999;
    if (pa !== pb) return pa - pb;
    return 0;
  });

  const choices: LearnMoreContent[] = [
    ...orderedEditorialStories.map((story) => {
      const defaultInteractive = getLearnMoreInteractiveExperience(story.slug);
      return {
        kind: "editorial" as const,
        story: {
          ...story,
          ...(defaultInteractive && !story.interactive
            ? { interactive: structuredClone(defaultInteractive) }
            : {}),
        },
        // Mirror MinimalEditorialProductStory: only fall back to defaultEditorialShowcases when
        // a story has neither highlights nor chapters so Admin never creates duplicate phantom sections.
        sections:
          (story.highlights?.length || 0) > 0 || (story.chapters?.length || 0) > 0
            ? []
            : defaultEditorialShowcases(story),
        ...(story.slug === "iphone-18-pro" ? { education: iphone18ProEducation } : {}),
      };
    }),
    ...productStories
      .filter((story) => !editorialStories[story.slug])
      .map((story) => ({
        kind: "catalog" as const,
        story,
        sections: [],
      })),
    ...(!editorialStories[macStudioStory.slug]
      ? [{ kind: "mac-studio" as const, story: macStudioStory, sections: [] }]
      : []),
  ];

  const seenSlugs = new Set(choices.map((item) => item.story.slug));
  const combinedExtras = [...extraRegistered, ...getCustomLearnMoreRegistryEntries()];
  for (const extra of combinedExtras) {
    if (extra?.story?.slug && !seenSlugs.has(extra.story.slug)) {
      seenSlugs.add(extra.story.slug);
      choices.push(extra);
    }
  }

  // Ensure every product from catalog (Supabase or seedCatalog) has an editable Learn More entry
  const productsToProcess = catalogProducts.length > 0 ? catalogProducts : seedCatalog;
  for (const product of productsToProcess) {
    if (!product || !product.slug) continue;
    if (seenSlugs.has(product.slug)) continue;

    seenSlugs.add(product.slug);
    choices.push(createEmptyLearnMorePage(product));
  }

  return choices;
}

export function getBuiltInLearnMoreMedia(): string[] {
  const urls = new Set<string>();
  for (const story of Object.values(editorialStories)) {
    if (story.hero?.src) urls.add(story.hero.src);
    if (story.cinematicVideo?.src) urls.add(story.cinematicVideo.src);
    if (story.cinematicVideo?.poster) urls.add(story.cinematicVideo.poster);
    for (const h of story.highlights || []) {
      if (h.image?.src) urls.add(h.image.src);
    }
    for (const ch of story.chapters || []) {
      if (ch.image?.src) urls.add(ch.image.src);
    }
    if (story.finalImage?.src) urls.add(story.finalImage.src);
  }
  for (const story of productStories) {
    if (story.media?.src) urls.add(story.media.src);
    if (story.designMedia?.src) urls.add(story.designMedia.src);
    for (const g of story.galleryMedia || []) {
      if (g.src) urls.add(g.src);
    }
  }
  if (macStudioStory.image?.src) urls.add(macStudioStory.image.src);
  for (const panel of macStudioStory.panels || []) {
    if (panel.image?.src) urls.add(panel.image.src);
  }
  for (const mod of Object.values(learnMoreInteractiveExperiences)) {
    for (const fin of mod.finishShowcase?.finishes || []) {
      if (fin.image) urls.add(fin.image);
      for (const g of fin.gallery || []) {
        if (g.src) urls.add(g.src);
      }
      for (const s of Object.values(fin.sizeImages || {})) {
        if (s.src) urls.add(s.src);
      }
    }
    for (const tab of mod.featureTabs?.tabs || []) {
      if (tab.image?.src) urls.add(tab.image.src);
    }
  }
  return Array.from(urls);
}
