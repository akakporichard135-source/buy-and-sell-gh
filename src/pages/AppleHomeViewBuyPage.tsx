import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Home,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { getProductFamily, productBuyPath } from "../catalog/productExperience";
import { getPublicPurchaseAction } from "../catalog/productPurchaseAction";
import { getEffectiveCondition, isUkUsedProduct } from "../catalog/shopClassification";
import { useCms } from "../cms/CmsContext";
import { resolveImagePresentationStyle, useIsMobileViewport } from "../cms/imagePresentation";
import { defaultHomeViewShopConfig } from "../cms/shopExperienceDefaults";
import { SEO } from "../components/SEO";
import { useCart } from "../context/CartContext";
import type { Product, ProductVariant } from "../types/product";
import { formatGhs } from "../utils/format";
import { resolveColorGallery } from "../utils/productColorGallery";
import { normalizeDisplayColorName } from "../utils/productColors";
import { resolveProductImage } from "../utils/productImages";
import { getSelectableStorageOptions, resolveProductSelection } from "../utils/variantSelection";
import { whatsappUrl } from "../utils/whatsapp";
import "../styles/apple-shop-experience.css";

const SMART_HOME_KEYWORD_RX =
  /\b(home\s*view|homeview|homepod|apple\s*tv|smart\s*home|home\s*hub|homekit)\b/i;

function isDedicatedSmartHomeProduct(product: Product): boolean {
  const tags = (product.tags || []).map((t) => t.trim().toLowerCase());
  if (
    tags.includes("home-view-shop") ||
    tags.includes("home-view") ||
    tags.includes("apple-home-view") ||
    tags.includes("smart-home")
  ) {
    return true;
  }
  return SMART_HOME_KEYWORD_RX.test(`${product.name} ${product.slug} ${product.subcategory || ""}`);
}

function getBuyRouteForProduct(product: Product): string {
  if (product.mainWebsiteSection === "Others" || product.category === "Others") {
    return `/product/${product.slug}`;
  }
  return productBuyPath(getProductFamily(product), product.slug);
}

function getDisplayPriceInfo(product: Product): {
  price: number;
  label: string;
  purchasable: boolean;
  defaultStorage: string;
  defaultColor: string;
  selectedVariant?: ProductVariant;
  stockCount: number;
} {
  const storageOptions = getSelectableStorageOptions(product);
  const defaultStorage = storageOptions[0] || "";
  const defaultColor = normalizeDisplayColorName(product.defaultColor || product.colors?.[0] || "");
  const resolved = resolveProductSelection(product, {
    storage: defaultStorage || undefined,
    color: defaultColor || undefined,
  });
  const purchaseAction = getPublicPurchaseAction(product);
  const price =
    resolved.price > 0
      ? resolved.price
      : Number.isFinite(product.price) && product.price > 0
      ? product.price
      : 0;
  const purchasable =
    purchaseAction === "buy" && !product.priceOnRequest && resolved.purchasable && price > 0;
  const label =
    product.priceOnRequest || price <= 0 ? "Price on Request" : formatGhs(price);
  return {
    price,
    label,
    purchasable,
    defaultStorage: resolved.resolvedStorage || defaultStorage,
    defaultColor: normalizeDisplayColorName(resolved.resolvedColor || defaultColor),
    selectedVariant: resolved.variant,
    stockCount: resolved.effectiveStock,
  };
}

interface HomeViewProductCardProps {
  product: Product;
  onQuickAdd: (product: Product) => void;
  justAddedId: string | null;
}

