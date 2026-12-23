import { ChevronRight, ShoppingBag, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import { useResolvedMediaUrl } from "../cms/localMediaStore";
import { useUnifiedStudioImageUrl } from "../cms/unifiedProductCutout";
import { sanitizeProductAltText } from "../cms/mediaHygiene";
import {
  applyProductProportionStyle,
  getProductImageProportionProfile,
} from "../utils/productImageProportions";
import type { ImagePresentationConfig } from "../cms/types";
import { resolveCatalogueProductImage, resolveProductImage } from "../utils/productImages";
import { preloadProductImages } from "../utils/productColorImages";
import { resolveStorefrontCardPrice } from "../utils/productPricing";
import type { Product } from "../types/product";
import {
  SwipeableProductGallery,
  type SwipeableGalleryImage,
} from "./buy/SwipeableProductGallery";

function appendQueryParams(path: string, params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => Boolean(v && v.trim()));
  if (entries.length === 0) return path;
  const sep = path.includes("?") ? "&" : "?";
  const qs = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!.trim())}`)
    .join("&");
  return `${path}${sep}${qs}`;
}

function ResolvedModuleImg({
  src,
  mobileSrc,
  alt,
  className,
  imagePresentation,
  defaultFit = "contain",
  defaultPosition = "center",
  sectionBackground = "#ffffff",
  isMobile = false,
  proportionMeta,
}: {
  src: string;
  mobileSrc?: string;
  alt: string;
  className?: string;
  imagePresentation?: ImagePresentationConfig;
  defaultFit?: "contain" | "cover";
  defaultPosition?: string;
  sectionBackground?: string;
  isMobile?: boolean;
  proportionMeta?: { slug?: string | null; name?: string | null; category?: string | null };
}) {
  const effectiveRaw = resolveEffectiveImageUrl(src, imagePresentation);
  const effectiveMobileRaw = mobileSrc
    ? resolveEffectiveImageUrl(mobileSrc, imagePresentation)
    : undefined;
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const { resolvedUrl: resolvedMobile } = useResolvedMediaUrl(effectiveMobileRaw);
  const baseSrc = resolvedUrl || effectiveRaw;
  const baseMobile = resolvedMobile || effectiveMobileRaw;
  const { src: finalSrc } = useUnifiedStudioImageUrl(baseSrc, imagePresentation, {
    sectionBackground,
    fit: defaultFit,
    isMobile,
  });
  const { src: finalMobile } = useUnifiedStudioImageUrl(baseMobile, imagePresentation, {
    sectionBackground,
    fit: defaultFit,
    isMobile: true,
    enabled: Boolean(baseMobile),
  });

  if (!finalSrc) return null;

  const baseImgStyle = resolveImagePresentationStyle(imagePresentation, {
    isMobile,
    defaultFit,
    defaultPosition,
    sectionBackground,
  });
  const imgStyle =
    proportionMeta && defaultFit === "contain"
      ? applyProductProportionStyle(
          baseImgStyle,
          getProductImageProportionProfile({ ...proportionMeta, alt }),
          "card",
          imagePresentation,
          isMobile
        )
      : baseImgStyle;
  const frameStyle = resolveImageFrameStyle(imagePresentation, {
    isMobile,
    clearContainerTintOnInherit: true,
  });

  const imgEl = finalMobile ? (
    <picture>
      <source media="(max-width: 768px)" srcSet={finalMobile} />
      <img
        src={finalSrc}
        alt={alt}
        loading="eager"
        decoding="async"
        className={className}
        style={imgStyle}
      />
    </picture>
  ) : (
    <img
      src={finalSrc}
      alt={alt}
      loading="eager"
      decoding="async"
      className={className}
      style={imgStyle}
    />
  );

  if (frameStyle) {
    return (
      <div
        className="w-full h-full flex items-center justify-center overflow-hidden"
        style={frameStyle}
      >
        {imgEl}
      </div>
    );
  }
  return imgEl;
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

  const finishes = showcase.finishes || [];
  const safeSelectedIdx = finishes.length > 0 ? Math.min(selectedIdx, finishes.length - 1) : 0;

  // Preload sibling finish primary images so swatch switches are instant with zero flicker
  useEffect(() => {
    const urls = finishes.flatMap((fin) => [
      fin.image,
      ...(fin.gallery || []).slice(0, 1).map((g) => g.src),
      ...Object.values(fin.sizeImages || {}).map((s) => s.src),
    ]);
    if (urls.length > 0) preloadProductImages(urls);
  }, [finishes]);

  useEffect(() => {
    if (showcase.sizeOptions && showcase.sizeOptions.length > 0) {
      if (!selectedSize || !showcase.sizeOptions.includes(selectedSize)) {
        setSelectedSize(showcase.sizeOptions[0]);
      }
    } else if (selectedSize) {
      setSelectedSize("");
    }
  }, [showcase.sizeOptions, selectedSize]);

  if (showcase.enabled === false) return null;

  const activeFinish = finishes[safeSelectedIdx] || finishes[0];
  if (!activeFinish) return null;

  const sizeImg =
    selectedSize && activeFinish.sizeImages?.[selectedSize]
      ? activeFinish.sizeImages[selectedSize]
      : null;

  // Strictly colour-scoped gallery images: never leaks sibling finishes.
  const galleryImages: SwipeableGalleryImage[] = [];
  const seenSrc = new Set<string>();
  const pushSlide = (slide: SwipeableGalleryImage) => {
    const key = slide.src.trim();
    if (!key || seenSrc.has(key)) return;
    seenSrc.add(key);
    galleryImages.push(slide);
  };

  if (sizeImg?.src) {
    pushSlide({
      src: sizeImg.src,
      alt: sizeImg.alt || `${activeFinish.name} ${selectedSize}`,
      caption: selectedSize,
      imagePresentation: sizeImg.imagePresentation || activeFinish.imagePresentation,
    });
  }

  const angles = activeFinish.gallery || [];
  if (angles.length > 0) {
    if (!sizeImg && activeFinish.image && !angles.some((a) => a.src === activeFinish.image)) {
      pushSlide({
        src: activeFinish.image,
        alt: activeFinish.alt || activeFinish.name,
        caption: "Studio View",
        imagePresentation: activeFinish.imagePresentation,
      });
    }
    for (const ang of angles) {
      pushSlide({
        src: ang.src,
        alt: ang.alt || `${activeFinish.name} — ${ang.label}`,
        caption: ang.label,
        imagePresentation: ang.imagePresentation || activeFinish.imagePresentation,
      });
    }
  } else if (activeFinish.image) {
    pushSlide({
      src: activeFinish.image,
      alt: activeFinish.alt || activeFinish.name,
      caption: activeFinish.name,
      imagePresentation: activeFinish.imagePresentation,
    });
  }

  const safeAngleIdx =
    galleryImages.length > 0 ? Math.min(selectedAngleIdx, galleryImages.length - 1) : 0;

  const buyBase = showcase.buyPathOverride || defaultBuyPath || "/store";
  const buyHref = appendQueryParams(buyBase, {
    color: activeFinish.buyQueryColor || activeFinish.name,
    size: selectedSize || undefined,
  });

  const isDark = showcase.tone === "ink" || showcase.tone === "plum";
  const colorKey = activeFinish.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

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
          <div className="lm-finish-gallery-wrap" data-testid="lm-finish-gallery">
            <SwipeableProductGallery
              key={`${colorKey}-${selectedSize}`}
              images={galleryImages}
              activeIndex={safeAngleIdx}
              onSelectIndex={setSelectedAngleIdx}
              productName={`${activeFinish.name}${selectedSize ? ` ${selectedSize}` : ""}`}
              darkStage={isDark}
              className={`lm-editorial-gallery ${isDark ? "is-editorial-dark" : ""}`}
              showThumbnails={Boolean(showcase.showThumbnails)}
              showCounter={showcase.showCounter !== false}
              showDots={showcase.showDots !== false}
              autoPlay={Boolean(showcase.autoplay) && galleryImages.length > 1}
              autoPlayIntervalMs={showcase.autoplayIntervalMs || 4500}
              activeColorKey={colorKey}
              activeColorLabel={activeFinish.name}
            />
          </div>

          <div className="lm-finish-controls">
            {finishes.length > 1 && (
              <div
                className="lm-finish-swatch-row"
                role="radiogroup"
                aria-label="Select device finish"
              >
                {finishes.map((fin, idx) => {
                  const active = idx === safeSelectedIdx;
                  return (
                    <button
                      key={`${fin.name}-${idx}`}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={`View ${fin.name} finish`}
                      data-testid={`lm-finish-swatch-${fin.name
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")}`}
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
            )}

            <div className="lm-finish-meta">
              <p className="lm-finish-active-name" data-testid="lm-finish-active-name">
                {activeFinish.name}
                {selectedSize ? ` · ${selectedSize}` : ""}
              </p>
              {activeFinish.description && (
                <p className="lm-finish-active-desc">{activeFinish.description}</p>
              )}
            </div>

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
  const isMobile = useIsMobileViewport();
  const [activeId, setActiveId] = useState(group.tabs[0]?.id || "");
  if (group.enabled === false) return null;
  const activeTab = group.tabs.find((t) => t.id === activeId) || group.tabs[0];
  if (!activeTab) return null;

  const isDark = group.tone === "ink" || activeTab.tone === "ink";
  const panelSurface = isDark ? "#131317" : "#f5f5f7";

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
          <div key={activeTab.id} className="lm-tab-panel-copy bsg-tab-fade">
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
            <ResolvedModuleImg
              key={activeTab.image.src}
              src={activeTab.image.src}
              mobileSrc={activeTab.image.mobileSrc}
              alt={activeTab.image.alt}
              className={activeTab.image.fit === "cover" ? "is-cover" : "is-contain"}
              imagePresentation={activeTab.image.imagePresentation}
              defaultFit={activeTab.image.fit || "contain"}
              defaultPosition={activeTab.image.position || "center"}
              sectionBackground={panelSurface}
              isMobile={isMobile}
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
  const isMobile = useIsMobileViewport();
  const { activeProducts } = useProductCatalog();
  const bySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of activeProducts) {
      if (p.slug) map.set(p.slug.toLowerCase(), p);
    }
    return map;
  }, [activeProducts]);

  if (matrix.enabled === false || !matrix.columns?.length) return null;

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
          {matrix.columns.map((col, idx) => {
            const product = bySlug.get(col.slug.toLowerCase());
            const cardPrice = product ? resolveStorefrontCardPrice(product) : null;
            const safeFallback =
              col.fallbackPriceText && !/GH₵|GHS/i.test(col.fallbackPriceText)
                ? col.fallbackPriceText
                : undefined;
            const livePrice = cardPrice
              ? cardPrice.isOutOfStock
                ? cardPrice.statusWithPrice
                : cardPrice.isAvailable
                  ? cardPrice.priceText
                  : safeFallback || "Contact for Price"
              : col.fallbackPriceText || "Contact for Price";
            const action = product ? getPublicPurchaseAction(product) : "buy";
            const ctaLabel =
              action === "buy" && cardPrice?.isAvailable
                ? "Buy"
                : cardPrice?.isOutOfStock
                  ? "Enquire"
                  : "View Pricing";

            return (
              <article
                key={`${col.slug}-${idx}`}
                className="lm-compare-card"
                data-testid={`lm-compare-col-${col.slug}`}
              >
                <div className="lm-compare-media">
                  <ResolvedModuleImg
                    src={col.image}
                    alt={sanitizeProductAltText(col.alt, col.name)}
                    imagePresentation={col.imagePresentation}
                    defaultFit="contain"
                    sectionBackground="#ffffff"
                    isMobile={isMobile}
                    proportionMeta={{ slug: col.slug, name: col.name, category: product?.category }}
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
                  {col.specs.map((spec, sIdx) => (
                    <div key={`${spec.label}-${sIdx}`} className="lm-compare-spec-row">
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
  const isMobile = useIsMobileViewport();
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
    if (!shelf.categories || activeCategory === "all") return shelf.items || [];
    return (shelf.items || []).filter((item) => item.categoryId === activeCategory);
  }, [shelf.categories, shelf.items, activeCategory]);

  if (shelf.enabled === false || !shelf.items?.length) return null;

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
          {filteredItems.map((item, idx) => {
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
            const cardPrice = product ? resolveStorefrontCardPrice(product) : null;
            const action = product ? getPublicPurchaseAction(product) : "buy";
            const ctaText =
              action === "buy" && cardPrice?.isAvailable
                ? "Buy"
                : action === "enquire" || cardPrice?.isOutOfStock
                  ? "Enquire"
                  : "View Pricing";

            return (
              <article
                key={`${item.productSlug}-${item.categoryId || "default"}-${idx}`}
                className="lm-curated-card"
                data-testid={`lm-curated-card-${item.productSlug}`}
              >
                <Link to={buyHref} className="lm-curated-media" aria-label={`Explore ${title}`}>
                  {imgSrc ? (
                    <ResolvedModuleImg
                      src={imgSrc}
                      alt={sanitizeProductAltText(imgAlt, title)}
                      imagePresentation={item.imagePresentation}
                      defaultFit="contain"
                      sectionBackground="#ffffff"
                      isMobile={isMobile}
                      proportionMeta={{
                        slug: item.productSlug,
                        name: title,
                        category: product?.category,
                      }}
                    />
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
                      {cardPrice ? cardPrice.statusWithPrice : "Contact for Price"}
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
