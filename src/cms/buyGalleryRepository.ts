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
import { getProductImagesForConditionLane, getUnambiguousProductConditionLane, getVariantConditionLane, type VariantConditionLane } from "../catalog/variantConditionLane";
import { isUsedProductCondition } from "../utils/productImages";

export interface BuyGalleryItem {
  id: string;
  src: string;
  alt: string;
  title?: string;
  colorFinish?: string;
  colorVariantId?: string;
  variantIds?: string[];
  conditionLane?: VariantConditionLane;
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
  conditionLane?: VariantConditionLane;
  productName: string;
  updatedAt: string;
  publishedAt?: string;
  isPublished: boolean;
  hasDraft?: boolean;
  items: BuyGalleryItem[];
  finishItems?: Record<string, BuyGalleryItem[]>;
  colorVariantGalleries?: Record<string, BuyGalleryItem[]>;
}

/** Stage removal of UK Used assignments only. Storage objects are never touched. */
export function clearUkUsedGalleryAssignmentsForDraft(gallery: ProductBuyGallery): ProductBuyGallery {
  if (gallery.conditionLane !== "uk-used") {
    throw new Error("Only a UK Used gallery can be cleared by this operation.");
  }
  return {
    ...gallery,
    conditionLane: "uk-used",
    items: [],
    finishItems: undefined,
    colorVariantGalleries: undefined,
    hasDraft: true,
    updatedAt: new Date().toISOString(),
  };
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
export function buildDefaultBuyGallery(
  product: Product,
  finish?: string,
  conditionLane?: VariantConditionLane
): ProductBuyGallery {
  const slug = product.slug;
  const name = product.name;
  const lane = conditionLane ?? product.conditionLane;
  const defaultFinish = finish || product.defaultColor || product.colors?.[0] || "";

  // UK Used starts empty unless explicit UK Used assignments already exist.
  // Legacy product images, static Brand New imagery and logo fallbacks are never used.
  if (lane === "uk-used") {
    const explicitImages = getProductImagesForConditionLane(product, lane);
    const items: BuyGalleryItem[] = explicitImages.map((image, position) => ({
      id: image.id || `${slug}-uk-used-image-${position}`,
      src: image.src,
      alt: image.alt || `${name} UK Used photo ${position + 1}`,
      title: image.colorFinish ? `${image.colorFinish} — Photo ${position + 1}` : `UK Used Photo ${position + 1}`,
      colorFinish: image.colorFinish,
      variantIds: image.variantIds,
      conditionLane: lane,
      isMain: position === 0,
      position,
      imagePresentation: image.imagePresentation,
    }));
    const finishItems: Record<string, BuyGalleryItem[]> = {};
    for (const item of items) {
      if (item.colorFinish) finishItems[item.colorFinish] = [...(finishItems[item.colorFinish] || []), item];
    }
    const colorVariantGalleries = Object.fromEntries(Object.entries(finishItems).map(([color, list]) => [
      buildColorVariantId(slug, color), list,
    ]));
    return {
      slug,
      productId: product.id,
      conditionLane: lane,
      productName: name,
      updatedAt: new Date().toISOString(),
      isPublished: false,
      hasDraft: false,
      items,
      finishItems: Object.keys(finishItems).length ? finishItems : undefined,
      colorVariantGalleries: Object.keys(colorVariantGalleries).length ? colorVariantGalleries : undefined,
    };
  }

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
          conditionLane: lane,
          variantIds: lane ? (product.variants || []).filter((variant) => getVariantConditionLane(variant.condition) === lane).map((variant) => variant.id) : undefined,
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
      conditionLane: lane ?? img.conditionLane,
      variantIds: lane ? (img.variantIds?.length ? img.variantIds : (product.variants || []).filter((variant) => getVariantConditionLane(variant.condition) === lane).map((variant) => variant.id)) : img.variantIds,
      colorFinish: img.colorFinish,
      isMain: idx === mainIdx,
      position: idx,
      uploadedAt: new Date().toISOString(),
    }));

    return {
      slug,
      productId: product.id,
      conditionLane: lane,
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
    conditionLane: lane,
    variantIds: lane ? (product.variants || []).filter((variant) => getVariantConditionLane(variant.condition) === lane).map((variant) => variant.id) : undefined,
    uploadedAt: new Date().toISOString(),
  }));

  return {
    slug,
    productId: product.id,
    conditionLane: lane,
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

export function getAllDraftBuyGalleriesSync(): Record<string, ProductBuyGallery> {
  if (!draftCache) {
    draftCache = readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {});
  }
  return draftCache || {};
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
        conditionLane: base.conditionLane ?? product.conditionLane,
        variantIds: (product.variants || []).filter((variant) => getVariantConditionLane(variant.condition) === (base.conditionLane ?? product.conditionLane)).map((variant) => variant.id),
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

/** Stable per-condition key stored inside the existing storefront_content JSON config. */
export function getConditionBuyGalleryKey(slug: string, lane: VariantConditionLane): string {
  return `${slug}::condition::${lane}`;
}

function isLegacyBrandNewGallery(gallery: ProductBuyGallery | undefined): boolean {
  return Boolean(gallery && (!gallery.conditionLane || gallery.conditionLane === "brand-new"));
}

/**
 * Synchronous read of published gallery from cache or localStorage
 */
export function getPublishedBuyGallerySync(
  slug: string,
  fallbackCandidates?: string[],
  conditionLane?: VariantConditionLane
): ProductBuyGallery | null {
  if (!slug) return null;
  if (!publishedCache) {
    publishedCache = isSupabaseConfigured() && !isPreviewEnvironment()
      ? {}
      : readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_PUBLISHED, {});
  }
  if (conditionLane) {
    const exact = publishedCache[getConditionBuyGalleryKey(slug, conditionLane)];
    if (exact?.conditionLane === conditionLane) return exact;
    if (conditionLane === "brand-new" && isLegacyBrandNewGallery(publishedCache[slug])) return publishedCache[slug];
    for (const candidate of fallbackCandidates || []) {
      const candidateExact: ProductBuyGallery | undefined = publishedCache[getConditionBuyGalleryKey(candidate, conditionLane)];
      if (candidateExact?.conditionLane === conditionLane) return candidateExact;
      if (conditionLane === "brand-new" && isLegacyBrandNewGallery(publishedCache[candidate])) return publishedCache[candidate];
    }
    return null;
  }
  if (publishedCache[slug]) return publishedCache[slug];
  const isUkUsedSlug = (value: string) => /uk-?used/i.test(value);
  const slugIsUkUsed = isUkUsedSlug(slug);
  const normSlug = slug.replace(/-inch-/g, "-").toLowerCase();
  for (const [key, value] of Object.entries(publishedCache)) {
    if (isUkUsedSlug(key) !== slugIsUkUsed) continue;
    if (key.replace(/-inch-/g, "-").toLowerCase() === normSlug) return value;
  }
  for (const candidate of fallbackCandidates || []) {
    if (isUkUsedSlug(candidate) !== slugIsUkUsed) continue;
    if (publishedCache[candidate]) return publishedCache[candidate];
    const normalized = candidate.replace(/-inch-/g, "-").toLowerCase();
    for (const [key, value] of Object.entries(publishedCache)) {
      if (isUkUsedSlug(key) !== slugIsUkUsed) continue;
      if (key.replace(/-inch-/g, "-").toLowerCase() === normalized) return value;
    }
  }
  return null;
}

