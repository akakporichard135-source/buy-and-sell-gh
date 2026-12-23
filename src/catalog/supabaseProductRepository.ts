import { getSupabaseOrThrow, productImagesBucket, supabase } from "../lib/supabase";
import { assertAdminAal2, isLocalAdminActive } from "../admin/adminAuthorization";
import type { MainWebsiteSection, Product, ProductCondition, ProductImage, ProductVariant } from "../types/product";
import { PRODUCT_CATALOG_STORAGE_KEY, normalizeProduct, readStoredProducts, seedCatalog } from "./productCatalog";
import { getEffectiveCondition } from "./shopClassification";
import { normalizeColorList, normalizeDisplayColorName } from "../utils/productColors";
import { normalizeVariantSimMetadata, validateVariantHardwareMetadata } from "./variantHardwareMetadata";
import {
  formatStorageUploadError,
  validateImageUploadFile,
} from "../cms/imageUploadValidation";
import { broadcastPublishedUpdate } from "../utils/imageVersioning";

export interface VariantRow {
  id: string;
  product_id: string;
  title: string;
  sku: string | null;
  storage: string | null;
  condition: ProductCondition;
  screen_size: string | null;
  chip: string | null;
  memory: string | null;
  connectivity: string | null;
  finish: string | null;
  glass: string | null;
  apple_model_identifier?: string | null;
  region_of_sale?: string | null;
  sim_configuration?: string | null;
  sim_configuration_description?: string | null;
  price: number;
  previous_price: number | null;
  is_sale: boolean;
  stock_status: Product["stockStatus"];
  stock_quantity: number;
  available: boolean;
  position: number;
  created_at?: string;
  updated_at?: string;
}

