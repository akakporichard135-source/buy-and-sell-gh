import type { CartItem, Product, ProductVariant } from "../types/product";
import { isProductOrderable } from "../catalog/productCatalog";
import { resolveProductSelection } from "../utils/variantSelection";

export const isSoldOut = (product: Product) => !isProductOrderable(product);

export const getItemEffectivePrice = (item: CartItem): number => {
  if (typeof item.configuredPrice === "number" && item.configuredPrice > 0) {
    return item.configuredPrice;
  }
  return item.product.price;
};

const OPTION_KEY_FIELDS = [
  "screenSize",
  "caseSize",
  "chip",
  "memory",
  "connectivity",
  "appleModelIdentifier",
  "regionOfSale",
  "simConfiguration",
  "simConfigurationDescription",
  "bandStyle",
  "bandColor",
  "bandSize",
  "tradeIn",
] as const;

export function buildCartOptionsSignature(options?: Record<string, string>): string {
  if (!options) return "";
  const parts: string[] = [];
  for (const field of OPTION_KEY_FIELDS) {
    const raw = options[field];
    if (!raw || !raw.trim()) continue;
    const normalized = raw.trim().toLowerCase();
    if (field === "tradeIn" && (normalized === "no" || normalized === "false")) continue;
    parts.push(`${field}=${normalized}`);
  }
  return parts.join("|");
}

export const cartItemKey = (item: CartItem): string => {
  const optSig = buildCartOptionsSignature(item.options);
  const key: string[] = [item.product.id, item.storage, item.color, item.variantId ?? ""];
  if (item.conditionLane) key.push(item.conditionLane);
  if (optSig) key.push(optSig);
  return JSON.stringify(key);
};

export const isCartItem = (item: unknown): item is CartItem => {
  if (!item || typeof item !== "object") return false;
  const maybe = item as Partial<CartItem>;
  return Boolean(
    maybe.product &&
      typeof maybe.product === "object" &&
      typeof maybe.product.id === "string" &&
      typeof maybe.product.name === "string" &&
      typeof maybe.product.price === "number" &&
      typeof maybe.storage === "string" &&
      typeof maybe.color === "string" &&
      typeof maybe.quantity === "number" &&
      Number.isFinite(maybe.quantity) &&
      maybe.quantity >= 1
  );
};

export const normalizeCartItems = (items: unknown): CartItem[] => {
  if (!Array.isArray(items)) return [];
  return items.filter(isCartItem).map((item) => ({
    ...item,
    quantity: Math.max(1, Math.floor(item.quantity)),
    configuredPrice:
      typeof item.configuredPrice === "number" && item.configuredPrice > 0
        ? item.configuredPrice
        : item.product.price,
  }));
};