/**
 * Synchronous read of draft gallery from cache or localStorage
 */
export function getDraftBuyGallerySync(slug: string, conditionLane?: VariantConditionLane): ProductBuyGallery | null {
  if (!slug) return null;
  if (!draftCache) draftCache = readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {});
  if (conditionLane) {
    const exact = draftCache[getConditionBuyGalleryKey(slug, conditionLane)];
    if (exact?.conditionLane === conditionLane) return exact;
    return conditionLane === "brand-new" && isLegacyBrandNewGallery(draftCache[slug]) ? draftCache[slug] : null;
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
export async function fetchPublishedBuyGallery(slug: string, conditionLane?: VariantConditionLane): Promise<ProductBuyGallery | null> {
  if (!slug) return null;
  const all = await fetchAllPublishedBuyGalleries();
  if (conditionLane) {
    const exact = all[getConditionBuyGalleryKey(slug, conditionLane)];
    if (exact?.conditionLane === conditionLane) return exact;
    return conditionLane === "brand-new" && isLegacyBrandNewGallery(all[slug]) ? all[slug] : null;
  }
  return all[slug] || null;
}

function validateConditionGallery(gallery: ProductBuyGallery, product?: Product): ProductBuyGallery {
  const lane = gallery.conditionLane ?? product?.conditionLane;
  if (!lane) return gallery;
  if (!product) throw new Error("A product is required to validate condition-specific image assignments.");
  const allVariants = product.variants || [];
  const laneVariants = allVariants.filter((variant) => getVariantConditionLane(variant.condition) === lane);
  const isStandaloneUkUsed =
    lane === "uk-used" &&
    allVariants.length === 0 &&
    (isUsedProductCondition(product.condition) ||
      product.tags?.includes("inventory:uk-used") === true ||
      product.category === "UK Used Devices");
  if (laneVariants.length === 0 && !isStandaloneUkUsed) {
    throw new Error(`Cannot save ${lane === "uk-used" ? "UK Used" : "Brand New"} images without a matching recorded product variant.`);
  }
  const allowedIds = new Set(laneVariants.map((variant) => variant.id));
  const normalizeItem = (item: BuyGalleryItem): BuyGalleryItem => {
    if (item.conditionLane && item.conditionLane !== lane) throw new Error("Image condition does not match the selected gallery lane.");
    if (lane === "uk-used" && item.conditionLane !== "uk-used") throw new Error("Unclassified legacy images cannot be assigned to UK Used. Upload or explicitly classify a UK Used image first.");
    if (isStandaloneUkUsed) {
      return { ...item, conditionLane: "uk-used", variantIds: undefined };
    }
    const variantIds = item.variantIds?.length ? item.variantIds : Array.from(allowedIds);
    if (variantIds.length === 0 || variantIds.some((id) => !allowedIds.has(id))) {
      throw new Error("Every image assignment must target variants in the selected condition lane.");
    }
    return { ...item, conditionLane: lane, variantIds };
  };
  const normalizeMap = (map?: Record<string, BuyGalleryItem[]>) => map
    ? Object.fromEntries(Object.entries(map).map(([key, list]) => [key, list.map(normalizeItem)]))
    : undefined;
  return {
    ...gallery,
    conditionLane: lane,
    items: gallery.items.map(normalizeItem),
    finishItems: normalizeMap(gallery.finishItems),
    colorVariantGalleries: normalizeMap(gallery.colorVariantGalleries),
  };
}

/**
 * Save draft gallery
 */
export async function saveDraftBuyGallery(
  slug: string,
  gallery: ProductBuyGallery,
  catalogProduct?: Product
): Promise<ProductBuyGallery> {
  if (!slug) throw new Error("Product slug is required");

  const validatedGallery = validateConditionGallery(gallery, catalogProduct);
  const updatedDraft: ProductBuyGallery = {
    ...validatedGallery,
    slug,
    updatedAt: new Date().toISOString(),
    hasDraft: true,
  };

  const storageKey = updatedDraft.conditionLane ? getConditionBuyGalleryKey(slug, updatedDraft.conditionLane) : slug;
  const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
  drafts[storageKey] = updatedDraft;

  if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) throw new Error(`Could not load gallery drafts: ${readError.message}`);
    const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? data.config as Record<string, ProductBuyGallery>
      : {};
    const { error: saveError } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries_drafts",
      config: { ...remoteDrafts, [storageKey]: updatedDraft },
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

  const galleryToPublish = validateConditionGallery(gallery, catalogProduct);
  const conditionLane = galleryToPublish.conditionLane ?? catalogProduct?.conditionLane;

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

  const sortedItems = normalizeGalleryList(galleryToPublish.items);

  // Normalize and PRESERVE all colour-variant galleries on publish!
  const normalizedColorGalleries: Record<string, BuyGalleryItem[]> = {};
  if (galleryToPublish.colorVariantGalleries) {
    for (const [cvId, list] of Object.entries(galleryToPublish.colorVariantGalleries)) {
      if (Array.isArray(list) && list.length > 0) {
        normalizedColorGalleries[cvId] = normalizeGalleryList(list).map((it) => ({
          ...it,
          colorVariantId: it.colorVariantId || cvId,
        }));
      }
    }
  }

  const normalizedFinishItems: Record<string, BuyGalleryItem[]> = {};
  if (galleryToPublish.finishItems) {
    for (const [fName, list] of Object.entries(galleryToPublish.finishItems)) {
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
    ...galleryToPublish,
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
  const storageKey = conditionLane ? getConditionBuyGalleryKey(slug, conditionLane) : slug;
  const publishedMap = { ...currentPublished, [storageKey]: published };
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

  // 4. Synchronize the Product record only when a universal gallery provides
  // images. Empty/finish-only galleries must not clear or overwrite the product's
  // existing general-purpose image assignments or primary selection (finish-only
  // UK Used galleries are read directly from buy_galleries by /uk-used).
  const hasFinishAssignments = Object.values(normalizedFinishItems).some((items) => items.length > 0)
    || Object.values(normalizedColorGalleries).some((items) => items.length > 0);
  const shouldSyncLaneClear = conditionLane === "uk-used" && sortedItems.length === 0 && !hasFinishAssignments;
  if (catalogProduct && (sortedItems.length > 0 || shouldSyncLaneClear)) {
    const assignedImages: ProductImage[] = sortedItems.map((it) => ({
      id: it.id,
      src: it.src,
      alt: it.alt || catalogProduct.name,
      imagePresentation: it.imagePresentation,
      conditionLane: conditionLane ?? it.conditionLane,
      variantIds: it.variantIds,
      colorFinish: it.colorFinish,
    }));
    const retainedImages = conditionLane
      ? (catalogProduct.images || []).filter((image) =>
          conditionLane === "brand-new"
            ? image.conditionLane === "uk-used"
            : image.conditionLane !== "uk-used"
        )
      : [];
    const updatedImages = conditionLane ? [...retainedImages, ...assignedImages] : assignedImages;
    if (updatedImages.length > 0 || conditionLane === "uk-used") {
      const currentPrimary = catalogProduct.images?.[catalogProduct.primaryImageIndex ?? 0];
      const primaryImageIndex = currentPrimary && updatedImages.some((image) => image.id === currentPrimary.id)
        ? updatedImages.findIndex((image) => image.id === currentPrimary.id)
        : 0;
      const primarySrc = updatedImages[primaryImageIndex]?.src;
      const updatedProduct: Product = {
        ...catalogProduct,
        images: updatedImages,
        thumbnail: primarySrc,
        primaryImageIndex,
      };

    // Try direct DB update on products table if available
    if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
      try {
      const { error: productImageSyncError } = await supabase
          .from("products")
          .update({
            images: updatedImages,
            primary_image: primaryImageIndex,
            updated_at: new Date().toISOString(),
          })
          .eq("slug", slug);
        if (productImageSyncError) throw productImageSyncError;
      } catch {
        throw new Error(
          "The gallery was published, but the product card images could not be synchronized. Retry publishing or ask an administrator to check product permissions."
        );
      }
    }

      if (onProductUpdated) onProductUpdated(updatedProduct);
    }
  }

  // A draft is cleared only after the published gallery and any product-image
  // synchronization have succeeded. Keep the local copy if remote cleanup
  // fails, so the administrator can retry without losing the saved work.
  if (remoteWrite && supabase) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) {
      console.warn("Published gallery is live, but draft cleanup could not load drafts:", readError);
    } else {
      const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
        ? { ...data.config as Record<string, ProductBuyGallery> }
        : {};
      delete remoteDrafts[storageKey];
      const { error: draftError } = await supabase.from("storefront_content").upsert({
        key: "buy_galleries_drafts",
        config: remoteDrafts,
        updated_at: new Date().toISOString(),
      });
      if (draftError) {
        console.warn("Published gallery is live, but draft cleanup failed:", draftError);
      } else {
        const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
        delete drafts[storageKey];
        draftCache = drafts;
        writeStorage(STORAGE_KEY_DRAFTS, drafts);
      }
    }
  } else {
    const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
    delete drafts[storageKey];
    draftCache = drafts;
    writeStorage(STORAGE_KEY_DRAFTS, drafts);
  }

  // 5. Broadcast update to all open tabs and windows
  broadcastPublishedUpdate("product", slug);
  broadcastPublishedUpdate("storefront");

  return published;
}

