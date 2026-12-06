import { getPublicPurchaseAction } from "./productPurchaseAction";
import { getEffectiveCondition, getProductShopBuyPath, isUkUsedProduct } from "./shopClassification";
import type { Product, ProductVariant } from "../types/product";
import { formatGhs } from "../utils/format";
import { getVerifiedGalleryColorKeys } from "../utils/productColorGallery";
import { normalizeDisplayColorName } from "../utils/productColors";
import {
  getSelectableStorageOptions,
  isParentProductInStock,
  isVariantPurchasable,
  resolveProductSelection,
} from "../utils/variantSelection";

export const SMART_HOME_KEYWORD_RX =
  /\b(home\s*view|homeview|homepod|apple\s*tv|smart\s*home|home\s*hub|homekit)\b/i;

export type HomeViewPurchaseMode = "quick-add" | "configure" | "reserve";

export interface HomeViewConditionBadge {
  label: string;
  tone: "brand-new" | "uk-used" | "confirm";
  isUkUsed: boolean;
}

export interface HomeViewConfigurationCheck {
  requiresConfiguration: boolean;
  reason?: string;
  selectableColorCount: number;
  selectableStorageCount: number;
  purchasableVariantCount: number;
}

export interface HomeViewProductPurchaseState {
  mode: HomeViewPurchaseMode;
  buyRoute: string;
  reserveRoute: string;
  price: number;
  priceLabel: string;
  inStock: boolean;
  stockCount: number;
  stockLabel: string;
  condition: HomeViewConditionBadge;
  defaultStorage: string;
  defaultColor: string;
  selectedVariant?: ProductVariant;
  configCheck: HomeViewConfigurationCheck;
  primaryActionLabel: string;
  secondaryActionLabel?: string;
}

/**
 * Identifies genuine dedicated Apple smart-home hardware (Apple HomeView, HomePod, Apple TV, HomeKit hubs).
 * Never misclassifies phones, iPads, or MacBooks as dedicated smart-home hardware.
 */
export function isDedicatedSmartHomeProduct(product: Product): boolean {
  const tags = (product.tags || []).map((t) => t.trim().toLowerCase());
  if (
    tags.includes("home-view-shop") ||
    tags.includes("home-view") ||
    tags.includes("apple-home-view") ||
    tags.includes("smart-home")
  ) {
    return true;
  }
  const cat = (product.category || "").toLowerCase();
  if (cat === "iphones" || cat === "others") {
    return false;
  }
  return SMART_HOME_KEYWORD_RX.test(`${product.name} ${product.slug} ${product.subcategory || ""}`);
}

export function getHomeViewBuyRoute(product: Product): string {
  if (product.mainWebsiteSection === "Others" || product.category === "Others") {
    return `/product/${product.slug}`;
  }
  return getProductShopBuyPath(product);
}

/**
 * Truthful condition badge — distinguishes Brand New, UK Used (with grade), and To Confirm.
 * Never labels an unconfirmed ("To Confirm") catalogue item as Brand New.
 */
export function getHomeViewConditionBadge(product: Product): HomeViewConditionBadge {
  const ukUsed = isUkUsedProduct(product);
  const effective = getEffectiveCondition(product);
  if (ukUsed) {
    const label =
      effective && effective !== "UK Used" ? `UK Used · ${effective}` : "UK Used";
    return { label, tone: "uk-used", isUkUsed: true };
  }
  if (effective === "Brand New") {
    return { label: "Brand New", tone: "brand-new", isUkUsed: false };
  }
  return {
    label: effective ? `Condition: ${effective}` : "Confirm Condition",
    tone: "confirm",
    isUkUsed: false,
  };
}

/**
 * Determines whether a customer must configure options (finish/colour, storage, size, or variant)
 * on the dedicated product configurator before adding the item to the Bag.
 * Prevents silently adding an unchosen configuration to the cart.
 */
