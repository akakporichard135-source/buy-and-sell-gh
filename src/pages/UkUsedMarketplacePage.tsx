import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BatteryCharging,
  Camera,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  X,
} from "lucide-react";
import { useCms } from "../cms/CmsContext";
import { fetchAllPublishedBuyGalleries } from "../cms/buyGalleryRepository";
import { subscribeToPublishedUpdates } from "../utils/imageVersioning";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import {
  UK_USED_CATEGORIES,
  buildUkUsedMarketplaceListings,
  countUkUsedListingsByCategory,
  filterAndSortUkUsedListings,
  type UkUsedCategoryFilter,
  type UkUsedMarketplaceListing,
  type UkUsedSortOption,
} from "../catalog/ukUsedMarketplace";
import { SEO } from "../components/SEO";
import { productWhatsAppUrl, whatsappUrl } from "../utils/whatsapp";
import "../styles/uk-used-marketplace.css";

const VALID_CATEGORIES = new Set<UkUsedCategoryFilter>(
  UK_USED_CATEGORIES.map((c) => c.id)
);

const VALID_SORTS = new Set<UkUsedSortOption>([
  "featured",
  "newest",
  "price-asc",
  "price-desc",
]);

export function UkUsedMarketplacePage() {
  const { activeProducts, loading, error, refreshProducts } = useProductCatalog();
  const { shopExperience } = useCms();
  const isMobile = useIsMobileViewport();
  const [searchParams, setSearchParams] = useSearchParams();
  const [galleryVersion, setGalleryVersion] = useState(0);

  // Hydrate published Buy Page galleries so UK Used gallery publishes appear immediately on /uk-used
  useEffect(() => {
    let active = true;
    void fetchAllPublishedBuyGalleries()
      .then(() => {
        if (active) setGalleryVersion((v) => v + 1);
      })
      .catch(() => {
        // Non-blocking fallback
      });
    const unsub = subscribeToPublishedUpdates((ev) => {
      if (
        ev.type === "product" ||
        ev.type === "storefront" ||
        ev.type === "shop-experience" ||
        ev.type === "media"
      ) {
        void refreshProducts().catch(() => {});
        void fetchAllPublishedBuyGalleries(true)
          .then(() => {
            if (active) setGalleryVersion((v) => v + 1);
          })
          .catch(() => {});
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const rawCategory = (searchParams.get("category") || "all").toLowerCase() as UkUsedCategoryFilter;
  const activeCategory: UkUsedCategoryFilter = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "all";
  const query = searchParams.get("q") || "";
  const condition = searchParams.get("condition") || "all";
  const inStockOnly = searchParams.get("inStock") === "1";
  const rawSort = (searchParams.get("sort") || "featured") as UkUsedSortOption;
  const sort: UkUsedSortOption = VALID_SORTS.has(rawSort) ? rawSort : "featured";

  const updateParam = (key: string, value: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!value || value === "all" || (key === "sort" && value === "featured")) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
        return next;
      },
      { replace: true }
    );
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  // Dynamically aggregate ONLY published UK Used listings with verified assigned UK Used photos
  const allVerifiedListings = useMemo(() => {
    void galleryVersion;
    return buildUkUsedMarketplaceListings(activeProducts, shopExperience);
  }, [activeProducts, shopExperience, galleryVersion]);

  const categoryCounts = useMemo(
    () => countUkUsedListingsByCategory(allVerifiedListings),
    [allVerifiedListings]
  );

  const availableConditions = useMemo(() => {
    const seen = new Set<string>();
    for (const item of allVerifiedListings) {
      if (item.condition) seen.add(item.condition);
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [allVerifiedListings]);

  const filteredListings = useMemo(
    () =>
      filterAndSortUkUsedListings(allVerifiedListings, {
        category: activeCategory,
        query,
        condition,
        inStockOnly,
        sort,
      }),
    [allVerifiedListings, activeCategory, query, condition, inStockOnly, sort]
  );

  const hasActiveFilters =
    activeCategory !== "all" ||
    query.trim().length > 0 ||
    condition !== "all" ||
    inStockOnly ||
    sort !== "featured";

  const activeCategoryLabel =
    UK_USED_CATEGORIES.find((cat) => cat.id === activeCategory)?.label || "All Devices";

  return (
    <div className="bsg-ukused-page" data-testid="uk-used-marketplace-page">
      <SEO
        title="UK Used Apple & Tech Marketplace in Ghana | Buy & Sell GH"
        description="Shop inspected UK Used iPhones, MacBooks, iPads, Apple Watch, AirPods and tech in Accra. Authentic unit photographs, verified battery health, local warranty, and inspect-before-you-pay handover."
      />

      {/* 1. Marketplace Hero */}
      <header className="bsg-ukused-hero">
        <div className="bsg-ukused-container">
          <div className="bsg-ukused-hero-grid">
            <div>
              <p className="bsg-ukused-eyebrow">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>Certified UK Used Marketplace</span>
              </p>
              <h1 className="bsg-ukused-title">
                UK Used<span className="bsg-ukused-title-dot">.</span>
              </h1>
              <p className="bsg-ukused-subtitle">
                Every inspected UK Used iPhone, Mac, iPad, Apple Watch, AirPods, and device in one dedicated Buy &amp; Sell GH destination — real unit photos only, verified in Accra.
              </p>
            </div>

            <div className="bsg-ukused-hero-actions">
              {allVerifiedListings.length > 0 ? (
                <a href="#uk-used-catalog" className="bsg-ukused-btn-gold">
                  <ShoppingBag size={15} aria-hidden="true" />
                  <span>Browse UK Used ({allVerifiedListings.length})</span>
                </a>
              ) : (
                <Link to="/store" className="bsg-ukused-btn-gold">
                  <Store size={15} aria-hidden="true" />
                  <span>Browse Brand New Store</span>
                </Link>
              )}
              <Link to="/sell-your-device?action=trade-in" className="bsg-ukused-btn-outline">
                <span>Trade In &amp; Upgrade</span>
              </Link>
            </div>
          </div>

          <div className="bsg-ukused-trust-strip" aria-label="UK Used marketplace guarantees">
            <span className="bsg-ukused-trust-item">
              <Camera size={15} aria-hidden="true" /> Actual unit photography only
            </span>
            <span className="bsg-ukused-trust-item">
              <BatteryCharging size={15} aria-hidden="true" /> Recorded condition &amp; battery health
            </span>
            <span className="bsg-ukused-trust-item">
              <CheckCircle2 size={15} aria-hidden="true" /> Inspect before you pay
            </span>
            <span className="bsg-ukused-trust-item">
              <MapPin size={15} aria-hidden="true" /> Dome Pillar 2 Showroom &amp; Accra delivery
            </span>
          </div>
        </div>
      </header>

      {/* 2. Sticky Category Tabs, Search & Sort Controls */}
      <div className="bsg-ukused-controls-band" data-testid="uk-used-controls">
        <div className="bsg-ukused-container">
          <nav
            className="bsg-ukused-category-bar"
            role="tablist"
            aria-label="Filter UK Used devices by category"
            data-testid="uk-used-category-tabs"
          >
            {UK_USED_CATEGORIES.map((cat) => {
              const count = categoryCounts[cat.id];
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`uk-used-cat-${cat.id}`}
                  className={`bsg-ukused-cat-pill ${isActive ? "is-active" : ""}`}
                  onClick={() => updateParam("category", cat.id)}
                >
                  <span>{cat.label}</span>
                  <span className="bsg-ukused-cat-count">{count}</span>
                </button>
              );
            })}
          </nav>

          <div className="bsg-ukused-filter-row">
            <div className="bsg-ukused-search-box" role="search">
              <Search size={16} className="bsg-ukused-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => updateParam("q", e.target.value)}
                placeholder="Search UK Used model, storage, chip, or grade..."
                aria-label="Search UK Used devices"
                className="bsg-ukused-search-input"
                data-testid="uk-used-search-input"
              />
              {query && (
                <button
                  type="button"
                  className="bsg-ukused-search-clear"
                  aria-label="Clear search"
                  onClick={() => updateParam("q", "")}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="bsg-ukused-filter-controls">
              {availableConditions.length > 1 && (
                <label className="bsg-ukused-select-wrap">
                  <span>Grade</span>
                  <select
                    className="bsg-ukused-select"
                    value={condition}
                    onChange={(e) => updateParam("condition", e.target.value)}
                    aria-label="Filter by UK Used condition"
                    data-testid="uk-used-condition-select"
                  >
                    <option value="all">All Grades</option>
                    {availableConditions.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                aria-pressed={inStockOnly}
                className={`bsg-ukused-toggle-pill ${inStockOnly ? "is-active" : ""}`}
                data-testid="uk-used-instock-toggle"
                onClick={() => updateParam("inStock", inStockOnly ? "" : "1")}
              >
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>In Stock Only</span>
              </button>

              <label className="bsg-ukused-select-wrap">
                <span>Sort</span>
                <select
                  className="bsg-ukused-select"
                  value={sort}
                  onChange={(e) => updateParam("sort", e.target.value)}
                  aria-label="Sort UK Used listings"
                  data-testid="uk-used-sort-select"
                >
                  <option value="featured">Featured</option>
                  <option value="newest">Newest</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="bsg-ukused-reset-link"
                  data-testid="uk-used-reset-filters"
                  onClick={resetFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Main Marketplace Grid / Clean Empty States */}
      <section className="bsg-ukused-catalog-section" id="uk-used-catalog" aria-labelledby="uk-used-results-heading">
        <div className="bsg-ukused-container">
          {!loading && !error && allVerifiedListings.length > 0 && (
            <div className="bsg-ukused-results-meta">
              <p
                id="uk-used-results-heading"
                className="bsg-ukused-results-count"
                role="status"
                aria-live="polite"
                data-testid="uk-used-results-count"
              >
                Showing {filteredListings.length}{" "}
                {filteredListings.length === 1 ? "verified UK Used listing" : "verified UK Used listings"}
                {activeCategory !== "all" ? ` in ${activeCategoryLabel}` : ""}
              </p>
              <p className="bsg-ukused-results-note">
                Only published UK Used units with verified actual photographs are displayed.
              </p>
            </div>
          )}

          {loading ? (
            <div className="bsg-ukused-empty-panel" role="status" aria-live="polite">
              <div className="bsg-ukused-empty-icon" aria-hidden="true">
                <ShieldCheck size={26} />
              </div>
              <h2 id="uk-used-results-heading">Loading UK Used marketplace...</h2>
              <p>Fetching verified UK Used inventory from Buy &amp; Sell GH.</p>
            </div>
          ) : error ? (
            <div className="bsg-ukused-empty-panel">
              <div className="bsg-ukused-empty-icon" aria-hidden="true">
                <ShieldCheck size={26} />
              </div>
              <h2 id="uk-used-results-heading">Catalogue is temporarily unavailable</h2>
              <p>We could not load live UK Used inventory right now. Please try again shortly.</p>
              <div className="bsg-ukused-empty-actions">
                <button type="button" className="bsg-ukused-btn-gold" onClick={() => void refreshProducts()}>
                  Retry
                </button>
                <Link to="/store" className="bsg-ukused-btn-outline">
                  Browse Brand New Store
                </Link>
              </div>
            </div>
          ) : allVerifiedListings.length === 0 ? (
            <div className="bsg-ukused-empty-panel" data-testid="uk-used-empty-catalogue">
              <div className="bsg-ukused-empty-icon" aria-hidden="true">
                <Camera size={26} />
              </div>
              <h2 id="uk-used-results-heading">Inspected UK Used photos are being prepared.</h2>
              <p>
                Buy &amp; Sell GH never shows placeholder boxes or Brand New stock photos for UK Used devices. Every UK Used listing appears here automatically as soon as its actual unit photographs, grading, and pricing are published by our Accra team.
              </p>
              <div className="bsg-ukused-empty-actions">
                <Link to="/store" className="bsg-ukused-btn-gold">
                  <Store size={15} aria-hidden="true" />
                  <span>Browse Brand New Store</span>
                </Link>
                <a
                  href={whatsappUrl(
                    "Hello Buy & Sell GH, I would like to ask about currently available UK Used devices in Accra."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bsg-ukused-btn-outline"
                >
                  <MessageCircle size={15} aria-hidden="true" />
                  <span>Ask on WhatsApp</span>
                </a>
                <Link
                  to="/pre-order?condition=UK%20Used"
                  className="bsg-ukused-btn-outline"
                  data-testid="uk-used-secondary-sourcing-link"
                >
                  <span>Custom Sourcing Request</span>
                </Link>
              </div>
            </div>
          ) : filteredListings.length === 0 ? (
            <div className="bsg-ukused-empty-panel" data-testid="uk-used-empty-filtered">
              <div className="bsg-ukused-empty-icon" aria-hidden="true">
                <Search size={26} />
              </div>
              <h2>
                No UK Used listings match{" "}
                {activeCategory !== "all" ? `“${activeCategoryLabel}”` : "your current filters"}.
              </h2>
              <p>
                Try switching to All Devices, clearing your search, or send a custom sourcing request to our Dome Pillar 2 team.
              </p>
              <div className="bsg-ukused-empty-actions">
                <button type="button" className="bsg-ukused-btn-gold" onClick={resetFilters}>
                  Show all {allVerifiedListings.length} UK Used listings
                </button>
                <Link to="/pre-order?condition=UK%20Used" className="bsg-ukused-btn-outline">
                  Custom Sourcing Request
                </Link>
              </div>
            </div>
          ) : (
            <div className="bsg-ukused-grid" data-testid="uk-used-marketplace-grid">
              {filteredListings.map((listing) => (
                <UkUsedMarketplaceCard
                  key={listing.id}
                  listing={listing}
                  isMobile={isMobile}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Inspection & Grading Standards */}
      <section className="bsg-ukused-standards" id="uk-used-standards" aria-labelledby="uk-used-standards-title">
        <div className="bsg-ukused-container">
          <div className="bsg-ukused-standards-head">
            <h2 id="uk-used-standards-title">The Buy &amp; Sell GH UK Used Standard.</h2>
            <p>
              Every UK Used device is physically checked at our Dome Pillar 2 showroom before it is photographed and published here.
            </p>
          </div>

          <div className="bsg-ukused-standards-grid">
            <article className="bsg-ukused-standard-card">
              <div className="bsg-ukused-standard-icon" aria-hidden="true">
                <Camera size={19} />
              </div>
              <h3>Actual Unit Photographs</h3>
              <p>Listings only appear once real UK Used unit photos are assigned — never mixed with Brand New studio galleries.</p>
            </article>

            <article className="bsg-ukused-standard-card">
              <div className="bsg-ukused-standard-icon" aria-hidden="true">
                <BatteryCharging size={19} />
              </div>
              <h3>Transparent Grading</h3>
              <p>Condition grades, storage, and recorded battery health are shown honestly from verified inventory records.</p>
            </article>

            <article className="bsg-ukused-standard-card">
              <div className="bsg-ukused-standard-icon" aria-hidden="true">
                <ShieldCheck size={19} />
              </div>
              <h3>Separate Stock &amp; Pricing</h3>
              <p>UK Used pricing, variants, and stock quantities are isolated from Brand New inventory at every step through checkout.</p>
            </article>

            <article className="bsg-ukused-standard-card">
              <div className="bsg-ukused-standard-icon" aria-hidden="true">
                <MapPin size={19} />
              </div>
              <h3>Inspect Before Paying</h3>
              <p>Reserve online and inspect your device in person at Dome Pillar 2 or upon delivery before paying via Mobile Money or cash.</p>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}

function UkUsedMarketplaceCard({
  listing,
  isMobile,
}: {
  listing: UkUsedMarketplaceListing;
  isMobile: boolean;
}) {
  const imgPres = listing.primaryImage.imagePresentation;
  const effectiveSrc = resolveEffectiveImageUrl(listing.primaryImage.src, imgPres);
  const stockTone = listing.canBuy
    ? listing.stockStatus === "Low Stock"
      ? "is-low"
      : "is-available"
    : "is-unavailable";
  const stockLabel = listing.canBuy
    ? listing.stockStatus === "Low Stock"
      ? `Low Stock (${listing.stockQuantity})`
      : `In Stock (${listing.stockQuantity})`
    : listing.stockStatus === "Sold"
      ? "Sold"
      : "Confirm Availability";

  const whatsappHref = productWhatsAppUrl(
    listing.product,
    listing.storages[0],
    listing.product.colors?.[0],
    undefined,
    listing.price > 0 ? listing.price : undefined,
    effectiveSrc
  );

  return (
    <article
      className="bsg-ukused-card"
      data-testid={`uk-used-card-${listing.slug}`}
      data-uk-used-category={listing.category}
    >
      <Link
        to={listing.buyPath}
        className="bsg-ukused-card-media-link"
        aria-label={`View ${listing.name} (UK Used)`}
        style={resolveImageFrameStyle(imgPres, { isMobile })}
      >
        <img
          src={effectiveSrc}
          alt={listing.primaryImage.alt || `${listing.name} (UK Used)`}
          loading="lazy"
          decoding="async"
          className="bsg-ukused-card-img"
          style={resolveImagePresentationStyle(imgPres, {
            isMobile,
            defaultFit: "contain",
            sectionBackground: "#f5f5f7",
          })}
        />
      </Link>

      <div className="bsg-ukused-card-body">
        <div className="bsg-ukused-card-badges">
          <span className="bsg-ukused-badge-main">UK Used</span>
          {listing.featured && (
            <span className="bsg-ukused-badge-grade" data-testid={`uk-used-featured-badge-${listing.slug}`}>
              Featured
            </span>
          )}
          {listing.gradeLabel && (
            <span className="bsg-ukused-badge-grade">{listing.gradeLabel}</span>
          )}
          <span className="bsg-ukused-badge-cat">{listing.categoryLabel}</span>
        </div>

        <h2 className="bsg-ukused-card-title">
          <Link to={listing.buyPath}>{listing.name}</Link>
        </h2>

        {(listing.storages.length > 0 || listing.variantSummary.length > 0) && (
          <div className="bsg-ukused-spec-pills">
            {listing.storages.slice(0, 4).map((storage) => (
              <span key={storage} className="bsg-ukused-spec-pill">
                {storage}
              </span>
            ))}
            {listing.variantSummary.map((spec) => (
              <span key={spec} className="bsg-ukused-spec-pill">
                {spec}
              </span>
            ))}
          </div>
        )}

        {(listing.batteryHealth || listing.warranty) && (
          <ul className="bsg-ukused-meta-list">
            {listing.batteryHealth && (
              <li className="bsg-ukused-meta-item is-battery">
                <BatteryCharging size={14} aria-hidden="true" />
                <span>Battery: {listing.batteryHealth}</span>
              </li>
            )}
            {listing.warranty && (
              <li className="bsg-ukused-meta-item">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>{listing.warranty}</span>
              </li>
            )}
          </ul>
        )}

        <div className="bsg-ukused-card-footer">
          <div>
            <div className="bsg-ukused-price">{listing.priceDisplay}</div>
            <div className={`bsg-ukused-stock ${stockTone}`}>{stockLabel}</div>
          </div>

          {listing.isEnquiry ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="bsg-ukused-card-cta is-secondary"
              data-testid={`uk-used-enquire-${listing.slug}`}
            >
              <MessageCircle size={15} aria-hidden="true" />
              <span>Enquire</span>
            </a>
          ) : (
            <Link
              to={listing.buyPath}
              className="bsg-ukused-card-cta"
              data-testid={`uk-used-buy-${listing.slug}`}
            >
              <ShoppingBag size={15} aria-hidden="true" />
              <span>{listing.canBuy ? "Configure & Buy" : "View Details"}</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
