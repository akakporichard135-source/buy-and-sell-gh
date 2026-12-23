import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useCms } from "../../cms/CmsContext";
import { defaultMainStoreConfig } from "../../cms/defaultCmsData";
import type { MainStoreConfig, MainStorePromoCard, StorePageSection } from "../../cms/types";
import {
  getProductFamily,
  productBuyPath,
  productStoryPath,
} from "../../catalog/productExperience";
import { getPublicPurchaseAction } from "../../catalog/productPurchaseAction";
import { isProductOrderable } from "../../catalog/productCatalog";
import { isBrandNewCardSuppressedByUkUsedTransfer } from "../../catalog/conditionIsolation";
import { whatsappUrl } from "../../utils/whatsapp";
import type { Product } from "../../types/product";
import { resolveCatalogueProductImage } from "../../utils/productImages";
import { resolveStorefrontCardPrice } from "../../utils/productPricing";
import { StoreCarousel } from "./StoreCarousel";
import {
  buildMixedShelfEntries,
  StoreEditorialPromoTile,
  StoreWhiteProductTile,
} from "./StoreEditorialAndProductTiles";
import { resolveBuiltInSectionBgStyle } from "./storeSectionStyle";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../../cms/imagePresentation";
import {
  isPrecomposedStoreEditorialBackdrop,
  sanitizeProductAltText,
} from "../../cms/mediaHygiene";
import { useUnifiedStudioImageUrl } from "../../cms/unifiedProductCutout";
import {
  applyProductProportionStyle,
  getProductImageProportionProfile,
} from "../../utils/productImageProportions";
import { resolveSolidCardTheme, useAdaptiveOverlayCardContrast } from "./storeCardContrast";

function normalizeSlugToken(slug: string): string {
  return slug.replace(/-inch-/g, "-").trim().toLowerCase();
}

