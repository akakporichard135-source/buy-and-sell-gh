// ==============================================================================
// Universal Product Color Image & Gallery Resolution System for Buy & Sell GH
// Ensures every product and genuine Apple finish has an authentic, high-res image
// with instant switching, angle gallery thumbnails, and preloading.
// ==============================================================================

import type { Product } from "../types/product";
import { localCatalogueImageBySlug } from "./catalogueProductImages";
import { resolveColorGallery } from "./productColorGallery";

// Cache for preloaded image URLs so they are only fetched once per session
const PRELOADED_CACHE = new Set<string>();

/**
 * Preload an array of image URLs to guarantee zero-flicker instant switching
 */
export function preloadProductImages(urls: (string | undefined | null)[]): void {
  if (typeof window === "undefined") return;

  for (const url of urls) {
    if (!url || typeof url !== "string" || PRELOADED_CACHE.has(url)) continue;
    PRELOADED_CACHE.add(url);
    const img = new Image();
    img.decoding = "async";
    img.src = url;
  }
}

export function resolveProductColorImage(
  product?: Product,
  color?: string,
  fallback?: string
): string | undefined {
  if (!product && !fallback) return undefined;

  const resolved = resolveColorGallery({
    product,
    selectedColor: color,
    fallbackImages: fallback ? [{ src: fallback, alt: product?.name || "Product" }] : [],
  });

  if (resolved.mainImage?.src) {
    return resolved.mainImage.src;
  }

  const slug = product?.slug || "";
  if (slug === "airpods-5" || slug.includes("airpods-5")) {
    return "/products/campaigns/airpods-5-product.webp";
  }
  if (slug && localCatalogueImageBySlug[slug]) {
    return localCatalogueImageBySlug[slug];
  }
  if (product && product.images && product.images.length > 0) {
    return product.images[0].src;
  }

  return fallback;
}

/**
 * Universal Gallery Resolver
 * Strictly returns ONLY images belonging to the selected colour (or clean neutral fallback when
 * colour-specific photography has not yet been uploaded) — never polluting thumbnails with wrong colours.
 */
export function resolveProductColorGallery(
  product?: Product,
  color?: string,
  fallbackGallery: { src: string; alt: string }[] = []
): { src: string; alt: string }[] {
  const resolved = resolveColorGallery({
    product,
    selectedColor: color,
    fallbackImages: fallbackGallery,
  });
  return resolved.images.length > 0
    ? resolved.images.map((img) => ({ src: img.src, alt: img.alt }))
    : fallbackGallery;
}
