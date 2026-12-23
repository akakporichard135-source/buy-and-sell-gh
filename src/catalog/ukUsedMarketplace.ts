import type { ShopExperienceConfig } from "../cms/types";
import { getPublishedBuyGallerySync } from "../cms/buyGalleryRepository";
import { remediateContaminatedImageUrl, sanitizeProductAltText } from "../cms/mediaHygiene";
import type { Product, ProductCondition, ProductImage } from "../types/product";
import { isOthersProduct } from "./catalogueDiscovery";
import { familyMatchesProduct } from "./productExperience";
import { isProductOrderable } from "./productCatalog";
import {
  buildConditionLaneProduct,
  getProductImagesForConditionLane,
  getVariantConditionLane,
  getVariantsForConditionLane,
  isImageAssignedToConditionLane,
} from "./variantConditionLane";
import { isUsedProductCondition, isValidProductImage } from "../utils/productImages";
import { formatPrice, getCardPriceDisplay } from "../utils/productPricing";
import { getSelectableStorageOptions } from "../utils/variantSelection";

export type UkUsedCategoryId = "iphone" | "mac" | "ipad" | "watch" | "airpods" | "other";
export type UkUsedCategoryFilter = "all" | UkUsedCategoryId;
export type UkUsedSortOption = "featured" | "newest" | "price-asc" | "price-desc";

export interface UkUsedCategoryMeta {
  id: UkUsedCategoryFilter;
  label: string;
  shortLabel: string;
}

export const UK_USED_CATEGORIES: UkUsedCategoryMeta[] = [
  { id: "all", label: "All Devices", shortLabel: "All" },
  { id: "iphone", label: "iPhones", shortLabel: "iPhone" },
  { id: "mac", label: "MacBooks & Macs", shortLabel: "Mac" },
  { id: "ipad", label: "iPads", shortLabel: "iPad" },
  { id: "watch", label: "Apple Watch", shortLabel: "Watch" },
  { id: "airpods", label: "AirPods", shortLabel: "AirPods" },
  { id: "other", label: "Other Devices", shortLabel: "Other" },
];

export interface UkUsedMarketplaceListing {
  id: string;
  productId: string;
  slug: string;
  name: string;
  brand: string;
  category: UkUsedCategoryId;
  categoryLabel: string;
  product: Product;
  primaryImage: ProductImage;
  images: ProductImage[];
  condition: ProductCondition;
  gradeLabel?: string;
  storages: string[];
  variantSummary: string[];
  price: number;
  priceDisplay: string;
  isEnquiry: boolean;
  canBuy: boolean;
  stockQuantity: number;
  stockStatus: Product["stockStatus"];
  batteryHealth?: string;
  warranty?: string;
  buyPath: string;
  displayOrder: number;
  featured: boolean;
  createdAtMs: number;
}

export interface UkUsedAdminReadiness {
  isUkUsedCandidate: boolean;
  isPublished: boolean;
  hasVerifiedUkUsedImage: boolean;
  isVisibleInCms: boolean;
  willAppearInMarketplace: boolean;
  verifiedImageCount: number;
  reason: string;
}

const ACCESSORY_TEXT_RE =
  /\b(case|charger|cable|adapter|magsafe|pencil|magic\s*keyboard|magic\s*mouse|magic\s*trackpad|watch\s*band|strap|screen\s*protector)\b/i;

const CATEGORY_LABEL_BY_ID: Record<UkUsedCategoryId, string> = {
  iphone: "iPhone",
  mac: "Mac",
  ipad: "iPad",
  watch: "Apple Watch",
  airpods: "AirPods",
  other: "Other Devices",
};

