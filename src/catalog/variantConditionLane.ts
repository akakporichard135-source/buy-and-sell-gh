import type { Product, ProductCondition, ProductImage, ProductVariant } from "../types/product";

export type VariantConditionLane = "brand-new" | "uk-used";

const UK_USED_CONDITIONS = new Set(["very good", "excellent", "uk used"]);

/** Uses only the recorded variant condition. Parent condition and model metadata are ignored. */
export function getVariantConditionLane(condition: unknown): VariantConditionLane | null {
  if (typeof condition !== "string") return null;
  const value = condition.trim().toLowerCase();
  if (value === "brand new") return "brand-new";
  return UK_USED_CONDITIONS.has(value) ? "uk-used" : null;
}

/**
 * Resolves an image lane only when catalogue evidence is unambiguous. Recorded
 * variant conditions take priority; mixed Brand New/used parents need an
 * explicit storefront lane and must not fall back to their shared legacy images.
 */
export function getUnambiguousProductConditionLane(
  product: Pick<Product, "conditionLane" | "condition" | "variants"> | null | undefined
): VariantConditionLane | undefined {
  if (product?.conditionLane) return product.conditionLane;
  const variantLanes = new Set((product?.variants ?? [])
    .map((variant) => getVariantConditionLane(variant.condition))
    .filter((lane): lane is VariantConditionLane => lane !== null));
  if (variantLanes.size > 1) return undefined;
  if (variantLanes.size === 1) return [...variantLanes][0];
  if (product?.condition === "Brand New") return "brand-new";
  if (product?.condition === "Very Good" || product?.condition === "Excellent" || product?.condition === "UK Used") return "uk-used";
  return undefined;
}

export function hasMixedProductVariantConditionLanes(
  product: Pick<Product, "variants"> | null | undefined
): boolean {
  return new Set((product?.variants ?? [])
    .map((variant) => getVariantConditionLane(variant.condition))
    .filter((lane) => lane !== null)).size > 1;
}

export function getVariantsForConditionLane(
  product: Pick<Product, "id" | "variants"> | null | undefined,
  lane: VariantConditionLane,
): ProductVariant[] {
  return (product?.variants ?? []).filter((variant) =>
    variant.productId === product?.id && getVariantConditionLane(variant.condition) === lane);
}

export function isLaneVariantPurchasable(variant: ProductVariant): boolean {
  return (
    getVariantConditionLane(variant.condition) !== null &&
    variant.available === true &&
    variant.stockStatus !== "Out of Stock" &&
    variant.stockStatus !== "Sold" &&
    Number.isFinite(variant.stockQuantity) &&
    variant.stockQuantity > 0 &&
    Number.isFinite(variant.price) &&
    variant.price > 0
  );
}

/** A classified image may only refer to variants in the selected lane. Legacy unclassified images remain Brand New-compatible. */
export function isImageAssignedToConditionLane(
  image: Pick<ProductImage, "conditionLane" | "variantIds">,
  product: Pick<Product, "variants">,
  lane: VariantConditionLane,
): boolean {
  if (lane === "uk-used" && image.conditionLane !== "uk-used") return false;
  if (lane === "brand-new" && image.conditionLane === "uk-used") return false;
  if (lane === "uk-used" && !image.variantIds?.length) return false;
  if (!image.variantIds?.length) return lane === "brand-new";
  return image.variantIds.every((id) =>
    product.variants?.some((variant) => variant.id === id && getVariantConditionLane(variant.condition) === lane)
  );
}

export function getPurchasableVariantsForConditionLane(
  product: Pick<Product, "id" | "variants"> | null | undefined,
  lane: VariantConditionLane,
): ProductVariant[] {
  return getVariantsForConditionLane(product, lane).filter(isLaneVariantPurchasable);
}


/**
 * Images without a lane are historical legacy assignments. They remain visible
 * in Brand New for compatibility, but must never leak into the UK Used lane.
 * Newly assigned UK Used images must name both their lane and matching variants.
 */
export function getProductImagesForConditionLane(product: Product, lane: VariantConditionLane) {
  return (product.images ?? []).filter((image) => isImageAssignedToConditionLane(image, product, lane));
}

