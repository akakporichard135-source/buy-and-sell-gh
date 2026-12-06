import { normalizeHomepageContent } from "./supabaseCmsRepository";
import type { HomepageContent } from "./types";

export const HOMEPAGE_PREVIEW_SESSION_KEY_LEGACY =
  "buyandsell_cms_homepage_preview_session_legacy_v1";
export const HOMEPAGE_PREVIEW_SESSION_KEY_MODULAR =
  "buyandsell_cms_homepage_preview_session_modular_v1";

export function getHomepagePreviewStorageKey(mode: "legacy" | "modular"): string {
  return mode === "modular"
    ? HOMEPAGE_PREVIEW_SESSION_KEY_MODULAR
    : HOMEPAGE_PREVIEW_SESSION_KEY_LEGACY;
}

/**
 * Persists the current in-progress Admin Homepage draft to BOTH sessionStorage
 * and same-origin localStorage so both inline preview and "Open Full Tab"
 * (target="_blank" rel="noopener noreferrer", which gets a fresh sessionStorage)
 * immediately reflect unsaved edits and stay synchronized via storage events.
 */
export function writeHomepagePreviewSnapshot(
  mode: "legacy" | "modular",
  payload: HomepageContent | null
): void {
  if (typeof window === "undefined") return;
  const key = getHomepagePreviewStorageKey(mode);
  if (!payload) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore restricted storage
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore restricted storage
    }
    return;
  }

  const serialized = JSON.stringify({
    ...payload,
    layoutMode: mode,
  });

  try {
    window.sessionStorage.setItem(key, serialized);
  } catch {
    // non-blocking
  }
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // non-blocking
  }
}

export function readHomepagePreviewSnapshot(
  mode: "legacy" | "modular"
): HomepageContent | null {
  if (typeof window === "undefined") return null;
  const key = getHomepagePreviewStorageKey(mode);

  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(key);
  } catch {
    raw = null;
  }
  if (!raw) {
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      raw = null;
    }
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<HomepageContent>;
    return normalizeHomepageContent({
      ...parsed,
      layoutMode: mode,
      hasDraft: true,
    });
  } catch {
    return null;
  }
}
