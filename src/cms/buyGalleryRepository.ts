// ==============================================================================
// Buy Page Gallery Repository for Buy & Sell GH
// Manages draft and published Buy Page image galleries for every product in the catalog.
// Supports view, upload, replace, delete, reorder, primary designation, and finish mapping.
// ==============================================================================

import { useState, useEffect } from "react";
import { isLocalAdminActive, isPreviewMode } from "../admin/adminAuthorization";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

import { broadcastPublishedUpdate, subscribeToPublishedUpdates } from "../utils/imageVersioning";
import type { Product, ProductImage } from "../types/product";
import type { ImagePresentationConfig } from "./types";
import { resolveColorGallery, type ColorGalleryImage } from "../utils/productColorGallery";
import { buildColorVariantId, normalizeColorKey } from "../utils/variantSelection";
import { localCatalogueImageBySlug } from "../utils/catalogueProductImages";

export interface BuyGalleryItem {
  id: string;
  src: string;
  alt: string;
  title?: string;
  colorFinish?: string;
  colorVariantId?: string;
  variantIds?: string[];
  isMain?: boolean;
  position: number;
  uploadedAt?: string;
  imagePresentation?: ImagePresentationConfig;
  previousSrc?: string;
  previousImagePresentation?: ImagePresentationConfig;
}

export interface ProductBuyGallery {
  slug: string;
  productId?: string;
  productName: string;
  updatedAt: string;
  publishedAt?: string;
  isPublished: boolean;
  hasDraft?: boolean;
  items: BuyGalleryItem[];
  finishItems?: Record<string, BuyGalleryItem[]>;
  colorVariantGalleries?: Record<string, BuyGalleryItem[]>;
}

const STORAGE_KEY_PUBLISHED = "buy_galleries_published_v1";
const STORAGE_KEY_DRAFTS = "buy_galleries_drafts_v1";

// In-memory fast cache
let publishedCache: Record<string, ProductBuyGallery> | null = null;
let draftCache: Record<string, ProductBuyGallery> | null = null;
let publishedLoaded = false;
let publishedLoadPromise: Promise<Record<string, ProductBuyGallery>> | null = null;

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Non-blocking quota safe
  }
}

function isOfflineLocalGalleryMode(): boolean {
  if (typeof window === "undefined") return false;
  if (!isSupabaseConfigured()) return true;
  // Only bypass live Supabase writes when running an explicit offline local-admin session
  return isLocalAdminActive();
}

function isPreviewEnvironment(): boolean {
  return isOfflineLocalGalleryMode() || isPreviewMode();
}

/**
 * Generate default seed gallery for any product based on verified catalogue assets
 */
