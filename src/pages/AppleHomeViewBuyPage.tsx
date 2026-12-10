import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Home,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  isDedicatedSmartHomeProduct,
  resolveHomeViewProductPurchaseState,
} from "../catalog/homeViewPurchasePolicy";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { getEffectiveCondition } from "../catalog/shopClassification";
import { useCms } from "../cms/CmsContext";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import type { ImagePresentationConfig } from "../cms/types";
import { defaultHomeViewShopConfig } from "../cms/shopExperienceDefaults";
import { SEO } from "../components/SEO";
import { useBuyJourney } from "../context/BuyJourneyContext";
import { useCart } from "../context/CartContext";
import type { Product } from "../types/product";
import { resolveColorGallery } from "../utils/productColorGallery";
import { resolveProductImage } from "../utils/productImages";
import { whatsappUrl } from "../utils/whatsapp";
import "../styles/apple-shop-experience.css";

const BOILERPLATE_DESC_RX = /catalogue listing\.\s*contact buy\s*&\s*sell gh/i;

function getCleanCardSummary(product: Product, defaultStorage: string, defaultColor: string): string {
  const raw = (product.shortDescription || product.description || "").trim();
  const isBoilerplate = !raw || BOILERPLATE_DESC_RX.test(raw) || raw.toLowerCase() === product.name.trim().toLowerCase();
  if (!isBoilerplate) {
    return raw;
  }
  const parts: string[] = [];
  if (defaultStorage) parts.push(defaultStorage);
  if (defaultColor) parts.push(defaultColor);
  if (product.warranty?.trim()) parts.push(product.warranty.trim());
  if (parts.length > 0) {
    return `Genuine Apple ${product.name} · ${parts.join(" · ")}.`;
  }
  return `Genuine Apple ${product.name} available through Buy & Sell GH in Accra.`;
}

interface HomeViewProductCardProps {
  product: Product;
  onQuickAdd: (product: Product) => void;
  justAddedId: string | null;
  imagePresentation?: ImagePresentationConfig;
  isMobile: boolean;
}

