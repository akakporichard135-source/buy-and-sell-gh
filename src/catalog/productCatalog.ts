import { categories as seedCategories, products as seedProducts } from "../data/products";
import { initialProductPricingSeed } from "../data/productPricingSeed";
import type { Product, ProductCategory, ProductCondition, StockStatus } from "../types/product";
import { isProductImageEligible, isUsedProductCondition, isValidProductImage, resolveAdminProductImage, resolveProductImage } from "../utils/productImages";

export { isProductImageEligible } from "../utils/productImages";

export const PRODUCT_CATALOG_STORAGE_KEY = "buyandsell-gh-product-catalog";

export const stockStatuses: StockStatus[] = ["In Stock", "Low Stock", "Out of Stock", "Sold"];
export const productConditions: ProductCondition[] = ["Brand New", "UK Used", "Excellent", "Very Good", "To Confirm"];

export const categories: ProductCategory[] = seedCategories;
export const conditions = productConditions;

type LegacyStockStatus = StockStatus | "In stock" | "Limited stock" | "Low stock" | "On request" | "Sold Out";

export const normalizeStockStatus = (product: Pick<Product, "stockQuantity"> & { stockStatus: LegacyStockStatus }): StockStatus => {
  if (product.stockStatus === "Sold" || product.stockStatus === "Sold Out") return "Sold";
  if (product.stockQuantity < 1) return "Out of Stock";
  if (product.stockStatus === "Limited stock" || product.stockStatus === "Low stock") return "Low Stock";
  if (product.stockStatus === "On request") return "Low Stock";
  return product.stockStatus === "Low Stock" || product.stockStatus === "Out of Stock" ? product.stockStatus : "In Stock";
};

export const normalizeCondition = (condition: Product["condition"] | "New" | "Refurbished" | "Used"): ProductCondition => {
  if (condition === "New") return "Brand New";
  if (condition === "Refurbished") return "Excellent";
  if (condition === "Used") return "Very Good";
  return condition;
};

export const isProductOrderable = (product: Product) => {
  const status = normalizeStockStatus(product);
  return Number.isFinite(product.price) &&
    product.price > 0 &&
    product.priceOnRequest !== true &&
    product.stockQuantity > 0 &&
    (status === "In Stock" || status === "Low Stock") &&
    product.archived !== true &&
    product.available !== false;
};

/** UK Used inventory remains visible and purchasable with an empty photo gallery. */
export const isProductImageOptional = (product: Product) =>
  product.conditionLane === "uk-used" || isUsedProductCondition(product.condition);

export const isProductPurchasable = (product: Product) =>
  isProductOrderable(product) && (isProductImageOptional(product) || isProductImageEligible(product));

export const isProductUnavailable = (product: Product) => !isProductPurchasable(product);

export const getPrimaryImage = (product: Product) => {
  return resolveAdminProductImage(product);
};