/** Classifies a UK Used product cleanly across every supported marketplace category. */
export function classifyUkUsedCategory(product: Product): UkUsedCategoryId {
  if (isOthersProduct(product)) return "other";

  const sec = (product.mainWebsiteSection || "").toLowerCase();
  const cat = (product.category || "").toLowerCase();
  const text = `${product.name || ""} ${product.model || ""} ${product.slug || ""}`.toLowerCase();

  if (cat === "accessories" || sec === "accessories" || ACCESSORY_TEXT_RE.test(text)) {
    return "other";
  }

  if (sec === "iphone" || cat === "iphones" || familyMatchesProduct(product, "iphone")) return "iphone";
  if (sec === "mac" || cat === "macbooks" || familyMatchesProduct(product, "mac")) return "mac";
  if (sec === "ipad" || cat === "ipads" || familyMatchesProduct(product, "ipad")) return "ipad";
  if (sec === "watch" || cat === "apple watches" || familyMatchesProduct(product, "watch")) return "watch";
  if (sec === "airpods" || cat === "airpods" || familyMatchesProduct(product, "airpods")) return "airpods";

  return "other";
}

/**
 * True only for standalone UK Used records that have no recorded variants.
 * Brand New or To Confirm standalone records never qualify as UK Used.
 */
export function isStandaloneUkUsedProduct(product: Product): boolean {
  if ((product.variants ?? []).length > 0) return false;
  return (
    isUsedProductCondition(product.condition) ||
    product.tags?.includes("inventory:uk-used") === true ||
    product.category === "UK Used Devices"
  );
}

function sanitizeVerifiedImage(image: ProductImage, productName: string): ProductImage {
  const cleanSrc = remediateContaminatedImageUrl(image.src.trim());
  const cleanAlt = sanitizeProductAltText(image.alt, productName);
  return {
    ...image,
    src: cleanSrc,
    alt: cleanAlt,
  };
}

/**
 * Strictly resolves ONLY verified UK Used images explicitly assigned to the UK Used lane.
 *
 * Guarantees:
 * - Never returns Brand New gallery images or legacy unclassified product photos.
 * - Never falls back to static studio catalogue artwork or Brand New colorImages.
 * - For variant-backed products, every UK Used image must have `conditionLane === "uk-used"`
 *   and `variantIds` targeting recorded UK Used variants of this exact product.
 * - For standalone non-variant UK Used products, images must explicitly carry
 *   `conditionLane === "uk-used"`.
 */
export function resolveVerifiedUkUsedImages(
  product: Product,
  shopConfig?: ShopExperienceConfig
): ProductImage[] {
  const hasVariants = (product.variants ?? []).length > 0;
  const ukUsedVariants = hasVariants ? getVariantsForConditionLane(product, "uk-used") : [];
  const brandNewVariants = hasVariants ? getVariantsForConditionLane(product, "brand-new") : [];
  const isPureUkUsedProduct = hasVariants && ukUsedVariants.length > 0 && brandNewVariants.length === 0;
  const ukUsedVariantIds = new Set(ukUsedVariants.map((variant) => variant.id));

  if (hasVariants && ukUsedVariants.length === 0) {
    return [];
  }
  if (!hasVariants && !isStandaloneUkUsedProduct(product)) {
    return [];
  }

  const isEligibleImage = (image: ProductImage | null | undefined): image is ProductImage => {
    if (!isValidProductImage(image)) return false;
    if (image.conditionLane !== "uk-used") return false;
    if (hasVariants) {
      if (isImageAssignedToConditionLane(image, product, "uk-used")) return true;
      // On pure UK Used products (zero Brand New variants), accept explicitly UK Used-classified
      // images even if variantIds was omitted (e.g. uploaded before adding variants), while still
      // rejecting images whose variantIds point to unknown/non-UK-Used variants.
      if (isPureUkUsedProduct && (!image.variantIds || image.variantIds.length === 0)) {
        return true;
      }
      return false;
    }
    return true;
  };

  const collected: ProductImage[] = [];
  const seenSrc = new Set<string>();
  const pushUnique = (image: ProductImage) => {
    const cleaned = sanitizeVerifiedImage(image, product.name);
    const key = cleaned.src.trim().toLowerCase();
    if (!key || seenSrc.has(key)) return;
    seenSrc.add(key);
    collected.push(cleaned);
  };

  // 1. Explicit UK Used CMS overrides (only explicitly classified UK Used images)
  const override = shopConfig?.ukUsedOverrides?.[product.id] || shopConfig?.ukUsedOverrides?.[product.slug];
  for (const image of override?.customImages ?? []) {
    if (isEligibleImage(image)) pushUnique(image);
  }

  // 2. Explicit UK Used images recorded on the product itself
  const productImages = hasVariants
    ? (isPureUkUsedProduct
        ? (product.images ?? []).filter((image) => image.conditionLane === "uk-used")
        : getProductImagesForConditionLane(product, "uk-used"))
    : (product.images ?? []);
  for (const image of productImages) {
    if (isEligibleImage(image)) pushUnique(image);
  }

  // 3. Published UK Used Buy Gallery items (explicitly tagged conditionLane: "uk-used")
  const publishedGallery = getPublishedBuyGallerySync(product.slug, undefined, "uk-used");
  if (publishedGallery) {
    const galleryCandidates = [
      ...(publishedGallery.items ?? []),
      ...Object.values(publishedGallery.finishItems ?? {}).flat(),
      ...Object.values(publishedGallery.colorVariantGalleries ?? {}).flat(),
    ];
    for (const item of galleryCandidates) {
      if (!item?.src?.trim()) continue;
      if (item.conditionLane !== "uk-used") continue;
      if (hasVariants) {
        if (item.variantIds?.length) {
          if (!item.variantIds.every((id) => ukUsedVariantIds.has(id))) continue;
        } else if (!isPureUkUsedProduct) {
          continue;
        }
      }
      const candidate: ProductImage = {
        id: item.id,
        src: item.src,
        alt: item.alt || product.name,
        conditionLane: "uk-used",
        variantIds: item.variantIds,
        imagePresentation: item.imagePresentation,
      };
      if (isValidProductImage(candidate)) pushUnique(candidate);
    }
  }

  return collected;
}