export function buildDefaultBuyGallery(product: Product, finish?: string): ProductBuyGallery {
  const slug = product.slug;
  const name = product.name;
  const defaultFinish = finish || product.defaultColor || product.colors?.[0] || "";

  // Build per-colour-variant galleries ONLY from genuine colour-matched assets (never mixing sibling colours)
  const colorVariantGalleries: Record<string, BuyGalleryItem[]> = {};
  const finishItems: Record<string, BuyGalleryItem[]> = {};
  if (product.colors && product.colors.length > 0) {
    for (const c of product.colors) {
      const resolved = resolveColorGallery({ product, slug, selectedColor: c });
      if (resolved.hasDedicatedColorImages && resolved.images.length > 0) {
        const cvId = buildColorVariantId(slug, c);
        const mapped: BuyGalleryItem[] = resolved.images.map((img, idx) => ({
          id: `${slug}-cv-${normalizeColorKey(c)}-${idx}`,
          src: img.src,
          alt: img.alt || `${name} in ${c}`,
          title: idx === 0 ? `${c} Main View` : `${c} Angle ${idx + 1}`,
          colorFinish: c,
          colorVariantId: cvId,
          isMain: idx === 0,
          position: idx,
          uploadedAt: new Date().toISOString(),
        }));
        colorVariantGalleries[cvId] = mapped;
        finishItems[c] = mapped;
      }
    }
  }

  // 1. If product has custom uploaded images in its record, preserve them as universal gallery items
  if (product.images && product.images.length > 0) {
    const mainIdx = Math.max(0, product.primaryImageIndex ?? 0);
    const items: BuyGalleryItem[] = product.images.map((img, idx) => ({
      id: `${slug}-img-${idx}`,
      src: img.src,
      alt: img.alt || `${name} view ${idx + 1}`,
      title: idx === mainIdx ? "Primary View" : `Gallery Angle ${idx + 1}`,
      isMain: idx === mainIdx,
      position: idx,
      uploadedAt: new Date().toISOString(),
    }));

    return {
      slug,
      productId: product.id,
      productName: name,
      updatedAt: new Date().toISOString(),
      isPublished: true,
      hasDraft: false,
      items,
      finishItems: Object.keys(finishItems).length > 0 ? finishItems : undefined,
      colorVariantGalleries: Object.keys(colorVariantGalleries).length > 0 ? colorVariantGalleries : undefined,
    };
  }

  // 2. Resolve default colour gallery strictly without cross-colour pollution
  const defaultResolved = resolveColorGallery({ product, slug, selectedColor: defaultFinish });
  const items: BuyGalleryItem[] = defaultResolved.images.map((img, idx) => ({
    id: `${slug}-seed-${idx}`,
    src: img.src,
    alt: img.alt || `${name} view ${idx + 1}`,
    title: idx === 0 ? "Hero Presentation" : `Angle ${idx + 1}`,
    isMain: idx === 0,
    position: idx,
    colorFinish: defaultResolved.hasDedicatedColorImages ? defaultFinish : undefined,
    colorVariantId: defaultResolved.hasDedicatedColorImages ? buildColorVariantId(slug, defaultFinish) : undefined,
    uploadedAt: new Date().toISOString(),
  }));

  return {
    slug,
    productId: product.id,
    productName: name,
    updatedAt: new Date().toISOString(),
    isPublished: true,
    hasDraft: false,
    items: items.length > 0 ? items : [
      {
        id: `${slug}-fallback`,
        src: localCatalogueImageBySlug[slug] || "/brand/buy-sell-gh-logo-scene.webp",
        alt: `${name} official product presentation`,
        title: "Standard Presentation",
        isMain: true,
        position: 0,
        uploadedAt: new Date().toISOString(),
      },
    ],
    finishItems: Object.keys(finishItems).length > 0 ? finishItems : undefined,
    colorVariantGalleries: Object.keys(colorVariantGalleries).length > 0 ? colorVariantGalleries : undefined,
  };
}

/**
 * Synchronous read of ALL published galleries from cache or localStorage
 */
export function getAllPublishedBuyGalleriesSync(): Record<string, ProductBuyGallery> {
  if (!publishedCache) {
    publishedCache = isSupabaseConfigured() && !isPreviewEnvironment()
      ? {}
      : readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_PUBLISHED, {});
  }
  return publishedCache || {};
}

/**
 * Hydrates an existing published/draft ProductBuyGallery with verified studio
 * colour galleries for any product colour that has not yet been customized by Admin.
 * Guarantees every public colour image is immediately visible, previewable,
 * reorderable, replaceable, and manageable inside AdminBuyPageGallery.
 */