/**
 * Invalidates in-memory Buy Gallery caches so subsequent reads fetch authoritative remote data.
 */
export function invalidateBuyGalleriesCache(): void {
  publishedCache = null;
  draftCache = null;
  publishedLoaded = false;
  publishedLoadPromise = null;
}

/**
 * Transfers a product's published and draft Buy Page galleries when reclassified
 * between Brand New <-> UK Used so existing galleries move cleanly without re-upload.
 */
export async function transferBuyGalleryConditionLane(
  slug: string,
  fromLane: VariantConditionLane,
  toLane: VariantConditionLane,
  targetVariantIds?: string[]
): Promise<boolean> {
  if (!slug || fromLane === toLane) return false;
  const fromScopedKey = getConditionBuyGalleryKey(slug, fromLane);
  const toScopedKey = getConditionBuyGalleryKey(slug, toLane);
  const now = new Date().toISOString();

  const remapItems = (items?: BuyGalleryItem[]): BuyGalleryItem[] | undefined => {
    if (!Array.isArray(items)) return items;
    return items.map((item) => ({
      ...item,
      conditionLane: toLane,
      ...(targetVariantIds && targetVariantIds.length > 0
        ? { variantIds: targetVariantIds }
        : { variantIds: undefined }),
    }));
  };

  const remapGallery = (gal: ProductBuyGallery): ProductBuyGallery => ({
    ...gal,
    slug,
    conditionLane: toLane,
    updatedAt: now,
    items: remapItems(gal.items) ?? [],
    finishItems: gal.finishItems
      ? Object.fromEntries(
          Object.entries(gal.finishItems).map(([k, list]) => [k, remapItems(list) ?? []])
        )
      : undefined,
    colorVariantGalleries: gal.colorVariantGalleries
      ? Object.fromEntries(
          Object.entries(gal.colorVariantGalleries).map(([k, list]) => [k, remapItems(list) ?? []])
        )
      : undefined,
  });

  const transferMap = (
    map: Record<string, ProductBuyGallery>
  ): { next: Record<string, ProductBuyGallery>; changed: boolean } => {
    const next = { ...map };
    const sourceKey =
      next[fromScopedKey]
        ? fromScopedKey
        : fromLane === "brand-new" && isLegacyBrandNewGallery(next[slug])
          ? slug
          : null;
    if (!sourceKey || !next[sourceKey]) return { next, changed: false };
    const moved = remapGallery(next[sourceKey]);
    delete next[sourceKey];
    next[toScopedKey] = moved;
    return { next, changed: true };
  };

  let anyChanged = false;
  const remoteWrite = Boolean(supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode());

  for (const kind of ["published", "draft"] as const) {
    const cmsKey = kind === "published" ? "buy_galleries" : "buy_galleries_drafts";
    const storageKey = kind === "published" ? STORAGE_KEY_PUBLISHED : STORAGE_KEY_DRAFTS;
    let currentMap: Record<string, ProductBuyGallery> = {};

    if (remoteWrite && supabase) {
      const { data, error } = await supabase
        .from("storefront_content")
        .select("config")
        .eq("key", cmsKey)
        .maybeSingle();
      if (!error && data?.config && typeof data.config === "object" && !Array.isArray(data.config)) {
        currentMap = data.config as Record<string, ProductBuyGallery>;
      }
    } else {
      currentMap = readStorage<Record<string, ProductBuyGallery>>(storageKey, {});
    }

    const { next, changed } = transferMap(currentMap);
    if (!changed) continue;
    anyChanged = true;

    if (remoteWrite && supabase) {
      const { error } = await supabase.from("storefront_content").upsert({
        key: cmsKey,
        config: next,
        updated_at: now,
      });
      if (error) {
        throw new Error(`Failed to transfer Buy Gallery lane (${error.message}).`);
      }
    }
    if (kind === "published") {
      publishedCache = next;
      publishedLoaded = true;
    } else {
      draftCache = next;
    }
    writeStorage(storageKey, next);
  }

  if (anyChanged) {
    broadcastPublishedUpdate("product", slug);
    broadcastPublishedUpdate("storefront");
  }
  return anyChanged;
}