export function hasVerifiedUkUsedImage(
  product: Product,
  shopConfig?: ShopExperienceConfig
): boolean {
  return resolveVerifiedUkUsedImages(product, shopConfig).length > 0;
}

export function resolveUkUsedDestinationPath(
  product: Product,
  category: UkUsedCategoryId
): string {
  const hasClassifiedUsedVariants = getVariantsForConditionLane(product, "uk-used").length > 0;
  if (
    hasClassifiedUsedVariants &&
    (category === "iphone" || category === "mac" || category === "ipad" || category === "watch")
  ) {
    return `/shop/buy-${category}/${product.slug}?lane=uk-used`;
  }
  if (category === "airpods") {
    return `/shop/buy-airpods/${product.slug}?lane=uk-used`;
  }
  return `/product/${product.slug}?lane=uk-used`;
}

function normalizeRecordedBatteryHealth(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === "n/a" || lower === "none" || lower === "unknown" || lower === "to confirm") {
    return undefined;
  }
  return trimmed;
}

function normalizeRecordedWarranty(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === "n/a" || lower === "none" || lower === "to confirm") {
    return undefined;
  }
  return trimmed;
}

function extractRecordedVariantSummary(product: Product): string[] {
  const variants = product.variants ?? [];
  const summary: string[] = [];
  const pushUnique = (val?: string) => {
    const clean = val?.trim();
    if (clean && !summary.includes(clean)) summary.push(clean);
  };

  for (const variant of variants) {
    pushUnique(variant.screenSize);
    pushUnique(variant.chip);
    pushUnique(variant.memory);
    pushUnique(variant.connectivity);
  }
  return summary.slice(0, 3);
}

/**
 * Dynamically aggregates all qualifying published UK Used listings across every
 * supported category for the centralized `/uk-used` marketplace.
 *
 * Strict guarantees:
 * - Excludes drafts (`available === false`) and archived products.
 * - Excludes Brand New-only products and never mixes Brand New stock.
 * - Excludes any UK Used listing that does not have at least one verified UK Used image.
 * - Never invents prices, stock, battery health, or specifications.
 */
