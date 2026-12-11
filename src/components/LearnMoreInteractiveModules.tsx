import { ChevronRight, ShoppingBag, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import {
  getProductFamily,
  productBuyPath,
  productStoryPath,
} from "../catalog/productExperience";
import { getPublicPurchaseAction } from "../catalog/productPurchaseAction";
import type {
  EditorialComparisonMatrix,
  EditorialCuratedShelf,
  EditorialFeatureTabGroup,
  EditorialFinishShowcase,
} from "../catalog/learnMoreModules";
import { resolveCatalogueProductImage, resolveProductImage } from "../utils/productImages";
import { getCardPriceDisplay } from "../utils/productPricing";
import type { Product } from "../types/product";

function appendQueryParams(path: string, params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => Boolean(v && v.trim()));
  if (entries.length === 0) return path;
  const sep = path.includes("?") ? "&" : "?";
  const qs = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!.trim())}`)
    .join("&");
  return `${path}${sep}${qs}`;
}

export function LearnMoreFinishStudio({
  showcase,
  defaultBuyPath,
}: {
  showcase: EditorialFinishShowcase;
  defaultBuyPath: string;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [selectedAngleIdx, setSelectedAngleIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>(showcase.sizeOptions?.[0] || "");

  const activeFinish = showcase.finishes[selectedIdx] || showcase.finishes[0];
  if (!activeFinish) return null;

  const sizeImg =
    selectedSize && activeFinish.sizeImages?.[selectedSize]
      ? activeFinish.sizeImages[selectedSize]
      : null;
  const angles = activeFinish.gallery || [];
  const activeAngle = angles[selectedAngleIdx] || null;

  const displaySrc =
    selectedAngleIdx > 0 && activeAngle
      ? activeAngle.src
      : sizeImg
      ? sizeImg.src
      : activeAngle
      ? activeAngle.src
      : activeFinish.image;
  const displayAlt =
    selectedAngleIdx > 0 && activeAngle
      ? activeAngle.alt
      : sizeImg
      ? sizeImg.alt
      : activeAngle
      ? activeAngle.alt
      : activeFinish.alt;

  const buyBase = showcase.buyPathOverride || defaultBuyPath || "/store";
  const buyHref = appendQueryParams(buyBase, {
    color: activeFinish.buyQueryColor || activeFinish.name,
    size: selectedSize || undefined,
  });

  const isDark = showcase.tone === "ink" || showcase.tone === "plum";

  return (
    <section
      id="finishes"
      className={`lm-module-section lm-finish-studio ${isDark ? "is-dark" : "is-light"}`}
      data-testid="learn-more-finish-studio"
      aria-labelledby="lm-finish-studio-title"
    >
      <div className="lm-module-container">
        <div className="lm-module-header">
          <p className="minimal-editorial-eyebrow">{showcase.eyebrow}</p>
          <h2 id="lm-finish-studio-title">{showcase.title}</h2>
          {showcase.subtitle && <p className="lm-module-subtitle">{showcase.subtitle}</p>}
        </div>

        {showcase.sizeOptions && showcase.sizeOptions.length > 1 && (
          <div className="lm-size-toggle-row" role="tablist" aria-label="Choose device size">
            {showcase.sizeOptions.map((sz) => (
              <button
                key={sz}
                type="button"
                role="tab"
                aria-selected={selectedSize === sz}
                data-testid={`lm-size-tab-${sz.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                className={`lm-size-pill ${selectedSize === sz ? "is-active" : ""}`}
                onClick={() => {
                  setSelectedSize(sz);
                  setSelectedAngleIdx(0);
                }}
              >
                {sz}
              </button>
            ))}
          </div>
        )}

        <div className="lm-finish-stage-card">
          <div className="lm-finish-stage-visual">
            <img
              key={`${activeFinish.name}-${selectedSize}-${selectedAngleIdx}`}
              src={displaySrc}
              alt={displayAlt}
              loading="eager"
              decoding="async"
              data-testid="lm-finish-active-img"
              className="lm-finish-stage-img"
            />
          </div>

          <div className="lm-finish-controls">
            <div className="lm-finish-swatch-row" role="radiogroup" aria-label="Select device finish">
              {showcase.finishes.map((fin, idx) => {
                const active = idx === selectedIdx;
                return (
                  <button
                    key={fin.name}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`View ${fin.name} finish`}
                    data-testid={`lm-finish-swatch-${fin.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                    className={`lm-finish-swatch-btn ${active ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedIdx(idx);
                      setSelectedAngleIdx(0);
                    }}
                  >
                    <span
                      className="lm-finish-swatch-dot"
                      style={{ backgroundColor: fin.swatchHex }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="lm-finish-meta">
              <p className="lm-finish-active-name" data-testid="lm-finish-active-name">
                {activeFinish.name}
                {selectedSize ? ` · ${selectedSize}` : ""}
              </p>
              {activeFinish.description && (
                <p className="lm-finish-active-desc">{activeFinish.description}</p>
              )}
            </div>

            {angles.length > 1 && (
              <div className="lm-angle-pills" role="tablist" aria-label="Select product angle">
                {angles.map((ang, idx) => (
                  <button
                    key={ang.label}
                    type="button"
                    role="tab"
                    aria-selected={selectedAngleIdx === idx}
                    className={`lm-angle-pill ${selectedAngleIdx === idx ? "is-active" : ""}`}
                    onClick={() => setSelectedAngleIdx(idx)}
                  >
                    {ang.label}
                  </button>
                ))}
              </div>
            )}

            <div className="lm-finish-cta-row">
              <Link
                to={buyHref}
                className="minimal-editorial-buy"
                data-testid="lm-finish-buy-cta"
              >
                <ShoppingBag size={15} aria-hidden="true" style={{ marginRight: 7 }} />
                <span>
                  {showcase.buyLabelPrefix
                    ? `${showcase.buyLabelPrefix} ${activeFinish.name}`
                    : `Buy in ${activeFinish.name}`}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LearnMoreFeatureTabs({ group }: { group: EditorialFeatureTabGroup }) {
  const [activeId, setActiveId] = useState(group.tabs[0]?.id || "");
  const activeTab = group.tabs.find((t) => t.id === activeId) || group.tabs[0];
  if (!activeTab) return null;

  const isDark = group.tone === "ink" || activeTab.tone === "ink";

  return (
    <section
      id="deep-dive"
      className={`lm-module-section lm-feature-tabs ${isDark ? "is-dark" : "is-light"}`}
      data-testid="learn-more-feature-tabs"
      aria-labelledby="lm-feature-tabs-title"
    >
      <div className="lm-module-container">
        <div className="lm-module-header">
          <p className="minimal-editorial-eyebrow">{group.eyebrow}</p>
          <h2 id="lm-feature-tabs-title">{group.title}</h2>
          {group.subtitle && <p className="lm-module-subtitle">{group.subtitle}</p>}
        </div>

        <div className="lm-tab-bar" role="tablist" aria-label={group.title}>
          {group.tabs.map((tab) => {
            const isSelected = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`lm-feature-tab-${tab.id}`}
                className={`lm-tab-pill ${isSelected ? "is-active" : ""}`}
                onClick={() => setActiveId(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="lm-tab-panel" role="tabpanel" data-testid="lm-feature-tab-panel">
          <div className="lm-tab-panel-copy">
            {activeTab.eyebrow && <p className="minimal-editorial-eyebrow">{activeTab.eyebrow}</p>}
            <h3>{activeTab.title}</h3>
            <p className="lm-tab-panel-desc">{activeTab.copy}</p>
            {activeTab.metric && (
              <div className="lm-tab-metric">
                <span className="lm-tab-metric-val">{activeTab.metric.value}</span>
                <span className="lm-tab-metric-lbl">{activeTab.metric.label}</span>
              </div>
            )}
            {activeTab.pills && activeTab.pills.length > 0 && (
              <div className="lm-tab-pills">
                {activeTab.pills.map((pill) => (
                  <span key={pill} className="lm-spec-chip">
                    {pill}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="lm-tab-panel-media">
            <img
              key={activeTab.image.src}
              src={activeTab.image.src}
              alt={activeTab.image.alt}
              loading="eager"
              decoding="async"
              className={activeTab.image.fit === "cover" ? "is-cover" : "is-contain"}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export function LearnMoreComparisonMatrix({
  matrix,
}: {
  matrix: EditorialComparisonMatrix;
}) {
  const { activeProducts } = useProductCatalog();
  const bySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of activeProducts) {
      if (p.slug) map.set(p.slug.toLowerCase(), p);
    }
    return map;
  }, [activeProducts]);

  return (
    <section
      id="compare"
      className="lm-module-section lm-comparison-section"
      data-testid="learn-more-comparison-matrix"
      aria-labelledby="lm-comparison-title"
    >
      <div className="lm-module-container">
        <div className="lm-module-header">
          <p className="minimal-editorial-eyebrow">{matrix.eyebrow}</p>
          <h2 id="lm-comparison-title">{matrix.title}</h2>
          {matrix.subtitle && <p className="lm-module-subtitle">{matrix.subtitle}</p>}
        </div>

        <div
          className={`lm-comparison-grid cols-${Math.min(4, Math.max(2, matrix.columns.length))}`}
        >
          {matrix.columns.map((col) => {
            const product = bySlug.get(col.slug.toLowerCase());
            const priceDisp = product ? getCardPriceDisplay(product) : null;
            const livePrice =
              priceDisp && !priceDisp.isEnquiry
                ? priceDisp.current
                : col.fallbackPriceText || "Confirm price";
            const action = product ? getPublicPurchaseAction(product) : "buy";
            const ctaLabel = action === "buy" ? "Buy" : "View Pricing";

            return (
              <article
                key={col.slug}
                className="lm-compare-card"
                data-testid={`lm-compare-col-${col.slug}`}
              >
                <div className="lm-compare-media">
                  <img
                    src={col.image}
                    alt={col.alt}
                    loading="eager"
                    decoding="async"
                  />
                </div>
                {col.badge && <span className="lm-compare-badge">{col.badge}</span>}
                <h3 className="lm-compare-name">{col.name}</h3>
                <p className="lm-compare-tagline">{col.tagline}</p>
                <p className="lm-compare-price">{livePrice}</p>

                <div className="lm-compare-actions">
                  <Link to={col.buyPath} className="lm-compare-buy-btn">
                    <ShoppingBag size={13} aria-hidden="true" />
                    <span>{ctaLabel}</span>
                  </Link>
                  {col.learnMorePath && (
                    <Link to={col.learnMorePath} className="lm-compare-link">
                      <span>Learn more</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>

                <dl className="lm-compare-specs">
                  {col.specs.map((spec) => (
                    <div key={spec.label} className="lm-compare-spec-row">
                      <dt>{spec.label}</dt>
                      <dd>{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LearnMoreCuratedShelf({ shelf }: { shelf: EditorialCuratedShelf }) {
  const { activeProducts } = useProductCatalog();
  const [activeCategory, setActiveCategory] = useState(shelf.categories?.[0]?.id || "all");

  const productsBySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of activeProducts) {
      if (p.slug) map.set(p.slug.toLowerCase(), p);
    }
    return map;
  }, [activeProducts]);

  const filteredItems = useMemo(() => {
    if (!shelf.categories || activeCategory === "all") return shelf.items;
    return shelf.items.filter((item) => item.categoryId === activeCategory);
  }, [shelf.categories, shelf.items, activeCategory]);

  return (
    <section
      id="shop-related"
      className="lm-module-section lm-curated-section"
      data-testid="learn-more-curated-shelf"
      aria-labelledby="lm-curated-title"
    >
      <div className="lm-module-container">
        <div className="lm-curated-head-row">
          <div>
            <p className="minimal-editorial-eyebrow">{shelf.eyebrow}</p>
            <h2 id="lm-curated-title">{shelf.title}</h2>
            {shelf.subtitle && <p className="lm-module-subtitle">{shelf.subtitle}</p>}
          </div>
          {shelf.ctaLabel && shelf.ctaPath && (
            <Link to={shelf.ctaPath} className="lm-curated-head-link">
              <span>{shelf.ctaLabel}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>

        {shelf.categories && shelf.categories.length > 1 && (
          <div className="lm-tab-bar lm-curated-filter-bar" role="tablist" aria-label="Filter curated picks">
            {shelf.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                data-testid={`lm-curated-filter-${cat.id}`}
                className={`lm-tab-pill ${activeCategory === cat.id ? "is-active" : ""}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        <div className="lm-curated-grid">
          {filteredItems.map((item) => {
            const product = productsBySlug.get(item.productSlug.toLowerCase());
            const family = product ? getProductFamily(product) : "accessories";
            const buyHref =
              item.buyPath ||
              (product ? productBuyPath(family, product.slug) : `/store`);
            const learnHref =
              item.learnMorePath ||
              (product ? productStoryPath(family, product.slug) : buyHref);
            const resolvedImg = product
              ? resolveCatalogueProductImage(product) || resolveProductImage(product)
              : null;
            const imgSrc = item.fallbackImage || resolvedImg?.src || "";
            const imgAlt = resolvedImg?.alt || item.customTitle || product?.name || item.productSlug;
            const title = item.customTitle || product?.name || item.productSlug.replace(/-/g, " ");
            const priceDisp = product ? getCardPriceDisplay(product) : null;
            const action = product ? getPublicPurchaseAction(product) : "buy";
            const ctaText = action === "buy" ? "Buy" : action === "enquire" ? "Enquire" : "View Pricing";

            return (
              <article
                key={`${item.productSlug}-${item.categoryId || "default"}`}
                className="lm-curated-card"
                data-testid={`lm-curated-card-${item.productSlug}`}
              >
                <Link to={buyHref} className="lm-curated-media" aria-label={`Explore ${title}`}>
                  {imgSrc ? (
                    <img src={imgSrc} alt={imgAlt} loading="eager" decoding="async" />
                  ) : (
                    <Sparkles size={28} aria-hidden="true" />
                  )}
                </Link>
                <div className="lm-curated-body">
                  {item.eyebrow && <p className="lm-curated-eyebrow">{item.eyebrow}</p>}
                  <h3 className="lm-curated-name">
                    <Link to={learnHref}>{title}</Link>
                  </h3>
                  {item.customDescription && (
                    <p className="lm-curated-desc">{item.customDescription}</p>
                  )}
                  <div className="lm-curated-footer">
                    <span className="lm-curated-price">
                      {priceDisp ? priceDisp.current : "Confirm price"}
                    </span>
                    <Link to={buyHref} className="lm-compare-buy-btn">
                      <ShoppingBag size={13} aria-hidden="true" />
                      <span>{ctaText}</span>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
