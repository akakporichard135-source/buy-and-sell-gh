import type { Product, ProductVariant } from "../types/product";
import type { VariantConditionLane } from "../catalog/variantConditionLane";
import { isProductOrderable } from "../catalog/productCatalog";
import {
  resolveProductSelection,
  type VariantRejectionReason,
} from "./variantSelection";

export interface ConfiguredPriceOptions {
  storage?: string;
  color?: string;
  finish?: string;
  chip?: string;
  memory?: string;
  screenSize?: string;
  connectivity?: string;
  appleModelIdentifier?: string;
  regionOfSale?: string;
  simConfiguration?: string;
  condition?: string;
  conditionLane?: VariantConditionLane;
  model?: string;
  variantId?: string;
}

export interface ResolvedPriceResult {
  variant?: ProductVariant;
  price: number;
  previousPrice: number | null;
  isSale: boolean;
  formattedPrice: string;
  formattedPreviousPrice?: string;
  isEnquiry: boolean;
  purchasable: boolean;
  effectiveStock: number;
  unavailableReason?: VariantRejectionReason;
  errorMessage?: string;
  colorVariantId: string;
}

export interface CardPriceDisplay {
  current: string;
  previous?: string;
  isFrom: boolean;
  isSale: boolean;
  isEnquiry: boolean;
}

export interface StorefrontCardPrice {
  priceText: string;
  previousPriceText?: string;
  statusWithPrice: string;
  isAvailable: boolean;
  isOutOfStock: boolean;
  isEnquiry: boolean;
  availabilityBadge?: "Out of Stock" | "Sold" | "Pre-order";
  isFrom: boolean;
}

export interface TradeInBreakdown {
  retailPrice: number;
  tradeInCredit: number;
  estimatedDue: number;
  formattedRetailPrice: string;
  formattedTradeInCredit: string;
  formattedEstimatedDue: string;
}

/**
 * Format a number strictly as GH₵ [amount] with thousands commas and zero decimals.
 */
export function formatPrice(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "GH₵ 0";
  return `GH₵ ${Math.round(amount).toLocaleString("en-US")}`;
}

/**
 * Resolve the authoritative price, matching variant, and availability for a configured product.
 * Delegates to the shared resolveProductSelection engine so UI display, Cart, and Checkout stay 100% consistent.
 */
export function resolveConfiguredPrice(
  product?: Product,
  options: ConfiguredPriceOptions = {}
): ResolvedPriceResult {
  const resolved = resolveProductSelection(product, options);
  const isEnquiry = !product || resolved.reason === "enquiry_only" || resolved.price <= 0;

  return {
    variant: resolved.variant,
    price: resolved.price,
    previousPrice: resolved.previousPrice,
    isSale: resolved.isSale,
    formattedPrice: isEnquiry
      ? "Price confirmed on enquiry"
      : formatPrice(resolved.price),
    formattedPreviousPrice:
      resolved.isSale && resolved.previousPrice
        ? formatPrice(resolved.previousPrice)
        : undefined,
    isEnquiry,
    purchasable: resolved.purchasable,
    effectiveStock: resolved.effectiveStock,
    unavailableReason: resolved.reason,
    errorMessage: resolved.errorMessage,
    colorVariantId: resolved.colorVariantId,
  };
}

/**
 * Returns formatted pricing for catalog/storefront product cards.
 * Computes the lowest price from in-stock purchasable variants first so an
 * out-of-stock variant never pollutes the displayed starting price.
 * If multiple configurations or variants exist, prefixes with "From GH₵ X".
 */