export function buildUkUsedMarketplaceListings(
  products: Product[],
  shopConfig?: ShopExperienceConfig
): UkUsedMarketplaceListing[] {
  const overrides = shopConfig?.ukUsedOverrides ?? {};
  const listings: UkUsedMarketplaceListing[] = [];

  for (const product of products) {
    if (!product || product.archived === true || product.available === false) continue;

    const override = overrides[product.id] || overrides[product.slug];
    if (override?.visible === false) continue;

    const hasVariants = (product.variants ?? []).length > 0;
    const ukUsedVariants = hasVariants ? getVariantsForConditionLane(product, "uk-used") : [];
    const standaloneUkUsed = !hasVariants && isStandaloneUkUsedProduct(product);

    if (ukUsedVariants.length === 0 && !standaloneUkUsed) {
      continue;
    }

    const verifiedImages = resolveVerifiedUkUsedImages(product, shopConfig);
    if (verifiedImages.length === 0) {
      // Strict Requirement #5: Never render UK Used cards without a valid assigned UK Used image.
      continue;
    }

    const category = classifyUkUsedCategory(product);
    const categoryLabel = CATEGORY_LABEL_BY_ID[category];
    const displayOrder = typeof override?.displayOrder === "number" ? override.displayOrder : 999;
    const createdAtMs = product.createdAt
      ? new Date(product.createdAt).getTime()
      : product.updatedAt
        ? new Date(product.updatedAt).getTime()
        : 0;

    if (ukUsedVariants.length > 0) {
      const laneProduct = buildConditionLaneProduct(product, "uk-used");
      if (!laneProduct) continue;

      const laneWithImages: Product = {
        ...laneProduct,
        images: verifiedImages,
        thumbnail: verifiedImages[0]?.src,
        primaryImageIndex: 0,
      };

      const activeRecordedUsedVariants = ukUsedVariants.filter((v) => v.available !== false);
      const purchasableUsedVariants = laneProduct.variants ?? [];
      const canBuy = purchasableUsedVariants.length > 0 && isProductOrderable(laneWithImages);
      const pricedVariants = activeRecordedUsedVariants.filter((v) => Number.isFinite(v.price) && v.price > 0);
      const lowestPrice = purchasableUsedVariants.length > 0
        ? Math.min(...purchasableUsedVariants.map((v) => v.price))
        : pricedVariants.length > 0
          ? Math.min(...pricedVariants.map((v) => v.price))
          : 0;
      const isEnquiry = lowestPrice <= 0;
      const uniquePrices = new Set((purchasableUsedVariants.length > 0 ? purchasableUsedVariants : pricedVariants).map((v) => v.price));
      const priceDisplay = isEnquiry
        ? "Price on Enquiry"
        : uniquePrices.size > 1
          ? `From ${formatPrice(lowestPrice)}`
          : formatPrice(lowestPrice);

      const conditionSet = new Set(
        (purchasableUsedVariants.length > 0 ? purchasableUsedVariants : ukUsedVariants)
          .map((v) => v.condition)
          .filter((c) => getVariantConditionLane(c) === "uk-used")
      );
      const exactCondition: ProductCondition =
        conditionSet.size === 1 ? [...conditionSet][0] : "UK Used";
      const gradeLabel =
        exactCondition === "Excellent" || exactCondition === "Very Good"
          ? exactCondition
          : undefined;

      const recordedStorages = [
        ...new Set(
          (purchasableUsedVariants.length > 0 ? purchasableUsedVariants : activeRecordedUsedVariants)
            .map((v) => v.storage?.trim())
            .filter((s): s is string => Boolean(s))
        ),
      ];

      const stockQuantity = laneProduct.stockQuantity;
      const stockStatus: Product["stockStatus"] =
        stockQuantity <= 0
          ? activeRecordedUsedVariants.every((v) => v.stockStatus === "Sold") && activeRecordedUsedVariants.length > 0
            ? "Sold"
            : "Out of Stock"
          : stockQuantity <= 2
            ? "Low Stock"
            : "In Stock";

      listings.push({
        id: `${product.id}::uk-used`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand || "Apple",
        category,
        categoryLabel,
        product: laneWithImages,
        primaryImage: verifiedImages[0],
        images: verifiedImages,
        condition: exactCondition,
        gradeLabel,
        storages: recordedStorages,
        variantSummary: extractRecordedVariantSummary(laneWithImages),
        price: lowestPrice,
        priceDisplay,
        isEnquiry,
        canBuy,
        stockQuantity,
        stockStatus,
        batteryHealth: normalizeRecordedBatteryHealth(override?.batteryHealthNote || product.batteryHealth),
        warranty: normalizeRecordedWarranty(product.warranty || product.warrantyInfo),
        buyPath: resolveUkUsedDestinationPath(product, category),
        displayOrder,
        featured: Boolean(product.featured),
        createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : 0,
      });
    } else {
      // Standalone non-variant UK Used product (e.g., Other devices / single-SKU UK Used listing)
      const standaloneProduct: Product = {
        ...product,
        conditionLane: "uk-used",
        images: verifiedImages,
        thumbnail: verifiedImages[0]?.src,
        primaryImageIndex: 0,
        colorImages: {},
      };
      const priceCard = getCardPriceDisplay(standaloneProduct);
      const canBuy = isProductOrderable(standaloneProduct);
      const exactCondition: ProductCondition = isUsedProductCondition(product.condition)
        ? product.condition
        : "UK Used";
      const gradeLabel =
        exactCondition === "Excellent" || exactCondition === "Very Good"
          ? exactCondition
          : undefined;

      listings.push({
        id: `${product.id}::uk-used`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand || "Buy & Sell GH",
        category,
        categoryLabel,
        product: standaloneProduct,
        primaryImage: verifiedImages[0],
        images: verifiedImages,
        condition: exactCondition,
        gradeLabel,
        storages: getSelectableStorageOptions(standaloneProduct),
        variantSummary: [],
        price: Number.isFinite(standaloneProduct.price) && standaloneProduct.price > 0 ? standaloneProduct.price : 0,
        priceDisplay: priceCard.current,
        isEnquiry: priceCard.isEnquiry,
        canBuy,
        stockQuantity: Math.max(0, Number(standaloneProduct.stockQuantity) || 0),
        stockStatus: standaloneProduct.stockStatus,
        batteryHealth: normalizeRecordedBatteryHealth(override?.batteryHealthNote || standaloneProduct.batteryHealth),
        warranty: normalizeRecordedWarranty(standaloneProduct.warranty || standaloneProduct.warrantyInfo),
        buyPath: resolveUkUsedDestinationPath(standaloneProduct, category),
        displayOrder,
        featured: Boolean(product.featured),
        createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : 0,
      });
    }
  }

  return sortUkUsedListings(listings, "featured");
}

