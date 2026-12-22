import { normalizeSpecToken } from "../utils/variantSelection";

export interface OrderSelectionInput {
  productId: string;
  productSlug: string;
  selectedStorage: string;
  selectedColour: string;
  quantity: number;
  variantId?: string;
  specifications?: Record<string, string>;
}

export interface OrderCatalogProduct {
  id: string;
  slug: string;
  available: boolean;
  archived: boolean;
  stockStatus: string;
  stockQuantity: number;
  colors?: string[];
}

export interface OrderCatalogVariant {
  id: string;
  productId: string;
  condition: string;
  storage?: string | null;
  screenSize?: string | null;
  chip?: string | null;
  memory?: string | null;
  connectivity?: string | null;
  finish?: string | null;
  appleModelIdentifier?: string | null;
  regionOfSale?: string | null;
  simConfiguration?: string | null;
  simConfigurationDescription?: string | null;
  price: number;
  stockStatus: string;
  stockQuantity: number;
  available: boolean;
}

const conditionLaneMatches = (condition: string, lane: string): boolean => {
  const normalizedCondition = normalizeSpecToken(condition);
  if (lane === "brand-new") return normalizedCondition === "brandnew";
  if (lane === "uk-used") return ["ukused", "excellent", "verygood"].includes(normalizedCondition);
  return false;
};

const configuredValueMatches = (expected: unknown, actual?: string | null): boolean => {
  if (typeof expected !== "string" || !expected.trim() || normalizeSpecToken(expected) === "standard") return true;
  return Boolean(actual?.trim()) && normalizeSpecToken(actual) === normalizeSpecToken(expected);
};

const optionalParentColorMatches = (expected: unknown, variantFinish?: string | null, parentColors?: string[]): boolean => {
  if (typeof expected !== "string" || !expected.trim() || normalizeSpecToken(expected) === "standard") return true;
  if (variantFinish?.trim()) {
    return normalizeSpecToken(variantFinish) === normalizeSpecToken(expected);
  }
  if (parentColors && parentColors.length > 0) {
    const target = normalizeSpecToken(expected);
    return parentColors.some((color) => normalizeSpecToken(color) === target);
  }
  return true;
};

/** Client-side checkout preflight. The database RPC remains the authority and must repeat these checks under locks. */
export function assertOrderLineMatchesCatalog(
  item: OrderSelectionInput,
  product: OrderCatalogProduct,
  variant: OrderCatalogVariant | null,
  productHasVariants: boolean,
): void {
  if (!Number.isInteger(item.quantity) || item.quantity < 1) {
    throw new Error("Choose a whole-number quantity greater than zero for each product.");
  }
  if (product.id !== item.productId || product.slug !== item.productSlug || !product.available || product.archived) {
    throw new Error("A product in your cart is no longer available. Refresh the cart and try again.");
  }
  if (normalizeSpecToken(product.stockStatus) === "sold") {
    throw new Error("A product in your cart is no longer available in the requested quantity.");
  }

  const config = item.specifications ?? {};
  const lane = config.conditionLane;
  if (lane && lane !== "brand-new" && lane !== "uk-used") {
    throw new Error("The selected storefront condition is invalid. Choose the configuration again.");
  }

  if (!item.variantId) {
    if (
      productHasVariants ||
      lane ||
      config.simConfiguration ||
      config.simConfigurationDescription ||
      config.regionOfSale ||
      config.appleModelIdentifier
    ) {
      throw new Error("Choose an exact recorded product configuration before submitting your order.");
    }
    if (normalizeSpecToken(product.stockStatus) === "outofstock" || product.stockQuantity < item.quantity) {
      throw new Error("A product in your cart is no longer available in the requested quantity.");
    }
    return;
  }
  if (!variant || variant.id !== item.variantId || variant.productId !== item.productId) {
    throw new Error("The selected product configuration no longer exists. Choose it again before submitting.");
  }
  if (!variant.available || ["outofstock", "sold"].includes(normalizeSpecToken(variant.stockStatus)) || variant.stockQuantity < item.quantity) {
    throw new Error("The selected configuration is no longer available in the requested quantity.");
  }
  if (!Number.isFinite(variant.price) || variant.price <= 0) {
    throw new Error("The selected configuration does not have a confirmed price.");
  }
  if (lane && !conditionLaneMatches(variant.condition, lane)) {
    throw new Error("The selected variant does not belong to this storefront condition. Choose it again.");
  }
  if (!["brandnew", "ukused", "verygood", "excellent"].includes(normalizeSpecToken(variant.condition))) {
    throw new Error("The selected variant has no confirmed condition and cannot be ordered.");
  }

  const selectedFinish = config.finish ?? config.color ?? config.colour ?? item.selectedColour;
  if (!optionalParentColorMatches(selectedFinish, variant.finish, product.colors)) {
    throw new Error("The selected configuration does not match the recorded variant. Choose the configuration again.");
  }

  const storageExpected = config.caseSize ? undefined : (config.storage ?? item.selectedStorage);
  const screenExpected = variant.screenSize?.trim()
    ? (config.screenSize ?? config.caseSize)
    : config.caseSize;

  const checks: Array<[unknown, string | null | undefined]> = [
    [storageExpected, variant.storage],
    [screenExpected, variant.screenSize],
    [config.chip, variant.chip],
    [config.memory, variant.memory],
    [config.connectivity, variant.connectivity],
    [config.condition ?? config.selectedCondition, variant.condition],
    [config.appleModelIdentifier, variant.appleModelIdentifier],
    [config.regionOfSale, variant.regionOfSale],
    [config.simConfiguration, variant.simConfiguration],
    [config.simConfigurationDescription, variant.simConfigurationDescription],
  ];
  if (checks.some(([expected, actual]) => !configuredValueMatches(expected, actual))) {
    throw new Error("The selected configuration does not match the recorded variant. Choose the configuration again.");
  }
}