export function hydrateProductBuyGallery(
  product: Product,
  existing?: ProductBuyGallery | null
): ProductBuyGallery {
  const base = existing ? { ...existing } : buildDefaultBuyGallery(product);
  const slug = product.slug;
  const name = product.name;
  const colors = (product.colors || []).map((c) => c.trim()).filter(Boolean);

  if (colors.length === 0) return base;

  const nextCvMap: Record<string, BuyGalleryItem[]> = {
    ...(base.colorVariantGalleries || {}),
  };
  const nextFinishMap: Record<string, BuyGalleryItem[]> = {
    ...(base.finishItems || {}),
  };

  for (const colorName of colors) {
    const cvId = buildColorVariantId(slug, colorName);
    const cKey = normalizeColorKey(colorName);

    const hasCv =
      Boolean(nextCvMap[cvId]?.length) ||
      Object.entries(nextCvMap).some(([k, list]) => {
        const suf = k.includes("::") ? k.split("::").pop() : k;
        return Boolean(suf && normalizeColorKey(suf) === cKey && list?.length);
      });
    const hasFinish = Object.entries(nextFinishMap).some(
      ([fKey, list]) => normalizeColorKey(fKey) === cKey && Boolean(list?.length)
    );
    const hasTagged = (base.items || []).some((it) => {
      if (it.colorVariantId) {
        const suf = it.colorVariantId.includes("::")
          ? it.colorVariantId.split("::").pop()
          : it.colorVariantId;
        if (suf && normalizeColorKey(suf) === cKey) return true;
      }
      return Boolean(it.colorFinish && normalizeColorKey(it.colorFinish) === cKey);
    });

    if (hasCv || hasFinish || hasTagged) continue;

    // Resolve authentic studio / product colour photography for this finish
    const resolved = resolveColorGallery({ product, slug, selectedColor: colorName });
    if (resolved.hasDedicatedColorImages && resolved.images.length > 0) {
      const hydrated: BuyGalleryItem[] = resolved.images.map((img, idx) => ({
        id: `${slug}-cv-${cKey}-${idx}`,
        src: img.src,
        alt: img.alt || `${name} in ${colorName}`,
        title: img.title || (idx === 0 ? `${colorName} Main View` : `${colorName} Angle ${idx + 1}`),
        colorFinish: colorName,
        colorVariantId: cvId,
        isMain: idx === 0,
        position: idx,
        uploadedAt: base.updatedAt || new Date().toISOString(),
      }));
      nextCvMap[cvId] = hydrated;
      nextFinishMap[colorName] = hydrated;
    }
  }

  return {
    ...base,
    slug,
    productId: base.productId || product.id,
    productName: base.productName || name,
    colorVariantGalleries: Object.keys(nextCvMap).length > 0 ? nextCvMap : undefined,
    finishItems: Object.keys(nextFinishMap).length > 0 ? nextFinishMap : undefined,
  };
}

/**
 * Synchronous read of published gallery from cache or localStorage
 */
export function getPublishedBuyGallerySync(slug: string, fallbackCandidates?: string[]): ProductBuyGallery | null {
  if (!slug) return null;
  if (!publishedCache) {
    publishedCache = isSupabaseConfigured() && !isPreviewEnvironment()
      ? {}
      : readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_PUBLISHED, {});
  }
  if (publishedCache[slug]) return publishedCache[slug];

  const isUkUsedSlug = (s: string) => /uk-?used/i.test(s);
  const slugIsUkUsed = isUkUsedSlug(slug);

  // Check normalized slug (e.g. without "-inch-") while strictly respecting Brand New vs UK Used isolation
  const normSlug = slug.replace(/-inch-/g, "-").toLowerCase();
  for (const [key, val] of Object.entries(publishedCache)) {
    if (isUkUsedSlug(key) !== slugIsUkUsed) continue;
    if (key.replace(/-inch-/g, "-").toLowerCase() === normSlug) {
      return val;
    }
  }

  // Check fallback candidates (strictly isolated so UK Used slugs never read Brand New galleries and vice versa)
  if (fallbackCandidates && fallbackCandidates.length > 0) {
    for (const cand of fallbackCandidates) {
      if (isUkUsedSlug(cand) !== slugIsUkUsed) continue;
      if (publishedCache[cand]) return publishedCache[cand];
      const normCand = cand.replace(/-inch-/g, "-").toLowerCase();
      for (const [key, val] of Object.entries(publishedCache)) {
        if (isUkUsedSlug(key) !== slugIsUkUsed) continue;
        if (key.replace(/-inch-/g, "-").toLowerCase() === normCand) {
          return val;
        }
      }
    }
  }

  return null;
}