export function sortUkUsedListings(
  listings: UkUsedMarketplaceListing[],
  sort: UkUsedSortOption
): UkUsedMarketplaceListing[] {
  const copy = [...listings];
  return copy.sort((a, b) => {
    if (sort === "price-asc") {
      if (a.isEnquiry !== b.isEnquiry) return a.isEnquiry ? 1 : -1;
      if (a.price !== b.price) return a.price - b.price;
      return a.name.localeCompare(b.name);
    }
    if (sort === "price-desc") {
      if (a.isEnquiry !== b.isEnquiry) return a.isEnquiry ? 1 : -1;
      if (b.price !== a.price) return b.price - a.price;
      return a.name.localeCompare(b.name);
    }
    if (sort === "newest") {
      if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
      return a.name.localeCompare(b.name);
    }
    // Default "featured": Admin displayOrder -> In Stock first -> Featured -> Newest -> Name
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    if (a.canBuy !== b.canBuy) return a.canBuy ? -1 : 1;
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
    return a.name.localeCompare(b.name);
  });
}

export function filterAndSortUkUsedListings(
  listings: UkUsedMarketplaceListing[],
  options: {
    category?: UkUsedCategoryFilter;
    query?: string;
    condition?: string;
    inStockOnly?: boolean;
    sort?: UkUsedSortOption;
  }
): UkUsedMarketplaceListing[] {
  const category = options.category ?? "all";
  const condition = options.condition ?? "all";
  const inStockOnly = Boolean(options.inStockOnly);
  const terms = (options.query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);

  const filtered = listings.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (condition !== "all" && item.condition.toLowerCase() !== condition.toLowerCase()) return false;
    if (inStockOnly && !item.canBuy) return false;

    if (terms.length > 0) {
      const searchable = [
        item.name,
        item.brand,
        item.categoryLabel,
        item.condition,
        item.gradeLabel ?? "",
        item.batteryHealth ?? "",
        item.warranty ?? "",
        ...item.storages,
        ...item.variantSummary,
        ...(item.product.colors ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!terms.every((term) => searchable.includes(term))) return false;
    }

    return true;
  });

  return sortUkUsedListings(filtered, options.sort ?? "featured");
}

