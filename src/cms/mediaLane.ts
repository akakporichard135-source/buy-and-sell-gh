import type { MediaItem, UkUsedProductOverride } from "./types";
import type { VariantConditionLane } from "../catalog/variantConditionLane";

export type MediaLibraryLaneFilter = VariantConditionLane | "all";

const UK_USED_PATH_PATTERN = /(^|\/)uk-used\//i;
const UK_USED_TOKEN_PATTERN = /\buk[\s_-]*used\b/i;

/**
 * Classifies a Media Library asset into its strict inventory lane.
 * - Assets stored under `uk-used/...` (or whose URL/path carries `/uk-used/`) belong strictly to `uk-used`.
 * - Assets explicitly named/titled with a legacy UK Used marker (e.g. "UK Used iPhone 13") are also kept
 *   out of Brand New pickers so stale UK Used media never leaks into Brand New galleries.
 * - All standard studio, storefront, and product assets default to `brand-new`.
 */
export function getMediaItemConditionLane(
  item: Pick<MediaItem, "storagePath" | "url" | "title" | "filename" | "alt" | "category" | "conditionLane">
): VariantConditionLane {
  if (item.conditionLane === "uk-used") {
    return "uk-used";
  }
  const normalizedPath = (item.storagePath || "").trim().replace(/^\/+/, "");
  if (UK_USED_PATH_PATTERN.test(normalizedPath)) {
    return "uk-used";
  }

  const normalizedUrl = (item.url || "").trim();
  if (UK_USED_PATH_PATTERN.test(normalizedUrl)) {
    return "uk-used";
  }

  // Catch legacy UK Used uploads that were stored before the uk-used/ prefix existed
  // so they never appear inside Brand New product pickers.
  if (
    item.category === "product" &&
    (UK_USED_TOKEN_PATTERN.test(item.filename || "") ||
      UK_USED_TOKEN_PATTERN.test(item.title || ""))
  ) {
    return "uk-used";
  }

  return "brand-new";
}

/**
 * True when a Media Library item has a genuine verified `uk-used/` storage path/URL
 * OR is explicitly tagged `conditionLane: "uk-used"` from an authoritative UK Used product record
 * (safe for direct assignment to UK Used listings while never leaking Brand New studio assets).
 */
export function isVerifiedUkUsedMediaItem(
  item: Pick<MediaItem, "storagePath" | "url" | "conditionLane">
): boolean {
  if (item.conditionLane === "uk-used") {
    return true;
  }
  const normalizedPath = (item.storagePath || "").trim().replace(/^\/+/, "");
  if (normalizedPath.toLowerCase().startsWith("uk-used/")) {
    return true;
  }
  const normalizedUrl = (item.url || "").trim();
  return UK_USED_PATH_PATTERN.test(normalizedUrl);
}

/**
 * Filters a list of Media Library assets to strictly isolate Brand New vs UK Used libraries.
 * - `brand-new`: returns ONLY Brand New assets (excludes every UK Used and legacy UK Used item).
 * - `uk-used`: returns ONLY verified `uk-used/` assets (never leaks Brand New studio images).
 * - `all`: returns every asset (for standalone Media Library overview with clear lane badges).
 */
export function filterMediaItemsByLane(
  items: MediaItem[],
  lane: MediaLibraryLaneFilter
): MediaItem[] {
  if (lane === "all") return items;
  if (lane === "uk-used") {
    return items.filter((item) => isVerifiedUkUsedMediaItem(item));
  }
  return items.filter((item) => getMediaItemConditionLane(item) === "brand-new");
}

/**
 * Counts how many UK Used override records still carry stale/non-UK-Used or legacy image assignments
 * so Admin can review and clean them in one click without deleting any Supabase Storage objects.
 */
export function countUkUsedOverrideAssignments(
  overrides?: Record<string, UkUsedProductOverride>
): { overrideCount: number; imageCount: number } {
  if (!overrides) return { overrideCount: 0, imageCount: 0 };
  let overrideCount = 0;
  let imageCount = 0;
  for (const entry of Object.values(overrides)) {
    const count = Array.isArray(entry?.customImages) ? entry.customImages.length : 0;
    if (count > 0) {
      overrideCount += 1;
      imageCount += count;
    }
  }
  return { overrideCount, imageCount };
}

/**
 * Clears all custom image assignments from `ukUsedOverrides` while preserving product notes,
 * visibility metadata, and every underlying Supabase Storage object.
 */
export function clearAllUkUsedOverrideImageAssignments(
  overrides?: Record<string, UkUsedProductOverride>
): Record<string, UkUsedProductOverride> {
  if (!overrides) return {};
  const now = new Date().toISOString();
  const next: Record<string, UkUsedProductOverride> = {};
  for (const [key, entry] of Object.entries(overrides)) {
    if (!entry) continue;
    next[key] = {
      ...entry,
      customImages: [],
      updatedAt: now,
    };
  }
  return next;
}