export const rowToVariant = (row: VariantRow): ProductVariant => {
  const simMetadata = normalizeVariantSimMetadata(row.sim_configuration, row.sim_configuration_description);
  return {
    id: row.id,
    productId: row.product_id,
    title: row.title,
    sku: row.sku ?? undefined,
    storage: row.storage ?? undefined,
    condition: row.condition,
    screenSize: row.screen_size ?? undefined,
    chip: row.chip ?? undefined,
    memory: row.memory ?? undefined,
    connectivity: row.connectivity ?? undefined,
    finish: row.finish ?? undefined,
    glass: row.glass ?? undefined,
    appleModelIdentifier: row.apple_model_identifier ?? undefined,
    regionOfSale: row.region_of_sale ?? undefined,
    simConfiguration: simMetadata.simConfiguration,
    simConfigurationDescription: simMetadata.simConfigurationDescription,
    price: Number(row.price),
    previousPrice: row.previous_price === null || row.previous_price === undefined ? null : Number(row.previous_price),
    isSale: Boolean(row.is_sale),
    stockStatus: row.stock_status,
    stockQuantity: Number(row.stock_quantity ?? 0),
    available: Boolean(row.available),
    position: Number(row.position ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

export const variantToRow = (variant: ProductVariant): Partial<VariantRow> => {
  const simMetadata = normalizeVariantSimMetadata(variant.simConfiguration, variant.simConfigurationDescription);
  const metadataError = validateVariantHardwareMetadata({
    regionOfSale: variant.regionOfSale,
    simConfiguration: simMetadata.simConfiguration,
    simConfigurationDescription: simMetadata.simConfigurationDescription,
  });
  if (metadataError) throw new Error(metadataError);

  return {
    id: variant.id,
    product_id: variant.productId,
    title: variant.title,
    sku: variant.sku ?? null,
    storage: variant.storage ?? null,
    condition: variant.condition,
    screen_size: variant.screenSize ?? null,
    chip: variant.chip ?? null,
    memory: variant.memory ?? null,
    connectivity: variant.connectivity ?? null,
    finish: variant.finish ?? null,
    glass: variant.glass ?? null,
    apple_model_identifier: variant.appleModelIdentifier || null,
    region_of_sale: variant.regionOfSale || null,
    sim_configuration: simMetadata.simConfiguration || null,
    sim_configuration_description: simMetadata.simConfigurationDescription || null,
    price: variant.price,
    previous_price: variant.previousPrice ?? null,
    is_sale: Boolean(variant.isSale),
    stock_status: variant.stockStatus,
    stock_quantity: variant.stockQuantity,
    available: variant.available,
    position: variant.position,
    updated_at: new Date().toISOString(),
  };
};

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  brand: Product["brand"];
  category: Product["category"];
  subcategory: string | null;
  main_website_section?: string | null;
  model: string;
  generation: string | null;
  description: string;
  short_description: string | null;
  price: number;
  previous_price: number | null;
  price_on_request: boolean;
  condition: Product["condition"];
  storage_options: string[];
  colour_options: string[];
  default_colour: string | null;
  battery_health: string | null;
  warranty: string | null;
  stock_quantity: number;
  stock_status: Product["stockStatus"];
  featured: boolean;
  new_arrival: boolean;
  popular: boolean;
  available: boolean;
  images: ProductImage[];
  primary_image: number;
  specifications: string[];
  included_items: string[];
  delivery_information: string | null;
  created_at: string;
  updated_at: string;
  archived: boolean;
  tags: string[] | null;
  product_variants?: VariantRow[];
}

const productSelectWithVariants = "*, product_variants(*)";
const productSelect = "*";

export const isProductDatabaseConfigured = () => Boolean(supabase);

export function getProductSectionFallback(item: {
  category?: string;
  brand?: string;
  name?: string;
  subcategory?: string | null;
  mainWebsiteSection?: string | null;
  main_website_section?: string | null;
}): MainWebsiteSection {
  const explicit = item.mainWebsiteSection || item.main_website_section;
  if (explicit) {
    const norm = explicit.trim().toLowerCase();
    if (norm === "others") return "Others";
    if (norm === "iphone") return "iPhone";
    if (norm === "mac") return "Mac";
    if (norm === "ipad") return "iPad";
    if (norm === "watch") return "Watch";
    if (norm === "airpods") return "AirPods";
    if (norm === "accessories") return "Accessories";
  }

  const cat = (item.category || "").toLowerCase();
  const brand = (item.brand || "").toLowerCase();
  const name = (item.name || "").toLowerCase();
  const sub = (item.subcategory || "").toLowerCase();

  if (cat === "others") return "Others";
  if (cat === "iphones" || cat === "phones" || cat === "mobile phones" || (brand === "apple" && name.includes("iphone"))) return "iPhone";
  if (cat === "macbooks" || cat === "laptops" || (brand === "apple" && (name.includes("macbook") || name.includes("mac mini") || name.includes("mac studio") || name.includes("imac")))) return "Mac";
  if (cat === "ipads" || cat === "tablets" || (brand === "apple" && name.includes("ipad"))) return "iPad";
  if (cat === "apple watches" || cat === "watches" || (brand === "apple" && (name.includes("watch") || name.includes("apple watch")))) return "Watch";
  if (cat === "airpods" || (cat === "audio" && (brand === "apple" || name.includes("airpod")))) return "AirPods";
  if (cat === "accessories" || sub.includes("accessory")) return "Accessories";
  return "Others";
}

/**
 * Canonical authentic Apple finish fallbacks ONLY used when a live Supabase product row
 * has an empty `colour_options: []` array. Never overrides any non-empty Admin-configured colours.
 */
const CANONICAL_EMPTY_COLOUR_FALLBACKS: Record<string, string[]> = {
  "iphone-18-pro": ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
  "iphone-18-pro-max": ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
  "iphone-duo": ["Space Black", "Pure White"],
  "macbook-neo": ["Silver", "Blush", "Citrus", "Indigo"],
  "macbook-air": ["Sky Blue", "Silver", "Starlight", "Midnight"],
  "macbook-pro": ["Space Black", "Silver"],
  "mac-mini": ["Silver"],
  "ipad-air": ["Blue", "Purple", "Starlight", "Space Gray"],
  "ipad-pro": ["Space Black", "Silver"],
  "apple-watch-series-12": ["Jet Black", "Silver", "Rose Gold", "Natural Titanium", "Slate"],
  "apple-watch-ultra-4": ["Natural Titanium", "Black Titanium"],
};

export const rowToProduct = (row: ProductRow): Product => {
  const isAirpodsPro3 = row.slug === "airpods-pro-3" || row.id === "airpods-pro-3";
  const isIphone18Pro = row.slug === "iphone-18-pro" || row.id === "product-1792163179762";

  const effectiveCondition =
    isAirpodsPro3 && (row.condition === "To Confirm" || !row.condition)
      ? "Brand New"
      : getEffectiveCondition({
          slug: row.slug,
          name: row.name,
          model: row.model,
          category: row.category,
          mainWebsiteSection: (row.main_website_section as MainWebsiteSection) || getProductSectionFallback(row),
          condition: row.condition,
          tags: row.tags ?? [],
        });
  const effectiveImages = isAirpodsPro3 && (!row.images || row.images.length === 0)
    ? [{ src: "/products/story/airpods-pro-3-apple.jpg", alt: "AirPods Pro 3" }]
    : (isIphone18Pro && (!row.images || row.images.length === 0)
        ? [{ src: "/products/homepage/iphone-18-pro-hero-2x.webp", alt: "iPhone 18 Pro" }]
        : row.images);

  const effectiveName = isIphone18Pro ? "iPhone 18 Pro" : row.name;

  const variants =
    row.product_variants && row.product_variants.length > 0
      ? row.product_variants.map(rowToVariant)
      : [];

    const colorImages: Record<string, string> = {};
    if (row.tags) {
      for (const t of row.tags) {
        if (t.startsWith("finish-img:")) {
          const eqIdx = t.indexOf("=");
          if (eqIdx > 11) {
            const cName = t.slice(11, eqIdx);
            const cUrl = decodeURIComponent(t.slice(eqIdx + 1));
            colorImages[cName] = cUrl;
          }
        }
      }
    }

    const rawColors = normalizeColorList(row.colour_options);
    const effectiveColors =
      rawColors.length > 0
        ? rawColors
        : CANONICAL_EMPTY_COLOUR_FALLBACKS[row.slug] ?? [];
    const normalizedDefaultColor =
      normalizeDisplayColorName(row.default_colour) || effectiveColors[0] || "";

    return normalizeProduct({
      id: row.id,
      slug: row.slug,
      name: effectiveName,
      brand: row.brand,
      category: row.category,
      subcategory: row.subcategory ?? "",
      mainWebsiteSection: (row.main_website_section as MainWebsiteSection) || getProductSectionFallback(row),
      model: row.model,
      generation: row.generation ?? "",
      description: row.description,
      shortDescription: row.short_description ?? row.description,
      price: row.price,
      previousPrice: row.previous_price ?? undefined,
      oldPrice: row.previous_price ?? undefined,
      priceOnRequest: row.price_on_request,
      condition: effectiveCondition,
      storage: row.storage_options ?? [],
      colors: effectiveColors,
      defaultColor: normalizedDefaultColor,
      colorImages: Object.keys(colorImages).length > 0 ? colorImages : undefined,
      batteryHealth: row.battery_health ?? "",
      warranty: row.warranty ?? "",
      warrantyInfo: row.warranty ?? "",
      stockQuantity: row.stock_quantity,
      stockStatus: row.stock_status,
      featured: row.featured,
      isFeatured: row.featured,
      newArrival: row.new_arrival,
      isNewArrival: row.new_arrival,
      popular: row.popular,
      isPopular: row.popular,
      available: row.available,
      images: effectiveImages ?? [],
      primaryImageIndex: row.primary_image ?? 0,
      thumbnail: effectiveImages?.[row.primary_image ?? 0]?.src ?? effectiveImages?.[0]?.src,
      specifications: row.specifications ?? [],
      specs: row.specifications ?? [],
      includedItems: row.included_items ?? [],
      box: row.included_items ?? [],
      deliveryInfo: row.delivery_information ?? "",
      deliveryNote: row.delivery_information ?? "",
      imageTone: "from-white via-zinc-100 to-yellow-100",
      badges: [row.new_arrival ? "New Arrival" : "", row.condition, row.stock_status === "Sold" ? "Sold" : ""].filter(Boolean),
      tags: row.tags ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      archived: row.archived,
      variants,
    }, false);
  };

  export const productToRow = (product: Product): Partial<ProductRow> => {
    const normalized = normalizeProduct(product, false);
    const baseTags = (normalized.tags || []).filter((t) => !t.startsWith("finish-img:"));
    const finishTags = Object.entries(normalized.colorImages || {}).map(
      ([cName, cUrl]) => `finish-img:${cName}=${encodeURIComponent(cUrl)}`
    );
    const combinedTags = [...baseTags, ...finishTags];

    return {
      id: normalized.id,
      slug: normalized.slug,
      name: normalized.name,
      brand: normalized.brand,
      category: normalized.category,
      subcategory: normalized.subcategory || null,
      main_website_section: normalized.mainWebsiteSection || getProductSectionFallback(normalized),
      model: normalized.model,
      generation: normalized.generation || null,
      description: normalized.description,
      short_description: normalized.shortDescription || normalized.description,
      price: normalized.price,
      previous_price: normalized.previousPrice ?? null,
      price_on_request: normalized.priceOnRequest ?? false,
      condition: normalized.condition,
      storage_options: normalized.storage,
      colour_options: normalized.colors,
      default_colour: normalized.defaultColor || normalized.colors[0] || null,
      battery_health: normalized.batteryHealth || null,
      warranty: normalized.warranty ?? normalized.warrantyInfo ?? null,
      stock_quantity: normalized.stockQuantity,
      stock_status: normalized.stockStatus,
      featured: normalized.featured ?? normalized.isFeatured ?? false,
      new_arrival: normalized.newArrival ?? normalized.isNewArrival ?? false,
      popular: normalized.popular ?? normalized.isPopular ?? false,
      available: normalized.available ?? true,
      images: normalized.images,
      primary_image: normalized.primaryImageIndex ?? 0,
      specifications: normalized.specifications ?? normalized.specs,
      included_items: normalized.includedItems ?? normalized.box,
      delivery_information: normalized.deliveryInfo ?? normalized.deliveryNote ?? null,
      archived: normalized.archived ?? false,
      tags: combinedTags,
      updated_at: new Date().toISOString(),
    };
  };

export const fetchProducts = async () => {
  const client = getSupabaseOrThrow();
  const { data, error } = await client.from("products").select(productSelectWithVariants).order("created_at", { ascending: false });
  if (!error && data) {
    return data.map((row) => rowToProduct(row as ProductRow));
  }
  const fallback = await client.from("products").select(productSelect).order("created_at", { ascending: false });
  if (fallback.error) throw fallback.error;
  return (fallback.data ?? []).map((row) => rowToProduct(row as ProductRow));
};

export const fetchProductBySlug = async (slug: string) => {
  const client = getSupabaseOrThrow();
  const { data, error } = await client.from("products").select(productSelectWithVariants).eq("slug", slug).maybeSingle();
  if (!error && data) return rowToProduct(data as ProductRow);
  const fallback = await client.from("products").select(productSelect).eq("slug", slug).maybeSingle();
  if (fallback.error) throw fallback.error;
  return fallback.data ? rowToProduct(fallback.data as ProductRow) : undefined;
};

export const upsertProductVariants = async (variants: ProductVariant[]) => {
  await assertAdminAal2();
  const rows = variants.map(variantToRow);
  if (!supabase && isLocalAdminActive()) {
    const mapped = rows.map((row) => rowToVariant(row as VariantRow));
    if (typeof localStorage !== "undefined") {
      const current = readStoredProducts() ?? seedCatalog;
      const byProductId = new Map<string, ProductVariant[]>();
      for (const variant of mapped) {
        const list = byProductId.get(variant.productId) ?? [];
        list.push(variant);
        byProductId.set(variant.productId, list);
      }
      const nextProducts = current.map((prod) => {
        const incoming = byProductId.get(prod.id);
        if (!incoming) return prod;
        const nextVariants = [...(prod.variants ?? [])];
        for (const v of incoming) {
          const idx = nextVariants.findIndex((existing) => existing.id === v.id);
          if (idx >= 0) nextVariants[idx] = v;
          else nextVariants.push(v);
        }
        return normalizeProduct({ ...prod, variants: nextVariants, updatedAt: new Date().toISOString() }, true);
      });
      localStorage.setItem(PRODUCT_CATALOG_STORAGE_KEY, JSON.stringify(nextProducts));
    }
    return mapped;
  }
  const client = getSupabaseOrThrow();
  const { data, error } = await client
    .from("product_variants")
    .upsert(rows, { onConflict: "id" })
    .select("*");
  if (error) throw error;
  return (data as VariantRow[]).map(rowToVariant);
};

export const deleteProductVariant = async (variantId: string) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { error } = await client
    .from("product_variants")
    .delete()
    .eq("id", variantId);
  if (error) throw error;
};

/**
 * Synchronizes variant `condition` during a Brand New <-> UK Used classification transfer.
 * Strictly updates ONLY `condition` and `updated_at` — NEVER modifies `stock_quantity`,
 * `price`, `previous_price`, `stock_status`, `available`, or hardware metadata.
 */
export const syncProductVariantConditionsForLaneTransfer = async (
  productId: string,
  updates: Array<{ id: string; condition: ProductCondition }>
): Promise<void> => {
  if (updates.length === 0) return;
  await assertAdminAal2();
  const now = new Date().toISOString();

  if (!supabase && isLocalAdminActive()) {
    if (typeof localStorage !== "undefined") {
      const current = readStoredProducts() ?? seedCatalog;
      const updateMap = new Map(updates.map((u) => [u.id, u.condition]));
      const next = current.map((prod) => {
        if (prod.id !== productId) return prod;
        return normalizeProduct(
          {
            ...prod,
            variants: (prod.variants ?? []).map((v) =>
              updateMap.has(v.id) ? { ...v, condition: updateMap.get(v.id)!, updatedAt: now } : v
            ),
            updatedAt: now,
          },
          true
        );
      });
      localStorage.setItem(PRODUCT_CATALOG_STORAGE_KEY, JSON.stringify(next));
    }
    return;
  }

  const client = getSupabaseOrThrow();
  // Group by target condition to minimize round-trips
  const idsByCondition = new Map<ProductCondition, string[]>();
  for (const entry of updates) {
    const bucket = idsByCondition.get(entry.condition) ?? [];
    bucket.push(entry.id);
    idsByCondition.set(entry.condition, bucket);
  }

  for (const [condition, ids] of idsByCondition.entries()) {
    const { error } = await client
      .from("product_variants")
      .update({ condition, updated_at: now })
      .eq("product_id", productId)
      .in("id", ids);
    if (error) {
      throw new Error(`Failed to synchronize variant condition lane (${error.message}).`);
    }
  }
};

export const updateVariantPriceAndStock = async (
  variantId: string,
  fields: {
    price?: number;
    previousPrice?: number | null;
    isSale?: boolean;
    stockStatus?: Product["stockStatus"];
    stockQuantity?: number;
    available?: boolean;
  }
) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const now = new Date().toISOString();
  const updateData: Partial<VariantRow> = {
    updated_at: now,
  };
  if (fields.price !== undefined) updateData.price = fields.price;
  if (fields.previousPrice !== undefined) updateData.previous_price = fields.previousPrice;
  if (fields.isSale !== undefined) updateData.is_sale = fields.isSale;
  if (fields.stockStatus !== undefined) updateData.stock_status = fields.stockStatus;
  if (fields.stockQuantity !== undefined) updateData.stock_quantity = fields.stockQuantity;
  if (fields.available !== undefined) updateData.available = fields.available;

  const { data, error } = await client
    .from("product_variants")
    .update(updateData)
    .eq("id", variantId)
    .select("*")
    .single();
  if (error) throw error;

  const variantRow = data as VariantRow;

  return rowToVariant(variantRow);
};