/** Counts qualifying image-verified UK Used listings per category for the marketplace filter pills. */
export function countUkUsedListingsByCategory(
  listings: UkUsedMarketplaceListing[]
): Record<UkUsedCategoryFilter, number> {
  const counts: Record<UkUsedCategoryFilter, number> = {
    all: listings.length,
    iphone: 0,
    mac: 0,
    ipad: 0,
    watch: 0,
    airpods: 0,
    other: 0,
  };
  for (const item of listings) {
    counts[item.category] += 1;
  }
  return counts;
}

/**
 * Evaluates whether a product record will appear in the centralized `/uk-used` marketplace
 * so Admin editors can show honest, live publication status without guessing.
 */
export function getUkUsedAdminPublishReadiness(
  product: Product,
  shopConfig?: ShopExperienceConfig
): UkUsedAdminReadiness {
  const hasUkUsedVariants = getVariantsForConditionLane(product, "uk-used").length > 0;
  const standalone = isStandaloneUkUsedProduct(product);
  const isUkUsedCandidate = hasUkUsedVariants || standalone;
  const isPublished = product.archived !== true && product.available !== false;
  const override = shopConfig?.ukUsedOverrides?.[product.id] || shopConfig?.ukUsedOverrides?.[product.slug];
  const isVisibleInCms = override?.visible !== false;
  const verifiedImages = isUkUsedCandidate ? resolveVerifiedUkUsedImages(product, shopConfig) : [];
  const hasImage = verifiedImages.length > 0;

  if (!isUkUsedCandidate) {
    return {
      isUkUsedCandidate: false,
      isPublished,
      hasVerifiedUkUsedImage: false,
      isVisibleInCms,
      willAppearInMarketplace: false,
      verifiedImageCount: 0,
      reason: "Brand New listing — not part of the UK Used marketplace.",
    };
  }
  if (!isPublished) {
    return {
      isUkUsedCandidate: true,
      isPublished: false,
      hasVerifiedUkUsedImage: hasImage,
      isVisibleInCms,
      willAppearInMarketplace: false,
      verifiedImageCount: verifiedImages.length,
      reason: hasImage
        ? "Saved as Draft — publish to show in /uk-used."
        : "Saved as Draft — upload a UK Used photo and publish to show in /uk-used.",
    };
  }
  if (!isVisibleInCms) {
    return {
      isUkUsedCandidate: true,
      isPublished: true,
      hasVerifiedUkUsedImage: hasImage,
      isVisibleInCms: false,
      willAppearInMarketplace: false,
      verifiedImageCount: verifiedImages.length,
      reason: "Hidden in UK Used CMS visibility override.",
    };
  }
  if (!hasImage) {
    return {
      isUkUsedCandidate: true,
      isPublished: true,
      hasVerifiedUkUsedImage: false,
      isVisibleInCms: true,
      willAppearInMarketplace: false,
      verifiedImageCount: 0,
      reason: "Hidden from /uk-used until a valid UK Used photo is uploaded and assigned.",
    };
  }
  return {
    isUkUsedCandidate: true,
    isPublished: true,
    hasVerifiedUkUsedImage: true,
    isVisibleInCms: true,
    willAppearInMarketplace: true,
    verifiedImageCount: verifiedImages.length,
    reason: "Live in the centralized /uk-used marketplace.",
  };
}
