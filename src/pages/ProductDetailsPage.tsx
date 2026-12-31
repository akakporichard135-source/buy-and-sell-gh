import { ArrowRight, CheckCircle2, MessageCircle, Minus, Phone, Plus, Share2, ShoppingBag, Sparkles, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ProductGrid } from "../components/ProductGrid";
import { SEO } from "../components/SEO";
import { useCms } from "../cms/CmsContext";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { isProductImageEligible, isProductUnavailable } from "../catalog/productCatalog";
import { resolveProductAvailabilityDisplay } from "../catalog/productAvailabilityStatus";
import { buildConditionLaneProduct, type VariantConditionLane } from "../catalog/variantConditionLane";
import {
  formatRegionOfSaleLabel,
  formatSimConfigurationLabel,
  formatSimConfigurationShortLabel,
  formatSimConfigurationSubtitle,
} from "../catalog/variantHardwareMetadata";
import {
  isIphoneCatalogProduct,
  isVariantSimSupportedForIphone,
} from "../catalog/iphoneSimCompatibility";
import { resolveVerifiedUkUsedImages } from "../catalog/ukUsedMarketplace";
import { productBuyPath, type ProductFamilyKey } from "../catalog/productExperience";
import { business } from "../config/business";
import { useBuyJourney } from "../context/BuyJourneyContext";
import { useCart } from "../context/CartContext";
import type { Product } from "../types/product";
import { formatGhs } from "../utils/format";
import { resolveConfiguredPrice } from "../utils/productPricing";
import { getMacbookGeneration, getProductBadges, productBadgeClass } from "../utils/productPresentation";
import { preloadProductImages } from "../utils/productColorImages";
import { resolveColorGallery } from "../utils/productColorGallery";
import { resolveColorOptions } from "../utils/productColors";
import { getSelectableStorageOptions, normalizeSpecToken } from "../utils/variantSelection";
import { hasOwnerUploadedProductImages, resolveProductGallery, resolveProductImage } from "../utils/productImages";
import { buildProductVariantsJsonLd } from "../utils/structuredData";
import { buildTradeInUrl } from "../utils/tradeInLinks";
import { productWhatsAppUrl } from "../utils/whatsapp";
import { SwipeableProductGallery } from "../components/buy/SwipeableProductGallery";
import { BuyColorSwatches, useBuyEntrySelection } from "../components/buy/BuyPrimitives";
import { getPublishedBuyGallerySync, useBuyGallery } from "../cms/buyGalleryRepository";

const RECENTLY_VIEWED_KEY = "buyandsell-gh-recently-viewed";

function hasVerifiedDetail(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes("contact the shop to confirm") ||
    lower.includes("confirm on whatsapp") ||
    lower.includes("not specified") ||
    lower.includes("confirm before payment") ||
    lower === "null" ||
    lower === "undefined"
  ) {
    return false;
  }
  return true;
}

