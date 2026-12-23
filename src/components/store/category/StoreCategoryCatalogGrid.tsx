import { Link } from "react-router-dom";
import { isProductImageEligible } from "../../../catalog/productCatalog";
import { isProductUkUsedOnly } from "../../../catalog/conditionIsolation";
import { getPublicPurchaseAction } from "../../../catalog/productPurchaseAction";
import { isUsedProductCondition } from "../../../utils/productImages";
import { whatsappUrl } from "../../../utils/whatsapp";
import type { ProductFamilyKey } from "../../../catalog/productExperience";
import type { Product } from "../../../types/product";
import { formatGhs } from "../../../utils/format";
import { resolveCatalogueProductImage, resolveProductImage } from "../../../utils/productImages";
import { resolveStorefrontCardPrice } from "../../../utils/productPricing";
import { ProductImagePlaceholder } from "./ProductImagePlaceholder";

interface StoreCategoryCatalogGridProps {
  family: ProductFamilyKey;
  products: Product[];
  activeSubnavId: string;
  catalogTitle: string;
  catalogSubtitle: string;
}

export function StoreCategoryCatalogGrid({
  family,
  products,
  activeSubnavId,
  catalogTitle,
  catalogSubtitle,
}: StoreCategoryCatalogGridProps) {
  // Keep category shop grids strictly Brand New / Accessories with valid product imagery.
  // UK Used listings live exclusively in the centralized /uk-used marketplace.
  const brandNewEligible = products.filter(
    (product) => !isUsedProductCondition(product.condition) && !isProductUkUsedOnly(product) && isProductImageEligible(product)
  );

  // Filter products by activeSubnavId
  const filtered = brandNewEligible.filter((product) => {
    if (activeSubnavId === "all") return true;

    const name = product.name.toLowerCase();
    const model = (product.model || "").toLowerCase();
    const sub = (product.subcategory || "").toLowerCase();
    const full = `${name} ${model} ${sub}`;

    if (family === "iphone") {
      if (activeSubnavId === "pro") return full.includes("pro");
      if (activeSubnavId === "standard") return !full.includes("pro") && !full.includes("duo");
      if (activeSubnavId === "duo") return full.includes("duo");
    }

    if (family === "mac") {
      if (activeSubnavId === "macbook-air") return full.includes("air");
      if (activeSubnavId === "macbook-pro") return full.includes("pro");
      if (activeSubnavId === "mac-mini") return full.includes("mini");
      if (activeSubnavId === "mac-studio") return full.includes("studio");
    }

    if (family === "ipad") {
      if (activeSubnavId === "ipad-pro") return full.includes("pro");
      if (activeSubnavId === "ipad-air") return full.includes("air");
      if (activeSubnavId === "ipad-mini") return full.includes("mini");
      if (activeSubnavId === "ipad-standard") return !full.includes("pro") && !full.includes("air") && !full.includes("mini");
    }

    if (family === "watch") {
      if (activeSubnavId === "ultra") return full.includes("ultra");
      if (activeSubnavId === "series") return full.includes("series");
      if (activeSubnavId === "se") return full.includes("se");
    }

    if (family === "airpods") {
      if (activeSubnavId === "pro") return full.includes("pro");
      if (activeSubnavId === "standard") return !full.includes("pro") && !full.includes("max");
      if (activeSubnavId === "max") return full.includes("max");
    }

    if (family === "accessories") {
      if (activeSubnavId === "charging") return sub.includes("charging") || full.includes("adapter") || full.includes("charger");
      if (activeSubnavId === "magsafe") return full.includes("magsafe");
      if (activeSubnavId === "cables") return sub.includes("cables") || full.includes("cable");
      if (activeSubnavId === "input") return full.includes("keyboard") || full.includes("mouse") || full.includes("trackpad") || full.includes("pencil");
    }

    return true;
  });

  const rowCount = filtered.length >= 7 ? 3 : filtered.length >= 4 ? 2 : 1;
  const productsPerRow = Math.ceil(filtered.length / rowCount);
  const productRows = Array.from({ length: rowCount }, (_, index) =>
    filtered.slice(index * productsPerRow, (index + 1) * productsPerRow)
  ).filter((row) => row.length > 0);

  return (
    <section className="store-cat-catalog-section" id="all-listings" aria-labelledby="catalog-section-title">
      <div className="store-cat-catalog-container">
        <div className="store-cat-catalog-header">
          <div>
            <h2 id="catalog-section-title" className="store-cat-catalog-title">
              {catalogTitle}
            </h2>
            <p className="store-cat-catalog-subtitle">{catalogSubtitle}</p>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="store-cat-empty-state">
            <p>No Brand New listings match the selected category right now.</p>
          </div>
        ) : (
          <div className="store-cat-products-grid">
            {productRows.map((row, index) => (
              <div
                className="store-cat-products-row"
                key={index}
                role="region"
                aria-label={`${catalogTitle} row ${index + 1}`}
                tabIndex={0}
              >
                {row.map((product) => (
                  <StoreCatalogProductCard key={product.id} product={product} family={family} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function StoreCatalogProductCard({ product, family }: { product: Product; family: ProductFamilyKey }) {
  const cardPrice = resolveStorefrontCardPrice(product);
  const action = getPublicPurchaseAction(product);
  const primaryCta =
    action === "buy" && cardPrice.isAvailable
      ? "Buy"
      : action === "enquire" || cardPrice.isOutOfStock
        ? "Enquire on WhatsApp"
        : "View Pricing";

  const buyPath = getProductBuyPath(family, product.slug);
  const resolvedImg = resolveCatalogueProductImage(product) || resolveProductImage(product);

  return (
    <article className="store-cat-grid-card">
      <div className="store-cat-grid-card-badges">
        {product.condition && product.condition !== "To Confirm" && (
          <span className={`store-cat-badge ${product.condition === "UK Used" ? "badge-uk-used" : "badge-brand-new"}`}>
            {product.condition}
          </span>
        )}
        {cardPrice.availabilityBadge && (
          <span className="store-cat-badge badge-low-stock">{cardPrice.availabilityBadge}</span>
        )}
        {!cardPrice.isOutOfStock && product.stockStatus === "Low Stock" && (
          <span className="store-cat-badge badge-low-stock">Low Stock</span>
        )}
      </div>

      <div className="store-cat-grid-card-media">
        {resolvedImg ? (
          <img
            key={resolvedImg.src}
            src={resolvedImg.src}
            alt={resolvedImg.alt || product.name}
            loading="lazy"
            decoding="async"
            className="store-cat-grid-card-img"
          />
        ) : (
          <ProductImagePlaceholder />
        )}
      </div>

      <div className="store-cat-grid-card-content">
        <h3 className="store-cat-grid-card-title">{product.name}</h3>

        {product.storage && product.storage.length > 0 && (
          <div className="store-cat-grid-card-storage">
            {product.storage.slice(0, 3).map((s) => (
              <span key={s} className="store-cat-storage-pill">{s}</span>
            ))}
            {product.storage.length > 3 && (
              <span className="store-cat-storage-more">+{product.storage.length - 3}</span>
            )}
          </div>
        )}

        <div className="store-cat-grid-card-bottom">
          <span className="store-cat-grid-card-price">{cardPrice.priceText}</span>

          {action === "enquire" || cardPrice.isOutOfStock
            ? <a href={whatsappUrl(`Hello Buy & Sell GH, I would like to enquire about ${product.name}. Please confirm availability and pricing.`)} target="_blank" rel="noopener noreferrer" className="store-cat-grid-card-btn" aria-label={`${primaryCta} ${product.name}`}>{primaryCta}</a>
            : <Link to={buyPath} className="store-cat-grid-card-btn" aria-label={`${primaryCta} ${product.name}`}>{primaryCta}</Link>}
        </div>
      </div>
    </article>
  );
}

function getProductBuyPath(family: ProductFamilyKey, slug: string): string {
  if (family === "iphone") return `/shop/buy-iphone/${slug}`;
  if (family === "mac") return `/shop/buy-mac/${slug}`;
  if (family === "ipad") return `/shop/buy-ipad/${slug}`;
  if (family === "watch") return `/shop/buy-watch/${slug}`;
  if (family === "airpods") return `/shop/buy-airpods/${slug}`;
  return `/shop/buy-accessory/${slug}`;
}