/**
 * Synchronous read of draft gallery from cache or localStorage
 */
export function getDraftBuyGallerySync(slug: string): ProductBuyGallery | null {
  if (!slug) return null;
  if (!draftCache) {
    draftCache = readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {});
  }
  return draftCache[slug] || null;
}

/**
 * Fetch all published galleries from Supabase storefront_content
 */
export async function fetchAllPublishedBuyGalleries(force = false): Promise<Record<string, ProductBuyGallery>> {
  const local = readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_PUBLISHED, {});
  if (!supabase || !isSupabaseConfigured()) {
    publishedCache = local;
    publishedLoaded = true;
    return local;
  }
  if (publishedLoaded && !force) return publishedCache ?? {};
  if (publishedLoadPromise) return publishedLoadPromise;

  publishedLoadPromise = (async () => {
    const { data, error } = await supabase
      .from("storefront_content")
      .select("config")
      .eq("key", "buy_galleries")
      .maybeSingle();
    if (error) throw new Error(`Could not load published Buy galleries: ${error.message}`);
    const remote = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? data.config as Record<string, ProductBuyGallery>
      : {};
    const resolved = isPreviewEnvironment() ? { ...remote, ...local } : remote;
    publishedCache = resolved;
    publishedLoaded = true;
    writeStorage(STORAGE_KEY_PUBLISHED, resolved);
    return resolved;
  })();
  try {
    return await publishedLoadPromise;
  } catch (error) {
    if (!isPreviewEnvironment()) publishedCache = {};
    throw error;
  } finally {
    publishedLoadPromise = null;
  }
}

/**
 * Fetch single product published gallery
 */
export async function fetchPublishedBuyGallery(slug: string): Promise<ProductBuyGallery | null> {
  if (!slug) return null;
  const all = await fetchAllPublishedBuyGalleries();
  return all[slug] || null;
}

/**
 * Save draft gallery
 */
export async function saveDraftBuyGallery(
  slug: string,
  gallery: ProductBuyGallery
): Promise<ProductBuyGallery> {
  if (!slug) throw new Error("Product slug is required");

  const updatedDraft: ProductBuyGallery = {
    ...gallery,
    slug,
    updatedAt: new Date().toISOString(),
    hasDraft: true,
  };

  const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
  drafts[slug] = updatedDraft;

  if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) throw new Error(`Could not load gallery drafts: ${readError.message}`);
    const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? data.config as Record<string, ProductBuyGallery>
      : {};
    const { error: saveError } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries_drafts",
      config: { ...remoteDrafts, [slug]: updatedDraft },
      updated_at: new Date().toISOString(),
    });
    if (saveError) throw new Error(`Could not save gallery draft: ${saveError.message}`);
  }

  draftCache = drafts;
  writeStorage(STORAGE_KEY_DRAFTS, drafts);

  broadcastPublishedUpdate("product", slug);
  return updatedDraft;
}

/**
 * Publish gallery live
 * Saves to published collection, updates product record's primary image & thumbnail,
 * and clears draft.
 */