function HomeViewProductCard({ product, onQuickAdd, justAddedId }: HomeViewProductCardProps) {
  const buyRoute = getBuyRouteForProduct(product);
  const pricing = getDisplayPriceInfo(product);
  const ukUsed = isUkUsedProduct(product);
  const conditionLabel = ukUsed ? `UK Used · ${getEffectiveCondition(product)}` : "Brand New";
  const colorGallery = resolveColorGallery({
    product,
    slug: product.slug,
    selectedColor: pricing.defaultColor || undefined,
  });
  const fallbackImg = resolveProductImage(product);
  const imageSrc = colorGallery.mainImage?.src || fallbackImg?.src || "";
  const isAdded = justAddedId === product.id;

  return (
    <article
      data-testid={`home-view-product-card-${product.slug}`}
      className="group rounded-3xl border border-slate-200/80 bg-white p-6 flex flex-col justify-between gap-4 shadow-xs hover:shadow-md hover:border-[#d4af37]/60 transition-all duration-300"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${
              ukUsed
                ? "bg-amber-50 text-amber-800 border border-amber-200"
                : "bg-[#fbf8ef] text-[#8c6411] border border-[#d4af37]/40"
            }`}
          >
            {conditionLabel}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              pricing.stockCount > 0 && product.stockStatus !== "Out of Stock" && product.stockStatus !== "Sold"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {pricing.stockCount > 0 && product.stockStatus !== "Out of Stock" && product.stockStatus !== "Sold"
              ? `In Stock (${pricing.stockCount})`
              : product.stockStatus || "Check Availability"}
          </span>
        </div>

        <Link
          to={buyRoute}
          className="block w-full h-52 rounded-2xl bg-[#fbfbfd] p-4 flex items-center justify-center overflow-hidden"
        >
          <img
            src={imageSrc}
            alt={product.name}
            loading="lazy"
            className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        <div className="space-y-1.5">
          <h3 className="text-lg font-bold text-[#1d1d1f] tracking-tight leading-snug">
            <Link to={buyRoute} className="hover:text-[#9c7011] transition-colors">
              {product.name}
            </Link>
          </h3>
          <p className="text-xs text-[#6e6e73] leading-relaxed line-clamp-2">
            {product.shortDescription || product.description}
          </p>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold text-[#1d1d1f]">{pricing.label}</span>
          {pricing.defaultStorage && (
            <span className="text-[11px] font-medium text-[#6e6e73]">
              From {pricing.defaultStorage}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={buyRoute}
            data-testid={`home-view-configure-${product.slug}`}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-xs font-semibold px-4 py-2.5 transition-colors"
          >
            <span>Configure &amp; Buy</span>
            <ChevronRight size={14} />
          </Link>

          {pricing.purchasable ? (
            <button
              type="button"
              data-testid={`home-view-quick-add-${product.slug}`}
              onClick={() => onQuickAdd(product)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold px-4 py-2.5 border transition-colors ${
                isAdded
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-[#fbf8ef] text-[#8c6411] border-[#d4af37]/60 hover:bg-[#d4af37] hover:text-[#111111]"
              }`}
            >
              {isAdded ? (
                <>
                  <Check size={14} />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingBag size={14} />
                  <span>Add to Bag</span>
                </>
              )}
            </button>
          ) : (
            <Link
              to={`/pre-order?device=${encodeURIComponent(product.name)}`}
              className="inline-flex items-center justify-center gap-1 rounded-full text-xs font-semibold px-3.5 py-2.5 border border-slate-300 text-slate-700 hover:border-slate-500 transition-colors"
            >
              <span>Request</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export function AppleHomeViewBuyPage() {
  const { products, loading } = useProductCatalog();
  const { shopExperience } = useCms();
  const { addItem, totalItems } = useCart();
  const isMobile = useIsMobileViewport();
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [lastAddedName, setLastAddedName] = useState<string | null>(null);

  const config = shopExperience.homeViewShop || defaultHomeViewShopConfig;

  const publishedProducts = useMemo(
    () => products.filter((p) => !p.archived && p.available !== false),
    [products]
  );

  // 1. Dedicated Apple Home View / Smart Home SKUs (strictly real live Supabase products only!)
  const dedicatedProducts = useMemo(() => {
    const bySlug = new Map(publishedProducts.map((p) => [p.slug.toLowerCase(), p]));
    const seen = new Set<string>();
    const list: Product[] = [];

    for (const slug of config.dedicatedProductSlugs || []) {
      const found = bySlug.get(slug.toLowerCase());
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        list.push(found);
      }
    }

    for (const p of publishedProducts) {
      if (!seen.has(p.id) && isDedicatedSmartHomeProduct(p)) {
        seen.add(p.id);
        list.push(p);
      }
    }

    return list;
  }, [publishedProducts, config.dedicatedProductSlugs]);

  // 2. Compatible Apple Home Ecosystem products currently live in Supabase
  const ecosystemProducts = useMemo(() => {
    const dedicatedIds = new Set(dedicatedProducts.map((p) => p.id));
    const bySlug = new Map(publishedProducts.map((p) => [p.slug.toLowerCase(), p]));
    const list: Product[] = [];
    const seen = new Set<string>();

    for (const slug of config.ecosystemProductSlugs || []) {
      const found = bySlug.get(slug.toLowerCase());
      if (found && !dedicatedIds.has(found.id) && !seen.has(found.id)) {
        seen.add(found.id);
        list.push(found);
      }
    }
    return list;
  }, [publishedProducts, dedicatedProducts, config.ecosystemProductSlugs]);

  const handleQuickAdd = (product: Product) => {
    const pricing = getDisplayPriceInfo(product);
    const colorGallery = resolveColorGallery({
      product,
      slug: product.slug,
      selectedColor: pricing.defaultColor || undefined,
    });
    const fallbackImg = resolveProductImage(product);
    const imgSrc = colorGallery.mainImage?.src || fallbackImg?.src || undefined;
    const ok = addItem(
      product,
      pricing.defaultStorage || undefined,
      pricing.defaultColor || undefined,
      1,
      pricing.selectedVariant,
      imgSrc,
      {
        condition: getEffectiveCondition(product),
      }
    );
    if (ok) {
      setJustAddedId(product.id);
      setLastAddedName(product.name);
      window.setTimeout(() => {
        setJustAddedId((curr) => (curr === product.id ? null : curr));
      }, 2800);
    }
  };

  const heroImgStyle = resolveImagePresentationStyle(config.heroImagePresentation, {
    isMobile,
    defaultFit: "contain",
  });

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]" data-testid="apple-home-view-buy-page">
      <SEO
        title="Shop Apple Home View — Smart Home & Ecosystem | Buy & Sell GH"
        description={config.subtitle}
      />

      {/* Top Promo Ribbon */}
      {config.promoRibbonText && (
        <div className="bg-white border-b border-slate-200/80 px-4 py-2.5 text-center text-xs text-[#1d1d1f]">
          <span>{config.promoRibbonText} </span>
          {config.promoRibbonLinkLabel && config.promoRibbonLinkTo && (
            <Link
              to={config.promoRibbonLinkTo}
              className="font-semibold text-[#9c7011] hover:underline inline-flex items-center gap-0.5"
            >
              <span>{config.promoRibbonLinkLabel}</span>
              <ChevronRight size={13} />
            </Link>
          )}
        </div>
      )}

      {/* Breadcrumb + Quick Bag Banner */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6e6e73]">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5">
            <Link to="/store" className="text-[#9c7011] hover:underline font-medium">
              Store
            </Link>
            <ChevronRight size={13} />
            <span className="font-semibold text-[#1d1d1f]">Shop Apple Home View</span>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to={config.learnMoreTo || "/learn-more/apple-home-view"}
              data-testid="home-view-learn-more-link"
              className="font-semibold text-[#9c7011] hover:underline inline-flex items-center gap-1"
            >
              <span>{config.learnMoreLabel || "Learn more"}</span>
              <ChevronRight size={13} />
            </Link>
            {totalItems > 0 && (
              <Link
                to="/cart"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] text-white px-3.5 py-1.5 text-xs font-semibold"
              >
                <ShoppingBag size={13} />
                <span>Review Bag ({totalItems})</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Hero Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
        <div className="rounded-[28px] bg-white border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-7 sm:p-10 lg:p-12">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#fbf8ef] border border-[#d4af37]/50 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8c6411]">
                <Home size={13} />
                <span>{config.eyebrow}</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#1d1d1f] leading-[1.08]">
                {config.heading}
                <span className="text-[#d4af37]">.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#6e6e73] leading-relaxed max-w-xl">
                {config.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#home-view-products"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-sm font-semibold px-6 py-3 transition-colors"
                >
                  <span>Explore Available Hardware</span>
                  <ArrowRight size={15} />
                </a>

                <Link
                  to={config.reserveTo || "/pre-order?device=Apple%20HomeView"}
                  data-testid="home-view-reserve-cta"
                  className="inline-flex items-center gap-2 rounded-full bg-[#d4af37] hover:bg-[#c19c26] text-[#111111] text-sm font-bold px-6 py-3 transition-colors"
                >
                  <Sparkles size={15} />
                  <span>{config.reserveLabel || "Reserve Apple Home View"}</span>
                </Link>

                <Link
                  to={config.learnMoreTo || "/learn-more/apple-home-view"}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:border-slate-500 text-[#1d1d1f] text-sm font-semibold px-5 py-3 transition-colors"
                >
                  <span>{config.learnMoreLabel || "Learn more"}</span>
                  <ChevronRight size={15} />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 text-xs text-[#6e6e73]">
                <div className="flex items-center gap-2">
                  <Store size={15} className="text-[#b17d12] shrink-0" />
                  <span>Dome Pillar 2 Pickup</span>
                </div>
                <div className="flex items-center gap-2">
                  <Truck size={15} className="text-[#b17d12] shrink-0" />
                  <span>Accra &amp; Ghana Delivery</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={15} className="text-[#b17d12] shrink-0" />
                  <span>100% Authentic Apple</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex items-center justify-center">
              <div className="w-full max-w-[540px] aspect-[4/3] rounded-2xl bg-[#fbfbfd] border border-slate-100 p-4 flex items-center justify-center overflow-hidden">
                <img
                  src={config.heroImage}
                  alt={config.heroImageAlt}
                  className="max-h-full max-w-full object-contain"
                  style={heroImgStyle}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Added-to-Bag Confirmation Toast Strip */}
      {lastAddedName && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-6">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-emerald-900">
            <span className="inline-flex items-center gap-2 font-semibold">
              <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              <span>Added {lastAddedName} to your Buy &amp; Sell GH Bag.</span>
            </span>
            <div className="flex items-center gap-3">
              <Link
                to="/cart"
                className="rounded-full bg-[#1d1d1f] text-white text-xs font-semibold px-4 py-1.5"
              >
                Review Bag ({totalItems})
              </Link>
              <Link
                to="/checkout"
                className="rounded-full bg-[#d4af37] text-[#111111] text-xs font-bold px-4 py-1.5"
              >
                Checkout
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Dedicated Apple Home View / Smart Home Hardware */}
      <section id="home-view-products" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f]">
              {config.dedicatedSectionTitle}{" "}
              <span className="text-[#6e6e73] font-semibold">
                {config.dedicatedSectionSubtitle}
              </span>
            </h2>
          </div>
        </div>

        {loading && products.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-[#6e6e73]">
            Loading live Buy &amp; Sell GH catalogue...
          </div>
        ) : dedicatedProducts.length > 0 ? (
          <div
            data-testid="home-view-dedicated-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {dedicatedProducts.map((product) => (
              <HomeViewProductCard
                key={product.id}
                product={product}
                onQuickAdd={handleQuickAdd}
                justAddedId={justAddedId}
              />
            ))}
          </div>
        ) : (
          <div
            data-testid="home-view-availability-notice"
            className="rounded-3xl bg-white border border-[#d4af37]/45 p-7 sm:p-9 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xs"
          >
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9c7011]">
                <Sparkles size={13} />
                <span>Accra Showroom Allocation &amp; Pre-Order</span>
              </span>
              <h3 className="text-xl font-bold text-[#1d1d1f]">{config.availabilityNoticeTitle}</h3>
              <p className="text-sm text-[#6e6e73] leading-relaxed">
                {config.availabilityNoticeBody}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to={config.reserveTo || "/pre-order?device=Apple%20HomeView"}
                className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-xs sm:text-sm font-semibold px-5 py-3 transition-colors"
              >
                <span>{config.reserveLabel || "Reserve Apple Home View"}</span>
                <ChevronRight size={15} />
              </Link>
              <a
                href={whatsappUrl(
                  "Hello Buy & Sell GH, I would like to enquire about Apple Home View / Apple smart-home hardware availability and pricing in Accra."
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-semibold px-5 py-3 transition-colors"
              >
                <MessageCircle size={15} />
                <span>WhatsApp Showroom</span>
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Ready-to-Buy Compatible Apple Home Ecosystem Products */}
      {config.showEcosystemSection && ecosystemProducts.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-14 space-y-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f]">
              {config.ecosystemSectionTitle}{" "}
              <span className="text-[#6e6e73] font-semibold">
                {config.ecosystemSectionSubtitle}
              </span>
            </h2>
          </div>

          <div
            data-testid="home-view-ecosystem-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {ecosystemProducts.map((product) => (
              <HomeViewProductCard
                key={product.id}
                product={product}
                onQuickAdd={handleQuickAdd}
                justAddedId={justAddedId}
              />
            ))}
          </div>
        </section>
      )}

      {/* Section 3: Ways to Buy */}
      {config.showWaysToBuySection && config.waysToBuyCards.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-5">
          <h2 className="text-2xl font-bold tracking-tight text-[#1d1d1f]">
            Ways to buy at Buy &amp; Sell GH.
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {config.waysToBuyCards.map((card) => (
              <div
                key={card.id}
                className={`rounded-3xl p-7 flex flex-col justify-between gap-4 border ${
                  card.tone === "dark"
                    ? "bg-[#1d1d1f] text-white border-slate-800"
                    : card.tone === "gold"
                    ? "bg-[#fbf8ef] text-[#1d1d1f] border-[#d4af37]/50"
                    : "bg-white text-[#1d1d1f] border-slate-200/80"
                }`}
              >
                <div className="space-y-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      card.tone === "dark" ? "text-[#f2d272]" : "text-[#9c7011]"
                    }`}
                  >
                    {card.eyebrow}
                  </span>
                  <h3 className="text-xl font-bold leading-snug">{card.title}</h3>
                  <p
                    className={`text-sm leading-relaxed ${
                      card.tone === "dark" ? "text-slate-300" : "text-[#6e6e73]"
                    }`}
                  >
                    {card.description}
                  </p>
                </div>
                <Link
                  to={card.ctaTo}
                  className={`inline-flex items-center gap-1 text-sm font-semibold hover:underline ${
                    card.tone === "dark" ? "text-[#f2d272]" : "text-[#9c7011]"
                  }`}
                >
                  <span>{card.ctaLabel}</span>
                  <ChevronRight size={15} />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
