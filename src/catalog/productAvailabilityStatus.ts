import type { Product } from "../types/product";
import { isProductOrderable } from "./productCatalog";
import { getPublicPurchaseAction } from "./productPurchaseAction";
import type { ResolvedPriceResult } from "../utils/productPricing";

export interface ProductAvailabilityDisplay {
  /** True only when both the product and selected variant are genuinely orderable and in stock. */
  canPurchase: boolean;
  /** True when the selected variant (or product when no purchasable variant exists) is explicitly Sold. */
  isSold: boolean;
  /** True when the selected variant (or product) is unavailable / out of stock (zero stock or non-purchasable). */
  isOutOfStock: boolean;
  /** Concise status badge text: "In Stock", "Low Stock", "Out of Stock", "Sold", or "Availability To Confirm". */
  statusBadgeLabel: string;
  /** Stock line label for product detail pages (e.g. "Out of Stock" or "In Stock (5 available)"). */
  stockDetailLabel: string;
  /** Safe price display text — never exposes misleading active selling prices when out of stock. */
  priceDisplayLabel: string;
  /** Primary unavailable CTA wording. */
  unavailableActionLabel: string;
}

/**
 * Authoritative storefront availability & Out-of-Stock UI status resolver.
 *
 * Always prioritizes the selected Production variant (`configured`) over parent-level
 * fields so an unavailable configuration is never marked available merely because its
 * parent model exists, and an Out-of-Stock product is never hidden behind
 * "Availability To Confirm" or stale active prices.
 */
export function resolveProductAvailabilityDisplay(
  product?: Product | null,
  configured?: ResolvedPriceResult | null
): ProductAvailabilityDisplay {
  if (!product) {
    return {
      canPurchase: false,
      isSold: false,
      isOutOfStock: true,
      statusBadgeLabel: "Out of Stock",
      stockDetailLabel: "Out of Stock",
      priceDisplayLabel: "Contact for Price",
      unavailableActionLabel: "Enquire on Availability",
    };
  }

  const variant = configured?.variant;
  const effectiveStock = configured
    ? Math.max(0, Number(configured.effectiveStock ?? 0))
    : Math.max(0, Number(product.stockQuantity ?? 0));

  const parentOrderable = isProductOrderable(product) && getPublicPurchaseAction(product) === "buy";
  const selectedVariantPurchasable = configured ? Boolean(configured.purchasable && configured.price > 0) : true;
  const canPurchase = Boolean(
    parentOrderable &&
      selectedVariantPurchasable &&
      effectiveStock > 0 &&
      (configured ? configured.price > 0 : product.price > 0)
  );

  const isSold =
    variant?.stockStatus === "Sold" ||
    (!canPurchase && product.stockStatus === "Sold");

  const isOutOfStock =
    !canPurchase &&
    (isSold ||
      variant?.stockStatus === "Out of Stock" ||
      variant?.available === false ||
      (variant !== undefined && variant.stockQuantity <= 0) ||
      product.stockStatus === "Out of Stock" ||
      product.stockQuantity <= 0 ||
      product.available === false ||
      effectiveStock <= 0 ||
      configured?.unavailableReason === "out_of_stock" ||
      configured?.unavailableReason === "variant_unavailable" ||
      configured?.unavailableReason === "variant_mismatch" ||
      configured?.unavailableReason === "invalid_storage" ||
      configured?.unavailableReason === "unpriced");

  const statusBadgeLabel = isSold
    ? "Sold"
    : isOutOfStock
      ? "Out of Stock"
      : canPurchase
        ? variant?.stockStatus === "Low Stock" || product.stockStatus === "Low Stock" || effectiveStock <= 3
          ? "Low Stock"
          : "In Stock"
        : "Availability To Confirm";

  const stockDetailLabel = isSold
    ? "Sold"
    : isOutOfStock
      ? "Out of Stock"
      : canPurchase
        ? effectiveStock === 1
          ? "In Stock (1 available)"
          : `In Stock (${effectiveStock} available)`
        : "Availability To Confirm";

  const priceDisplayLabel =
    canPurchase && configured && configured.price > 0
      ? configured.formattedPrice
      : canPurchase && !configured && product.price > 0
        ? `GH₵ ${Math.round(product.price).toLocaleString("en-US")}`
        : "Contact for Price";

  return {
    canPurchase,
    isSold,
    isOutOfStock,
    statusBadgeLabel,
    stockDetailLabel,
    priceDisplayLabel,
    unavailableActionLabel: "Enquire on Availability",
  };
}