export const upsertProduct = async (product: Product) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const row = productToRow(product);

  const { error } = await client
    .from("products")
    .upsert(row, { onConflict: "id" })
    .select(productSelectWithVariants)
    .single();
  if (error) throw error;

  const { data: refreshed, error: refreshError } = await client
    .from("products")
    .select(productSelectWithVariants)
    .eq("id", product.id)
    .single();
  if (refreshError || !refreshed) throw refreshError ?? new Error("Saved product could not be verified.");
  return rowToProduct(refreshed as ProductRow);
};

export const updateProductBasePrice = async (
  productId: string,
  price: number,
  previousPrice?: number | null
) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const now = new Date().toISOString();

  const { data: prodData, error: prodError } = await client
    .from("products")
    .update({
      price,
      previous_price: previousPrice ?? null,
      price_on_request: price <= 0,
      updated_at: now,
    })
    .eq("id", productId)
    .select(productSelectWithVariants)
    .single();
  if (prodError) throw prodError;

  return rowToProduct(prodData as ProductRow);
};

export const updateProductFields = async (productId: string, fields: Partial<ProductRow>) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data, error } = await client
    .from("products")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", productId)
    .select(productSelectWithVariants)
    .single();
  if (error) throw error;
  return rowToProduct(data as ProductRow);
};