function resolveCatalogProductForCard(
  card: MainStorePromoCard,
  products: Product[]
): Product | undefined {
  if (!products.length) return undefined;

  const lookupKeys = [card.productSlug, card.id].filter((s): s is string => Boolean(s?.trim()));
  for (const key of lookupKeys) {
    const exact = products.find((item) => item.slug === key || item.id === key);
    if (exact) return exact;

    const normKey = normalizeSlugToken(key);
    const normExact = products.find((item) => normalizeSlugToken(item.slug) === normKey);
    if (normExact) return normExact;
  }

  const buyMatch = card.actionPath?.match(/\/shop\/buy-[^/]+\/([^/?#]+)/i);
  if (buyMatch?.[1]) {
    const targetSlug = buyMatch[1].trim().toLowerCase();
    const byAction = products.find(
      (item) =>
        item.slug.toLowerCase() === targetSlug ||
        normalizeSlugToken(item.slug) === normalizeSlugToken(targetSlug)
    );
    if (byAction) return byAction;
  }

  return undefined;
}

function StoreLatestVibrantCard({
  card,
  index,
  products,
  isMobile,
}: {
  card: MainStorePromoCard;
  index: number;
  products: Product[];
  isMobile: boolean;
}) {
  const product = resolveCatalogProductForCard(card, products);
  const catalogImg = product ? resolveCatalogueProductImage(product) : null;
  const displayName = card.name?.trim() || product?.name || card.alt || "Featured Device";
  const imageSrc = card.image?.trim() || catalogImg?.src || "";
  const imageAlt = sanitizeProductAltText(card.alt || catalogImg?.alt, displayName);
  const configuredTheme = card.theme || "light";

  const action = product ? getPublicPurchaseAction(product) : undefined;
  const isPreOrderDestination = Boolean(card.actionPath?.startsWith("/pre-order"));
  const cardPrice = product
    ? resolveStorefrontCardPrice(product, { isPreOrder: isPreOrderDestination })
    : null;
  const isProductOutOfStock = Boolean(
    cardPrice?.isOutOfStock ||
      (product &&
        !isProductOrderable(product) &&
        (product.stockStatus === "Out of Stock" ||
          product.stockStatus === "Sold" ||
          product.stockQuantity <= 0))
  );
  const outOfStockBadgeLabel = product?.stockStatus === "Sold" ? "Sold" : "Out of Stock";
  const priceText = cardPrice
    ? cardPrice.priceText
    : isPreOrderDestination
      ? "Pre-order · Contact for Price"
      : "";
  const previousPriceText = cardPrice?.isAvailable ? cardPrice.previousPriceText : undefined;

  let actionLabel = card.actionLabel || "Buy";
  let actionPath = card.actionPath;
  if (action === "buy" && product) {
    actionLabel = "Buy";
    if (!actionPath || isPreOrderDestination) {
      actionPath = productBuyPath(getProductFamily(product), product.slug);
    }
  } else if (action === "enquire") {
    actionLabel = "Enquire";
    actionPath = whatsappUrl(
      `Hello Buy & Sell GH, I would like to enquire about ${product?.name || card.name}. Please confirm availability and pricing.`
    );
  } else if (isPreOrderDestination) {
    actionLabel = card.actionLabel || "Pre-order";
  } else if (product) {
    actionLabel = "View Pricing";
    actionPath = actionPath || productBuyPath(getProductFamily(product), product.slug);
  }

  const learnMorePath =
    card.learnMorePath ||
    (product ? productStoryPath(getProductFamily(product), product.slug) : actionPath || "/store");

  const isExternalAction = Boolean(actionPath && /^https?:\/\//i.test(actionPath));
  const cardStyle = card.backgroundColor ? { backgroundColor: card.backgroundColor } : undefined;
  const effectiveRawUrl = resolveEffectiveImageUrl(imageSrc, card.imagePresentation);
  const isFullBleedCover =
    card.imagePresentation?.objectFit === "cover" ||
    isPrecomposedStoreEditorialBackdrop(effectiveRawUrl);
  const cardSurfaceBg = card.backgroundColor || (configuredTheme === "dark" ? "#0b0b0d" : "#ffffff");
  const { src: unifiedCardImgSrc, isUnifiedCutout } = useUnifiedStudioImageUrl(
    imageSrc,
    card.imagePresentation,
    {
      sectionBackground: cardSurfaceBg,
      fit: isFullBleedCover ? "cover" : "contain",
      isMobile,
      enabled: !isFullBleedCover,
    }
  );
  const resolvedCardImgSrc = isFullBleedCover ? effectiveRawUrl : unifiedCardImgSrc;
  const contrast = useAdaptiveOverlayCardContrast({
    imageUrl: isFullBleedCover ? resolvedCardImgSrc : "",
    configuredTheme,
    backgroundColor: card.backgroundColor,
    objectFit: card.imagePresentation?.objectFit || "cover",
    objectPosition: "center bottom",
    cardAspect: 400 / 500,
  });
  const theme = isFullBleedCover
    ? contrast.effectiveTheme
    : resolveSolidCardTheme(configuredTheme, card.backgroundColor);
  const cardSectionBg = card.backgroundColor || (theme === "dark" ? "#0b0b0d" : "#ffffff");
  const imgFrameStyle = resolveImageFrameStyle(card.imagePresentation, {
    isMobile,
    clearContainerTintOnInherit: true,
  });
  const proportionProfile = getProductImageProportionProfile({
    slug: product?.slug || card.productSlug || card.id,
    name: displayName,
    category: product?.category,
    alt: imageAlt,
  });
  const studioImgStyle = applyProductProportionStyle(
    resolveImagePresentationStyle(card.imagePresentation, {
      isMobile,
      defaultFit: "contain",
      sectionBackground: cardSectionBg,
    }),
    proportionProfile,
    "latest",
    card.imagePresentation,
    isMobile
  );

  return (
    <article
      className={`store-vibrant-card is-${theme} ${isFullBleedCover ? "is-cover-backdrop" : "is-studio-framed"}`}
      style={cardStyle}
      data-product-slug={product?.slug || card.id}
      data-proportion={proportionProfile.archetype}
      data-contrast-theme={theme}
      data-contrast-reason={isFullBleedCover ? contrast.reason : "solid-card-surface"}
    >
      {isFullBleedCover &&
        resolvedCardImgSrc &&
        (imgFrameStyle ? (
          <div
            className="store-vibrant-card-bg overflow-hidden"
            data-image-frame-bg="custom"
            style={imgFrameStyle}
          >
            <img
              src={resolvedCardImgSrc}
              alt={imageAlt}
              loading="eager"
              decoding="async"
              fetchPriority={index < 3 ? "high" : "auto"}
              className="w-full h-full max-w-full max-h-full"
              style={resolveImagePresentationStyle(card.imagePresentation, {
                isMobile,
                defaultFit: "cover",
                sectionBackground: cardSectionBg,
              })}
            />
          </div>
        ) : (
          <img
            src={resolvedCardImgSrc}
            alt={imageAlt}
            loading="eager"
            decoding="async"
            fetchPriority={index < 3 ? "high" : "auto"}
            className="store-vibrant-card-bg"
            style={resolveImagePresentationStyle(card.imagePresentation, {
              isMobile,
              defaultFit: "cover",
              sectionBackground: cardSectionBg,
            })}
          />
        ))}

      {isFullBleedCover && contrast.scrimCss && (
        <div
          className={`store-card-readability-scrim is-${contrast.scrimStrength}`}
          style={{ background: contrast.scrimCss }}
          aria-hidden="true"
        />
      )}

      <Link
        to={learnMorePath}
        className="store-vibrant-card-overlay-link"
        aria-label={`Explore ${displayName}`}
      />

      <div className="store-vibrant-card-copy">
        {isProductOutOfStock ? (
          <span
            className="store-vibrant-card-oos-pill"
            data-testid="store-latest-oos-badge"
          >
            {outOfStockBadgeLabel}
          </span>
        ) : (
          card.eyebrow && <p className="store-vibrant-card-eyebrow">{card.eyebrow}</p>
        )}
        <h3 className="store-vibrant-card-title">{displayName}</h3>
        {card.statement && <p className="store-vibrant-card-statement">{card.statement}</p>}
      </div>

      {!isFullBleedCover && resolvedCardImgSrc && (
        <div
          className="store-vibrant-card-stage"
          style={imgFrameStyle}
        >
          <img
            src={resolvedCardImgSrc}
            alt={imageAlt}
            loading="eager"
            decoding="async"
            fetchPriority={index < 3 ? "high" : "auto"}
            className="store-vibrant-card-stage-img"
            data-unified-cutout={isUnifiedCutout ? "true" : undefined}
            style={studioImgStyle}
          />
        </div>
      )}

      <div className={`store-vibrant-card-footer ${priceText ? "" : "is-actions-only"}`}>
        {priceText && (
          <div className="store-vibrant-card-footer-price">
            <p
              className={`store-vibrant-card-price ${cardPrice?.isEnquiry || isProductOutOfStock ? "is-muted" : ""}`}
              data-testid="store-latest-price"
            >
              <span>{priceText}</span>
              {previousPriceText && (
                <span className="store-vibrant-card-price-old">{previousPriceText}</span>
              )}
            </p>
          </div>
        )}

        <div className="store-vibrant-card-footer-actions">
          {isExternalAction ? (
            <a
              href={actionPath}
              target="_blank"
              rel="noopener noreferrer"
              className="store-vibrant-buy-pill"
              aria-label={`${actionLabel} ${displayName}`}
            >
              {actionLabel}
            </a>
          ) : (
            <Link
              to={actionPath || learnMorePath}
              className="store-vibrant-buy-pill"
              aria-label={`${actionLabel} ${displayName}`}
            >
              {actionLabel}
            </Link>
          )}

          {isExternalAction ? (
            <a
              href={actionPath}
              target="_blank"
              rel="noopener noreferrer"
              className="store-tile-circle-cta is-inline"
              aria-label={`Go to ${displayName}`}
            >
              <ChevronRight size={18} strokeWidth={2.3} aria-hidden="true" />
            </a>
          ) : (
            <Link
              to={actionPath || learnMorePath}
              className="store-tile-circle-cta is-inline"
              aria-label={`Go to ${displayName}`}
            >
              <ChevronRight size={18} strokeWidth={2.3} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * SHELF 1 — THE LATEST
 * Vibrant 400×500 pastel & dark studio cards with live Supabase GH₵ pricing,
 * stock-aware Buy/View Pricing/Enquire CTA, and bottom-right > circle.
 */
export function StoreLatestCarousel({
  products,
  section,
  configOverride,
}: {
  products: Product[];
  section?: StorePageSection;
  configOverride?: MainStoreConfig;
}) {
  const { mainStore } = useCms();
  const isMobile = useIsMobileViewport();
  const activeConfig = configOverride || mainStore;
  const rawCards = activeConfig?.latestCards?.length
    ? activeConfig.latestCards
    : defaultMainStoreConfig.latestCards;
  // Automatically exclude Brand New showcase cards whose product was transferred to UK Used
  const cards = rawCards.filter((card) => {
    const matched = resolveCatalogProductForCard(card, products);
    return !isBrandNewCardSuppressedByUkUsedTransfer(matched, products);
  });

  const eyebrow =
    section?.eyebrow !== undefined && section.eyebrow !== ""
      ? section.eyebrow
      : "The latest.";
  const title = section?.heading?.trim() || "Wonderful and colorful choices.";
  const bgStyle = resolveBuiltInSectionBgStyle(section?.backgroundColor);
  const headerRight =
    section?.buttonLabel && section?.buttonDestination ? (
      <Link to={section.buttonDestination} className="store-section-header-link">
        {section.buttonLabel} <ChevronRight size={14} aria-hidden="true" />
      </Link>
    ) : undefined;

  return (
    <section
      className="store-section store-latest-section"
      aria-labelledby="store-latest-title"
      style={bgStyle}
      data-section-id={section?.id || "section-latest-carousel"}
    >
      <StoreCarousel
        variant="apple"
        titleId="store-latest-title"
        eyebrow={eyebrow}
        title={title}
        controlsAriaLabel="The latest products carousel navigation"
        trackClassName="store-latest-track"
        headerRight={headerRight}
      >
        {cards.map((card, index) => (
          <StoreLatestVibrantCard
            key={card.id}
            card={card}
            index={index}
            products={products}
            isMobile={isMobile}
          />
        ))}
      </StoreCarousel>
    </section>
  );
}

/**
 * SHELF 2 — FEATURED PICKS (formerly "More to love")
 * Mixed-width shelf matching Screenshot Shelf 2:
 * Leading Crimson Red 400×500 editorial card + 313×500 white flagship product tiles
 * + Lavender 400×500 editorial card + Watch/Mac white product tiles.
 */
export function StoreMoreToLoveCarousel({
  products,
  section,
  configOverride,
}: {
  products: Product[];
  section?: StorePageSection;
  configOverride?: MainStoreConfig;
}) {
  const { mainStore } = useCms();
  const activeConfig = configOverride || mainStore;
  const editorials =
    activeConfig?.featuredEditorialCards !== undefined
      ? activeConfig.featuredEditorialCards
      : defaultMainStoreConfig.featuredEditorialCards || [];
  const productItems = activeConfig?.featuredProductItems?.length
    ? activeConfig.featuredProductItems
    : defaultMainStoreConfig.featuredProductItems || [];

  const entries = buildMixedShelfEntries(editorials, productItems, products);
  if (entries.length === 0) return null;

  const eyebrow =
    section?.eyebrow !== undefined && section.eyebrow !== ""
      ? section.eyebrow
      : "Featured picks.";
  const title = section?.heading?.trim() || "Make your next upgrade unforgettable.";
  const bgStyle = resolveBuiltInSectionBgStyle(section?.backgroundColor);
  const headerRight =
    section?.buttonLabel && section?.buttonDestination ? (
      <Link to={section.buttonDestination} className="store-section-header-link">
        {section.buttonLabel} <ChevronRight size={14} aria-hidden="true" />
      </Link>
    ) : undefined;

  return (
    <section
      className="store-section store-featured-picks-section"
      aria-labelledby="store-featured-title"
      style={bgStyle}
      data-section-id={section?.id || "section-more-to-love"}
    >
      <StoreCarousel
        variant="apple"
        titleId="store-featured-title"
        eyebrow={eyebrow}
        title={title}
        controlsAriaLabel="Featured picks carousel navigation"
        trackClassName="store-mixed-track"
        headerRight={headerRight}
      >
        {entries.map((entry) =>
          entry.kind === "editorial" ? (
            <StoreEditorialPromoTile key={`ed-${entry.tile.id}`} tile={entry.tile} />
          ) : (
            <StoreWhiteProductTile
              key={`prod-${entry.product.id}`}
              item={entry.item}
              product={entry.product}
            />
          )
        )}
      </StoreCarousel>
    </section>
  );
}