function HomeViewProductCard({
  product,
  onQuickAdd,
  justAddedId,
  imagePresentation,
  isMobile,
}: HomeViewProductCardProps) {
  const state = resolveHomeViewProductPurchaseState(product);
  const colorGallery = resolveColorGallery({
    product,
    slug: product.slug,
    selectedColor: state.defaultColor || undefined,
  });
  const fallbackImg = resolveProductImage(product);
  const imageSrc = colorGallery.mainImage?.src || fallbackImg?.src || "";
  const isAdded = justAddedId === product.id;
  const summary = getCleanCardSummary(product, state.defaultStorage, state.defaultColor);

  const conditionBadgeClass =
    state.condition.tone === "uk-used"
      ? "bg-amber-50 text-amber-900 border border-amber-300"
      : state.condition.tone === "brand-new"
      ? "bg-[#fbf8ef] text-[#8c6411] border border-[#d4af37]/50"
      : "bg-slate-100 text-slate-700 border border-slate-200";

  const stockBadgeClass = state.inStock
    ? state.stockCount <= 3
      ? "bg-amber-50 text-amber-800 border border-amber-200"
      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
    : "bg-slate-100 text-slate-600 border border-slate-200";

  return (
    <article
      data-testid={`home-view-product-card-${product.slug}`}
      data-purchase-mode={state.mode}
      className="group rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 shadow-xs hover:shadow-md hover:border-[#d4af37]/70 transition-all duration-300"
    >
      <div className="space-y-4">
        {/* Condition & Stock Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            data-testid={`home-view-condition-${product.slug}`}
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase whitespace-nowrap ${conditionBadgeClass}`}
          >
            {state.condition.label}
          </span>
          <span
            data-testid={`home-view-stock-${product.slug}`}
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${stockBadgeClass}`}
          >
            {state.stockLabel}
          </span>
        </div>

        {/* Clean Main Product Image */}
        <Link
          to={state.buyRoute}
          className="block w-full h-52 rounded-2xl bg-[#fbfbfd] border border-slate-100 p-5 flex items-center justify-center overflow-hidden"
          style={resolveImageFrameStyle(imagePresentation, { isMobile })}
        >
          <img
            src={resolveEffectiveImageUrl(imageSrc, imagePresentation)}
            alt={product.name}
            loading="lazy"
            className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.04]"
            style={resolveImagePresentationStyle(imagePresentation, {
              isMobile,
              defaultFit: "contain",
              sectionBackground: "#fbfbfd",
            })}
          />
        </Link>

        {/* Product Title & Verified Summary */}
        <div className="space-y-1.5">
          <h3 className="text-lg font-bold text-[#1d1d1f] tracking-tight leading-snug">
            <Link to={state.buyRoute} className="hover:text-[#9c7011] transition-colors">
              {product.name}
            </Link>
          </h3>
          <p className="text-xs text-[#6e6e73] leading-relaxed line-clamp-2">{summary}</p>
        </div>
      </div>

      {/* Price + Explicit Functional Purchase Actions */}
      <div className="pt-4 border-t border-slate-100 space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span
            data-testid={`home-view-price-${product.slug}`}
            className="text-xl font-bold text-[#1d1d1f] whitespace-nowrap"
          >
            {state.priceLabel}
          </span>
          {state.mode === "configure" && state.configCheck.reason ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6e6e73]">
              <SlidersHorizontal size={11} className="text-[#9c7011] shrink-0" />
              <span>{state.configCheck.reason}</span>
            </span>
          ) : state.defaultStorage ? (
            <span className="text-[11px] font-medium text-[#6e6e73] truncate max-w-[190px]">
              {state.defaultStorage}
            </span>
          ) : null}
        </div>

        {state.mode === "quick-add" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid={`home-view-quick-add-${product.slug}`}
              onClick={() => onQuickAdd(product)}
              className={`w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-bold px-4 py-2.5 transition-colors whitespace-nowrap cursor-pointer ${
                isAdded
                  ? "bg-emerald-600 text-white border border-emerald-600"
                  : "bg-[#d4af37] hover:bg-[#c19c26] text-[#111111] border border-[#b8921e]/40 shadow-2xs"
              }`}
            >
              {isAdded ? (
                <>
                  <Check size={14} className="shrink-0" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <>
                  <ShoppingBag size={14} className="shrink-0" />
                  <span>Add to Bag</span>
                </>
              )}
            </button>

            <Link
              to={state.buyRoute}
              data-testid={`home-view-buy-${product.slug}`}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-xs font-semibold px-4 py-2.5 transition-colors whitespace-nowrap"
            >
              <span>Buy &amp; Details</span>
              <ChevronRight size={14} className="shrink-0" />
            </Link>
          </div>
        )}

        {state.mode === "configure" && (
          <div className="space-y-1.5">
            <Link
              to={state.buyRoute}
              data-testid={`home-view-configure-${product.slug}`}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-xs font-semibold px-5 py-2.5 transition-colors whitespace-nowrap"
            >
              <ShoppingBag size={14} className="shrink-0 text-[#f0cf78]" />
              <span>Choose Options &amp; Buy</span>
              <ChevronRight size={14} className="shrink-0" />
            </Link>
            <p className="text-[11px] text-center text-[#6e6e73]">
              Choose finish &amp; options before adding to Bag
            </p>
          </div>
        )}

        {state.mode === "reserve" && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to={state.reserveRoute}
                data-testid={`home-view-reserve-product-${product.slug}`}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#fbf8ef] hover:bg-[#f5ecd3] text-[#8c6411] border border-[#d4af37]/60 text-xs font-bold px-3.5 py-2.5 transition-colors whitespace-nowrap"
              >
                <Clock size={13} className="shrink-0" />
                <span>Reserve</span>
              </Link>
              <Link
                to={state.buyRoute}
                data-testid={`home-view-view-${product.slug}`}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1 rounded-full border border-slate-300 bg-white hover:border-slate-500 text-[#1d1d1f] text-xs font-semibold px-3.5 py-2.5 transition-colors whitespace-nowrap"
              >
                <span>View Details</span>
                <ChevronRight size={13} className="shrink-0" />
              </Link>
            </div>
            <p className="text-[11px] text-center text-[#6e6e73]">
              Reservation / availability confirmation — not immediate checkout
            </p>
          </div>
        )}
      </div>
    </article>
  );
}