export function checkHomeViewConfigurationRequirement(
  product: Product
): HomeViewConfigurationCheck {
  const storageOptions = getSelectableStorageOptions(product);
  const hasConfirmStoragePrompt = storageOptions.some((s) =>
    /\b(confirm|select|choose)\b/i.test(s)
  );

  const productColors = Array.from(
    new Set(
      [
        ...(product.colors || []),
        ...((product.variants || [])
          .filter((v) => v.available !== false)
          .map((v) => v.finish || "")),
      ]
        .map((c) => normalizeDisplayColorName(c))
        .filter(Boolean)
    )
  );

  const galleryColors = isUkUsedProduct(product)
    ? []
    : Array.from(
        new Set(
          getVerifiedGalleryColorKeys(product.slug)
            .map((c) => normalizeDisplayColorName(c.replace(/-/g, " ")))
            .filter(Boolean)
        )
      );

  const selectableColorCount = Math.max(productColors.length, galleryColors.length);
  const selectableStorageCount = storageOptions.length;
  const purchasableVariantCount = (product.variants || []).filter(isVariantPurchasable).length;

  if (purchasableVariantCount > 1) {
    return {
      requiresConfiguration: true,
      reason: `${purchasableVariantCount} configurations available`,
      selectableColorCount,
      selectableStorageCount,
      purchasableVariantCount,
    };
  }

  if (selectableStorageCount > 1) {
    return {
      requiresConfiguration: true,
      reason: `Choose from ${selectableStorageCount} capacities`,
      selectableColorCount,
      selectableStorageCount,
      purchasableVariantCount,
    };
  }

  if (hasConfirmStoragePrompt) {
    return {
      requiresConfiguration: true,
      reason: "Choose compatible size/model",
      selectableColorCount,
      selectableStorageCount,
      purchasableVariantCount,
    };
  }

  if (selectableColorCount > 1) {
    return {
      requiresConfiguration: true,
      reason: `Choose from ${selectableColorCount} finishes`,
      selectableColorCount,
      selectableStorageCount,
      purchasableVariantCount,
    };
  }

  return {
    requiresConfiguration: false,
    selectableColorCount,
    selectableStorageCount,
    purchasableVariantCount,
  };
}

/**
 * Single authoritative resolver for product card pricing, stock, condition, and safe purchase mode
 * across /shop/buy-home-view and the Admin Apple Home View CMS editor.
 */
export function resolveHomeViewProductPurchaseState(
  product: Product
): HomeViewProductPurchaseState {
  const buyRoute = getHomeViewBuyRoute(product);
  const reserveRoute = `/pre-order?device=${encodeURIComponent(product.name)}`;
  const condition = getHomeViewConditionBadge(product);
  const configCheck = checkHomeViewConfigurationRequirement(product);

  const storageOptions = getSelectableStorageOptions(product);
  const defaultStorage = storageOptions[0] || "";
  const defaultColor = normalizeDisplayColorName(
    product.defaultColor || product.colors?.[0] || ""
  );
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

  const parentInStock = isParentProductInStock(product);
  const inStock = parentInStock && resolved.effectiveStock > 0;
  const stockCount = inStock ? resolved.effectiveStock : 0;

  const stockLabel = !inStock
    ? product.stockStatus === "Sold"
      ? "Sold Out"
      : "Out of Stock"
    : product.stockStatus === "Low Stock" || stockCount <= 3
    ? `Low Stock (${stockCount})`
    : `In Stock (${stockCount})`;

  const isImmediatelyPurchasable =
    purchaseAction === "buy" &&
    !product.priceOnRequest &&
    parentInStock &&
    resolved.purchasable &&
    price > 0;

  const priceLabel =
    product.priceOnRequest || price <= 0 ? "Price on Request" : formatGhs(price);

  let mode: HomeViewPurchaseMode;
  let primaryActionLabel: string;
  let secondaryActionLabel: string | undefined;

  if (!isImmediatelyPurchasable) {
    mode = "reserve";
    primaryActionLabel = "Reserve / Request";
    secondaryActionLabel = "View Details";
  } else if (configCheck.requiresConfiguration) {
    mode = "configure";
    primaryActionLabel = "Choose Options & Buy";
    secondaryActionLabel = undefined;
  } else {
    mode = "quick-add";
    primaryActionLabel = "Add to Bag";
    secondaryActionLabel = "Buy / Details";
  }

  return {
    mode,
    buyRoute,
    reserveRoute,
    price,
    priceLabel,
    inStock,
    stockCount,
    stockLabel,
    condition,
    defaultStorage: resolved.resolvedStorage || defaultStorage,
    defaultColor: normalizeDisplayColorName(resolved.resolvedColor || defaultColor),
    selectedVariant: resolved.variant,
    configCheck,
    primaryActionLabel,
    secondaryActionLabel,
  };
}