/** Admin image editor view containing every recorded variant for one exact lane. */
export function buildProductImageLaneView(product: Product, lane: VariantConditionLane): Product {
  const laneVariants = getVariantsForConditionLane(product, lane);
  const images = getProductImagesForConditionLane(product, lane);
  const originalPrimary = product.images[product.primaryImageIndex ?? 0];
  const primaryImageIndex = originalPrimary && images.some((image) => image.id === originalPrimary.id)
    ? images.findIndex((image) => image.id === originalPrimary.id)
    : 0;
  const variantFinishes = [...new Set(laneVariants.map((variant) => variant.finish?.trim()).filter(Boolean) as string[])];
  const colors = variantFinishes.length > 0
    ? variantFinishes
    : lane === "brand-new" ? product.colors : [];
  return {
    ...product,
    conditionLane: lane,
    variants: laneVariants,
    images,
    colors,
    defaultColor: colors.includes(product.defaultColor || "") ? product.defaultColor : colors[0] || "",
    primaryImageIndex,
    thumbnail: images[primaryImageIndex]?.src,
    // Legacy colorImages has no condition metadata and therefore cannot be shown in UK Used.
    colorImages: lane === "brand-new" ? product.colorImages : {},
  };
}

/** Creates an ephemeral lane-specific storefront view; it never mutates the parent record. */
export function buildConditionLaneProduct(product: Product, lane: VariantConditionLane): Product | null {
  const classifiedVariants = getVariantsForConditionLane(product, lane);
  if (classifiedVariants.length === 0) return null;

  const purchasableVariants = classifiedVariants.filter(isLaneVariantPurchasable);
  const startingPrice = purchasableVariants.length > 0
    ? Math.min(...purchasableVariants.map((variant) => variant.price))
    : 0;
  const conditions = new Set(classifiedVariants.map((variant) => variant.condition));
  const displayCondition: ProductCondition = lane === "brand-new"
    ? "Brand New"
    : conditions.size === 1
      ? classifiedVariants[0].condition
      : "UK Used";
  const stockQuantity = purchasableVariants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
  const storage = [...new Set(purchasableVariants.map((variant) => variant.storage?.trim()).filter(Boolean) as string[])];
  const variantFinishes = [...new Set(purchasableVariants.map((variant) => variant.finish?.trim()).filter(Boolean) as string[])];
  const isMixedLaneParent = hasMixedProductVariantConditionLanes(product);
  const colors = variantFinishes.length > 0
    ? variantFinishes
    : (lane === "brand-new" || !isMixedLaneParent)
      ? (product.colors ?? [])
      : [];
  const defaultColor =
    colors.find((c) => c.toLowerCase() === (product.defaultColor || "").toLowerCase()) ??
    colors[0] ??
    "";

  const laneImages = getProductImagesForConditionLane(product, lane);
  const originalPrimary = product.images[product.primaryImageIndex ?? 0];
  const lanePrimaryIndex = originalPrimary && laneImages.some((image) => image.id === originalPrimary.id)
    ? laneImages.findIndex((image) => image.id === originalPrimary.id)
    : 0;

  return {
    ...product,
    conditionLane: lane,
    images: laneImages,
    thumbnail: laneImages[lanePrimaryIndex]?.src,
    primaryImageIndex: lanePrimaryIndex,
    colorImages: lane === "brand-new" ? product.colorImages : {},
    condition: displayCondition,
    variants: purchasableVariants,
    price: startingPrice,
    previousPrice: undefined,
    oldPrice: undefined,
    priceOnRequest: startingPrice <= 0,
    storage,
    colors,
    defaultColor,
    stockQuantity,
    stockStatus: stockQuantity > 0 ? "In Stock" : "Out of Stock",
    available: product.archived !== true && product.available !== false && purchasableVariants.length > 0,
  };
}

/** Legacy direct links choose a lane only from an explicit parent condition; To Confirm defaults to Brand New. */
export function getConditionLaneForParentDisplay(condition: unknown): VariantConditionLane {
  if (typeof condition === "string" && condition.trim().toLowerCase() === "brand new") return "brand-new";
  if (typeof condition === "string" && UK_USED_CONDITIONS.has(condition.trim().toLowerCase())) return "uk-used";
  return "brand-new";
}

/** Direct-link default follows actual recorded variant lanes, never infers a variant condition. */
export function getDefaultConditionLane(product: Product | undefined): VariantConditionLane {
  if (product?.variants?.some((variant) => getVariantConditionLane(variant.condition) === "brand-new")) return "brand-new";
  if (product?.variants?.some((variant) => getVariantConditionLane(variant.condition) === "uk-used")) return "uk-used";
  return getConditionLaneForParentDisplay(product?.condition);
}