export const normalizeProduct = (product: Product, useSeedPricing = true): Product => {
  const seedPricing = useSeedPricing ? (initialProductPricingSeed[product.id] ?? initialProductPricingSeed[product.slug]) : undefined;
  const variants = product.variants !== undefined ? product.variants : (seedPricing?.variants ?? []);
  const activeVariants = variants.filter((v) => v.available !== false);
  const totalVariantStock = activeVariants.reduce(
    (sum, v) => sum + (typeof v.stockQuantity === "number" ? v.stockQuantity : 0),
    0
  );

  let price = product.price > 0 ? product.price : (seedPricing?.price ?? product.price);
  if (variants.length > 0) {
    const activePricedVars = activeVariants.filter((v) => v.price > 0);
    const minVarPrice = activePricedVars.length > 0 ? Math.min(...activePricedVars.map((v) => v.price)) : 0;
    if (minVarPrice > 0 && (price <= 0 || (useSeedPricing && (price > minVarPrice || (product.slug === "iphone-18-pro" && price === 30000))))) {
      price = minVarPrice;
    }
  }
  const previousPrice = product.previousPrice ?? product.oldPrice ?? seedPricing?.previousPrice;
  const condition = (product.condition === "To Confirm" && seedPricing?.condition)
    ? normalizeCondition(seedPricing.condition as ProductCondition)
    : normalizeCondition(product.condition);

  // Compute effective stock quantity & status:
  // For authoritative Supabase rows (useSeedPricing === false), strictly honour explicit
  // product-level Out of Stock / Sold / 0 quantity because Supabase order RPC validates products.stock_quantity.
  // For local/seed fallback data (useSeedPricing === true), compute from active variants if parent is unassigned.
  const rawStock = typeof product.stockQuantity === "number" ? product.stockQuantity : 0;
  const isExplicitlyUnavailableInDb =
    !useSeedPricing &&
    (product.stockStatus === "Out of Stock" ||
      product.stockStatus === "Sold" ||
      (product.stockStatus as string) === "Sold Out" ||
      rawStock < 1);

  const stockQuantity = isExplicitlyUnavailableInDb
    ? 0
    : rawStock > 0 || variants.length === 0
      ? rawStock
      : totalVariantStock;

  let effectiveStatus = product.stockStatus;
  if (!isExplicitlyUnavailableInDb && effectiveStatus !== "Sold" && (effectiveStatus as string) !== "Sold Out") {
    if (totalVariantStock > 0 && (effectiveStatus === "Out of Stock" || rawStock < 1)) {
      effectiveStatus = totalVariantStock <= 3 ? "Low Stock" : "In Stock";
    }
  }
  const stockStatus = normalizeStockStatus({ stockQuantity, stockStatus: effectiveStatus });

  const now = new Date().toISOString();
  const specs = product.specifications ?? product.specs;
  const includedItems = product.includedItems ?? product.box;
  const warranty = product.warranty ?? product.warrantyInfo;
  const deliveryInfo = product.deliveryInfo ?? product.deliveryNote;
  const primaryImage = resolveProductImage(product);

  const hasBuyTag = product.tags?.includes("purchase-action:buy");
  const priceOnRequest = hasBuyTag
    ? false
    : (product.price <= 0 && seedPricing && seedPricing.price > 0)
      ? false
      : (product.priceOnRequest !== undefined ? product.priceOnRequest : (price <= 0));

  return {
    ...product,
    price,
    previousPrice,
    oldPrice: previousPrice,
    priceOnRequest,
    variants,
    storage: product.storage ?? [],
    colors: product.colors ?? [],
    defaultColor: product.defaultColor ?? product.colors?.[0] ?? "",
    condition,
    stockStatus,
    stockQuantity,
    badges: product.badges?.map((badge) => (badge === "Sold Out" ? "Sold" : badge === "Limited Stock" ? "Low Stock" : badge)),
    popular: product.popular ?? product.isPopular ?? false,
    newArrival: product.newArrival ?? product.isNewArrival ?? false,
    featured: product.featured ?? product.isFeatured ?? false,
    available: product.available ?? (stockStatus !== "Sold" && stockStatus !== "Out of Stock" && stockQuantity > 0),
    isPopular: product.popular ?? product.isPopular ?? false,
    isNewArrival: product.newArrival ?? product.isNewArrival ?? false,
    isFeatured: product.featured ?? product.isFeatured ?? false,
    primaryImageIndex: product.primaryImageIndex ?? 0,
    thumbnail: isValidProductImage({ src: product.thumbnail ?? "", alt: product.name }) ? product.thumbnail : primaryImage?.src,
    shortDescription: product.shortDescription ?? product.description,
    specifications: specs,
    specs,
    includedItems,
    box: includedItems,
    warranty,
    warrantyInfo: warranty,
    deliveryInfo,
    deliveryNote: deliveryInfo,
    createdAt: product.createdAt ?? now,
    updatedAt: product.updatedAt ?? now,
  };
};

export const seedCatalog = seedProducts.map((product) => normalizeProduct(product));

export const getProductBySlugFrom = (products: Product[], slug: string) =>
  products.find((product) => product.slug === slug && !product.archived);

export const createProductSlug = (name: string, existingProducts: Product[], fallback = "product") => {
  const base = (name || fallback)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || fallback;
  let next = base;
  let index = 2;
  while (existingProducts.some((product) => product.slug === next)) {
    next = `${base}-${index}`;
    index += 1;
  }
  return next;
};

export const createEmptyProduct = (existingProducts: Product[]): Product =>
  normalizeProduct({
    id: `product-${Date.now()}`,
    slug: createProductSlug("new-product", existingProducts),
    name: "",
    brand: "Apple",
    category: "iPhones",
    subcategory: "",
    mainWebsiteSection: "iPhone",
    model: "",
    generation: "",
    price: 0,
    priceOnRequest: true,
    storage: [],
    condition: "Brand New",
    colors: [],
    defaultColor: "",
    stockQuantity: 0,
    stockStatus: "Out of Stock",
    imageTone: "from-white via-zinc-100 to-yellow-100",
    badges: [],
    popular: false,
    newArrival: false,
    featured: false,
    available: true,
    tags: [],
    images: [],
    primaryImageIndex: 0,
    batteryHealth: "",
    warranty: "",
    warrantyInfo: "",
    deliveryInfo: "",
    deliveryNote: "",
    description: "",
    shortDescription: "",
    specs: [],
    specifications: [],
    box: [],
    includedItems: [],
    conditionReport: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

export const readStoredProducts = () => {
  try {
    const stored = localStorage.getItem(PRODUCT_CATALOG_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item): item is Product => Boolean(item && typeof item === "object" && typeof item.id === "string")).map((product) => normalizeProduct(product));
  } catch {
    localStorage.removeItem(PRODUCT_CATALOG_STORAGE_KEY);
    return null;
  }
};
