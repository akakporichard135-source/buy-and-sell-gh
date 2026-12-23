import { ArrowUpRight, ChevronRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { MainStoreAccessoryItem, MainStoreEditorialTile } from "../../cms/types";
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

import {
  getProductFamily,
  productBuyPath,
  productStoryPath,
  type ProductFamilyKey,
} from "../../catalog/productExperience";
import { getPublicPurchaseAction } from "../../catalog/productPurchaseAction";
import { isProductOrderable } from "../../catalog/productCatalog";
import { isBrandNewCardSuppressedByUkUsedTransfer } from "../../catalog/conditionIsolation";
import type { Product } from "../../types/product";
import { resolveCatalogueProductImage, resolveProductImage } from "../../utils/productImages";
import { resolveStorefrontCardPrice } from "../../utils/productPricing";
import { whatsappUrl } from "../../utils/whatsapp";

export function getSwatchHex(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("space black") || n.includes("jet black") || n.includes("obsidian") || n.includes("midnight") || n.includes("black") || n.includes("graphite")) return "#1f1f22";
  if (n.includes("titanium") && n.includes("desert")) return "#bfa488";
  if (n.includes("titanium") && n.includes("natural")) return "#b8b4ad";
  if (n.includes("titanium")) return "#8e8c87";
  if (n.includes("white") || n.includes("starlight") || n.includes("clear") || n.includes("cloud")) return "#ececef";
  if (n.includes("silver")) return "#cfd1d6";
  if (n.includes("gold") || n.includes("champagne")) return "#d4af37";
  if (n.includes("sky") || n.includes("mist blue")) return "#9ab8dc";
  if (n.includes("blue") || n.includes("ultramarine") || n.includes("deep blue")) return "#335c8d";
  if (n.includes("green") || n.includes("sage") || n.includes("emerald")) return "#53755c";
  if (n.includes("pink") || n.includes("rose") || n.includes("blush")) return "#e2a2b6";
  if (n.includes("burgundy") || n.includes("wine") || n.includes("crimson") || n.includes("red")) return "#7a1d32";
  if (n.includes("orange") || n.includes("cosmic") || n.includes("terracotta")) return "#d96b27";
  if (n.includes("purple") || n.includes("lavender")) return "#8c7ab5";
  if (n.includes("yellow") || n.includes("lemon")) return "#ebd275";
  return "#86868b";
}

export function getAutoProductEyebrow(product: Product): string {
  const name = product.name.toLowerCase();
  if (name.includes("power adapter") || name.includes("adapter")) return "Power & Charging";
  if (name.includes("cable") || name.includes("cord")) return "Cables & Connectors";
  if (name.includes("magsafe") || name.includes("fast charger")) return "MagSafe Wireless";
  if (name.includes("pencil")) return "Creative Tools";
  if (name.includes("keyboard")) return "Keyboards";
  if (name.includes("mouse") || name.includes("trackpad")) return "Mice & Trackpads";
  if (name.includes("case") || name.includes("cover")) return "Cases & Protection";
  if (product.condition && product.condition !== "To Confirm") return product.condition;
  return product.category || "Original Apple";
}

/**
 * Full-bleed 400×500 vibrant editorial promo tile (Red, Lavender, Split Emerald/Sky,
 * Forest Green, Deep Navy, Warm Peach, Mint Shelves, Gift Cards) matching the screenshots.
 */