/**
 * Removes every Buy Gallery item matching `urlMatches` across published and draft Buy Galleries.
 * Optionally scoped to `onlySlugs` so shared images on unrelated products remain untouched.
 */
export async function removeImageUrlFromBuyGalleries(
  urlMatches: (candidate?: string | null) => boolean,
  options?: { onlySlugs?: string[] }
): Promise<{ updatedGalleries: number }> {
  const allowedSlugSet = options?.onlySlugs?.length
    ? new Set(options.onlySlugs.map((s) => s.trim().toLowerCase()))
    : null;
  const now = new Date().toISOString();
  const remoteWrite = Boolean(supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode());
  let updatedGalleries = 0;

  const stripList = (list: BuyGalleryItem[] | undefined): { next: BuyGalleryItem[]; changed: boolean } => {
    if (!Array.isArray(list)) return { next: [], changed: false };
    const filtered = list.filter(
      (it) => !urlMatches(it?.src) && !urlMatches(it?.imagePresentation?.processedImageUrl)
    );
    if (filtered.length === list.length) return { next: list, changed: false };
    const reindexed = filtered.map((it, idx) => ({
      ...it,
      position: idx,
      isMain: filtered.some((x) => x.isMain) ? Boolean(it.isMain) : idx === 0,
    }));
    return { next: reindexed, changed: true };
  };

  for (const kind of ["published", "draft"] as const) {
    const cmsKey = kind === "published" ? "buy_galleries" : "buy_galleries_drafts";
    const storageKey = kind === "published" ? STORAGE_KEY_PUBLISHED : STORAGE_KEY_DRAFTS;
    let currentMap: Record<string, ProductBuyGallery> = {};

    if (remoteWrite && supabase) {
      const { data, error } = await supabase
        .from("storefront_content")
        .select("config")
        .eq("key", cmsKey)
        .maybeSingle();
      if (!error && data?.config && typeof data.config === "object" && !Array.isArray(data.config)) {
        currentMap = data.config as Record<string, ProductBuyGallery>;
      }
    } else {
      currentMap = readStorage<Record<string, ProductBuyGallery>>(storageKey, {});
    }

    const nextMap: Record<string, ProductBuyGallery> = { ...currentMap };
    let mapChanged = false;

    for (const [key, gal] of Object.entries(currentMap)) {
      if (!gal) continue;
      const baseSlug = (gal.slug || key.split("::")[0] || "").trim().toLowerCase();
      if (allowedSlugSet && !allowedSlugSet.has(baseSlug) && !allowedSlugSet.has(key.toLowerCase())) {
        continue;
      }

      let galChanged = false;
      const itemsRes = stripList(gal.items);
      if (itemsRes.changed) galChanged = true;

      let nextFinishItems = gal.finishItems;
      if (gal.finishItems) {
        const mappedFinish: Record<string, BuyGalleryItem[]> = {};
        for (const [fKey, list] of Object.entries(gal.finishItems)) {
          const res = stripList(list);
          if (res.changed) galChanged = true;
          if (res.next.length > 0) mappedFinish[fKey] = res.next;
        }
        nextFinishItems = Object.keys(mappedFinish).length > 0 ? mappedFinish : undefined;
      }

      let nextCvMap = gal.colorVariantGalleries;
      if (gal.colorVariantGalleries) {
        const mappedCv: Record<string, BuyGalleryItem[]> = {};
        for (const [cvKey, list] of Object.entries(gal.colorVariantGalleries)) {
          const res = stripList(list);
          if (res.changed) galChanged = true;
          if (res.next.length > 0) mappedCv[cvKey] = res.next;
        }
        nextCvMap = Object.keys(mappedCv).length > 0 ? mappedCv : undefined;
      }

      if (galChanged) {
        mapChanged = true;
        updatedGalleries += 1;
        nextMap[key] = {
          ...gal,
          items: itemsRes.next,
          finishItems: nextFinishItems,
          colorVariantGalleries: nextCvMap,
          updatedAt: now,
        };
      }
    }

    if (!mapChanged) continue;

    if (remoteWrite && supabase) {
      const { error } = await supabase.from("storefront_content").upsert({
        key: cmsKey,
        config: nextMap,
        updated_at: now,
      });
      if (error) {
        throw new Error(`Failed to remove deleted image from ${cmsKey} (${error.message}).`);
      }
    }

    if (kind === "published") {
      publishedCache = nextMap;
      publishedLoaded = true;
    } else {
      draftCache = nextMap;
    }
    writeStorage(storageKey, nextMap);
  }

  return { updatedGalleries };
}