export async function publishBuyGallery(
  slug: string,
  gallery: ProductBuyGallery,
  catalogProduct?: Product,
  onProductUpdated?: (updated: Product) => void
): Promise<ProductBuyGallery> {
  if (!slug) throw new Error("Product slug is required");

  const normalizeGalleryList = (list: BuyGalleryItem[]): BuyGalleryItem[] => {
    const sorted = list.map((it) => ({ ...it })).sort((a, b) => a.position - b.position);
    const mainIdx = sorted.findIndex((it) => it.isMain);
    if (mainIdx > 0) {
      const [mainItem] = sorted.splice(mainIdx, 1);
      sorted.unshift(mainItem);
    }
    return sorted.map((it, idx) => ({
      ...it,
      position: idx,
      isMain: idx === 0,
    }));
  };

  const sortedItems = normalizeGalleryList(gallery.items);

  // Normalize and PRESERVE all colour-variant galleries on publish!
  const normalizedColorGalleries: Record<string, BuyGalleryItem[]> = {};
  if (gallery.colorVariantGalleries) {
    for (const [cvId, list] of Object.entries(gallery.colorVariantGalleries)) {
      if (Array.isArray(list) && list.length > 0) {
        normalizedColorGalleries[cvId] = normalizeGalleryList(list).map((it) => ({
          ...it,
          colorVariantId: it.colorVariantId || cvId,
        }));
      }
    }
  }

  const normalizedFinishItems: Record<string, BuyGalleryItem[]> = {};
  if (gallery.finishItems) {
    for (const [fName, list] of Object.entries(gallery.finishItems)) {
      if (Array.isArray(list) && list.length > 0) {
        const cvId = buildColorVariantId(slug, fName);
        const normList = normalizeGalleryList(list).map((it) => ({
          ...it,
          colorFinish: it.colorFinish || fName,
          colorVariantId: it.colorVariantId || cvId,
        }));
        normalizedFinishItems[fName] = normList;
        if (!normalizedColorGalleries[cvId]) {
          normalizedColorGalleries[cvId] = normList;
        }
      }
    }
  }

  const remoteWrite = Boolean(supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode());
  const currentPublished = remoteWrite
    ? await fetchAllPublishedBuyGalleries(true)
    : readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_PUBLISHED, {});
  const published: ProductBuyGallery = {
    ...gallery,
    slug,
    productId: gallery.productId || catalogProduct?.id,
    items: sortedItems,
    finishItems: Object.keys(normalizedFinishItems).length > 0 ? normalizedFinishItems : undefined,
    colorVariantGalleries: Object.keys(normalizedColorGalleries).length > 0 ? normalizedColorGalleries : undefined,
    updatedAt: new Date().toISOString(),
    publishedAt: new Date().toISOString(),
    isPublished: true,
    hasDraft: false,
  };
  const publishedMap = { ...currentPublished, [slug]: published };
  if (remoteWrite && supabase) {
    const { error: sbError } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries",
      config: publishedMap,
      updated_at: new Date().toISOString(),
    });
    if (sbError) throw new Error(`Failed to save published gallery to database: ${sbError.message}`);
  }

  publishedCache = publishedMap;
  publishedLoaded = true;
  writeStorage(STORAGE_KEY_PUBLISHED, publishedMap);
  const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
  delete drafts[slug];
  draftCache = drafts;
  writeStorage(STORAGE_KEY_DRAFTS, drafts);

  if (remoteWrite && supabase) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) {
      console.warn("Published gallery is live, but draft cleanup could not load drafts:", readError);
    }
    const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? { ...data.config as Record<string, ProductBuyGallery> }
      : {};
    delete remoteDrafts[slug];
    const { error: draftError } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries_drafts",
      config: remoteDrafts,
      updated_at: new Date().toISOString(),
    });
    if (draftError) console.warn("Published gallery is live, but draft cleanup failed:", draftError);
  }

  // 4. Synchronize with Product record (images, thumbnail, primary_image)
  if (catalogProduct) {
    const updatedImages: ProductImage[] = sortedItems.map((it) => ({
      src: it.src,
      alt: it.alt || catalogProduct.name,
    }));

    const primarySrc = sortedItems[0]?.src || catalogProduct.thumbnail || "";

    const updatedProduct: Product = {
      ...catalogProduct,
      images: updatedImages,
      thumbnail: primarySrc,
      primaryImageIndex: 0,
    };

    if (onProductUpdated) {
      onProductUpdated(updatedProduct);
    }

    // Try direct DB update on products table if available
    if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
      try {
        await supabase
          .from("products")
          .update({
            images: updatedImages,
            primary_image: 0,
            updated_at: new Date().toISOString(),
          })
          .eq("slug", slug);
      } catch {
        // Non-blocking fallback
      }
    }
  }

  // 5. Broadcast update to all open tabs and windows
  broadcastPublishedUpdate("product", slug);
  broadcastPublishedUpdate("storefront");

  return published;
}