export function getCardPriceDisplay(product: Product): CardPriceDisplay {
  const allVariants = product.variants ?? [];
  const activeVariants = allVariants.filter((v) => v.available !== false);
  const purchasableVariants = activeVariants.filter(
    (v) => v.price > 0 && (typeof v.stockQuantity !== "number" || v.stockQuantity > 0)
  );
  const fallbackPricedVariants = activeVariants.filter((v) => v.price > 0);
  const pricingPool =
    purchasableVariants.length > 0 ? purchasableVariants : fallbackPricedVariants;

  const hasPricedVariant = pricingPool.length > 0;
  const isEnquiry =
    Boolean(product.priceOnRequest) || (!hasPricedVariant && product.price <= 0);
  if (isEnquiry) {
    return {
      current: "Price on Enquiry",
      isFrom: false,
      isSale: false,
      isEnquiry: true,
    };
  }

  let minPrice = product.price;
  let previousPrice: number | undefined = product.previousPrice ?? product.oldPrice;

  if (pricingPool.length > 0) {
    const prices = pricingPool.map((v) => v.price).filter((p) => p > 0);
    if (prices.length > 0) {
      const variantMin = Math.min(...prices);
      minPrice = variantMin;
      const lowestVariant = pricingPool.find((v) => v.price === minPrice);
      previousPrice = lowestVariant?.previousPrice ?? undefined;
    }
  }

  const hasMultipleVariants = pricingPool.length > 1;
  const hasMultipleStorage = (product.storage ?? []).length > 1;
  const isFrom = hasMultipleVariants || hasMultipleStorage;
  const isSale = Boolean(previousPrice && previousPrice > minPrice);

  return {
    current: isFrom ? `From ${formatPrice(minPrice)}` : formatPrice(minPrice),
    previous: isSale && previousPrice ? formatPrice(previousPrice) : undefined,
    isFrom,
    isSale,
    isEnquiry: false,
  };
}

/**
 * Availability-aware storefront card pricing helper used across Homepage, Store,
 * Category pages, Search, and Related sections.
 *
 * - Never invents a price.
 * - Never displays a misleading active selling price when a product is Sold or Out of Stock.
 * - Uses the lowest purchasable variant price (with "From GH₵ ...") when multiple configurations exist.
 */
export function resolveStorefrontCardPrice(
  product: Product,
  options: { isPreOrder?: boolean } = {}
): StorefrontCardPrice {
  const isPreOrder = Boolean(options.isPreOrder);
  const allVariants = product.variants ?? [];
  const hasPurchasableVariant = allVariants.some(
    (v) => v.available !== false && v.price > 0 && v.stockQuantity > 0
  );
  const isOrderable =
    isProductOrderable(product) &&
    (allVariants.length === 0 || hasPurchasableVariant);

  const isSold = product.stockStatus === "Sold";
  const isOutOfStock =
    !isOrderable &&
    (isSold ||
      product.stockStatus === "Out of Stock" ||
      product.stockQuantity <= 0 ||
      (allVariants.length > 0 && !hasPurchasableVariant));

  if (isSold) {
    return {
      priceText: "Contact for Price",
      statusWithPrice: "Sold · Contact for Price",
      isAvailable: false,
      isOutOfStock: true,
      isEnquiry: true,
      availabilityBadge: "Sold",
      isFrom: false,
    };
  }

  if (isOutOfStock) {
    const priceText = isPreOrder ? "Pre-order · Contact for Price" : "Contact for Price";
    return {
      priceText,
      statusWithPrice: isPreOrder ? priceText : "Out of Stock · Contact for Price",
      isAvailable: false,
      isOutOfStock: true,
      isEnquiry: true,
      availabilityBadge: isPreOrder ? "Pre-order" : "Out of Stock",
      isFrom: false,
    };
  }

  const cardPrice = getCardPriceDisplay(product);
  if (cardPrice.isEnquiry || !isOrderable) {
    const priceText = isPreOrder ? "Pre-order · Contact for Price" : "Contact for Price";
    return {
      priceText,
      statusWithPrice: priceText,
      isAvailable: false,
      isOutOfStock: false,
      isEnquiry: true,
      availabilityBadge: isPreOrder ? "Pre-order" : undefined,
      isFrom: false,
    };
  }

  return {
    priceText: cardPrice.current,
    previousPriceText: cardPrice.previous,
    statusWithPrice: cardPrice.current,
    isAvailable: true,
    isOutOfStock: false,
    isEnquiry: false,
    isFrom: cardPrice.isFrom,
  };
}

/**
 * Compute trade-in deduction breakdown, keeping retail price and trade-in credit completely separate.
 */
export function calculateTradeInBreakdown(
  retailPrice: number,
  tradeInSelected: boolean,
  estimatedCredit = 3500
): TradeInBreakdown {
  const credit = tradeInSelected ? Math.min(retailPrice * 0.5, estimatedCredit) : 0;
  const estimatedDue = Math.max(0, retailPrice - credit);

  return {
    retailPrice,
    tradeInCredit: credit,
    estimatedDue,
    formattedRetailPrice: formatPrice(retailPrice),
    formattedTradeInCredit: credit > 0 ? `- ${formatPrice(credit)}` : "GH₵ 0",
    formattedEstimatedDue: formatPrice(estimatedDue),
  };
}