export const archiveProductById = (productId: string) => updateProductFields(productId, { archived: true, available: false });
export const deleteProductById = async (productId: string) => {
  await assertAdminAal2("owner");
  const client = getSupabaseOrThrow();
  const { error } = await client.from("products").delete().eq("id", productId);
  if (error) throw error;
};
export const markProductSoldById = (productId: string) => updateProductFields(productId, { stock_status: "Sold", stock_quantity: 0, available: false });
export const markProductOutOfStockById = (productId: string) => updateProductFields(productId, { stock_status: "Out of Stock", stock_quantity: 0, available: false });

export const uploadProductImage = async (file: File, productId: string, onProgress?: (progress: number) => void): Promise<ProductImage> => {
  await assertAdminAal2();
  const { mime, extension } = await validateImageUploadFile(file, {
    label: `Product image "${file.name}"`,
  });

  onProgress?.(10);
  const alt = file.name.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120) || "Product image";
  if (isLocalAdminActive()) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read uploaded image."));
      reader.readAsDataURL(file);
    });
    onProgress?.(100);
    return { id: `local-product-image:${Date.now()}`, src: dataUrl, alt, conditionLane: "brand-new" };
  }
  const client = getSupabaseOrThrow();
  const safeBaseName = file.name.toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "product-image";
  const safeName = `${safeBaseName}.${extension}`;
  const safeProductId = productId.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "product";
  const path = `${safeProductId}/${Date.now()}-${safeName}`;
  const { error } = await client.storage.from(productImagesBucket).upload(path, file, {
    cacheControl: "31536000",
    upsert: false,
    contentType: mime,
  });
  if (error) throw formatStorageUploadError(error, "product image");
  onProgress?.(90);
  const { data } = client.storage.from(productImagesBucket).getPublicUrl(path);
  onProgress?.(100);
  return { id: path, src: data.publicUrl, alt, conditionLane: "brand-new" };
};