/**
 * Discard draft and revert to published
 */
export async function discardDraftBuyGallery(slug: string, conditionLane?: VariantConditionLane): Promise<void> {
  const storageKey = conditionLane ? getConditionBuyGalleryKey(slug, conditionLane) : slug;
  if (supabase && isSupabaseConfigured() && !isOfflineLocalGalleryMode()) {
    const { data, error: readError } = await supabase.from("storefront_content")
      .select("config").eq("key", "buy_galleries_drafts").maybeSingle();
    if (readError) throw new Error(`Could not load gallery drafts: ${readError.message}`);
    const remoteDrafts = data?.config && typeof data.config === "object" && !Array.isArray(data.config)
      ? { ...data.config as Record<string, ProductBuyGallery> }
      : {};
    delete remoteDrafts[storageKey];
    const { error } = await supabase.from("storefront_content").upsert({
      key: "buy_galleries_drafts",
      config: remoteDrafts,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(`Could not discard gallery draft: ${error.message}`);
  }

  const drafts = { ...readStorage<Record<string, ProductBuyGallery>>(STORAGE_KEY_DRAFTS, {}) };
  delete drafts[storageKey];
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
  options: { requireManagedImages?: boolean; strictColorIsolation?: boolean } = {}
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
  const conditionLane = getUnambiguousProductConditionLane(product);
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
  const published = getPublishedBuyGallerySync(slug, fallbackSlug ? [fallbackSlug] : undefined, conditionLane);
  const defaultGallery = product ? buildDefaultBuyGallery(product, selectedFinish, conditionLane) : null;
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
    strictColorIsolation: options.strictColorIsolation,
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