export function AppleHomeViewBuyPage() {
  const { products, loading } = useProductCatalog();
  const { shopExperience } = useCms();
  const { addItem, totalItems } = useCart();
  const { openBag } = useBuyJourney();
  const isMobile = useIsMobileViewport();
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [lastAddedName, setLastAddedName] = useState<string | null>(null);

  const config = {
    ...defaultHomeViewShopConfig,
    ...(shopExperience.homeViewShop || {}),
  };

  const publishedProducts = useMemo(
    () => products.filter((p) => !p.archived && p.available !== false),
    [products]
  );

  // 1. Dedicated Apple Home View / Smart Home SKUs (strictly real live Supabase products only)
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

  // 2. Clearly Separated Complementary Apple Home Ecosystem Products (preserving Admin order)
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
    const state = resolveHomeViewProductPurchaseState(product);
    // Strict safety guard: never quick-add a product requiring configuration or unavailable stock
    if (state.mode !== "quick-add") return;

    const colorGallery = resolveColorGallery({
      product,
      slug: product.slug,
      selectedColor: state.defaultColor || undefined,
    });
    const fallbackImg = resolveProductImage(product);
    const imgSrc = colorGallery.mainImage?.src || fallbackImg?.src || undefined;
    const ok = addItem(
      product,
      state.defaultStorage || undefined,
      state.defaultColor || undefined,
      1,
      state.selectedVariant,
      imgSrc,
      {
        condition: getEffectiveCondition(product),
      }
    );
    if (ok) {
      setJustAddedId(product.id);
      setLastAddedName(product.name);
      openBag();
      window.setTimeout(() => {
        setJustAddedId((curr) => (curr === product.id ? null : curr));
      }, 3200);
    }
  };

  const heroImgStyle = resolveImagePresentationStyle(config.heroImagePresentation, {
    isMobile,
    defaultFit: "contain",
    sectionBackground: "#fbfbfd",
  });

  const showDedicatedSection = config.showDedicatedSection !== false;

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

      {/* Breadcrumb + Quick Bag Access */}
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
              <button
                type="button"
                data-testid="home-view-open-bag-btn"
                onClick={openBag}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <ShoppingBag size={13} />
                <span>Review Bag ({totalItems})</span>
              </button>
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
                  href="#home-view-ecosystem"
                  className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-sm font-semibold px-6 py-3 transition-colors whitespace-nowrap"
                >
                  <span>Shop Available Products</span>
                  <ArrowRight size={15} />
                </a>

                <Link
                  to={config.reserveTo || "/pre-order?device=Apple%20HomeView"}
                  data-testid="home-view-reserve-cta"
                  className="inline-flex items-center gap-2 rounded-full bg-[#d4af37] hover:bg-[#c19c26] text-[#111111] text-sm font-bold px-6 py-3 transition-colors whitespace-nowrap"
                >
                  <Sparkles size={15} />
                  <span>{config.reserveLabel || "Reserve Apple Home View"}</span>
                </Link>

                <Link
                  to={config.learnMoreTo || "/learn-more/apple-home-view"}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:border-slate-500 text-[#1d1d1f] text-sm font-semibold px-5 py-3 transition-colors whitespace-nowrap"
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
              <div
                className="w-full max-w-[540px] aspect-[4/3] rounded-2xl bg-[#fbfbfd] border border-slate-100 p-4 flex items-center justify-center overflow-hidden"
                data-testid="home-view-hero-image-frame"
                style={resolveImageFrameStyle(config.heroImagePresentation, { isMobile })}
              >
                <img
                  src={resolveEffectiveImageUrl(config.heroImage, config.heroImagePresentation)}
                  alt={config.heroImageAlt}
                  className="max-h-full max-w-full object-contain"
                  style={heroImgStyle}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Dedicated Apple Home View & Smart Home Hardware */}
      {showDedicatedSection && (
        <section
          id="home-view-products"
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9c7011]">
                <Home size={12} />
                <span>
                  {dedicatedProducts.length > 0
                    ? "Dedicated Smart-Home Hardware · Available to Buy"
                    : "Dedicated Smart-Home Hardware · Priority Reservation"}
                </span>
              </span>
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
                  imagePresentation={config.productImagePresentations?.[product.slug]}
                  isMobile={isMobile}
                />
              ))}
            </div>
          ) : (
            <div
              data-testid="home-view-availability-notice"
              className="rounded-3xl bg-white border border-[#d4af37]/50 p-7 sm:p-9 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xs"
            >
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf8ef] border border-[#d4af37]/50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8c6411]">
                  <Clock size={12} />
                  <span>Reservation / Pre-Order · Not Immediate Checkout</span>
                </span>
                <h3 className="text-xl font-bold text-[#1d1d1f]">{config.availabilityNoticeTitle}</h3>
                <p className="text-sm text-[#6e6e73] leading-relaxed">
                  {config.availabilityNoticeBody}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to={config.reserveTo || "/pre-order?device=Apple%20HomeView"}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] hover:bg-[#333336] text-white text-xs sm:text-sm font-semibold px-5 py-3 transition-colors whitespace-nowrap"
                >
                  <span>{config.reserveLabel || "Reserve Apple Home View"}</span>
                  <ChevronRight size={15} />
                </Link>
                <a
                  href={whatsappUrl(
                    "Hello Buy & Sell GH, I would like to enquire about Apple Home View / HomePod / Apple TV availability and pricing in Accra."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-semibold px-5 py-3 transition-colors whitespace-nowrap"
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp Showroom</span>
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Section 2: Clearly Separated Complementary Compatible Apple Home Ecosystem Products */}
      {config.showEcosystemSection && ecosystemProducts.length > 0 && (
        <section
          id="home-view-ecosystem"
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-14 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-200/80 pt-10">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                <ShoppingBag size={12} />
                <span>Complementary Compatible Apple Ecosystem · Immediate Purchase</span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f]">
                {config.ecosystemSectionTitle}{" "}
                <span className="text-[#6e6e73] font-semibold">
                  {config.ecosystemSectionSubtitle}
                </span>
              </h2>
            </div>

            {totalItems > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openBag}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] text-white text-xs font-semibold px-4 py-2 cursor-pointer"
                >
                  <ShoppingBag size={13} />
                  <span>Open Bag ({totalItems})</span>
                </button>
                <Link
                  to="/checkout"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#d4af37] text-[#111111] text-xs font-bold px-4 py-2"
                >
                  <span>Checkout</span>
                  <ChevronRight size={13} />
                </Link>
              </div>
            )}
          </div>

          {/* In-View Added-to-Bag Confirmation Banner right above the Product Grid */}
          {lastAddedName && (
            <div
              role="status"
              data-testid="home-view-added-banner"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-emerald-900"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                <span>Added {lastAddedName} to your Buy &amp; Sell GH Bag.</span>
              </span>
              <div className="flex items-center gap-2.5">
                <Link
                  to="/cart"
                  className="rounded-full bg-[#1d1d1f] text-white text-xs font-semibold px-4 py-1.5"
                >
                  View Bag ({totalItems})
                </Link>
                <Link
                  to="/checkout"
                  className="rounded-full bg-[#d4af37] text-[#111111] text-xs font-bold px-4 py-1.5"
                >
                  Proceed to Checkout
                </Link>
              </div>
            </div>
          )}

          <div
            data-testid="home-view-ecosystem-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {ecosystemProducts.map((product) => (
              <HomeViewProductCard
                key={product.id}
                product={product}
                onQuickAdd={handleQuickAdd}
                justAddedId={justAddedId}
                imagePresentation={config.productImagePresentations?.[product.slug]}
                isMobile={isMobile}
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
