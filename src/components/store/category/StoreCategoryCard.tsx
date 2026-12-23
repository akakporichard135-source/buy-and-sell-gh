import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { CategoryFeaturedCardData } from "./categoryData";
import { ProductImagePlaceholder } from "./ProductImagePlaceholder";
import { useProductCatalog } from "../../../catalog/ProductCatalogContext";
import { getPublicPurchaseAction } from "../../../catalog/productPurchaseAction";
import { getProductFamily, productBuyPath } from "../../../catalog/productExperience";
import { hasUsableLearnMoreContent } from "../../../cms/learnMoreRepository";
import { resolveStorefrontCardPrice } from "../../../utils/productPricing";
import { resolveCatalogueProductImage } from "../../../utils/productImages";
import {
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../../../cms/imagePresentation";
import { sanitizeProductAltText } from "../../../cms/mediaHygiene";
import { UnifiedStudioImg } from "../../../cms/unifiedProductCutout";
import {
  applyProductProportionStyle,
  getProductImageProportionProfile,
} from "../../../utils/productImageProportions";
import { whatsappUrl } from "../../../utils/whatsapp";

interface StoreCategoryCardProps {
  card: CategoryFeaturedCardData;
}

export function StoreCategoryCard({ card }: StoreCategoryCardProps) {
  const isMobile = useIsMobileViewport();
  const { activeProducts } = useProductCatalog();
  const matchedProduct = activeProducts.find((p) => p.slug === card.id || card.buyPath.endsWith(`/${p.slug}`));
  const liveCardPrice = matchedProduct ? resolveStorefrontCardPrice(matchedProduct) : null;
  const displayPrice = liveCardPrice
    ? liveCardPrice.isOutOfStock
      ? liveCardPrice.statusWithPrice
      : liveCardPrice.priceText
    : card.price;

  const action = matchedProduct ? getPublicPurchaseAction(matchedProduct) : undefined;
  const primaryCtaText =
    liveCardPrice?.isOutOfStock
      ? "Enquire on WhatsApp"
      : action === "buy"
        ? "Buy"
        : action === "enquire"
          ? "Enquire on WhatsApp"
          : action === "view-pricing"
            ? "View Pricing"
            : card.isViewPricingOnly
              ? "View Pricing"
              : card.buyLabel || "Buy";
  const buyPath = matchedProduct ? productBuyPath(getProductFamily(matchedProduct), matchedProduct.slug) : card.buyPath;
  const productSlug = matchedProduct?.slug || card.id;
  const hasStory = card.storyPath ? hasUsableLearnMoreContent(productSlug) : false;

  return (
    <article
      className={`store-cat-card ${card.isDark ? "is-dark" : ""}`}
      aria-label={card.title}
    >
      {/* ZONE 1: TOP TEXT ZONE */}
      <div className="store-cat-card-header">
        <div className="store-cat-card-eyebrow-row">
          <span className="store-cat-card-eyebrow">{card.eyebrow}</span>
          {card.badge && (
            <span className="store-cat-card-badge">{card.badge}</span>
          )}
        </div>

        <h3 className="store-cat-card-title">{card.title}</h3>
        <p className="store-cat-card-subtitle">{card.subtitle}</p>

        <div className="store-cat-card-price-row">
          <span className="store-cat-card-price">{displayPrice}</span>
        </div>
      </div>

      {/* ZONE 2: MIDDLE IMAGE STAGE (Strictly contained, no collision) */}
      {(() => {
        const matchedImg = matchedProduct ? resolveCatalogueProductImage(matchedProduct) : null;
        const effectivePres = card.imagePresentation || matchedImg?.imagePresentation;
        const rawSrc = card.image || matchedImg?.src || "";
        const cardSurface = card.isDark ? "#121214" : "#ffffff";
        const proportionProfile = getProductImageProportionProfile({
          slug: matchedProduct?.slug || card.id,
          name: card.title,
          category: matchedProduct?.category,
          alt: card.alt,
        });
        const imgStyle = applyProductProportionStyle(
          resolveImagePresentationStyle(effectivePres, {
            isMobile,
            defaultFit: "contain",
            sectionBackground: cardSurface,
          }),
          proportionProfile,
          "card",
          effectivePres,
          isMobile
        );
        return (
          <div
            className="store-cat-card-media"
            data-proportion={proportionProfile.archetype}
            style={resolveImageFrameStyle(effectivePres, {
              isMobile,
              clearContainerTintOnInherit: true,
            })}
          >
            {rawSrc ? (
              <UnifiedStudioImg
                key={rawSrc}
                src={rawSrc}
                imagePresentation={effectivePres}
                sectionBackground={cardSurface}
                alt={sanitizeProductAltText(card.alt, card.title)}
                loading="lazy"
                decoding="async"
                className="store-cat-card-img"
                style={imgStyle}
              />
            ) : (
              <ProductImagePlaceholder />
            )}
          </div>
        );
      })()}

      {/* ZONE 3: BOTTOM ACTIONS ZONE */}
      <div className="store-cat-card-actions">
        {action === "enquire" && matchedProduct
          ? <a href={whatsappUrl(`Hello Buy & Sell GH, I would like to enquire about ${matchedProduct.name}. Please confirm availability and pricing.`)} target="_blank" rel="noopener noreferrer" className="store-cat-btn-primary" aria-label={`${primaryCtaText} ${card.title}`}>{primaryCtaText}</a>
          : <Link to={buyPath} className="store-cat-btn-primary" aria-label={`${primaryCtaText} ${card.title}`}>{primaryCtaText}</Link>}

        {hasStory && card.storyPath && (
          <Link
            to={card.storyPath}
            className="store-cat-btn-text"
            aria-label={`${card.storyLabel || "Learn more"} about ${card.title}`}
          >
            <span>{card.storyLabel || "Learn more"}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}
