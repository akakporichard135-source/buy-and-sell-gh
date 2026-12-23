import { Eye, MessageCircle, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { familyMatchesProduct, productBuyPath, type ProductFamilyKey } from "../catalog/productExperience";
import { isProductUnavailable, isProductImageEligible } from "../catalog/productCatalog";
import { isOthersProduct } from "../catalog/catalogueDiscovery";
import type { Product } from "../types/product";
import { formatGhs } from "../utils/format";
import { getCardPriceDisplay } from "../utils/productPricing";
import { getMacbookGeneration, getProductBadges, normalizeDisplayBadge, productBadgeClass } from "../utils/productPresentation";
import { productWhatsAppUrl } from "../utils/whatsapp";
import { ProductVisual } from "./ProductVisual";

export function ProductCard({ product, variant = "default", imageVariant = "default" }: { product: Product; variant?: "default" | "compact"; imageVariant?: "default" | "catalogue" }) {
  if (!isProductImageEligible(product)) {
    return null;
  }
  const priceDisplay = getCardPriceDisplay(product);
  const storage = product.storage[0];
  const color = product.colors[0];
  const isOthers = isOthersProduct(product);
  const buyFamily = (["iphone", "mac", "ipad", "watch", "airpods", "accessories"] as ProductFamilyKey[])
    .find((family) => familyMatchesProduct(product, family)) ?? "accessories";
  const laneQuery = product.conditionLane ? `?lane=${product.conditionLane}` : "";
  const buyPath = isOthers ? `/product/${product.slug}` : `${productBuyPath(buyFamily, product.slug)}${laneQuery}`;
  const isSoldOut = isProductUnavailable(product);
  const isPriceOnRequest = priceDisplay.isEnquiry;
  const isCompact = variant === "compact";
  const badges = getProductBadges(product, 1);
  const conditionLabel = normalizeDisplayBadge(product.condition);
  const stockLabel = normalizeDisplayBadge(product.stockStatus);
  const isExplicitlyOutOfStock =
    isSoldOut ||
    product.stockStatus === "Out of Stock" ||
    product.stockStatus === "Sold" ||
    product.stockQuantity <= 0;
  const displayStockLabel =
    product.stockStatus === "Sold"
      ? "Sold"
      : isExplicitlyOutOfStock
        ? "Out of Stock"
        : isPriceOnRequest
          ? "Availability To Confirm"
          : stockLabel;
  const displayPriceText = isExplicitlyOutOfStock ? "Contact for Price" : priceDisplay.current;
  const storageSummary = isCompact ? storage : product.storage.slice(0, 3).join(" \u2022 ");
  const colourSummary = product.colors.length === 1 ? product.colors[0] : `${product.colors.length} available`;
  const primaryOptionLabel = product.category === "Apple Watches" || product.category === "Watches"
    ? "Connectivity"
    : product.category === "AirPods" || product.category === "Audio"
      ? "Case / Connector"
    : product.category === "Accessories"
        ? "Connector / Option"
        : product.category === "Game Consoles"
          ? "Edition / Storage"
        : "Storage";
  const isLaptop = product.category === "MacBooks" || product.category === "Laptops";
  const macbookChip = isLaptop ? getMacbookGeneration(product) : "";
  const macbookMemory = isLaptop
    ? (product.specifications ?? product.specs).find((item) => item.startsWith("Memory options:"))?.replace("Memory options:", "").trim()
    : "";

  return (
    <article className={`product-card ${isCompact ? "compact-product-card" : ""} group flex h-full min-w-0 flex-col rounded-lg border border-black/7 bg-white p-3 shadow-card transition hover:-translate-y-1 hover:shadow-xl`}>
      <ProductVisual product={product} imageVariant={imageVariant} />
      <div className="product-card-body">
        <div className="product-card-badges">
          {badges.map((badge) => (
            <span key={badge} className={productBadgeClass(badge)}>{badge}</span>
          ))}
        </div>
        <div className="product-card-heading">
          <span className={productBadgeClass(conditionLabel)}>{conditionLabel}</span>
          <h3>{product.name}</h3>
        </div>
        <div className="product-card-price-row">
          <p>{displayPriceText}</p>
          {!isExplicitlyOutOfStock && priceDisplay.previous && <span>{priceDisplay.previous}</span>}
        </div>
        <div className="product-card-meta">
          {macbookChip && <span>Chip: {macbookChip}</span>}
          {!isCompact && macbookMemory && <span>Memory: {macbookMemory}</span>}
          <span>{primaryOptionLabel}: {storageSummary}</span>
          {!isCompact && <span>Colours: {colourSummary}</span>}
          <span className={productBadgeClass(displayStockLabel)}>{displayStockLabel}</span>
        </div>
        <div className="product-card-actions">
          {isSoldOut ? <span className="btn-primary opacity-45" data-testid="product-card-oos-btn"><Plus size={17} /> {displayStockLabel}</span> : <Link className="btn-primary" to={buyPath}>
            <Plus size={17} /> {isPriceOnRequest ? "Enquiry only" : isOthers ? "Buy" : "Configure & Buy"}
          </Link>}
          <div className="product-card-secondary-actions">
            <Link className="btn-secondary" to={`/product/${product.slug}`}>
              <Eye size={17} /> View Details
            </Link>
            <a className="btn-ghost" href={productWhatsAppUrl(product, storage, color)} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={17} /> {isPriceOnRequest ? "Ask on WhatsApp" : isSoldOut ? "Request Restock" : "WhatsApp"}
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