export function ProductDetailsPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { shopExperience } = useCms();
  const { activeProducts: products, getProductBySlug, loading, error, refreshProducts } = useProductCatalog();
  const rawProduct = getProductBySlug(slug ?? "");
  const requestedLane = searchParams.get("lane");
  const activeLane: VariantConditionLane | undefined =
    requestedLane === "uk-used" || requestedLane === "brand-new" ? requestedLane : undefined;
  const product = useMemo(() => {
    if (!rawProduct) return undefined;
    if (!activeLane) return rawProduct;
    if ((rawProduct.variants ?? []).length > 0) {
      const laneView = buildConditionLaneProduct(rawProduct, activeLane);
      if (laneView) {
        if (activeLane === "uk-used") {
          const verifiedImages = resolveVerifiedUkUsedImages(rawProduct, shopExperience);
          return {
            ...laneView,
            images: verifiedImages,
            thumbnail: verifiedImages[0]?.src,
            primaryImageIndex: 0,
          };
        }
        return laneView;
      }
    }
    if (activeLane === "uk-used") {
      const verifiedImages = resolveVerifiedUkUsedImages(rawProduct, shopExperience);
      return {
        ...rawProduct,
        conditionLane: "uk-used" as const,
        images: verifiedImages,
        thumbnail: verifiedImages[0]?.src,
        primaryImageIndex: 0,
        colorImages: {},
      };
    }
    return { ...rawProduct, conditionLane: activeLane };
  }, [rawProduct, activeLane, shopExperience]);
  const { addItem } = useCart();
  const { setQuantity: setBuyQuantity, openBag } = useBuyJourney();
  const { storage: entryStorage, color: entryColor } = useBuyEntrySelection();

  const selectableStorageOptions = useMemo(() => getSelectableStorageOptions(product), [product]);
  const colorOptions = useMemo(() => resolveColorOptions(product?.colors ?? []), [product?.colors]);
  const hardwareValidVariants = useMemo(() => {
    const vars = product?.variants ?? [];
    if (!product || !isIphoneCatalogProduct(product)) return vars;
    return vars.filter((variant) => isVariantSimSupportedForIphone(product, variant));
  }, [product]);
  const simConfigurationOptions = useMemo(() => {
    const order = ["nano-sim-esim", "dual-physical-sim", "esim-only", "other-verified"];
    const unique = [
      ...new Set(
        hardwareValidVariants
          .map((variant) => variant.simConfiguration?.trim())
          .filter(Boolean) as string[]
      ),
    ];
    return unique.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [hardwareValidVariants]);

  const [storage, setStorage] = useState(selectableStorageOptions[0] ?? "");
  const [color, setColor] = useState(product?.colors[0] ?? "");
  const [simConfiguration, setSimConfiguration] = useState(simConfigurationOptions[0] ?? "");
  const [regionOfSale, setRegionOfSale] = useState("");
  const [appleModelIdentifier, setAppleModelIdentifier] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [pageUrl, setPageUrl] = useState("");
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const [variantError, setVariantError] = useState("");
  const [bagNotice, setBagNotice] = useState("");

  const scopedRegionalOptions = useMemo(() => {
    if (!product || !isIphoneCatalogProduct(product)) return [];
    const scoped = hardwareValidVariants.filter((v) => {
      if (!v.regionOfSale?.trim() && !v.appleModelIdentifier?.trim()) return false;
      if (simConfiguration && simConfigurationOptions.length > 0) {
        return Boolean(v.simConfiguration) && normalizeSpecToken(v.simConfiguration) === normalizeSpecToken(simConfiguration);
      }
      return true;
    });
    const seen = new Set<string>();
    const out: Array<{ key: string; regionOfSale: string; appleModelIdentifier: string }> = [];
    for (const v of scoped) {
      const r = v.regionOfSale?.trim().toUpperCase() || "";
      const m = v.appleModelIdentifier?.trim().toUpperCase() || "";
      const k = `${r}::${m}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ key: k, regionOfSale: r, appleModelIdentifier: m });
      }
    }
    return out;
  }, [product, hardwareValidVariants, simConfiguration, simConfigurationOptions.length]);

  const configured = useMemo(
    () =>
      resolveConfiguredPrice(product, {
        storage,
        color,
        simConfiguration: simConfiguration || undefined,
        regionOfSale: regionOfSale || undefined,
        appleModelIdentifier: appleModelIdentifier || undefined,
        conditionLane: product?.conditionLane,
      }),
    [product, storage, color, simConfiguration, regionOfSale, appleModelIdentifier]
  );

  // `effectiveStock` is already capped by both the parent product and the selected
  // variant. Preserve an explicit zero here: falling back to parent stock made an
  // unavailable configuration look purchasable on the detail page.
  const stockQuantity = Math.max(0, configured.effectiveStock);
  const availability = resolveProductAvailabilityDisplay(product, configured);
  const hasConfirmedStock =
    Boolean(product) &&
    (product?.stockQuantity ?? 0) > 0 &&
    (product?.stockStatus === "In Stock" || product?.stockStatus === "Low Stock") &&
    product?.available !== false &&
    stockQuantity > 0;
  const isSoldOut = product ? (!hasConfirmedStock || isProductUnavailable(product) || availability.isOutOfStock) : true;
  const canBuySelection = Boolean(product && !isSoldOut && availability.canPurchase && configured.purchasable && !configured.isEnquiry);

  const related = useMemo(
    () =>
      products
        .filter(
          (item) =>
            item.id !== product?.id &&
            item.slug !== product?.slug &&
            item.category === product?.category
        )
        .slice(0, 3),
    [product, products]
  );
  const fallbackRelated = useMemo(
    () =>
      products
        .filter(
          (item) =>
            item.id !== product?.id &&
            item.slug !== product?.slug &&
            isProductImageEligible(item)
        )
        .slice(0, 3),
    [product, products]
  );
  const recentlyViewed = useMemo(() => {
    const viewedProducts = recentSlugs
      .map((item) => getProductBySlug(item))
      .filter((item): item is Product => Boolean(item && isProductImageEligible(item)));
    return viewedProducts
      .filter((item) => item.id !== product?.id && item.slug !== product?.slug)
      .slice(0, 3);
  }, [getProductBySlug, product?.id, product?.slug, recentSlugs]);

  useEffect(() => {
    if (product) {
      const nextStorages = getSelectableStorageOptions(product);
      const matchedStorage =
        entryStorage &&
        nextStorages.find((s) => normalizeSpecToken(s) === normalizeSpecToken(entryStorage));
      const matchedColor =
        entryColor &&
        (product.colors ?? []).find((c) => normalizeSpecToken(c) === normalizeSpecToken(entryColor));
      setStorage(matchedStorage ?? nextStorages[0] ?? "");
      setColor(matchedColor ?? product.defaultColor ?? product.colors[0] ?? "");
      const validVars = isIphoneCatalogProduct(product)
        ? (product.variants ?? []).filter((v) => isVariantSimSupportedForIphone(product, v))
        : (product.variants ?? []);
      const firstSimVar = validVars.find(
        (v) => v.available && v.stockQuantity > 0 && v.price > 0 && v.simConfiguration
      ) ?? validVars.find((v) => v.simConfiguration);
      setSimConfiguration(firstSimVar?.simConfiguration ?? "");
      setRegionOfSale(firstSimVar?.regionOfSale?.toUpperCase() ?? "");
      setAppleModelIdentifier(firstSimVar?.appleModelIdentifier?.toUpperCase() ?? "");
      setQuantity(1);
      setActiveImage(0);
      setVariantError("");
      setBagNotice("");
      const currentUrl = window.location.href;
      setPageUrl(currentUrl);
      let saved: string[] = [];
      try {
        const parsed = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) ?? "[]");
        saved = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
      } catch {
        localStorage.removeItem(RECENTLY_VIEWED_KEY);
      }
      setRecentSlugs(saved);
      const next = [product.slug, ...saved.filter((item) => item !== product.slug)].slice(0, 8);
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    }
  }, [product?.id, entryColor, entryStorage]);

  // Reset active thumbnail to 0 whenever selected colour changes
  useEffect(() => {
    setActiveImage(0);
  }, [color]);

  // Preload colour-variant gallery primary images for instant swatch switching
  const hasMultipleColorOptions = colorOptions.length > 1;
  useEffect(() => {
    if (!product || !hasMultipleColorOptions) return;
    const published = getPublishedBuyGallerySync(product.slug, undefined, product.conditionLane);
    const urls = colorOptions.flatMap((opt) => {
      const resolved = resolveColorGallery({
        product,
        slug: product.slug,
        selectedColor: opt.name,
        publishedGallery: published,
        strictColorIsolation: hasMultipleColorOptions,
      });
      return resolved.images.slice(0, 2).map((img) => img.src);
    });
    preloadProductImages(urls);
  }, [product, colorOptions, hasMultipleColorOptions]);

  const baseGallery = useMemo(() => {
    if (!product) return [];
    const resolved = resolveProductGallery(product);
    if (resolved.length > 1) {
      const genuinePhotos = resolved.filter((img) => !img.src.includes("/campaigns-"));
      const flyerPhotos = resolved.filter((img) => img.src.includes("/campaigns-"));
      if (genuinePhotos.length > 0) return [...genuinePhotos, ...flyerPhotos];
    }
    return resolved;
  }, [product]);

  const {
    images: gallery,
    mainImage: primaryColorImage,
    colorVariantId,
    hasDedicatedColorImages,
  } = useBuyGallery(product, color, product?.slug, undefined, baseGallery, undefined, {
    strictColorIsolation: hasMultipleColorOptions,
  });

  const productJsonLd = useMemo(() => {
    if (!product) return undefined;
    const published = getPublishedBuyGallerySync(product.slug);
    return buildProductVariantsJsonLd(product, {
      canonicalPath: `/product/${product.slug}`,
      resolveImageForColor: (col) =>
        resolveColorGallery({
          product,
          slug: product.slug,
          selectedColor: col,
          publishedGallery: published,
          fallbackImages: baseGallery,
        }).mainImage?.src,
    });
  }, [product, baseGallery]);

  if (loading) {
    return <section className="page-hero"><h1>Loading product</h1><p>Please wait while the catalogue loads.</p></section>;
  }

  if (error) {
    return (
      <section className="page-hero">
        <h1>Catalogue unavailable</h1>
        <p>This product cannot be loaded right now. Please try again shortly.</p>
        <button className="btn-primary mt-6" type="button" onClick={() => void refreshProducts()}>Retry</button>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="page-hero">
        <h1>Product not listed</h1>
        <p>This item is currently not available in our visible catalogue.</p>
        <Link className="btn-primary mt-6" to="/shop">Back to shop</Link>
      </section>
    );
  }

  const active = gallery[activeImage] ?? primaryColorImage ?? (!hasMultipleColorOptions ? resolveProductImage(product) : undefined);
  const selectedColorImage = primaryColorImage?.src ?? active?.src;
  const whatsappHref = productWhatsAppUrl(product, storage, color, pageUrl, configured.price, selectedColorImage);
  const studioFamily = getProductFamilyKey(product);
  const studioBuyPath = studioFamily ? productBuyPath(studioFamily, product.slug) : null;
  const isPriceOnRequest = configured.isEnquiry;
  const currentPriceLabel = canBuySelection ? configured.formattedPrice : availability.priceDisplayLabel;
  const oldPriceLabel = canBuySelection
    ? (configured.formattedPreviousPrice ?? (!isPriceOnRequest && product.oldPrice ? formatGhs(product.oldPrice) : undefined))
    : undefined;
  const displayStockLabel = availability.stockDetailLabel;
  const primaryUnavailableLabel = availability.isSold
    ? "Sold Out"
    : availability.isOutOfStock || isSoldOut
      ? "Out of Stock"
      : "Availability To Confirm";
  const primaryOptionLabel = product.category === "Apple Watches" || product.category === "Watches"
    ? "Connectivity"
    : product.category === "AirPods" || product.category === "Audio"
      ? "Case / Connector"
      : product.category === "Accessories"
        ? "Connector / Option"
        : product.category === "Game Consoles"
          ? "Edition / Storage"
        : "Storage";

  const hasMultipleStorage = selectableStorageOptions.length > 1;
  const hasMultipleColors = colorOptions.length > 1;
  const hasSimOptions = simConfigurationOptions.length > 0;
  const showOptionSelectors = hasMultipleStorage || hasMultipleColors || hasSimOptions;

  const isMacbook = product.category === "MacBooks" || product.category === "Laptops";
  const isAirpods = product.category === "AirPods";
  const isAccessory = product.category === "Accessories";
  const isApplePhone = product.brand === "Apple" && (product.category === "iPhones" || product.category === "Phones");
  const macbookMemory = (product.specifications ?? product.specs).find((item) => item.startsWith("Memory options:"))?.replace("Memory options:", "").trim();
  const accessorySpecifications = product.specifications ?? product.specs;
  const accessoryConnector = accessorySpecifications.find((item) => item.startsWith("Connector:"))?.replace("Connector:", "").trim();
  const accessoryPower = accessorySpecifications.find((item) => item.startsWith("Wattage:"))?.replace("Wattage:", "").trim();
  const accessoryCompatibility = accessorySpecifications.find((item) => item.startsWith("Compatibility:"))?.replace("Compatibility:", "").trim();

  const validateAndAdd = (): boolean => {
    setVariantError("");
    setBagNotice("");
    if (hasMultipleStorage && !storage) {
      setVariantError("Choose an option before continuing.");
      return false;
    }
    if (hasMultipleColors && !color) {
      setVariantError("Choose a colour option before continuing.");
      return false;
    }
    if (!configured.purchasable) {
      setVariantError(configured.errorMessage || "The selected configuration is currently unavailable.");
      return false;
    }
    const maxQty = configured.effectiveStock;
    if (quantity > maxQty) {
      setVariantError(`Only ${maxQty} available right now.`);
      return false;
    }

    setBuyQuantity(quantity);
    const selectedStorage = storage || (selectableStorageOptions[0] ?? "Standard");
    const selectedColor = color || (product.colors?.[0] ?? "Standard");
    const itemOptions: Record<string, string> = {
      storage: selectedStorage,
      color: selectedColor,
      ...(product.conditionLane ? { conditionLane: product.conditionLane } : {}),
      ...(configured.variant?.condition || product.condition
        ? { condition: configured.variant?.condition || product.condition }
        : {}),
    };
    if (configured.variant?.simConfiguration) {
      itemOptions.simConfiguration = configured.variant.simConfiguration;
    }
    if (configured.variant?.simConfigurationDescription) {
      itemOptions.simConfigurationDescription = configured.variant.simConfigurationDescription;
    }
    if (configured.variant?.regionOfSale) {
      itemOptions.regionOfSale = configured.variant.regionOfSale;
    }
    if (configured.variant?.appleModelIdentifier) {
      itemOptions.appleModelIdentifier = configured.variant.appleModelIdentifier;
    }

    const added = addItem(
      product,
      selectedStorage,
      selectedColor,
      quantity,
      configured.variant,
      selectedColorImage,
      itemOptions
    );
    if (!added) {
      setVariantError(configured.errorMessage || "Unable to add the selected configuration to your bag.");
      return false;
    }
    return true;
  };

  const handleBuyNow = () => {
    if (validateAndAdd()) {
      navigate("/checkout");
    }
  };

  const handleAddToBag = () => {
    if (validateAndAdd()) {
      setBagNotice(`${product.name}${storage ? ` (${storage})` : ""}${color ? ` — ${color}` : ""} added to your bag.`);
      openBag();
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: `View ${product.name} at Buy & Sell GH`, url: pageUrl });
        return;
      }
      await navigator.clipboard.writeText(pageUrl);
    } catch {
      setVariantError("Sharing is not available in this browser. Copy the page link from the address bar.");
    }
  };

  const maxStepperStock = configured.effectiveStock;

  return (
    <>
      <SEO
        title={product.name}
        description={`${product.name} at Buy & Sell GH with price, storage, colour, condition, delivery and WhatsApp enquiry details.`}
        image={selectedColorImage}
        type="product"
        jsonLd={productJsonLd}
      />
      <section
        className="section product-detail-layout"
        style={{
          paddingTop: "clamp(1.5rem, 3vw, 2.75rem)",
          scrollMarginTop: "calc(var(--global-header-height, 44px) + 24px)",
        }}
      >
        <div className="product-gallery">
          <SwipeableProductGallery
            images={gallery}
            activeIndex={activeImage}
            onSelectIndex={setActiveImage}
            productName={product.name}
            showThumbnails={false}
            showDots={true}
            activeColorKey={colorVariantId}
            activeColorLabel={color || undefined}
          />
          {color && color !== "Standard" && (
            <p
              data-testid="pdp-color-photo-caption"
              style={{
                margin: "10px 0 0",
                fontSize: 12.5,
                color: "#6e6e73",
                textAlign: "center",
              }}
            >
              {hasDedicatedColorImages
                ? `Showing ${product.name} in ${color}`
                : `Selected finish: ${color} (representative model view shown — exact finish confirmed before handover)`}
            </p>
          )}
        </div>
        <div className="product-buy-panel">
          <div className="flex flex-wrap gap-2">
            {(!canBuySelection && availability.isOutOfStock) && (
              <span
                className={productBadgeClass(availability.statusBadgeLabel)}
                data-testid="pdp-out-of-stock-badge"
              >
                {availability.statusBadgeLabel}
              </span>
            )}
            {getProductBadges(product, 5).map((badge) => (
              <span className={productBadgeClass(badge)} key={badge}>{badge}</span>
            ))}
          </div>
          <p className="eyebrow-dark mt-5">{product.category}</p>
          <h1 className="mt-3 text-4xl font-black text-ink sm:text-5xl">{product.name}</h1>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <p className="text-4xl font-black" data-testid="pdp-price-label">{currentPriceLabel}</p>
            {oldPriceLabel && <p className="pb-1 font-bold text-ink/40 line-through">{oldPriceLabel}</p>}
          </div>
          <p className="mt-2 text-sm font-bold text-ink/58">
            {!canBuySelection && availability.isOutOfStock
              ? "Currently out of stock. Contact Buy & Sell GH on WhatsApp for pricing or pre-order availability."
              : "Confirm availability and final details before payment."}
          </p>

          <div className="mt-6 grid gap-2 text-sm font-bold text-ink/75 sm:grid-cols-2">
            <span><CheckCircle2 size={17} /> Condition: {product.condition}</span>
            <span data-testid="pdp-stock-status"><CheckCircle2 size={17} /> Stock: {displayStockLabel}</span>
            {isMacbook ? (
              <>
                <span><CheckCircle2 size={17} /> Chip: {getMacbookGeneration(product)}</span>
                <span><CheckCircle2 size={17} /> Memory: {macbookMemory ?? "Confirm configuration"}</span>
                <span><CheckCircle2 size={17} /> Configuration: Confirm before payment</span>
              </>
            ) : isAirpods ? (
              <>
                <span><CheckCircle2 size={17} /> Model: {product.generation ?? "Generation not specified"}</span>
                <span><CheckCircle2 size={17} /> Case / Connector: {storage || selectableStorageOptions[0] || "Confirm configuration"}</span>
                <span><CheckCircle2 size={17} /> Audio features: See verified specifications below</span>
              </>
            ) : isAccessory ? (
              <>
                <span><CheckCircle2 size={17} /> Accessory family: {product.subcategory ?? "Apple Accessories"}</span>
                <span><CheckCircle2 size={17} /> Connector: {accessoryConnector ?? storage ?? selectableStorageOptions[0] ?? "Confirm option"}</span>
                {accessoryPower && <span><CheckCircle2 size={17} /> Power: {accessoryPower}</span>}
                <span><CheckCircle2 size={17} /> Compatibility: {accessoryCompatibility ?? "Confirm before payment"}</span>
              </>
            ) : isApplePhone ? (
              <>
                <span><CheckCircle2 size={17} /> Battery health: {product.batteryHealth?.trim() || "Confirm selected unit"}</span>
                <span><CheckCircle2 size={17} /> Face ID: {product.faceIdStatus?.trim() || "Confirm selected unit"}</span>
                <span>
                  <CheckCircle2 size={17} /> SIM:{" "}
                  {configured.variant?.simConfiguration
                    ? [
                        formatSimConfigurationLabel(
                          configured.variant.simConfiguration,
                          configured.variant.simConfigurationDescription
                        ),
                        configured.variant.appleModelIdentifier,
                        configured.variant.regionOfSale
                          ? formatRegionOfSaleLabel(configured.variant.regionOfSale)
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : product.simStatus?.trim() || "Confirm selected unit"}
                </span>
              </>
            ) : (
              <>
                <span><CheckCircle2 size={17} /> Brand: {product.brand}</span>
                <span><CheckCircle2 size={17} /> Model: {product.model}</span>
                <span><CheckCircle2 size={17} /> Configuration: {storage || selectableStorageOptions[0] || "Confirm before payment"}</span>
              </>
            )}
            <span><CheckCircle2 size={17} /> Pickup: {business.location}</span>
          </div>

          {showOptionSelectors && (
            <div className="mt-7 grid gap-5">
              {hasMultipleStorage && (
                <label className="choice-label">{primaryOptionLabel}
                  <select
                    value={storage}
                    required
                    onChange={(e) => {
                      setStorage(e.target.value);
                      setVariantError("");
                      setBagNotice("");
                    }}
                  >
                    {selectableStorageOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
              )}
              {hasSimOptions && (
                <div data-testid="pdp-sim-selector" className="space-y-2">
                  <span className="block text-sm font-bold text-ink">
                    {simConfigurationOptions.length > 1 ? "SIM Type" : "Verified SIM Hardware"}
                  </span>
                  <div className={simConfigurationOptions.length > 1 ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5" : "grid grid-cols-1 gap-2.5"}>
                    {simConfigurationOptions.map((simOpt) => {
                      const isSel = normalizeSpecToken(simConfiguration) === normalizeSpecToken(simOpt);
                      const simPreview = resolveConfiguredPrice(product, {
                        storage,
                        color,
                        simConfiguration: simOpt,
                        conditionLane: product.conditionLane,
                      });
                      const simVar = hardwareValidVariants.find((v) => v.simConfiguration === simOpt);
                      const isSimAvail = simPreview.purchasable && simPreview.price > 0;
                      return (
                        <button
                          key={simOpt}
                          type="button"
                          data-testid={`pdp-sim-${normalizeSpecToken(simOpt)}`}
                          onClick={() => {
                            setSimConfiguration(simOpt);
                            const matched =
                              hardwareValidVariants.find(
                                (v) =>
                                  v.simConfiguration === simOpt &&
                                  v.available &&
                                  v.stockQuantity > 0 &&
                                  v.price > 0 &&
                                  (!storage || !v.storage || normalizeSpecToken(v.storage) === normalizeSpecToken(storage))
                              ) ?? hardwareValidVariants.find((v) => v.simConfiguration === simOpt);
                            setRegionOfSale(matched?.regionOfSale?.toUpperCase() ?? "");
                            setAppleModelIdentifier(matched?.appleModelIdentifier?.toUpperCase() ?? "");
                            setVariantError("");
                            setBagNotice("");
                          }}
                          className={`rounded-xl border p-3 text-left transition ${
                            isSel
                              ? "border-[#d8a72d] bg-[#fbf7eb] ring-2 ring-[#d8a72d]/25"
                              : "border-black/10 bg-white hover:border-black/25"
                          } ${!isSimAvail ? "opacity-65" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-ink">
                              {formatSimConfigurationLabel(simOpt, simVar?.simConfigurationDescription)}
                            </span>
                            <span className="text-sm font-extrabold text-ink whitespace-nowrap">
                              {isSimAvail ? simPreview.formattedPrice : "Unavailable"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-ink/60">
                            {isSimAvail
                              ? formatSimConfigurationSubtitle(simOpt)
                              : storage
                                ? `Unavailable for ${storage}`
                                : "Currently unavailable"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {scopedRegionalOptions.length > 1 && (
                <div data-testid="pdp-region-selector" className="space-y-2">
                  <span className="block text-sm font-bold text-ink">Regional Hardware Model</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {scopedRegionalOptions.map(({ key, regionOfSale: reg, appleModelIdentifier: modId }) => {
                      const isSel =
                        normalizeSpecToken(regionOfSale) === normalizeSpecToken(reg) &&
                        normalizeSpecToken(appleModelIdentifier) === normalizeSpecToken(modId);
                      const regPreview = resolveConfiguredPrice(product, {
                        storage,
                        color,
                        simConfiguration: simConfiguration || undefined,
                        regionOfSale: reg || undefined,
                        appleModelIdentifier: modId || undefined,
                        conditionLane: product.conditionLane,
                      });
                      const isRegAvail = regPreview.purchasable && regPreview.price > 0;
                      return (
                        <button
                          key={key}
                          type="button"
                          data-testid={`pdp-region-${normalizeSpecToken(`${reg}-${modId}`)}`}
                          onClick={() => {
                            setRegionOfSale(reg);
                            setAppleModelIdentifier(modId);
                            setVariantError("");
                            setBagNotice("");
                          }}
                          className={`rounded-xl border p-3 text-left transition ${
                            isSel
                              ? "border-[#d8a72d] bg-[#fbf7eb] ring-2 ring-[#d8a72d]/25"
                              : "border-black/10 bg-white hover:border-black/25"
                          } ${!isRegAvail ? "opacity-65" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-ink">
                              {reg ? formatRegionOfSaleLabel(reg) : modId}
                            </span>
                            <span className="text-sm font-extrabold text-ink whitespace-nowrap">
                              {isRegAvail ? regPreview.formattedPrice : "Unavailable"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-ink/60">
                            {isRegAvail
                              ? [modId ? `Model ${modId}` : "", simConfiguration ? formatSimConfigurationShortLabel(simConfiguration) : ""]
                                  .filter(Boolean)
                                  .join(" · ")
                              : storage
                                ? `Unavailable for ${storage}`
                                : "Currently unavailable"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {hasMultipleColors && (
                <div>
                  <BuyColorSwatches
                    colors={colorOptions}
                    selectedColor={color}
                    labelPrefix="Colour"
                    productSlug={product.slug}
                    onSelect={(selectedFinish) => {
                      setColor(selectedFinish);
                      setActiveImage(0);
                      setVariantError("");
                      setBagNotice("");
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {!isSoldOut && !isPriceOnRequest && !configured.purchasable && configured.errorMessage && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-800">
              {configured.errorMessage}
            </p>
          )}
          {variantError && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{variantError}</p>}
          {bagNotice && <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{bagNotice}</p>}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {hasConfirmedStock && maxStepperStock > 1 && (
              <div className="quantity-stepper" aria-label="Quantity selector">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={!canBuySelection}
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                >
                  <Minus size={17} />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={!canBuySelection}
                  onClick={() => setQuantity((value) => Math.min(maxStepperStock, value + 1))}
                >
                  <Plus size={17} />
                </button>
              </div>
            )}
            <button
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-45"
              type="button"
              data-testid="pdp-primary-buy-btn"
              aria-label={canBuySelection ? "Buy Now" : primaryUnavailableLabel}
              disabled={!canBuySelection}
              onClick={handleBuyNow}
            >
              <ShoppingBag size={18} /> {canBuySelection ? "Buy Now" : primaryUnavailableLabel}
            </button>
            {canBuySelection && (
              <button
                className="btn-secondary"
                type="button"
                aria-label="Add to Bag"
                onClick={handleAddToBag}
              >
                <ShoppingBag size={18} /> Add to Bag
              </button>
            )}
            {(!canBuySelection || isPriceOnRequest) && (
              <a
                className="btn-secondary"
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="pdp-enquire-btn"
              >
                <Zap size={18} /> Enquire on Availability
              </a>
            )}
            {!canBuySelection && availability.isOutOfStock && (
              <Link className="btn-secondary" to="/pre-order" data-testid="pdp-preorder-link">
                Pre-order
              </Link>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <a className="btn-secondary" href={`tel:+${business.whatsapp.primary.replace(/^\+/, "")}`}><Phone size={18} /> Call Shop</a>
            <button className="btn-secondary" type="button" onClick={handleShare}><Share2 size={18} /> Share Product</button>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/40 px-4 py-3 text-xs text-ink/80">
            <span>Have a device to swap or sell toward this model?</span>
            <Link
              to={buildTradeInUrl({
                action: "trade-in",
                productName: product.name,
                productSlug: product.slug,
                storage: storage || undefined,
                color: color || undefined,
                source: "product-page",
              })}
              data-testid="pdp-trade-in-link"
              className="font-bold text-[#8a6412] hover:underline whitespace-nowrap"
            >
              Start Trade-In request &rsaquo;
            </Link>
          </div>
          <div className="product-purchase-assurance" aria-label="Ordering reassurance">
            <span><CheckCircle2 size={16} /> Order request reviewed before payment</span>
            <span><MessageCircle size={16} /> WhatsApp support for final details</span>
            {hasOwnerUploadedProductImages(product) && <span><CheckCircle2 size={16} /> Photos show the listed device</span>}
          </div>
          {studioBuyPath && (
            <div className="mt-5 rounded-xl border border-black/10 bg-gradient-to-r from-zinc-900 via-neutral-900 to-black p-4 text-white shadow-card">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/10 text-gold-light">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold tracking-tight text-white">Interactive Device Studio</h4>
                    <p className="text-xs text-white/70">Customise finishes, storage & instant trade-in value</p>
                  </div>
                </div>
                <Link
                  to={studioBuyPath}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-ink transition hover:bg-gold hover:text-black whitespace-nowrap"
                >
                  Configure in Studio <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="section grid gap-5 lg:grid-cols-3">
        {product.description && <InfoBlock title="Product description" items={[product.description]} />}
        {(product.specifications ?? product.specs)?.length > 0 && (
          <InfoBlock title="Key specifications" items={product.specifications ?? product.specs} />
        )}
        {(product.includedItems ?? product.box)?.length > 0 && (
          <InfoBlock title="What is included" items={product.includedItems ?? product.box} />
        )}
        {product.conditionReport?.length ? (
          <InfoBlock title={isAccessory ? "Condition and compatibility" : "Device condition report"} items={product.conditionReport} />
        ) : null}
        {hasVerifiedDetail(product.warranty || product.warrantyInfo) && (
          <InfoBlock title="Warranty information" items={[product.warranty || product.warrantyInfo!]} />
        )}
        {hasVerifiedDetail(product.deliveryInfo || product.deliveryNote) && (
          <InfoBlock title="Delivery and pickup" items={[product.deliveryInfo || product.deliveryNote!]} />
        )}
      </section>

      <section className="section">
        <div className="section-heading"><p className="eyebrow-dark">Related products</p><h2>You may also like</h2></div>
        <ProductGrid products={related.length ? related : fallbackRelated} />
      </section>
      {recentlyViewed.length > 0 && (
        <section className="section">
          <div className="section-heading"><p className="eyebrow-dark">Recently viewed</p><h2>Recently Viewed Products</h2></div>
          <ProductGrid products={recentlyViewed} />
        </section>
      )}
      <div className="product-sticky-spacer" aria-hidden="true" />
      <div className="sticky-product-actions">
        <div className="sticky-product-price">
          <span>{currentPriceLabel}</span>
          <small>{displayStockLabel}</small>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            className="btn-primary !py-2.5 !px-3.5 text-sm flex items-center gap-1.5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45"
            type="button"
            disabled={!canBuySelection}
            onClick={handleBuyNow}
          >
            <ShoppingBag size={15} />
            <span>{canBuySelection ? "Buy Now" : primaryUnavailableLabel}</span>
          </button>
          <a
            className="btn-ghost !py-2.5 !px-3 text-sm flex items-center gap-1.5 whitespace-nowrap"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Enquire on WhatsApp"
          >
            <MessageCircle size={15} />
            <span className="hidden xs:inline">WhatsApp</span>
          </a>
        </div>
      </div>
    </>
  );
}

function getProductFamilyKey(product: Product): ProductFamilyKey | null {
  if (product.category === "iPhones" || (product.brand === "Apple" && (product.category === "Phones" || product.name.toLowerCase().includes("iphone")))) return "iphone";
  if (product.category === "MacBooks" || (product.brand === "Apple" && (product.category === "Laptops" || product.name.toLowerCase().includes("macbook") || product.name.toLowerCase().includes("mac mini")))) return "mac";
  if (product.category === "iPads" || (product.brand === "Apple" && (product.category === "Tablets" || product.name.toLowerCase().includes("ipad")))) return "ipad";
  if (product.category === "Apple Watches" || (product.brand === "Apple" && (product.category === "Watches" || product.name.toLowerCase().includes("watch")))) return "watch";
  if (product.category === "AirPods" || (product.brand === "Apple" && (product.category === "Audio" || product.name.toLowerCase().includes("airpod")))) return "airpods";
  if (product.category === "Accessories") return "accessories";
  return null;
}

function InfoBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="pdp-info-card rounded-lg border border-black/7 bg-white p-6 shadow-card">
      <h2 className="text-xl font-black">{title}</h2>
      <ul className="mt-4 grid gap-3 text-base leading-7 text-ink/70">
        {items.map((item) => <li key={item}>- {item}</li>)}
      </ul>
    </article>
  );
}