export const addCartItem = (
  items: CartItem[],
  product: Product,
  storage = product.storage[0] ?? "",
  color = product.colors[0] ?? "",
  quantity = 1,
  variant?: ProductVariant,
  colorImageSrc?: string,
  options?: Record<string, string>,
): CartItem[] => {
  const conditionLane = options?.conditionLane === "brand-new" || options?.conditionLane === "uk-used"
    ? options.conditionLane
    : undefined;
  if (conditionLane
    ? product.archived === true || product.available === false
    : isSoldOut(product)) return items;
  const nextQuantity = Math.max(1, Math.floor(quantity));

  const resolution = resolveProductSelection(product, {
    storage,
    color,
    finish: options?.finish,
    chip: options?.chip,
    memory: options?.memory,
    screenSize: options?.screenSize ?? options?.caseSize,
    connectivity: options?.connectivity,
    appleModelIdentifier: options?.appleModelIdentifier,
    regionOfSale: options?.regionOfSale,
    simConfiguration: options?.simConfiguration,
    condition: options?.condition,
    conditionLane,
    variantId: variant?.id,
  });
  if (!resolution.purchasable) return items;
  const matchedVariant = resolution.variant;

  const variantId = matchedVariant?.id;
  const variantTitle = matchedVariant?.title;
  const configuredPrice = matchedVariant ? matchedVariant.price : product.price;
  const originalPrice = matchedVariant?.previousPrice ?? product.previousPrice ?? product.oldPrice ?? null;
  const effectiveStock = resolution.effectiveStock;

  const nextOptSig = buildCartOptionsSignature(options);
  const existing = items.find(
    (item) =>
      item.product.id === product.id &&
      item.storage === storage &&
      item.color === color &&
      (item.variantId ?? "") === (variantId ?? "") &&
      (item.conditionLane ?? "") === (conditionLane ?? "") &&
      buildCartOptionsSignature(item.options) === nextOptSig
  );

  if (existing) {
    return items.map((item) =>
      item === existing
        ? {
            ...item,
            product,
            variantId: variantId ?? item.variantId,
            variantTitle: variantTitle ?? item.variantTitle,
            variantStockQuantity: matchedVariant?.stockQuantity ?? item.variantStockQuantity,
            conditionLane,
            selectedCondition: matchedVariant?.condition,
            configuredPrice,
            originalPrice,
            colorImageSrc: colorImageSrc ?? item.colorImageSrc,
            options: options ?? item.options,
            quantity: Math.min(effectiveStock, item.quantity + nextQuantity),
          }
        : item
    );
  }

  return [
    ...items,
    {
      product,
      storage,
      color,
      variantId,
      variantTitle,
      variantStockQuantity: matchedVariant?.stockQuantity,
      conditionLane,
      selectedCondition: matchedVariant?.condition,
      configuredPrice,
      originalPrice,
      colorImageSrc,
      options,
      quantity: Math.min(effectiveStock, nextQuantity),
    },
  ];
};

export const replaceCartItem = (
  items: CartItem[],
  originalKey: string,
  product: Product,
  storage: string,
  color: string,
  quantity: number,
  variant?: ProductVariant,
  colorImageSrc?: string,
  options?: Record<string, string>,
): CartItem[] => addCartItem(
  items.filter((item) => cartItemKey(item) !== originalKey),
  product, storage, color, quantity, variant, colorImageSrc, options,
);

export const removeCartItem = (
  items: CartItem[],
  productId: string,
  storage: string,
  color: string,
  variantId?: string,
  itemKey?: string
): CartItem[] =>
  items.filter((item) => {
    if (itemKey) return cartItemKey(item) !== itemKey;
    return !(
      item.product.id === productId &&
      item.storage === storage &&
      item.color === color &&
      (variantId === undefined || item.variantId === variantId)
    );
  });

export const clampCartQuantity = (quantity: number) =>
  Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;

export const updateCartQuantity = (
  items: CartItem[],
  productId: string,
  storage: string,
  color: string,
  quantity: number,
  variantId?: string,
  itemKey?: string
): CartItem[] =>
  items.map((item) => {
    const matches = itemKey
      ? cartItemKey(item) === itemKey
      : item.product.id === productId &&
        item.storage === storage &&
        item.color === color &&
        (variantId === undefined || item.variantId === variantId);

    if (!matches) return item;
    const maxStock = item.conditionLane
      ? (item.variantStockQuantity ?? 0)
      : item.product.stockQuantity > 0 && (item.variantStockQuantity ?? 0) > 0
      ? Math.min(item.product.stockQuantity, item.variantStockQuantity ?? item.product.stockQuantity)
      : (item.variantStockQuantity ?? item.product.stockQuantity);
    return { ...item, quantity: Math.min(Math.max(1, maxStock), clampCartQuantity(quantity)) };
  });

export const cartSubtotal = (items: CartItem[]): number =>
  items.reduce((sum, item) => sum + getItemEffectivePrice(item) * item.quantity, 0);

export const cartTotalItems = (items: CartItem[]): number =>
  items.reduce((sum, item) => sum + item.quantity, 0);
