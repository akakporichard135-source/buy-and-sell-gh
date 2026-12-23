import { ChevronLeft, ChevronRight } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useCms } from "../cms/CmsContext";
import { defaultHomepageContent, defaultHomepageSections } from "../cms/defaultCmsData";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
import {
  expandHomepageCampaignVideoSources,
  repairHomepageCampaignActions,
  resolveLegacyBackgroundColor,
  resolveUnifiedCampaignVideoMedia,
} from "../cms/homepageBuilderUtils";
import { resolveHeroImagePresentationStyle } from "../cms/heroImageTransform";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
} from "../cms/imagePresentation";
import { useUnifiedStudioImageUrl } from "../cms/unifiedProductCutout";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { isProductOrderable } from "../catalog/productCatalog";
import { isProductUkUsedOnly } from "../catalog/conditionIsolation";
import { getPublicPurchaseAction } from "../catalog/productPurchaseAction";
import { getProductFamily, productBuyPath } from "../catalog/productExperience";
import { formatPrice, resolveStorefrontCardPrice } from "../utils/productPricing";
import { SEO } from "../components/SEO";
import { buildStoreOrganizationJsonLd } from "../utils/structuredData";
import { HomepageSectionRenderer } from "../components/homepage/HomepageSectionRenderer";
import { PromotionalAnnouncementBar } from "../components/promotions/PromotionalAnnouncementBar";
import { HomepagePromotionalCarousel } from "../components/promotions/HomepagePromotionalCarousel";
import { getPublicOrigin, isAdminHostname } from "../config/adminHost";
import { whatsappUrl } from "../utils/whatsapp";
import type {
  CustomHomepageSection,
  HeroCampaign,
  HomepageContent,
  HomepageMediaFit,
  HomepageMediaMode,
  PromoTile,
  ResponsiveImageTransform,
  ServiceFlyer,
} from "../cms/types";
import type { Product } from "../types/product";
import "../styles/homepage-reference.css";

type Action = { label: string; to: string };
type Campaign = {
  id: string;
  internalName?: string;
  deviceName?: string;
  productId?: string;
  eyebrow?: string;
  title: string;
  subtitle: string;
  description?: string;
  promoText?: string;
  image: string;
  mobileImage?: string;
  mediaMode?: HomepageMediaMode;
  videoUrl?: string;
  mobileVideoUrl?: string;
  posterUrl?: string;
  mobilePosterUrl?: string;
  videoAutoplay?: boolean;
  videoMuted?: boolean;
  videoLoop?: boolean;
  backgroundImage?: string;
  alt: string;
  tone: "dark" | "light" | "mist";
  backgroundColor?: string;
  backgroundGradient?: string;
  mediaFit?: HomepageMediaFit;
  mediaPosition?: string;
  mediaBlendMode?: "normal" | "multiply";
  imageTransform?: ResponsiveImageTransform;
  primary: Action;
  secondary?: Action;
  placement?: "top" | "bottom";
};

function resolveCssObjectPosition(pos?: string): string {
  switch ((pos || "").toLowerCase()) {
    case "top":
      return "center top";
    case "bottom":
      return "center bottom";
    case "left":
      return "left center";
    case "right":
      return "right center";
    case "center":
      return "center center";
    default:
      return pos || "center bottom";
  }
}

function normalizeHomepageCampaign(campaign: Campaign): Campaign {
  let next: Campaign = repairHomepageCampaignActions(campaign);

  if (
    (next.id === "iphone-18-pro" && !next.image && next.mediaMode !== "video") ||
    next.image?.includes("1792586241422-iphone-18-pro-the-new-features-you-should-try-1.jpg") ||
    next.image === "/products/homepage/iphone-18-pro-hero.webp" ||
    next.image === "/products/homepage/iphone-18-pro-hero.jpg"
  ) {
    next = {
      ...next,
      image: "/products/homepage/iphone-18-pro-hero-2x.webp",
      mobileImage:
        next.mobileImage &&
        !next.mobileImage.includes("1792004900948-iphone-18-promax-1.jpg") &&
        next.mobileImage !== "/products/homepage/iphone-18-pro-hero-mobile.webp"
          ? next.mobileImage
          : "/products/homepage/iphone-18-pro-hero-mobile.jpg",
    };
  }

  return next;
}

function extractProductSlugFromHref(href?: string): string | null {
  if (!href) return null;
  const clean = href.split("?")[0].split("#")[0].replace(/\/+$/, "");
  const buyMatch = clean.match(/^\/shop\/buy-[^/]+\/([^/]+)$/i);
  if (buyMatch?.[1]) return buyMatch[1].toLowerCase();
  const productMatch = clean.match(/^\/product\/([^/]+)$/i);
  if (productMatch?.[1]) return productMatch[1].toLowerCase();
  const learnMoreMatch = clean.match(/^\/(?:iphone|mac|ipad|watch|airpods|accessories)\/([^/]+)$/i);
  if (learnMoreMatch?.[1]) return learnMoreMatch[1].toLowerCase();
  return null;
}

function normalizeHomeSlugToken(slug: string): string {
  return slug.replace(/-inch-/g, "-").trim().toLowerCase();
}

const CATEGORY_HERO_PATH_MAP: Record<string, string> = {
  "/iphone": "iPhones",
  "/mac": "MacBooks",
  "/ipad": "iPads",
  "/watch": "Apple Watches",
  "/airpods": "AirPods",
  "/accessories": "Accessories",
};

const GENERIC_CATEGORY_TITLES = new Set([
  "iphone",
  "mac",
  "macbook",
  "ipad",
  "watch",
  "apple watch",
  "airpods",
  "accessories",
  "store",
  "uk used",
]);

function normalizePathRoot(href?: string): string {
  if (!href) return "";
  return href.split("?")[0].split("#")[0].replace(/\/+$/, "").toLowerCase();
}

function resolveCampaignCategoryLineup(
  campaign: Pick<Campaign, "title" | "primary" | "secondary">
): string | null {
  const primarySlug = extractProductSlugFromHref(campaign.primary?.to);
  const secondarySlug = extractProductSlugFromHref(campaign.secondary?.to);
  if (primarySlug || secondarySlug) return null;

  const primaryRoot = normalizePathRoot(campaign.primary?.to);
  const secondaryRoot = normalizePathRoot(campaign.secondary?.to);
  const matchedCategory =
    CATEGORY_HERO_PATH_MAP[primaryRoot] || CATEGORY_HERO_PATH_MAP[secondaryRoot];
  if (matchedCategory) return matchedCategory;

  const titleNorm = (campaign.title || "").trim().toLowerCase();
  if (titleNorm === "iphone") return "iPhones";
  if (titleNorm === "mac" || titleNorm === "macbook") return "MacBooks";
  if (titleNorm === "ipad") return "iPads";
  if (titleNorm === "watch" || titleNorm === "apple watch") return "Apple Watches";
  if (titleNorm === "airpods") return "AirPods";
  if (titleNorm === "accessories") return "Accessories";
  return null;
}

function resolveCategoryStartingPriceText(
  categoryName: string,
  products: Product[]
): string | null {
  let minPrice = Number.POSITIVE_INFINITY;
  for (const product of products) {
    if (product.archived || isProductUkUsedOnly(product)) continue;
    if (product.category !== categoryName) continue;
    if (!isProductOrderable(product)) continue;
    const activePurchasableVariants = (product.variants ?? []).filter(
      (v) => v.available !== false && v.price > 0 && v.stockQuantity > 0
    );
    if ((product.variants ?? []).length > 0) {
      for (const v of activePurchasableVariants) {
        if (v.price < minPrice) minPrice = v.price;
      }
    } else if (product.price > 0 && !product.priceOnRequest) {
      if (product.price < minPrice) minPrice = product.price;
    }
  }
  if (!Number.isFinite(minPrice) || minPrice <= 0) return null;
  return `From ${formatPrice(minPrice)}`;
}