const CMS_MEDIA_CACHE_KEY = "buyandsell_cms_media_v1";

function appendMediaItemToLocalCache(record: {
  id: string;
  title: string;
  filename: string;
  url: string;
  storagePath: string;
  fileSize: number;
  mimeType: string;
  category: string;
  alt: string;
  fit: string;
  position: string;
  createdAt: string;
  updatedAt: string;
}) {
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(CMS_MEDIA_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Array<{ id?: string; url?: string }>) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const filtered = list.filter((entry) => entry?.id !== record.id && entry?.url !== record.url);
    localStorage.setItem(CMS_MEDIA_CACHE_KEY, JSON.stringify([record, ...filtered]));
  } catch {
    // Non-blocking in non-browser/private storage environments
  }
}

/**
 * Dedicated UK Used photograph uploader.
 * Strictly stores photographs inside `uk-used/<product-slug>/...` in the product-images bucket
 * and registers each upload in `media_library` so it immediately appears in the UK Used Media Library
 * while Brand New image files and assignments are NEVER touched or overwritten.
 */
export const uploadUkUsedProductImage = async (
  file: File,
  productSlugOrId: string,
  onProgress?: (progress: number) => void
): Promise<ProductImage> => {
  await assertAdminAal2();
  const { mime, extension } = await validateImageUploadFile(file, {
    label: `UK Used photo "${file.name}"`,
  });

  onProgress?.(10);
  const alt = file.name.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120) || "UK Used product photo";
  const safeSlug = productSlugOrId.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "unit";
  const nowIso = new Date().toISOString();
  const mediaId = `media-uk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (isLocalAdminActive()) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read uploaded UK Used photograph."));
      reader.readAsDataURL(file);
    });
    const localPath = `uk-used/${safeSlug}/${Date.now()}-${file.name}`;
    appendMediaItemToLocalCache({
      id: mediaId,
      title: `${safeSlug.replace(/-/g, " ")} — ${alt}`.slice(0, 120),
      filename: file.name,
      url: dataUrl,
      storagePath: localPath,
      fileSize: file.size,
      mimeType: mime,
      category: "product",
      alt,
      fit: "contain",
      position: "center",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    broadcastPublishedUpdate("media", mediaId);
    onProgress?.(100);
    return { id: localPath, src: dataUrl, alt, conditionLane: "uk-used" };
  }

  const client = getSupabaseOrThrow();
  const safeBaseName = file.name.toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "uk-used-photo";
  const path = `uk-used/${safeSlug}/${Date.now()}-${safeBaseName}.${extension}`;
  const { error } = await client.storage.from(productImagesBucket).upload(path, file, {
    cacheControl: "31536000",
    upsert: false,
    contentType: mime,
  });
  if (error) throw formatStorageUploadError(error, "UK Used photograph");
  onProgress?.(80);
  const { data } = client.storage.from(productImagesBucket).getPublicUrl(path);

  // Register directly in media_library under uk-used/... so the photo immediately appears in UK Used Media Library
  try {
    const { error: mediaErr } = await client.from("media_library").upsert({
      id: mediaId,
      title: alt,
      filename: file.name,
      url: data.publicUrl,
      storage_path: path,
      file_size: file.size,
      mime_type: mime,
      category: "product",
      alt,
      fit: "contain",
      position: "center",
      updated_at: nowIso,
    });
    if (mediaErr) {
      console.warn("UK Used image uploaded to Storage, but media_library registration returned an error:", mediaErr.message);
    } else {
      appendMediaItemToLocalCache({
        id: mediaId,
        title: alt,
        filename: file.name,
        url: data.publicUrl,
        storagePath: path,
        fileSize: file.size,
        mimeType: mime,
        category: "product",
        alt,
        fit: "contain",
        position: "center",
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      broadcastPublishedUpdate("media", mediaId);
    }
  } catch (regErr) {
    console.warn("UK Used image uploaded to Storage, but media_library registration threw:", regErr);
  }

  onProgress?.(100);
  return { id: path, src: data.publicUrl, alt, conditionLane: "uk-used" };
};

export const removeProductImage = async (publicUrlOrPath: string) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const marker = `/${productImagesBucket}/`;
  const path = publicUrlOrPath.includes(marker) ? publicUrlOrPath.split(marker)[1] : publicUrlOrPath;
  if (!path || /^https?:\/\//.test(path) && !publicUrlOrPath.includes(marker)) return;
  const { error } = await client.storage.from(productImagesBucket).remove([path]);
  if (error) throw error;
};
