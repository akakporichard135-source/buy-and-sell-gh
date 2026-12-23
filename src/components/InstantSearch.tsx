import { MessageCircle, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { useCms } from "../cms/CmsContext";
import { isAppleCatalogueProduct } from "../catalog/catalogueDiscovery";
import { isProductUkUsedOnly } from "../catalog/conditionIsolation";
import { isProductUnavailable } from "../catalog/productCatalog";
import { getPublicPurchaseAction } from "../catalog/productPurchaseAction";
import { familyMatchesProduct, productBuyPath, type ProductFamilyKey } from "../catalog/productExperience";
import {
  classifyUkUsedCategory,
  resolveUkUsedDestinationPath,
  resolveVerifiedUkUsedImages,
} from "../catalog/ukUsedMarketplace";
import { resolveStorefrontCardPrice } from "../utils/productPricing";
import { normalizeDisplayBadge, productBadgeClass } from "../utils/productPresentation";
import { resolveProductImage } from "../utils/productImages";
import { productWhatsAppUrl } from "../utils/whatsapp";

export function InstantSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { activeProducts: products } = useProductCatalog();
  const { shopExperience } = useCms();

  useEffect(() => {
    if (!open) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("instant-search-open");
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(id);
      document.body.style.overflow = originalOverflow;
      document.body.classList.remove("instant-search-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open]);

  const results = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];
    const matches = products
      .filter((product) => {
        const searchable = [
          product.name,
          product.model,
          product.category,
          product.subcategory ?? "",
          product.brand,
          product.condition,
          product.stockStatus,
          ...product.storage,
          ...product.colors,
          ...(product.tags ?? []),
        ].join(" ").toLowerCase();
        return terms.every((term) => searchable.includes(term));
      });
    return [...matches]
      .sort((left, right) => Number(isAppleCatalogueProduct(right)) - Number(isAppleCatalogueProduct(left)))
      .slice(0, 8);
  }, [products, query]);

  if (!open) return null;

  return (
    <div className="instant-search" role="dialog" aria-modal="true" aria-label="Instant product search">
      <button className="instant-search-backdrop" type="button" aria-label="Close search" onClick={onClose} />
      <div className="instant-search-panel">
        <label className="instant-search-input">
          <Search size={20} />
          <input ref={inputRef} value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} placeholder="Search product, brand, model, colour..." />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={20} /></button>}
        </label>
        {query.trim() && <div className="mt-4 grid gap-3">
          {results.length > 0 ? (
            results.map((product) => {
              const isUkOnly = isProductUkUsedOnly(product);
              const ukImages = isUkOnly ? resolveVerifiedUkUsedImages(product, shopExperience) : [];
              const image = isUkOnly ? ukImages[0] : resolveProductImage(product);
              const stockLabel = normalizeDisplayBadge(product.stockStatus);
              const isApple = isAppleCatalogueProduct(product);
              const resultType = isUkOnly ? "UK Used" : isApple ? "Store" : "Marketplace";
              const family = (["iphone", "mac", "ipad", "watch", "airpods", "accessories"] as ProductFamilyKey[])
                .find((f) => familyMatchesProduct(product, f)) ?? "accessories";
              const buyPath = isUkOnly
                ? resolveUkUsedDestinationPath(product, classifyUkUsedCategory(product))
                : productBuyPath(family, product.slug);
              const productPath = isUkOnly ? buyPath : isApple ? buyPath : `/product/${product.slug}`;
              const action = getPublicPurchaseAction(product);
              const isEnquireOnly = action === "enquire";
              const actionLabel = action === "buy" ? "Buy" : action === "view-pricing" ? "View Pricing" : "Enquire on WhatsApp";

              return (
              <article className="instant-search-result" key={product.id}>
                <Link className="instant-search-product-link" to={productPath} onClick={onClose}>
                  {image ? <img src={image.src} alt={image.alt} loading="lazy" /> : <span className="instant-search-empty-image">No image</span>}
                  <span>
                    <b className={`instant-search-scope instant-search-scope-${resultType.toLowerCase().replace(/\s+/g, "-")}`}>{resultType}</b>
                    <strong>{product.name}</strong>
                    <small>
                      {[
                        product.brand,
                        product.condition,
                        product.storage.filter(Boolean).join(", "),
                        resolveStorefrontCardPrice(product).statusWithPrice,
                      ]
                        .filter(Boolean)
                        .join(" | ")}
                    </small>
                  </span>
                  <em className={productBadgeClass(stockLabel)}>{stockLabel}</em>
                </Link>
                <div className="instant-search-actions">
                  {isEnquireOnly ? (
                    <a
                      href={productWhatsAppUrl(product, product.storage[0], product.colors[0])}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onClose}
                    >
                      <MessageCircle size={15} /> Enquire on WhatsApp
                    </a>
                  ) : isProductUnavailable(product) && action !== "view-pricing" ? (
                    <span>Unavailable</span>
                  ) : (
                    <Link to={buyPath} onClick={onClose}>
                      {actionLabel}
                    </Link>
                  )}
                  {!isEnquireOnly && (
                    <a href={productWhatsAppUrl(product, product.storage[0], product.colors[0])} target="_blank" rel="noopener noreferrer">
                      <MessageCircle size={15} /> WhatsApp
                    </a>
                  )}
                </div>
              </article>
              );
            })
          ) : (
            <div className="rounded-lg border border-black/7 bg-white p-5 text-center font-bold text-ink/65">
              No matching products yet. Try another model, storage, colour or condition.
            </div>
          )}
        </div>}
      </div>
    </div>
  );
}