function resolveCampaignCatalogProduct(
  campaign: Pick<Campaign, "id" | "title" | "productId" | "primary" | "secondary">,
  products: Product[]
): Product | undefined {
  if (!products.length) return undefined;
  const active = products.filter((p) => !p.archived);

  // If the campaign is a generic category lineup hero (e.g. "iPhone" -> /iphone),
  // never fall back to a stale legacy campaign.id (such as "iphone-18-pro").
  const categoryLineup = resolveCampaignCategoryLineup(campaign);
  const titleNorm = (campaign.title || "").trim().toLowerCase();
  const isGenericCategoryBanner =
    Boolean(categoryLineup) || GENERIC_CATEGORY_TITLES.has(titleNorm);

  const explicitHrefKeys = [
    extractProductSlugFromHref(campaign.secondary?.to),
    extractProductSlugFromHref(campaign.primary?.to),
  ].filter((value): value is string => Boolean(value && value.trim()));

  const candidateKeys = isGenericCategoryBanner
    ? explicitHrefKeys
    : [campaign.productId, ...explicitHrefKeys, campaign.id].filter(
        (value): value is string => Boolean(value && value.trim())
      );

  for (const key of candidateKeys) {
    const lower = key.trim().toLowerCase();
    const exact = active.find(
      (item) => item.id.toLowerCase() === lower || item.slug.toLowerCase() === lower
    );
    if (exact) return exact;

    const norm = normalizeHomeSlugToken(lower);
    const normalizedMatch = active.find(
      (item) => normalizeHomeSlugToken(item.slug) === norm
    );
    if (normalizedMatch) return normalizedMatch;
  }

  return undefined;
}

function CampaignPriceDisplay({
  product,
  categoryPriceText,
  isPreOrder = false,
}: {
  product?: Product;
  categoryPriceText?: string | null;
  isPreOrder?: boolean;
}) {
  if (!product) {
    if (!categoryPriceText) return null;
    return (
      <div
        className="home-ref-price-row"
        data-testid="home-campaign-price"
      >
        <span className="home-ref-price-value">{categoryPriceText}</span>
      </div>
    );
  }
  const cardPrice = resolveStorefrontCardPrice(product, { isPreOrder });
  return (
    <div
      className={`home-ref-price-row ${cardPrice.isOutOfStock ? "is-out-of-stock" : ""}`}
      data-testid="home-campaign-price"
      data-product-slug={product.slug}
    >
      {cardPrice.availabilityBadge && (
        <span className="home-ref-oos-pill">{cardPrice.availabilityBadge}</span>
      )}
      <span className="home-ref-price-value">{cardPrice.priceText}</span>
      {cardPrice.isAvailable && cardPrice.previousPriceText && (
        <span className="home-ref-price-old">{cardPrice.previousPriceText}</span>
      )}
    </div>
  );
}

function withPublishedProductAction(campaign: Campaign, products: Product[]): Campaign {
  if (!campaign.secondary || !campaign.secondary.to) return campaign;
  const isDefaultBuyRoute = campaign.secondary.to.startsWith("/shop/buy-");
  const isDefaultLabel =
    campaign.secondary.label === "Buy" || campaign.secondary.label === "View pricing";

  // Always preserve custom non-buy routes or custom CTA labels configured by the administrator
  if (!isDefaultBuyRoute || !isDefaultLabel) {
    return campaign;
  }

  // Match strictly by the destination slug in campaign.secondary.to so changing a campaign never reverts to a previous product's route
  const destinationSlug = campaign.secondary.to.split("?")[0].split("/").pop();
  if (!destinationSlug) {
    return campaign;
  }

  const product = products.find(
    (item) => !item.archived && item.slug === destinationSlug
  );
  if (!product) {
    return campaign;
  }

  const action = getPublicPurchaseAction(product);
  if (action === "enquire") {
    return {
      ...campaign,
      secondary: {
        label: "Enquire on WhatsApp",
        to: whatsappUrl(
          `Hello Buy & Sell GH, I would like to enquire about ${product.name}. Please confirm availability and pricing.`
        ),
      },
    };
  }

  return {
    ...campaign,
    secondary: {
      label: action === "buy" ? "Buy" : "View pricing",
      to: campaign.secondary.to,
    },
  };
}

const serviceFlyers: ServiceFlyer[] = defaultHomepageContent.serviceFlyers;

export interface HomePageProps {
  overrideContent?: HomepageContent;
  isAdminDraftPreview?: boolean;
  previewViewportWidth?: number;
}