/**
 * Discard draft and revert to published
 */
export async function discardDraftBuyGallery(slug: string): Promise<void> {
  if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) throw new Error(`Could not load gallery drafts: ${readError.message}`);
    const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? { ...data.config as Record<string, ProductBuyGallery> }
      : {};
    delete remoteDrafts[slug];
    const { error } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries_drafts",
      config: remoteDrafts,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(`Could not discard gallery draft: ${error.message}`);
  }

  const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
  delete drafts[slug];
  draftCache = drafts;
  writeStorage(STORAGE_KEY_DRAFTS, drafts);

  broadcastPublishedUpdate("product", slug);
}

/**
 * React Hook for consuming the active Buy Gallery in Buy experiences
 */
export function useBuyGallery(
  product?: Product,
  selectedFinish?: string,
  fallbackSlug?: string,
  screenSize?: string,
  fallbackImages?: { src: string; alt: string }[],
  watchBand?: { style?: string; color?: string },
  options: { requireManagedImages?: boolean } = {}
): {
  gallery: ProductBuyGallery;
  images: ColorGalleryImage[];
  mainImage?: ColorGalleryImage;
  bandImage?: ColorGalleryImage;
  colorName: string;
  isCustomPublished: boolean;
  hasDedicatedColorImages: boolean;
  colorVariantId: string;
  source: ReturnType<typeof resolveColorGallery>["source"];
} {
  const slug = product?.slug || fallbackSlug || "";
  const [, setVersion] = useState(0);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void fetchAllPublishedBuyGalleries(true)
        .catch(() => null)
        .then(() => {
          if (mounted) setVersion((v) => v + 1);
        });
    };
    refresh();
    const unsubscribe = subscribeToPublishedUpdates((msg) => {
      if ((msg.type === "product" && (!msg.id || msg.id === slug)) || msg.type === "storefront") {
        refresh();
      }
    });
    let lastVisibleRefresh = Date.now();
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastVisibleRefresh < 3000) return;
      lastVisibleRefresh = Date.now();
      refresh();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    return () => {
      mounted = false;
      unsubscribe();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
    };
  }, [slug]);

  // Read published or build default
  const published = getPublishedBuyGallerySync(slug, fallbackSlug ? [fallbackSlug] : undefined);
  const defaultGallery = product ? buildDefaultBuyGallery(product, selectedFinish) : null;
  const activeGallery = published || defaultGallery;

  // Use the unified Apple-style colour-variant gallery resolver (strictly colour-isolated!)
  const resolvedColorGallery = resolveColorGallery({
    product,
    slug,
    selectedColor: selectedFinish,
    screenSize,
    publishedGallery: published,
    fallbackImages,
    watchBandStyle: watchBand?.style,
    watchBandColor: watchBand?.color,
    requireManagedImages: options.requireManagedImages,
  });

  const images: ColorGalleryImage[] = resolvedColorGallery.images.map((it) => ({
    ...it,
    src: it.src,
    alt: it.alt || product?.name || "Product image",
  }));

  const mainImage = images.find((img) => !img.isBandView) || images[0];

  return {
    gallery: activeGallery || {
      slug,
      productId: product?.id,
      productName: product?.name || "",
      updatedAt: new Date().toISOString(),
      isPublished: false,
      items: [],
    },
    images,
    mainImage,
    bandImage: resolvedColorGallery.bandImage,
    colorName: resolvedColorGallery.colorName,
    isCustomPublished: Boolean(published),
    hasDedicatedColorImages: resolvedColorGallery.hasDedicatedColorImages,
    colorVariantId: resolvedColorGallery.colorVariantId,
    source: resolvedColorGallery.source,
  };
}