export function StoreEditorialPromoTile({ tile }: { tile: MainStoreEditorialTile }) {
  const isMobile = useIsMobileViewport();
  const isExternal = /^https?:\/\//i.test(tile.destination || "");
  const cardStyle = tile.backgroundColor ? { backgroundColor: tile.backgroundColor } : undefined;
  const effectiveRawTileImg = resolveEffectiveImageUrl(tile.image, tile.imagePresentation);
  const isFullBleedCover =
    tile.imagePresentation?.objectFit === "cover" ||
    isPrecomposedStoreEditorialBackdrop(effectiveRawTileImg);
  const tileSurfaceBg =
    tile.backgroundColor || (tile.theme === "dark" ? "#121214" : "#ffffff");
  const { src: unifiedTileImg, isUnifiedCutout } = useUnifiedStudioImageUrl(
    tile.image,
    tile.imagePresentation,
    {
      sectionBackground: tileSurfaceBg,
      fit: isFullBleedCover ? "cover" : "contain",
      isMobile,
      enabled: !isFullBleedCover,
    }
  );
  const resolvedTileImg = isFullBleedCover ? effectiveRawTileImg : unifiedTileImg;
  const contrast = useAdaptiveOverlayCardContrast({
    imageUrl: isFullBleedCover ? resolvedTileImg : "",
    configuredTheme: tile.theme === "dark" ? "dark" : "light",
    backgroundColor: tile.backgroundColor,
    objectFit: tile.imagePresentation?.objectFit || "cover",
    objectPosition: "center bottom",
    cardAspect: 400 / 500,
  });
  const effectiveTheme = isFullBleedCover
    ? contrast.effectiveTheme
    : resolveSolidCardTheme(tile.theme === "dark" ? "dark" : "light", tile.backgroundColor);
  const isDark = effectiveTheme === "dark";
  const tileSectionBg = tile.backgroundColor || (isDark ? "#121214" : "#ffffff");
  const imgFrameStyle = resolveImageFrameStyle(tile.imagePresentation, {
    isMobile,
    clearContainerTintOnInherit: true,
  });
  const tileAlt = sanitizeProductAltText(tile.alt, tile.title);
  const proportionProfile = getProductImageProportionProfile({
    slug: tile.id,
    name: tile.title,
    alt: tileAlt,
  });
  const framedImgStyle = applyProductProportionStyle(
    resolveImagePresentationStyle(tile.imagePresentation, {
      isMobile,
      defaultFit: "contain",
      sectionBackground: tileSectionBg,
    }),
    proportionProfile,
    "editorial",
    tile.imagePresentation,
    isMobile
  );

  const inner = (
    <>
      {isFullBleedCover &&
        resolvedTileImg &&
        (imgFrameStyle ? (
          <div
            className="store-editorial-tile-bg overflow-hidden"
            data-image-frame-bg="custom"
            style={imgFrameStyle}
          >
            <img
              src={resolvedTileImg}
              alt={tileAlt}
              loading="eager"
              decoding="async"
              className="w-full h-full max-w-full max-h-full"
              style={resolveImagePresentationStyle(tile.imagePresentation, {
                isMobile,
                defaultFit: "cover",
                sectionBackground: tileSectionBg,
              })}
            />
          </div>
        ) : (
          <img
            src={resolvedTileImg}
            alt={tileAlt}
            loading="eager"
            decoding="async"
            className="store-editorial-tile-bg"
            style={resolveImagePresentationStyle(tile.imagePresentation, {
              isMobile,
              defaultFit: "cover",
              sectionBackground: tileSectionBg,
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
      <div className="store-editorial-tile-copy">
        {tile.eyebrow && <p className="store-editorial-tile-eyebrow">{tile.eyebrow}</p>}
        <h3 className="store-editorial-tile-title">{tile.title}</h3>
        {tile.subtitle && <p className="store-editorial-tile-subtitle">{tile.subtitle}</p>}
      </div>
      {!isFullBleedCover && resolvedTileImg && (
        <div className="store-editorial-tile-stage" style={imgFrameStyle}>
          <img
            src={resolvedTileImg}
            alt={tileAlt}
            loading="eager"
            decoding="async"
            className="store-editorial-tile-stage-img"
            data-unified-cutout={isUnifiedCutout ? "true" : undefined}
            style={framedImgStyle}
          />
        </div>
      )}
      <span className="store-tile-circle-cta" aria-hidden="true">
        {isExternal ? <ArrowUpRight size={17} strokeWidth={2.2} /> : <ChevronRight size={18} strokeWidth={2.3} />}
      </span>
    </>
  );

  if (isExternal) {
    return (
      <a
        href={tile.destination}
        target="_blank"
        rel="noopener noreferrer"
        className={`store-editorial-tile ${isDark ? "is-dark" : "is-light"} ${isFullBleedCover ? "is-cover-backdrop" : "is-studio-framed"}`}
        data-contrast-theme={effectiveTheme}
        data-contrast-reason={isFullBleedCover ? contrast.reason : "solid-card-surface"}
        style={cardStyle}
        aria-label={tile.actionLabel ? `${tile.title} — ${tile.actionLabel}` : tile.title}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link
      to={tile.destination || "/store"}
      className={`store-editorial-tile ${isDark ? "is-dark" : "is-light"} ${isFullBleedCover ? "is-cover-backdrop" : "is-studio-framed"}`}
      data-contrast-theme={effectiveTheme}
      data-contrast-reason={isFullBleedCover ? contrast.reason : "solid-card-surface"}
      style={cardStyle}
      aria-label={tile.actionLabel ? `${tile.title} — ${tile.actionLabel}` : tile.title}
    >
      {inner}
    </Link>
  );
}

/**
 * Crisp 313×500 white studio product card matching the uploaded reference screenshots:
 * centered hardware cutout, centered color dots, warm amber violator, bold title,
 * bottom-left live Supabase GH₵ price, and bottom-right circular > purchasing button.
 */
export function StoreWhiteProductTile({
  item,
  product,
  hidePrice = false,
}: {
  item: MainStoreAccessoryItem;
  product: Product;
  hidePrice?: boolean;
}) {
  const isMobile = useIsMobileViewport();
  const family: ProductFamilyKey = item.family || getProductFamily(product);
  const buyPath = productBuyPath(family, product.slug);
  const detailsPath = productStoryPath(family, product.slug);
  const cardPrice = resolveStorefrontCardPrice(product);
  const action = getPublicPurchaseAction(product);

  let imageSrc = "";
  let imageAlt = item.alt || product.name;
  let productImgPres = item.imagePresentation;
  if (item.image && item.image.trim() !== "") {
    imageSrc = item.image.trim();
  } else {
    const resolved = resolveCatalogueProductImage(product) || resolveProductImage(product);
    imageSrc = resolved?.src || "";
    imageAlt = resolved?.alt || product.name;
    if (!productImgPres && resolved?.imagePresentation) {
      productImgPres = resolved.imagePresentation;
    }
  }
  const { src: resolvedProductImgSrc, isUnifiedCutout } = useUnifiedStudioImageUrl(
    imageSrc,
    productImgPres,
    {
      sectionBackground: "#ffffff",
      fit: "contain",
      isMobile,
    }
  );

  const displayName = item.name?.trim() || product.name;
  const cleanImageAlt = sanitizeProductAltText(imageAlt, displayName);
  const proportionProfile = getProductImageProportionProfile({
    slug: product.slug,
    name: displayName,
    category: product.category,
    family,
    alt: cleanImageAlt,
  });
  const productImgStyle = applyProductProportionStyle(
    resolveImagePresentationStyle(productImgPres, {
      isMobile,
      defaultFit: "contain",
      sectionBackground: "#ffffff",
    }),
    proportionProfile,
    "card",
    productImgPres,
    isMobile
  );
  const isProductOutOfStock =
    cardPrice.isOutOfStock ||
    (!isProductOrderable(product) &&
      (product.stockStatus === "Out of Stock" ||
        product.stockStatus === "Sold" ||
        product.stockQuantity <= 0));
  const outOfStockLabel = product.stockStatus === "Sold" ? "Sold" : "Out of Stock";
  const violator = isProductOutOfStock
    ? outOfStockLabel
    : action === "buy"
      ? item.eyebrow?.trim() || "In Stock"
      : item.eyebrow?.trim() || getAutoProductEyebrow(product);

  const isEnquire = action === "enquire";
  const ctaHref = isEnquire
    ? whatsappUrl(
        `Hello Buy & Sell GH, I would like to enquire about ${product.name}. Please confirm availability and pricing.`
      )
    : buyPath;
  const ctaTitle =
    action === "buy"
      ? `Buy ${displayName}`
      : isEnquire
      ? `Enquire about ${displayName} on WhatsApp`
      : `View pricing for ${displayName}`;

  const ctaLabel =
    action === "buy" ? "Buy" : isEnquire ? "Enquire" : "View Pricing";

  return (
    <article
      className="store-recomm-card"
      data-product-id={product.id}
      data-product-slug={product.slug}
      data-proportion={proportionProfile.archetype}
    >
      <Link
        to={buyPath}
        className="store-recomm-media"
        aria-label={`Configure ${displayName}`}
        style={resolveImageFrameStyle(productImgPres, {
          isMobile,
          clearContainerTintOnInherit: true,
        })}
      >
        {resolvedProductImgSrc ? (
          <img
            src={resolvedProductImgSrc}
            alt={cleanImageAlt}
            loading="eager"
            decoding="sync"
            className="store-recomm-img"
            data-unified-cutout={isUnifiedCutout ? "true" : undefined}
            style={productImgStyle}
          />
        ) : (
          <div className="store-recomm-placeholder">
            <ShieldCheck size={30} strokeWidth={1.6} />
            <span>Original Hardware</span>
          </div>
        )}
      </Link>

      <div className="store-recomm-body">
        <p
          className={`store-recomm-violator ${
            isProductOutOfStock
              ? "is-out-of-stock"
              : action === "buy"
                ? "is-in-stock"
                : ""
          }`}
          data-testid={isProductOutOfStock ? "store-tile-oos-badge" : undefined}
        >
          {violator}
        </p>
        <h3 className="store-recomm-title">
          <Link to={detailsPath}>{displayName}</Link>
        </h3>
      </div>

      <div className={`store-recomm-footer ${hidePrice ? "is-actions-only" : ""}`}>
        {hidePrice ? (
          isEnquire ? (
            <a
              href={ctaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="store-recomm-buy-pill"
              aria-label={ctaTitle}
            >
              {ctaLabel}
            </a>
          ) : (
            <Link
              to={buyPath}
              className="store-recomm-buy-pill"
              aria-label={ctaTitle}
            >
              {ctaLabel}
            </Link>
          )
        ) : (
          <div className="store-recomm-price-stack">
            <span
              className={`store-recomm-price ${cardPrice.isEnquiry || isProductOutOfStock ? "is-muted" : ""}`}
              data-testid="store-tile-price"
            >
              {cardPrice.priceText}
            </span>
            {cardPrice.isAvailable && cardPrice.previousPriceText && (
              <span className="store-recomm-price-old">{cardPrice.previousPriceText}</span>
            )}
          </div>
        )}

        {isEnquire ? (
          <a
            href={ctaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="store-recomm-action-btn"
            aria-label={ctaTitle}
            title={ctaTitle}
          >
            <ChevronRight size={17} strokeWidth={2.3} aria-hidden="true" />
          </a>
        ) : (
          <Link
            to={buyPath}
            className="store-recomm-action-btn"
            aria-label={ctaTitle}
            title={ctaTitle}
          >
            <ChevronRight size={17} strokeWidth={2.3} aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}

export type MixedShelfEntry =
  | { kind: "editorial"; tile: MainStoreEditorialTile }
  | { kind: "product"; item: MainStoreAccessoryItem; product: Product };

export function buildMixedShelfEntries(
  editorialTiles: MainStoreEditorialTile[],
  productItems: MainStoreAccessoryItem[],
  catalogProducts: Product[]
): MixedShelfEntry[] {
  const resolvedProducts: Array<{ item: MainStoreAccessoryItem; product: Product }> = [];
  for (const item of productItems) {
    const product = catalogProducts.find((p) => p.slug === item.id || p.id === item.id);
    if (product && !isBrandNewCardSuppressedByUkUsedTransfer(product, catalogProducts)) {
      resolvedProducts.push({ item, product });
    }
  }

  const sortedEditorials = [...editorialTiles].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0)
  );

  const result: MixedShelfEntry[] = [];
  const placedEditorialIds = new Set<string>();

  for (let i = 0; i <= resolvedProducts.length; i++) {
    for (const tile of sortedEditorials) {
      if (placedEditorialIds.has(tile.id)) continue;
      const pos = tile.position ?? 0;
      if (pos <= i) {
        result.push({ kind: "editorial", tile });
        placedEditorialIds.add(tile.id);
      }
    }
    if (i < resolvedProducts.length) {
      result.push({
        kind: "product",
        item: resolvedProducts[i].item,
        product: resolvedProducts[i].product,
      });
    }
  }

  for (const tile of sortedEditorials) {
    if (!placedEditorialIds.has(tile.id)) {
      result.push({ kind: "editorial", tile });
    }
  }

  return result;
}