export function HomePage({
  overrideContent,
  isAdminDraftPreview = false,
  previewViewportWidth,
}: HomePageProps = {}) {
  const { homepage, homepageDraft, loading, hasVerifiedHomepage } = useCms();
  const { products } = useProductCatalog();
  const location = useLocation();

  const effectiveSource = overrideContent || homepage;
  const searchParams = new URLSearchParams(location.search);
  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const isLocalPreviewModular =
    !overrideContent &&
    (import.meta.env.DEV || isLocalHost) &&
    searchParams.get("preview") === "modular";

  if (!overrideContent && loading && !hasVerifiedHomepage && !isLocalPreviewModular) {
    return (
      <main className="storefront-home home-reference">
        <SEO
          title="Premium Tech Store in Accra | Buy & Sell GH"
          description="Shop original devices and get trusted trade-in, repair, installment and customer support from Buy & Sell GH in Accra."
        />
        <section className="home-ref-hero is-dark" style={{ minHeight: "650px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: "90%", maxWidth: "980px", minHeight: "420px", borderRadius: "24px", background: "rgba(255, 255, 255, 0.03)" }} />
        </section>
        <div className="home-ref-grid">
          <div className="home-ref-row">
            <div className="home-ref-tile is-dark" style={{ minHeight: "590px", background: "#0a0a0c" }} />
            <div className="home-ref-tile is-light" style={{ minHeight: "590px", background: "#f5f5f7" }} />
          </div>
        </div>
      </main>
    );
  }

  if (isLocalPreviewModular || effectiveSource?.layoutMode === "modular") {
    const modularContent: HomepageContent = overrideContent
      ? overrideContent
      : isLocalPreviewModular
      ? homepageDraft || {
          ...effectiveSource,
          layoutMode: "modular",
          sections:
            effectiveSource?.sections && effectiveSource.sections.length > 0
              ? effectiveSource.sections
              : defaultHomepageSections,
        }
      : effectiveSource;

    return (
      <>
        {!isAdminDraftPreview && (
          <SEO
            title="Premium Tech Store in Accra | Buy & Sell GH"
            description="Shop original devices and get trusted trade-in, repair, installment and customer support from Buy & Sell GH in Accra."
            jsonLd={buildStoreOrganizationJsonLd()}
          />
        )}
        <main className="storefront-home">
          <HomepageSectionRenderer content={modularContent} />
          {isLocalPreviewModular && (
            <div
              role="status"
              style={{
                position: "fixed",
                right: 12,
                bottom: 12,
                zIndex: 90,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "7px 12px",
                borderRadius: 999,
                background: "rgba(29, 29, 31, 0.92)",
                color: "#f5f5f7",
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: "nowrap",
                boxShadow: "0 10px 28px rgba(0, 0, 0, 0.28)",
                border: "1px solid rgba(255, 255, 255, 0.16)",
                backdropFilter: "blur(12px)",
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: "#30d158",
                  display: "inline-block",
                  flexShrink: 0,
                }}
              />
              <span>{homepageDraft ? "Modular Draft" : "Modular Preview"}</span>
              <Link
                to="/admin/homepage"
                style={{
                  color: "#2997ff",
                  textDecoration: "none",
                  fontWeight: 700,
                  marginLeft: 2,
                }}
              >
                Admin
              </Link>
              <Link
                to="/"
                style={{
                  color: "#a1a1a6",
                  textDecoration: "none",
                  marginLeft: 2,
                }}
              >
                Exit
              </Link>
            </div>
          )}
        </main>
      </>
    );
  }

  const rawHeroes: Campaign[] =
    effectiveSource?.heroes?.filter((h) => h.enabled) &&
    effectiveSource.heroes.filter((h) => h.enabled).length > 0
      ? (effectiveSource.heroes.filter((h) => h.enabled) as Campaign[])
      : (defaultHomepageContent.heroes as Campaign[]).filter((h) => (h as HeroCampaign).enabled !== false);
  const activeHeroes = rawHeroes.map((campaign) =>
    withPublishedProductAction(normalizeHomepageCampaign(campaign), products)
  );

  const rawTiles: Campaign[] =
    effectiveSource?.tiles?.filter((t) => t.enabled) &&
    effectiveSource.tiles.filter((t) => t.enabled).length > 0
      ? (effectiveSource.tiles.filter((t) => t.enabled) as Campaign[])
      : (defaultHomepageContent.tiles as Campaign[]).filter((t) => (t as PromoTile).enabled !== false);
  const activeTiles = rawTiles.map((campaign) =>
    withPublishedProductAction(normalizeHomepageCampaign(campaign), products)
  );

  const tileGridRows: Campaign[][] = [];
  for (let i = 0; i < activeTiles.length; i += 2) {
    tileGridRows.push(activeTiles.slice(i, i + 2));
  }

  const activeCustomSections: CustomHomepageSection[] = (
    effectiveSource?.customSections || []
  )
    .filter((cs) => cs.enabled !== false)
    .map((cs) => repairHomepageCampaignActions(cs))
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const customBeforeHeroes = activeCustomSections.filter(
    (cs) => cs.sectionPlacement === "before-heroes"
  );
  const customAfterHero1 = activeCustomSections.filter(
    (cs) => cs.sectionPlacement === "after-hero-1"
  );
  const customAfterHeroes = activeCustomSections.filter(
    (cs) => !cs.sectionPlacement || cs.sectionPlacement === "after-heroes"
  );
  const customAfterTiles = activeCustomSections.filter(
    (cs) => cs.sectionPlacement === "after-tiles"
  );
  const customBeforeServices = activeCustomSections.filter(
    (cs) => cs.sectionPlacement === "before-services"
  );
  const customAfterServices = activeCustomSections.filter(
    (cs) => cs.sectionPlacement === "after-services"
  );

  const activeFlyers =
    effectiveSource?.serviceFlyers?.filter((f) => f.enabled) &&
    effectiveSource.serviceFlyers.filter((f) => f.enabled).length > 0
      ? effectiveSource.serviceFlyers.filter((f) => f.enabled)
      : serviceFlyers;

  const openLinksExternallyInPreview = isAdminDraftPreview && isAdminHostname();

  return (
    <>
      {!isAdminDraftPreview && (
        <SEO
          title="Premium Tech Store in Accra | Buy & Sell GH"
          description="Shop original devices and get trusted trade-in, repair, installment and customer support from Buy & Sell GH in Accra."
          jsonLd={buildStoreOrganizationJsonLd()}
        />
      )}
      <main className="storefront-home home-reference" data-admin-draft-preview={isAdminDraftPreview ? "true" : undefined}>
        {isAdminDraftPreview && effectiveSource?.announcement?.enabled ? (
          <div className="home-ref-announcement" role="region" aria-label="Announcement">
            <span>{effectiveSource.announcement.text}</span>
            {effectiveSource.announcement.linkText ? (
              openLinksExternallyInPreview ? (
                <a
                  href={`${getPublicOrigin()}${
                    (effectiveSource.announcement.linkTo || "/store").startsWith("/")
                      ? effectiveSource.announcement.linkTo || "/store"
                      : `/${effectiveSource.announcement.linkTo}`
                  }`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {effectiveSource.announcement.linkText} &rsaquo;
                </a>
              ) : (
                <Link to={effectiveSource.announcement.linkTo || "/store"}>
                  {effectiveSource.announcement.linkText} &rsaquo;
                </Link>
              )
            ) : null}
          </div>
        ) : (
          <PromotionalAnnouncementBar />
        )}
        {customBeforeHeroes.map((section, idx) => (
          <CustomHomepageSectionView
            section={section}
            linkedProduct={resolveCampaignCatalogProduct(section, products)}
            previewViewportWidth={previewViewportWidth}
            externalLinks={openLinksExternallyInPreview}
            key={`${section.id}-bh-${idx}`}
          />
        ))}
        {activeHeroes.map((campaign, index) => {
          const linkedProduct = resolveCampaignCatalogProduct(campaign, products);
          const categoryLineup = !linkedProduct ? resolveCampaignCategoryLineup(campaign) : null;
          const categoryPriceText = categoryLineup
            ? resolveCategoryStartingPriceText(categoryLineup, products)
            : null;
          return (
            <Fragment key={`${campaign.id}-${index}`}>
              <ProductHero
                campaign={campaign}
                linkedProduct={linkedProduct}
                categoryPriceText={categoryPriceText}
                priority={index < 2}
                previewViewportWidth={previewViewportWidth}
                externalLinks={openLinksExternallyInPreview}
              />
              {index === 0 &&
                customAfterHero1.map((section, cIdx) => (
                  <CustomHomepageSectionView
                    section={section}
                    linkedProduct={resolveCampaignCatalogProduct(section, products)}
                    previewViewportWidth={previewViewportWidth}
                    externalLinks={openLinksExternallyInPreview}
                    key={`${section.id}-ah1-${cIdx}`}
                  />
                ))}
            </Fragment>
          );
        })}
        {customAfterHeroes.map((section, idx) => (
          <CustomHomepageSectionView
            section={section}
            linkedProduct={resolveCampaignCatalogProduct(section, products)}
            previewViewportWidth={previewViewportWidth}
            externalLinks={openLinksExternallyInPreview}
            key={`${section.id}-ah-${idx}`}
          />
        ))}
        <div className="home-ref-grid">
          {tileGridRows.map((row, rowIdx) => (
            <div className="home-ref-row" key={`${row[0].id}-${rowIdx}`}>
              {row.map((campaign, tileIdx) => {
                const linkedProduct = resolveCampaignCatalogProduct(campaign, products);
                const categoryLineup = !linkedProduct ? resolveCampaignCategoryLineup(campaign) : null;
                const categoryPriceText = categoryLineup
                  ? resolveCategoryStartingPriceText(categoryLineup, products)
                  : null;
                return (
                  <ProductTile
                    campaign={campaign}
                    linkedProduct={linkedProduct}
                    categoryPriceText={categoryPriceText}
                    previewViewportWidth={previewViewportWidth}
                    externalLinks={openLinksExternallyInPreview}
                    key={`${campaign.id}-${tileIdx}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {customAfterTiles.map((section, idx) => (
          <CustomHomepageSectionView
            section={section}
            linkedProduct={resolveCampaignCatalogProduct(section, products)}
            previewViewportWidth={previewViewportWidth}
            externalLinks={openLinksExternallyInPreview}
            key={`${section.id}-at-${idx}`}
          />
        ))}
        <HomepagePromotionalCarousel />
        {customBeforeServices.map((section, idx) => (
          <CustomHomepageSectionView
            section={section}
            linkedProduct={resolveCampaignCatalogProduct(section, products)}
            previewViewportWidth={previewViewportWidth}
            externalLinks={openLinksExternallyInPreview}
            key={`${section.id}-bs-${idx}`}
          />
        ))}
        <ServiceFlyerCarousel
          flyers={activeFlyers}
          previewViewportWidth={previewViewportWidth}
          externalLinks={openLinksExternallyInPreview}
        />
        {customAfterServices.map((section, idx) => (
          <CustomHomepageSectionView
            section={section}
            linkedProduct={resolveCampaignCatalogProduct(section, products)}
            previewViewportWidth={previewViewportWidth}
            externalLinks={openLinksExternallyInPreview}
            key={`${section.id}-as-${idx}`}
          />
        ))}
      </main>
    </>
  );
}

function renderActionButton(
  action: Action,
  styleClass: string,
  key?: string,
  externalLinks = false
) {
  if (!action?.label) return null;
  const targetTo = action.to || "/store";
  if (targetTo.startsWith("https://wa.me/") || targetTo.startsWith("http")) {
    return (
      <a
        key={key}
        className={`home-ref-button ${styleClass}`}
        href={targetTo}
        target="_blank"
        rel="noopener noreferrer"
      >
        {action.label}
      </a>
    );
  }
  if (externalLinks) {
    const normalizedPath = targetTo.startsWith("/") ? targetTo : `/${targetTo}`;
    return (
      <a
        key={key}
        className={`home-ref-button ${styleClass}`}
        href={`${getPublicOrigin()}${normalizedPath}`}
        data-preview-to={normalizedPath}
        target="_blank"
        rel="noopener noreferrer"
      >
        {action.label}
      </a>
    );
  }
  return (
    <Link key={key} className={`home-ref-button ${styleClass}`} to={targetTo}>
      {action.label}
    </Link>
  );
}

function CampaignActions({
  primary,
  secondary,
  extraActions,
  externalLinks = false,
}: {
  primary: Action;
  secondary?: Action;
  extraActions?: Action[];
  externalLinks?: boolean;
}) {
  return (
    <div className="home-ref-actions">
      {renderActionButton(primary, "home-ref-button-primary", "primary", externalLinks)}
      {secondary?.label
        ? renderActionButton(secondary, "home-ref-button-secondary", "secondary", externalLinks)
        : null}
      {(extraActions || []).map((act, idx) =>
        act.label
          ? renderActionButton(act, "home-ref-button-secondary", `extra-${idx}`, externalLinks)
          : null
      )}
    </div>
  );
}

function useResponsiveMobileFlag(breakpoint = 768, overrideWidth?: number): boolean {
  const [windowIsMobile, setWindowIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth <= breakpoint : false
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof overrideWidth === "number") return;
    const onResize = () => setWindowIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint, overrideWidth]);
  if (typeof overrideWidth === "number") {
    return overrideWidth <= breakpoint;
  }
  return windowIsMobile;
}

function buildSectionBackgroundImage(
  gradient?: string,
  resolvedBgImage?: string
): string | undefined {
  const parts: string[] = [];
  if (gradient?.trim()) parts.push(gradient.trim());
  if (resolvedBgImage?.trim()) parts.push(`url("${resolvedBgImage.trim()}")`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

/**
 * Resilient, hardware-smooth campaign video player:
 * - Respects prefers-reduced-motion by presenting the static poster/fallback cleanly.
 * - Avoids premature fallback/remount flicker during slow network buffering.
 * - Pauses smoothly when scrolled offscreen and resumes cleanly when visible.
 * - Cross-fades smoothly from matching poster to decoded first frame without visual snap.
 */
function CampaignVideo({
  id,
  sources,
  poster,
  autoplay,
  muted,
  loop,
  priority,
  mediaFit,
  objectPosition,
  mixBlendMode,
  className,
  wrapStage = true,
  fallbackNode,
}: {
  id: string;
  sources: Array<string | undefined>;
  poster?: string;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  priority?: boolean;
  mediaFit: HomepageMediaFit;
  objectPosition: string;
  mixBlendMode: "normal" | "multiply";
  className: string;
  wrapStage?: boolean;
  fallbackNode: React.ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [frameReady, setFrameReady] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  const sourcesKey = sources.map((s) => (s || "").trim()).filter(Boolean).join("|");
  const orderedSources = expandHomepageCampaignVideoSources(
    sourcesKey ? sourcesKey.split("|") : []
  );

  const activeSrc = orderedSources.find((src) => !failedUrls[src]);
  const effectiveAutoplay = autoplay && !prefersReducedMotion;
  const effectiveMuted = effectiveAutoplay ? true : muted;

  const markFailed = (src: string) => {
    setFailedUrls((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  useEffect(() => {
    setFrameReady(false);
  }, [activeSrc]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeSrc) return;

    if (!effectiveAutoplay) {
      el.pause();
      return;
    }

    let inViewport = true;

    const tryPlay = () => {
      if (!inViewport || !effectiveAutoplay) return;
      if (el.error) {
        markFailed(activeSrc);
        return;
      }
      if (el.paused) {
        const p = el.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {});
        }
      }
    };

    tryPlay();

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((entry) => entry.isIntersecting);
          inViewport = visible;
          if (visible) {
            tryPlay();
          } else if (!el.paused) {
            el.pause();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(el);
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible" && inViewport) {
        tryPlay();
      } else if (document.visibilityState !== "visible" && !el.paused) {
        el.pause();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeSrc, effectiveAutoplay]);

  if (!activeSrc) {
    return <>{fallbackNode}</>;
  }

  if (prefersReducedMotion) {
    if (poster) {
      const reducedImg = (
        <img
          data-testid="homepage-campaign-video-reduced-motion"
          className={className}
          src={poster}
          alt=""
          style={{
            objectFit: mediaFit,
            objectPosition,
            mixBlendMode,
          }}
        />
      );
      return wrapStage ? <div className="home-ref-video-stage">{reducedImg}</div> : reducedImg;
    }
    return <>{fallbackNode}</>;
  }

  const videoEl = (
    <video
      ref={videoRef}
      key={`${id}-vid-${activeSrc}`}
      data-testid="homepage-campaign-video"
      data-video-ready={frameReady ? "true" : "false"}
      className={`${className} ${frameReady ? "is-video-ready" : "is-video-loading"}`}
      src={activeSrc}
      poster={poster}
      autoPlay={effectiveAutoplay}
      muted={effectiveMuted}
      loop={loop}
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      preload={priority ? "auto" : "metadata"}
      onLoadedData={(e) => {
        const v = e.currentTarget;
        if (v.readyState >= 2 && (v.videoWidth === 0 || v.videoHeight === 0)) {
          markFailed(activeSrc);
          return;
        }
        setFrameReady(true);
        if (effectiveAutoplay && v.paused) {
          void v.play().catch(() => {});
        }
      }}
      onPlaying={() => {
        setFrameReady(true);
      }}
      onCanPlay={(e) => {
        const v = e.currentTarget;
        if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          setFrameReady(true);
          if (effectiveAutoplay && v.paused) {
            void v.play().catch(() => {});
          }
        }
      }}
      onError={() => markFailed(activeSrc)}
      style={{
        objectFit: mediaFit,
        objectPosition,
        mixBlendMode,
      }}
    />
  );

  if (wrapStage) {
    return (
      <div className="home-ref-video-stage">
        {poster ? (
          <img
            className="home-ref-video-poster-underlay"
            src={poster}
            alt=""
            aria-hidden="true"
            decoding="async"
            fetchPriority={priority ? "high" : undefined}
            style={{
              objectFit: mediaFit,
              objectPosition,
              mixBlendMode,
              opacity: frameReady ? 0 : 1,
              transition: "opacity 220ms ease-out",
            }}
          />
        ) : null}
        {videoEl}
      </div>
    );
  }
  return videoEl;
}

function ProductHero({
  campaign,
  linkedProduct,
  categoryPriceText,
  priority,
  previewViewportWidth,
  externalLinks = false,
}: {
  campaign: Campaign;
  linkedProduct?: Product;
  categoryPriceText?: string | null;
  priority: boolean;
  previewViewportWidth?: number;
  externalLinks?: boolean;
}) {
  const { resolvedUrl: resolvedDesktop } = useResolvedMediaUrl(campaign.image);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(campaign.mobileImage);
  const { resolvedUrl: resolvedVideo } = useResolvedMediaUrl(campaign.videoUrl);
  const { resolvedUrl: resolvedMobileVideo } = useResolvedMediaUrl(campaign.mobileVideoUrl);
  const { resolvedUrl: resolvedPoster } = useResolvedMediaUrl(campaign.posterUrl);
  const { resolvedUrl: resolvedMobilePoster } = useResolvedMediaUrl(campaign.mobilePosterUrl);
  const { resolvedUrl: resolvedBgImage } = useResolvedMediaUrl(campaign.backgroundImage);
  const isMobile = useResponsiveMobileFlag(768, previewViewportWidth);

  const rawMobileImg = resolvedMobile
    ? resolveEffectiveImageUrl(resolvedMobile, campaign.imageTransform)
    : undefined;
  const hasMobileArt = Boolean(rawMobileImg && rawMobileImg !== resolvedDesktop);

  const tone = campaign.tone || "dark";
  const backgroundColor = resolveLegacyBackgroundColor(tone, campaign.backgroundColor);
  const backgroundImage = buildSectionBackgroundImage(campaign.backgroundGradient, resolvedBgImage);
  const mediaFit = campaign.mediaFit || "contain";
  const objectPosition = resolveCssObjectPosition(
    campaign.mediaPosition || (mediaFit === "cover" ? "center" : "bottom")
  );
  const mixBlendMode = tone === "dark" ? "normal" : campaign.mediaBlendMode || "normal";
  const heroPresentation = resolveHeroImagePresentationStyle({
    transform: campaign.imageTransform,
    isMobile,
    mediaFit,
    mediaPosition: campaign.mediaPosition,
    mixBlendMode,
    sectionBackground: campaign.backgroundGradient || backgroundColor,
  });

  const unifiedVideo = resolveUnifiedCampaignVideoMedia({
    campaignId: campaign.id,
    videoUrl: resolvedVideo,
    mobileVideoUrl: resolvedMobileVideo,
    posterUrl: resolvedPoster,
    mobilePosterUrl: resolvedMobilePoster,
    desktopImage: resolvedDesktop,
    mobileImage: rawMobileImg,
    isMobile,
  });
  const videoSources = unifiedVideo.sources;
  const hasAnyVideo = campaign.mediaMode === "video" && videoSources.length > 0;
  const activePosterSrc = unifiedVideo.poster;

  const headingText = campaign.title || campaign.deviceName || "Featured Campaign";
  const distinctEyebrow =
    campaign.eyebrow?.trim() ||
    (campaign.deviceName?.trim() &&
    campaign.deviceName.trim().toLowerCase() !== headingText.trim().toLowerCase()
      ? campaign.deviceName.trim()
      : "");

  const heroTransformAttrs = {
    "data-hero-scale": String(heroPresentation.scale),
    "data-hero-offset-x": String(heroPresentation.offsetX),
    "data-hero-offset-y": String(heroPresentation.offsetY),
    "data-hero-viewport": isMobile ? "mobile" : "desktop",
    "data-hero-transform-active": heroPresentation.isCustomized ? "true" : "false",
  };

  const rawHeroDesktop = resolveEffectiveImageUrl(
    resolvedDesktop || activePosterSrc,
    campaign.imageTransform
  );
  const heroBgCss = campaign.backgroundGradient || backgroundColor;
  const { src: effectiveHeroDesktop } = useUnifiedStudioImageUrl(
    rawHeroDesktop,
    campaign.imageTransform,
    {
      sectionBackground: heroBgCss,
      fit: mediaFit,
      isMobile: false,
      enabled: !hasAnyVideo && mediaFit === "contain",
    }
  );
  const { src: unifiedHeroMobile } = useUnifiedStudioImageUrl(
    rawMobileImg,
    campaign.imageTransform,
    {
      sectionBackground: heroBgCss,
      fit: mediaFit,
      isMobile: true,
      enabled: Boolean(rawMobileImg) && !hasAnyVideo && mediaFit === "contain",
    }
  );
  const mobileImg = unifiedHeroMobile || rawMobileImg;

  const rawImageFallback = mobileImg ? (
    <picture key={`${campaign.id}-${effectiveHeroDesktop}-${mobileImg}`} className="home-ref-hero-picture">
      <source media="(max-width: 768px)" srcSet={mobileImg} />
      <img
        className={heroPresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-hero-image"}
        src={effectiveHeroDesktop}
        alt={campaign.alt || headingText}
        style={heroPresentation.style}
        {...heroTransformAttrs}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding={priority ? "sync" : "async"}
      />
    </picture>
  ) : (
    <img
      key={`${campaign.id}-${effectiveHeroDesktop}`}
      className={heroPresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-hero-image"}
      src={effectiveHeroDesktop}
      alt={campaign.alt || headingText}
      style={heroPresentation.style}
      {...heroTransformAttrs}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding={priority ? "sync" : "async"}
    />
  );

  const imageFallback = heroPresentation.frameStyle ? (
    <div
      className="home-ref-hero-image overflow-hidden"
      data-image-frame-bg="custom"
      style={heroPresentation.frameStyle}
    >
      {rawImageFallback}
    </div>
  ) : (
    rawImageFallback
  );

  return (
    <section
      className={`home-ref-hero home-ref-${tone} ${
        mediaFit === "cover" ? "home-ref-media-cover" : "home-ref-media-contain"
      } ${hasMobileArt ? "has-mobile-hero" : ""}`}
      data-campaign-id={campaign.id}
      data-tone={tone}
      data-bg={backgroundColor}
      data-media-mode={hasAnyVideo ? "video" : "image"}
      style={{
        backgroundColor,
        backgroundImage,
        backgroundSize: resolvedBgImage ? "cover" : undefined,
        backgroundPosition: resolvedBgImage ? "center" : undefined,
      }}
      aria-labelledby={`home-ref-${campaign.id}-title`}
    >
      <div className="home-ref-copy">
        {distinctEyebrow ? (
          <span className="home-ref-eyebrow" data-testid="campaign-eyebrow">
            {distinctEyebrow}
          </span>
        ) : null}
        <h1 id={`home-ref-${campaign.id}-title`}>{headingText}</h1>
        {campaign.subtitle ? <p>{campaign.subtitle}</p> : null}
        {campaign.description ? (
          <p className="home-ref-description" data-testid="campaign-description">
            {campaign.description}
          </p>
        ) : null}
        {campaign.promoText ? (
          <p className="home-ref-promo-text">{campaign.promoText}</p>
        ) : null}
        <CampaignPriceDisplay
          product={linkedProduct}
          categoryPriceText={categoryPriceText}
          isPreOrder={Boolean(
            campaign.primary?.to?.startsWith("/pre-order") ||
              campaign.secondary?.to?.startsWith("/pre-order")
          )}
        />
        <CampaignActions
          primary={campaign.primary}
          secondary={campaign.secondary}
          externalLinks={externalLinks}
        />
      </div>
      {hasAnyVideo ? (
        <CampaignVideo
          id={campaign.id}
          sources={videoSources}
          poster={activePosterSrc}
          autoplay={campaign.videoAutoplay !== false}
          muted={campaign.videoMuted !== false}
          loop={campaign.videoLoop !== false}
          priority={priority}
          mediaFit={mediaFit}
          objectPosition={objectPosition}
          mixBlendMode={mixBlendMode}
          className="home-ref-hero-image home-ref-video-media"
          wrapStage={mediaFit !== "cover"}
          fallbackNode={imageFallback}
        />
      ) : (
        imageFallback
      )}
    </section>
  );
}

function ProductTile({
  campaign,
  linkedProduct,
  categoryPriceText,
  previewViewportWidth,
  externalLinks = false,
}: {
  campaign: Campaign;
  linkedProduct?: Product;
  categoryPriceText?: string | null;
  previewViewportWidth?: number;
  externalLinks?: boolean;
}) {
  const { resolvedUrl: resolvedDesktop } = useResolvedMediaUrl(campaign.image);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(campaign.mobileImage);
  const { resolvedUrl: resolvedVideo } = useResolvedMediaUrl(campaign.videoUrl);
  const { resolvedUrl: resolvedMobileVideo } = useResolvedMediaUrl(campaign.mobileVideoUrl);
  const { resolvedUrl: resolvedPoster } = useResolvedMediaUrl(campaign.posterUrl);
  const { resolvedUrl: resolvedMobilePoster } = useResolvedMediaUrl(campaign.mobilePosterUrl);
  const { resolvedUrl: resolvedBgImage } = useResolvedMediaUrl(campaign.backgroundImage);
  const isMobile = useResponsiveMobileFlag(768, previewViewportWidth);

  const tone = campaign.tone || "light";
  const backgroundColor = resolveLegacyBackgroundColor(tone, campaign.backgroundColor);
  const backgroundImage = buildSectionBackgroundImage(campaign.backgroundGradient, resolvedBgImage);
  const mediaFit = campaign.mediaFit || "contain";
  const objectPosition = resolveCssObjectPosition(
    campaign.mediaPosition || (mediaFit === "cover" ? "center" : "bottom")
  );
  const mixBlendMode = tone === "dark" ? "normal" : campaign.mediaBlendMode || "normal";

  const unifiedVideo = resolveUnifiedCampaignVideoMedia({
    campaignId: campaign.id,
    videoUrl: resolvedVideo,
    mobileVideoUrl: resolvedMobileVideo,
    posterUrl: resolvedPoster,
    mobilePosterUrl: resolvedMobilePoster,
    desktopImage: resolvedDesktop,
    mobileImage: resolvedMobile,
    isMobile,
  });
  const videoSources = unifiedVideo.sources;
  const hasAnyVideo = campaign.mediaMode === "video" && videoSources.length > 0;
  const activePosterSrc = unifiedVideo.poster;

  const headingText = campaign.title || campaign.deviceName || "Featured Tile";
  const distinctEyebrow =
    campaign.eyebrow?.trim() ||
    (campaign.deviceName?.trim() &&
    campaign.deviceName.trim().toLowerCase() !== headingText.trim().toLowerCase()
      ? campaign.deviceName.trim()
      : "");

  const tilePresentation = resolveHeroImagePresentationStyle({
    transform: campaign.imageTransform,
    isMobile,
    mediaFit,
    mediaPosition: campaign.mediaPosition,
    mixBlendMode,
    sectionBackground: campaign.backgroundGradient || backgroundColor,
  });

  const rawTileDesktop = resolveEffectiveImageUrl(
    resolvedDesktop || activePosterSrc,
    campaign.imageTransform
  );
  const rawTileMobile = resolvedMobile
    ? resolveEffectiveImageUrl(resolvedMobile, campaign.imageTransform)
    : undefined;
  const tileBgCss = campaign.backgroundGradient || backgroundColor;
  const { src: effectiveTileDesktop } = useUnifiedStudioImageUrl(
    rawTileDesktop,
    campaign.imageTransform,
    {
      sectionBackground: tileBgCss,
      fit: mediaFit,
      isMobile: false,
      enabled: !hasAnyVideo && mediaFit === "contain",
    }
  );
  const { src: unifiedTileMobile } = useUnifiedStudioImageUrl(
    rawTileMobile,
    campaign.imageTransform,
    {
      sectionBackground: tileBgCss,
      fit: mediaFit,
      isMobile: true,
      enabled: Boolean(rawTileMobile) && !hasAnyVideo && mediaFit === "contain",
    }
  );
  const effectiveTileMobile = unifiedTileMobile || rawTileMobile;

  const rawTileFallback = effectiveTileMobile ? (
    <picture key={`${campaign.id}-${effectiveTileDesktop}-${effectiveTileMobile}`} className="home-ref-hero-picture">
      <source media="(max-width: 768px)" srcSet={effectiveTileMobile} />
      <img
        className={tilePresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-tile-image"}
        src={effectiveTileDesktop}
        alt={campaign.alt || headingText}
        style={tilePresentation.style}
        loading="lazy"
        decoding="async"
      />
    </picture>
  ) : (
    <img
      key={`${campaign.id}-${effectiveTileDesktop}`}
      className={tilePresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-tile-image"}
      src={effectiveTileDesktop}
      alt={campaign.alt || headingText}
      style={tilePresentation.style}
      loading="lazy"
      decoding="async"
    />
  );

  const imageFallback = tilePresentation.frameStyle ? (
    <div
      className="home-ref-tile-image overflow-hidden"
      data-image-frame-bg="custom"
      style={tilePresentation.frameStyle}
    >
      {rawTileFallback}
    </div>
  ) : (
    rawTileFallback
  );

  return (
    <section
      className={`home-ref-tile home-ref-${tone} ${
        mediaFit === "cover" ? "home-ref-media-cover" : "home-ref-media-contain"
      }`}
      data-campaign-id={campaign.id}
      data-tone={tone}
      data-bg={backgroundColor}
      data-media-mode={hasAnyVideo ? "video" : "image"}
      style={{
        backgroundColor,
        backgroundImage,
        backgroundSize: resolvedBgImage ? "cover" : undefined,
        backgroundPosition: resolvedBgImage ? "center" : undefined,
      }}
      aria-labelledby={`home-ref-${campaign.id}-title`}
    >
      <div className="home-ref-copy">
        {distinctEyebrow ? (
          <span className="home-ref-eyebrow" data-testid="campaign-eyebrow">
            {distinctEyebrow}
          </span>
        ) : null}
        <h2 id={`home-ref-${campaign.id}-title`}>{headingText}</h2>
        {campaign.subtitle ? <p>{campaign.subtitle}</p> : null}
        {campaign.description ? (
          <p className="home-ref-description" data-testid="campaign-description">
            {campaign.description}
          </p>
        ) : null}
        {campaign.promoText ? (
          <p className="home-ref-promo-text">{campaign.promoText}</p>
        ) : null}
        <CampaignPriceDisplay
          product={linkedProduct}
          categoryPriceText={categoryPriceText}
          isPreOrder={Boolean(
            campaign.primary?.to?.startsWith("/pre-order") ||
              campaign.secondary?.to?.startsWith("/pre-order")
          )}
        />
        <CampaignActions
          primary={campaign.primary}
          secondary={campaign.secondary}
          externalLinks={externalLinks}
        />
      </div>
      {hasAnyVideo ? (
        <CampaignVideo
          id={campaign.id}
          sources={videoSources}
          poster={activePosterSrc}
          autoplay={campaign.videoAutoplay !== false}
          muted={campaign.videoMuted !== false}
          loop={campaign.videoLoop !== false}
          mediaFit={mediaFit}
          objectPosition={objectPosition}
          mixBlendMode={mixBlendMode}
          className="home-ref-tile-image home-ref-video-media"
          wrapStage={false}
          fallbackNode={imageFallback}
        />
      ) : (
        imageFallback
      )}
    </section>
  );
}

function CustomGalleryGrid({
  items,
  fit,
  blendMode,
}: {
  items: NonNullable<CustomHomepageSection["galleryImages"]>;
  fit: HomepageMediaFit;
  blendMode: "normal" | "multiply";
}) {
  return (
    <div className="home-ref-custom-gallery-grid" data-testid="homepage-custom-gallery">
      {items.map((item, idx) => (
        <CustomGalleryCard key={`${item.src}-${idx}`} item={item} fit={fit} blendMode={blendMode} />
      ))}
    </div>
  );
}

function CustomGalleryCard({
  item,
  fit,
  blendMode,
}: {
  item: NonNullable<CustomHomepageSection["galleryImages"]>[number];
  fit: HomepageMediaFit;
  blendMode: "normal" | "multiply";
}) {
  const { resolvedUrl } = useResolvedMediaUrl(item.src);
  if (!resolvedUrl) return null;
  return (
    <figure className="home-ref-custom-gallery-item">
      <img
        src={resolvedUrl}
        alt={item.alt || item.caption || ""}
        style={{ objectFit: fit, mixBlendMode: blendMode }}
        loading="lazy"
      />
      {item.caption ? <figcaption>{item.caption}</figcaption> : null}
    </figure>
  );
}

function CustomHomepageSectionView({
  section,
  linkedProduct,
  previewViewportWidth,
  externalLinks = false,
}: {
  section: CustomHomepageSection;
  linkedProduct?: Product;
  previewViewportWidth?: number;
  externalLinks?: boolean;
}) {
  const { resolvedUrl: resolvedDesktop } = useResolvedMediaUrl(section.image);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(section.mobileImage);
  const { resolvedUrl: resolvedVideo } = useResolvedMediaUrl(section.videoUrl);
  const { resolvedUrl: resolvedMobileVideo } = useResolvedMediaUrl(section.mobileVideoUrl);
  const { resolvedUrl: resolvedPoster } = useResolvedMediaUrl(section.posterUrl);
  const { resolvedUrl: resolvedMobilePoster } = useResolvedMediaUrl(section.mobilePosterUrl);
  const { resolvedUrl: resolvedBgImage } = useResolvedMediaUrl(section.backgroundImage);
  const isMobile = useResponsiveMobileFlag(768, previewViewportWidth);

  const tone = section.tone || "light";
  const backgroundColor = resolveLegacyBackgroundColor(tone, section.backgroundColor);
  const backgroundImage = buildSectionBackgroundImage(section.backgroundGradient, resolvedBgImage);
  const mediaFit = section.mediaFit || "contain";
  const objectPosition = resolveCssObjectPosition(
    section.mediaPosition || (mediaFit === "cover" ? "center" : "bottom")
  );
  const mixBlendMode = tone === "dark" ? "normal" : section.mediaBlendMode || "normal";
  const sectionPresentation = resolveHeroImagePresentationStyle({
    transform: section.imageTransform,
    isMobile,
    mediaFit,
    mediaPosition: section.mediaPosition,
    mixBlendMode,
    sectionBackground: section.backgroundGradient || backgroundColor,
  });
  const variant = section.layoutVariant || "full-hero";

  const unifiedVideo = resolveUnifiedCampaignVideoMedia({
    campaignId: section.id,
    videoUrl: resolvedVideo,
    mobileVideoUrl: resolvedMobileVideo,
    posterUrl: resolvedPoster,
    mobilePosterUrl: resolvedMobilePoster,
    desktopImage: resolvedDesktop,
    mobileImage: resolvedMobile,
    isMobile,
  });
  const videoSources = unifiedVideo.sources;
  const hasAnyVideo =
    (section.mediaMode === "video" || variant === "video-showcase") &&
    videoSources.length > 0;
  const activePosterSrc = unifiedVideo.poster;

  const headingText = section.title || section.deviceName || section.internalName || "Featured Section";
  const distinctEyebrow =
    section.eyebrow?.trim() ||
    (section.deviceName?.trim() &&
    section.deviceName.trim().toLowerCase() !== headingText.trim().toLowerCase()
      ? section.deviceName.trim()
      : "");

  const isSplit = variant === "split-left" || variant === "split-right";
  const isGalleryLayout =
    variant === "gallery" && Array.isArray(section.galleryImages) && section.galleryImages.length > 0;

  const customMinHeight = isMobile
    ? section.minHeightMobile
      ? `${section.minHeightMobile}px`
      : undefined
    : section.minHeightDesktop
    ? `${section.minHeightDesktop}px`
    : undefined;

  const sectionTransformAttrs = {
    "data-hero-scale": String(sectionPresentation.scale),
    "data-hero-offset-x": String(sectionPresentation.offsetX),
    "data-hero-offset-y": String(sectionPresentation.offsetY),
    "data-hero-viewport": isMobile ? "mobile" : "desktop",
    "data-hero-transform-active": sectionPresentation.isCustomized ? "true" : "false",
  };

  const effectiveSectionDesktop = resolveEffectiveImageUrl(
    resolvedDesktop || activePosterSrc,
    section.imageTransform
  );
  const effectiveSectionMobile = resolvedMobile
    ? resolveEffectiveImageUrl(resolvedMobile, section.imageTransform)
    : undefined;

  const rawSectionFallback = effectiveSectionMobile ? (
    <picture key={`${section.id}-${effectiveSectionDesktop}-${effectiveSectionMobile}`} className="home-ref-hero-picture">
      <source media="(max-width: 768px)" srcSet={effectiveSectionMobile} />
      <img
        className={sectionPresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-hero-image"}
        src={effectiveSectionDesktop}
        alt={section.alt || headingText}
        style={sectionPresentation.style}
        {...sectionTransformAttrs}
        loading="lazy"
        decoding="async"
      />
    </picture>
  ) : (
    <img
      key={`${section.id}-${effectiveSectionDesktop}`}
      className={sectionPresentation.frameStyle ? "w-full h-full max-w-full max-h-full" : "home-ref-hero-image"}
      src={effectiveSectionDesktop}
      alt={section.alt || headingText}
      style={sectionPresentation.style}
      {...sectionTransformAttrs}
      loading="lazy"
      decoding="async"
    />
  );

  const imageFallback = sectionPresentation.frameStyle ? (
    <div
      className="home-ref-hero-image overflow-hidden"
      data-image-frame-bg="custom"
      style={sectionPresentation.frameStyle}
    >
      {rawSectionFallback}
    </div>
  ) : (
    rawSectionFallback
  );

  return (
    <section
      className={`home-ref-hero home-ref-custom-section home-ref-variant-${variant} home-ref-${tone} ${
        mediaFit === "cover" && !isSplit && !isGalleryLayout
          ? "home-ref-media-cover"
          : "home-ref-media-contain"
      }`}
      data-custom-section-id={section.id}
      data-campaign-id={section.id}
      data-tone={tone}
      data-bg={backgroundColor}
      data-layout-variant={variant}
      data-mobile-layout={section.mobileLayout || "stack"}
      data-container-width={section.containerWidth || "full"}
      data-media-mode={hasAnyVideo ? "video" : "image"}
      style={{
        backgroundColor,
        backgroundImage,
        backgroundSize: resolvedBgImage ? "cover" : undefined,
        backgroundPosition: resolvedBgImage ? "center" : undefined,
        minHeight: customMinHeight,
      }}
      aria-labelledby={`home-ref-custom-${section.id}-title`}
    >
      <div className="home-ref-copy">
        {distinctEyebrow ? (
          <span className="home-ref-eyebrow" data-testid="custom-section-eyebrow">
            {distinctEyebrow}
          </span>
        ) : null}
        <h2 id={`home-ref-custom-${section.id}-title`} className="home-ref-custom-heading">
          {headingText}
        </h2>
        {section.subtitle ? <p>{section.subtitle}</p> : null}
        {section.description ? (
          <p className="home-ref-description" data-testid="custom-section-description">
            {section.description}
          </p>
        ) : null}
        {section.promoText ? (
          <p className="home-ref-promo-text">{section.promoText}</p>
        ) : null}
        <CampaignPriceDisplay
          product={linkedProduct}
          isPreOrder={Boolean(
            section.primary?.to?.startsWith("/pre-order") ||
              section.secondary?.to?.startsWith("/pre-order")
          )}
        />
        <CampaignActions
          primary={section.primary}
          secondary={section.secondary}
          extraActions={section.extraActions}
          externalLinks={externalLinks}
        />
      </div>
      {isGalleryLayout ? (
        <CustomGalleryGrid
          items={section.galleryImages!}
          fit={mediaFit}
          blendMode={mixBlendMode}
        />
      ) : hasAnyVideo ? (
        <CampaignVideo
          id={section.id}
          sources={videoSources}
          poster={activePosterSrc}
          autoplay={section.videoAutoplay !== false}
          muted={section.videoMuted !== false}
          loop={section.videoLoop !== false}
          mediaFit={mediaFit}
          objectPosition={objectPosition}
          mixBlendMode={mixBlendMode}
          className="home-ref-hero-image home-ref-video-media"
          wrapStage={mediaFit !== "cover"}
          fallbackNode={imageFallback}
        />
      ) : (
        imageFallback
      )}
    </section>
  );
}

function ServiceFlyerCard({
  flyer,
  previewViewportWidth,
  externalLinks = false,
}: {
  flyer: Pick<ServiceFlyer, "title" | "image" | "alt" | "to" | "backgroundColor" | "imagePresentation">;
  previewViewportWidth?: number;
  externalLinks?: boolean;
}) {
  const { resolvedUrl } = useResolvedMediaUrl(flyer.image);
  const isMobile = useResponsiveMobileFlag(768, previewViewportWidth);
  const rawSrc = resolvedUrl || flyer.image;
  const src = resolveEffectiveImageUrl(rawSrc, flyer.imagePresentation);
  const isLocalPublicPng = !src.startsWith("blob:") && src.endsWith(".png") && !src.startsWith("http");
  const webpSrc = isLocalPublicPng ? src.replace(/\.png$/, ".webp") : src;
  const flyerStyle = resolveImagePresentationStyle(flyer.imagePresentation, {
    isMobile,
    defaultFit: "cover",
    sectionBackground: flyer.backgroundColor || "#0f172a",
  });
  const flyerFrameStyle = resolveImageFrameStyle(flyer.imagePresentation, {
    isMobile,
    baseStyle: flyer.backgroundColor ? { backgroundColor: flyer.backgroundColor } : undefined,
  });
  const inner = (
    <picture>
      {webpSrc !== src ? <source type="image/webp" srcSet={webpSrc} /> : null}
      <img src={src} alt={flyer.alt} style={flyerStyle} width={1024} height={1536} loading="eager" decoding="async" />
    </picture>
  );
  if (externalLinks) {
    const targetPath = (flyer.to || "/store").startsWith("/") ? flyer.to || "/store" : `/${flyer.to}`;
    return (
      <a
        className="home-ref-service-card"
        href={`${getPublicOrigin()}${targetPath}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={flyer.title}
        style={flyerFrameStyle}
      >
        {inner}
      </a>
    );
  }
  return (
    <Link
      className="home-ref-service-card"
      to={flyer.to}
      aria-label={flyer.title}
      style={flyerFrameStyle}
    >
      {inner}
    </Link>
  );
}

function ServiceFlyerCarousel({
  flyers,
  previewViewportWidth,
  externalLinks = false,
}: {
  flyers?: ServiceFlyer[];
  previewViewportWidth?: number;
  externalLinks?: boolean;
}) {
  const { homepage } = useCms();
  const activeFlyers =
    flyers && flyers.length > 0
      ? flyers
      : homepage?.serviceFlyers?.filter((f) => f.enabled) && homepage.serviceFlyers.filter((f) => f.enabled).length > 0
      ? homepage.serviceFlyers.filter((f) => f.enabled)
      : serviceFlyers;

  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const updateButtons = () => {
      setCanScrollLeft(track.scrollLeft > 4);
      setCanScrollRight(track.scrollLeft < track.scrollWidth - track.clientWidth - 4);
    };
    updateButtons();
    track.addEventListener("scroll", updateButtons, { passive: true });
    window.addEventListener("resize", updateButtons);
    return () => {
      track.removeEventListener("scroll", updateButtons);
      window.removeEventListener("resize", updateButtons);
    };
  }, []);

  const scrollFlyers = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector<HTMLElement>(".home-ref-service-card");
    if (!card) return;
    const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 0;
    track.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <section className="home-ref-services" aria-labelledby="home-ref-services-title">
      <div className="home-ref-services-heading">
        <div>
          <h2 id="home-ref-services-title">Our Services</h2>
          <p>Professional device repairs and support from Buy & Sell GH.</p>
        </div>
        <div className="home-ref-service-controls" aria-label="Service flyers navigation">
          <button type="button" aria-label="Previous service flyer" onClick={() => scrollFlyers(-1)} disabled={!canScrollLeft}><ChevronLeft size={20} aria-hidden="true" /></button>
          <button type="button" aria-label="Next service flyer" onClick={() => scrollFlyers(1)} disabled={!canScrollRight}><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="home-ref-service-track" ref={trackRef} role="region" aria-label="Buy & Sell GH service flyers" tabIndex={0}>
        {activeFlyers.map((flyer, index) => (
          <ServiceFlyerCard
            flyer={flyer}
            previewViewportWidth={previewViewportWidth}
            externalLinks={externalLinks}
            key={`${flyer.id || flyer.title}-${index}`}
          />
        ))}
      </div>
    </section>
  );
}
