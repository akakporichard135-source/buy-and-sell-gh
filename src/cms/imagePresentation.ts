import { createContext, createElement, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type {
  ImageBackdropBlendMode,
  ImageBackgroundMode,
  ImageFramePosition,
  ImagePresentationAspect,
  ImagePresentationConfig,
  ImagePresentationFit,
  WebsiteThemeBgKey,
} from "./types";
import {
  clampCutoutEdgeSoftness,
  clampCutoutTolerance,
  CUTOUT_EDGE_SOFTNESS_DEFAULT,
  CUTOUT_TOLERANCE_DEFAULT,
  hexToRgb,
  isDarkCssSurface,
  parseSectionBackgroundCss,
  rgbLuminance,
} from "./imageBackgroundProcessor";
import { resolveBundledTransparentCutout } from "./transparentAssetManifest";
import { remediateContaminatedImageUrl } from "./mediaHygiene";

export const IMG_SCALE_MIN = 50;
export const IMG_SCALE_MAX = 180;
export const IMG_SCALE_DEFAULT = 100;

export const IMG_OFFSET_MIN = -45;
export const IMG_OFFSET_MAX = 45;
export const IMG_OFFSET_DEFAULT = 0;

export const IMG_WIDTH_MIN = 30;
export const IMG_WIDTH_MAX = 100;

export const IMG_MAX_HEIGHT_MIN = 100;
export const IMG_MAX_HEIGHT_MAX = 960;

export const IMG_PADDING_MIN = 0;
export const IMG_PADDING_MAX = 64;

export type ImagePresentationPreset = "hero" | "banner" | "card" | "editorial" | "product";

export interface WebsiteThemeBgDefinition {
  key: WebsiteThemeBgKey;
  label: string;
  shortLabel: string;
  hex: string;
  isDark: boolean;
}

export const WEBSITE_THEME_BACKGROUNDS: Record<WebsiteThemeBgKey, WebsiteThemeBgDefinition> = {
  "store-light": {
    key: "store-light",
    label: "Store Light Surface (#F5F5F7)",
    shortLabel: "Store Light",
    hex: "#f5f5f7",
    isDark: false,
  },
  "page-white": {
    key: "page-white",
    label: "Pure White (#FFFFFF)",
    shortLabel: "Pure White",
    hex: "#ffffff",
    isDark: false,
  },
  "warm-cream": {
    key: "warm-cream",
    label: "Buy & Sell Warm Gold (#FBF8EF)",
    shortLabel: "Warm Gold",
    hex: "#fbf8ef",
    isDark: false,
  },
  "soft-ivory": {
    key: "soft-ivory",
    label: "Editorial Ivory (#F7F4EC)",
    shortLabel: "Soft Ivory",
    hex: "#f7f4ec",
    isDark: false,
  },
  "dark-obsidian": {
    key: "dark-obsidian",
    label: "Apple Obsidian Black (#000000)",
    shortLabel: "Obsidian",
    hex: "#000000",
    isDark: true,
  },
  "charcoal-ink": {
    key: "charcoal-ink",
    label: "Space Charcoal (#1D1D1F)",
    shortLabel: "Charcoal",
    hex: "#1d1d1f",
    isDark: true,
  },
  "midnight-slate": {
    key: "midnight-slate",
    label: "Midnight Slate (#0F172A)",
    shortLabel: "Midnight",
    hex: "#0f172a",
    isDark: true,
  },
};

export const WEBSITE_THEME_BG_LIST: WebsiteThemeBgDefinition[] = Object.values(
  WEBSITE_THEME_BACKGROUNDS
);

export interface GradientPresetDefinition {
  id: string;
  label: string;
  css: string;
  from: string;
  to: string;
  angle: number;
}

export const IMAGE_BACKGROUND_GRADIENT_PRESETS: GradientPresetDefinition[] = [
  {
    id: "studio-light",
    label: "Studio Light Fade",
    css: "linear-gradient(180deg, #f5f5f7 0%, #ffffff 100%)",
    from: "#f5f5f7",
    to: "#ffffff",
    angle: 180,
  },
  {
    id: "warm-champagne",
    label: "Warm Champagne",
    css: "linear-gradient(135deg, #fbf8ef 0%, #f3e7c4 100%)",
    from: "#fbf8ef",
    to: "#f3e7c4",
    angle: 135,
  },
  {
    id: "apple-mist",
    label: "Apple Silver Mist",
    css: "linear-gradient(180deg, #eef2f6 0%, #f8fafc 100%)",
    from: "#eef2f6",
    to: "#f8fafc",
    angle: 180,
  },
  {
    id: "obsidian-fade",
    label: "Obsidian Studio",
    css: "linear-gradient(180deg, #1d1d1f 0%, #000000 100%)",
    from: "#1d1d1f",
    to: "#000000",
    angle: 180,
  },
  {
    id: "midnight-blue",
    label: "Midnight Depth",
    css: "linear-gradient(135deg, #1e293b 0%, #090d16 100%)",
    from: "#1e293b",
    to: "#090d16",
    angle: 135,
  },
  {
    id: "soft-radial-white",
    label: "Radial Studio Glow",
    css: "radial-gradient(circle at center, #ffffff 0%, #f1f3f6 100%)",
    from: "#ffffff",
    to: "#f1f3f6",
    angle: 180,
  },
];

const VALID_BG_MODES: ReadonlyArray<ImageBackgroundMode> = [
  "inherit",
  "theme",
  "white",
  "transparent",
  "custom",
  "gradient",
];

const VALID_BACKDROP_BLENDS: ReadonlyArray<ImageBackdropBlendMode> = [
  "auto",
  "none",
  "multiply",
  "screen",
  "cutout",
];

function sanitizeSafeMediaUrl(input?: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 4_500_000) return undefined;
  if (/^\s*javascript:/i.test(trimmed)) return undefined;
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("local-media://")
  ) {
    return trimmed;
  }
  return undefined;
}

function normalizeBackdropBlend(val: unknown): ImageBackdropBlendMode | undefined {
  if (typeof val !== "string") return undefined;
  return (VALID_BACKDROP_BLENDS as ReadonlyArray<string>).includes(val)
    ? (val as ImageBackdropBlendMode)
    : undefined;
}

const VALID_FRAME_POSITIONS: ReadonlyArray<ImageFramePosition> = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

const VALID_THEME_KEYS = new Set<string>(Object.keys(WEBSITE_THEME_BACKGROUNDS));

export interface NormalizedImagePresentation {
  desktopScale: number;
  desktopOffsetX: number;
  desktopOffsetY: number;
  desktopWidthPct?: number;
  desktopMaxHeightPx?: number;
  mobileScale: number;
  mobileOffsetX: number;
  mobileOffsetY: number;
  mobileWidthPct?: number;
  mobileMaxHeightPx?: number;
  objectFit?: ImagePresentationFit;
  aspectRatio?: ImagePresentationAspect;
  backgroundMode: ImageBackgroundMode;
  themeBackground?: WebsiteThemeBgKey;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundPaddingPx?: number;
  framePosition?: ImageFramePosition;
  mobileBackgroundMode?: ImageBackgroundMode;
  mobileThemeBackground?: WebsiteThemeBgKey;
  mobileBackgroundColor?: string;
  mobileBackgroundGradient?: string;
  mobileBackgroundPaddingPx?: number;
  mobileFramePosition?: ImageFramePosition;
  backdropBlend?: ImageBackdropBlendMode;
  originalImageUrl?: string;
  processedImageUrl?: string;
  cutoutTolerance?: number;
  cutoutEdgeSoftness?: number;
  preserveContactShadow?: boolean;
  detectedBackdropHex?: string;
  autoBackgroundMatch?: boolean;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)));
}

function clampOptionalInt(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(Math.min(max, Math.max(min, n)));
}

function clampOptionalZeroInt(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n) || n < min) return undefined;
  return Math.round(Math.min(max, Math.max(min, n)));
}

/**
 * Validates and normalizes HEX colours (#RGB or #RRGGBB -> lowercase #rrggbb).
 * Prevents arbitrary CSS injection while accepting user-typed hex codes with or without leading #.
 */
export function normalizeHexColor(input?: string | null): string | undefined {
  if (!input || typeof input !== "string") return undefined;
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toLowerCase();
  }
  return undefined;
}

/**
 * Validates safe CSS linear-gradient(...) or radial-gradient(...) expressions.
 */
export function sanitizeCssGradient(input?: string | null): string | undefined {
  if (!input || typeof input !== "string") return undefined;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 320) return undefined;
  if (!/^(linear-gradient|radial-gradient)\([^;{}<>]+\)$/i.test(trimmed)) return undefined;
  if (/url\s*\(|expression\s*\(|javascript:/i.test(trimmed)) return undefined;
  return trimmed;
}

function normalizeBgMode(val: unknown): ImageBackgroundMode | undefined {
  if (typeof val !== "string") return undefined;
  return (VALID_BG_MODES as ReadonlyArray<string>).includes(val)
    ? (val as ImageBackgroundMode)
    : undefined;
}

function normalizeThemeKey(val: unknown): WebsiteThemeBgKey | undefined {
  if (typeof val !== "string") return undefined;
  return VALID_THEME_KEYS.has(val) ? (val as WebsiteThemeBgKey) : undefined;
}

export function normalizeFramePosition(val: unknown): ImageFramePosition | undefined {
  if (typeof val !== "string") return undefined;
  return (VALID_FRAME_POSITIONS as ReadonlyArray<string>).includes(val)
    ? (val as ImageFramePosition)
    : undefined;
}

export function normalizeImagePresentation(
  raw?: ImagePresentationConfig | null
): NormalizedImagePresentation {
  if (!raw || typeof raw !== "object") {
    return {
      desktopScale: IMG_SCALE_DEFAULT,
      desktopOffsetX: IMG_OFFSET_DEFAULT,
      desktopOffsetY: IMG_OFFSET_DEFAULT,
      mobileScale: IMG_SCALE_DEFAULT,
      mobileOffsetX: IMG_OFFSET_DEFAULT,
      mobileOffsetY: IMG_OFFSET_DEFAULT,
      backgroundMode: "inherit",
    };
  }
  const objectFit: ImagePresentationFit | undefined =
    raw.objectFit === "contain" || raw.objectFit === "cover" || raw.objectFit === "natural"
      ? raw.objectFit
      : undefined;
  const validAspects: ImagePresentationAspect[] = ["auto", "16/9", "4/3", "3/2", "1/1", "4/5", "21/9"];
  const aspectRatio: ImagePresentationAspect | undefined =
    raw.aspectRatio && validAspects.includes(raw.aspectRatio) && raw.aspectRatio !== "auto"
      ? raw.aspectRatio
      : undefined;

  const backgroundMode = normalizeBgMode(raw.backgroundMode) || "inherit";
  const themeBackground = normalizeThemeKey(raw.themeBackground);
  const backgroundColor = normalizeHexColor(raw.backgroundColor);
  const backgroundGradient = sanitizeCssGradient(raw.backgroundGradient);
  const backgroundPaddingPx = clampOptionalZeroInt(
    raw.backgroundPaddingPx,
    IMG_PADDING_MIN,
    IMG_PADDING_MAX
  );
  const framePosition = normalizeFramePosition(raw.framePosition);

  const mobileBackgroundMode = normalizeBgMode(raw.mobileBackgroundMode);
  const mobileThemeBackground = normalizeThemeKey(raw.mobileThemeBackground);
  const mobileBackgroundColor = normalizeHexColor(raw.mobileBackgroundColor);
  const mobileBackgroundGradient = sanitizeCssGradient(raw.mobileBackgroundGradient);
  const mobileBackgroundPaddingPx = clampOptionalZeroInt(
    raw.mobileBackgroundPaddingPx,
    IMG_PADDING_MIN,
    IMG_PADDING_MAX
  );
  const mobileFramePosition = normalizeFramePosition(raw.mobileFramePosition);

  const backdropBlend = normalizeBackdropBlend(raw.backdropBlend);
  const originalImageUrl = sanitizeSafeMediaUrl(raw.originalImageUrl);
  const processedImageUrl = sanitizeSafeMediaUrl(raw.processedImageUrl);
  const cutoutTolerance =
    raw.cutoutTolerance !== undefined && raw.cutoutTolerance !== null
      ? clampCutoutTolerance(raw.cutoutTolerance)
      : undefined;
  const cutoutEdgeSoftness =
    raw.cutoutEdgeSoftness !== undefined && raw.cutoutEdgeSoftness !== null
      ? clampCutoutEdgeSoftness(raw.cutoutEdgeSoftness)
      : undefined;
  const preserveContactShadow =
    typeof raw.preserveContactShadow === "boolean" ? raw.preserveContactShadow : undefined;
  const detectedBackdropHex = normalizeHexColor(raw.detectedBackdropHex);
  const autoBackgroundMatch =
    typeof raw.autoBackgroundMatch === "boolean" ? raw.autoBackgroundMatch : undefined;

  return {
    desktopScale: clampInt(raw.desktopScale, IMG_SCALE_MIN, IMG_SCALE_MAX, IMG_SCALE_DEFAULT),
    desktopOffsetX: clampInt(raw.desktopOffsetX, IMG_OFFSET_MIN, IMG_OFFSET_MAX, IMG_OFFSET_DEFAULT),
    desktopOffsetY: clampInt(raw.desktopOffsetY, IMG_OFFSET_MIN, IMG_OFFSET_MAX, IMG_OFFSET_DEFAULT),
    desktopWidthPct: clampOptionalInt(raw.desktopWidthPct, IMG_WIDTH_MIN, IMG_WIDTH_MAX),
    desktopMaxHeightPx: clampOptionalInt(raw.desktopMaxHeightPx, IMG_MAX_HEIGHT_MIN, IMG_MAX_HEIGHT_MAX),
    mobileScale: clampInt(raw.mobileScale, IMG_SCALE_MIN, IMG_SCALE_MAX, IMG_SCALE_DEFAULT),
    mobileOffsetX: clampInt(raw.mobileOffsetX, IMG_OFFSET_MIN, IMG_OFFSET_MAX, IMG_OFFSET_DEFAULT),
    mobileOffsetY: clampInt(raw.mobileOffsetY, IMG_OFFSET_MIN, IMG_OFFSET_MAX, IMG_OFFSET_DEFAULT),
    mobileWidthPct: clampOptionalInt(raw.mobileWidthPct, IMG_WIDTH_MIN, IMG_WIDTH_MAX),
    mobileMaxHeightPx: clampOptionalInt(raw.mobileMaxHeightPx, IMG_MAX_HEIGHT_MIN, IMG_MAX_HEIGHT_MAX),
    objectFit,
    aspectRatio,
    backgroundMode,
    themeBackground,
    backgroundColor,
    backgroundGradient,
    backgroundPaddingPx,
    framePosition,
    mobileBackgroundMode,
    mobileThemeBackground,
    mobileBackgroundColor,
    mobileBackgroundGradient,
    mobileBackgroundPaddingPx,
    mobileFramePosition,
    backdropBlend,
    originalImageUrl,
    processedImageUrl,
    cutoutTolerance,
    cutoutEdgeSoftness,
    preserveContactShadow,
    detectedBackdropHex,
    autoBackgroundMatch,
  };
}

/**
 * Returns the active display image URL for a CMS-managed image slot.
 * Resolution priority (strictly non-destructive):
 * 1. Explicit Admin transparent cutout (`backdropBlend === "cutout"` + `processedImageUrl`)
 * 2. Explicit Admin raw-original lock (`backdropBlend === "none"`) -> returns original URL untouched
 * 3. Verified bundled transparent PNG cutout (`/products/cutouts/...`) when available for opaque
 *    bundled studio product photos, unless an explicit opaque frame background was requested
 * 4. Original `rawUrl` unchanged (for lifestyle scenes, already-transparent PNGs, and Supabase uploads)
 */
export function resolveEffectiveImageUrl(
  rawUrl?: string | null,
  presentation?: ImagePresentationConfig | NormalizedImagePresentation | null
): string {
  const rawTrimmed = (rawUrl || "").trim();
  if (!rawTrimmed) return "";
  const base = remediateContaminatedImageUrl(rawTrimmed);
  if (presentation && typeof presentation === "object") {
    const processed = sanitizeSafeMediaUrl(presentation.processedImageUrl);
    if (presentation.backdropBlend === "cutout" && processed) {
      const orig = sanitizeSafeMediaUrl(presentation.originalImageUrl);
      if (!orig || orig === rawTrimmed || orig === base || processed === rawTrimmed || processed === base) {
        return remediateContaminatedImageUrl(processed);
      }
    }
    // Admin explicitly chose to keep original baked pixels or disabled automatic matching
    if (presentation.backdropBlend === "none" || presentation.autoBackgroundMatch === false) {
      return base;
    }
    // Full-bleed cover imagery should retain its original composition untouched
    if (presentation.objectFit === "cover") {
      return base;
    }
  }
  const bundledCutout = resolveBundledTransparentCutout(base);
  return bundledCutout || base;
}

/**
 * Preserves ALL user-configured presentation, frame background, padding, frame position,
 * scale, offset, dimensions, objectFit, aspectRatio, and mobile overrides when an admin
 * replaces an image file, while clearing ONLY stale asset-specific cutout/detected-backdrop
 * metadata from the previous image so the newly uploaded image (e.g. a transparent PNG)
 * never inherits a wrong cutout URL or blend hint.
 */
export function preservePresentationOnImageReplace(
  prev?: ImagePresentationConfig | null,
  nextImageUrl?: string | null
): ImagePresentationConfig | undefined {
  if (!prev || typeof prev !== "object") return prev ?? undefined;
  const nextTrimmed = (nextImageUrl || "").trim();
  const prevOrig = sanitizeSafeMediaUrl(prev.originalImageUrl);
  const prevProcessed = sanitizeSafeMediaUrl(prev.processedImageUrl);
  const isSameCutoutAsset =
    Boolean(nextTrimmed) &&
    ((prevOrig && prevOrig === nextTrimmed) || (prevProcessed && prevProcessed === nextTrimmed));
  if (isSameCutoutAsset) return prev;

  const cleaned: ImagePresentationConfig = { ...prev };
  delete cleaned.processedImageUrl;
  delete cleaned.originalImageUrl;
  delete cleaned.cutoutTolerance;
  delete cleaned.cutoutEdgeSoftness;
  delete cleaned.preserveContactShadow;
  delete cleaned.detectedBackdropHex;
  if (cleaned.backdropBlend === "cutout") {
    delete cleaned.backdropBlend;
  }
  return sanitizeImagePresentationForStorage(cleaned);
}

/**
 * Converts a CSS section surface string (HEX, rgb(), or CSS gradient) into a safe
 * CSSProperties background object for Admin preview stages.
 */
export function sectionSurfaceToCssStyle(sectionBackground?: string): CSSProperties {
  const parsed = parseSectionBackgroundCss(sectionBackground);
  if (parsed.kind === "gradient") {
    return { backgroundColor: "transparent", backgroundImage: parsed.cssValue };
  }
  return { backgroundColor: parsed.cssValue, backgroundImage: "none" };
}

export function hasActiveImageCutout(
  raw?: ImagePresentationConfig | NormalizedImagePresentation | null,
  currentSourceUrl?: string | null
): boolean {
  if (!raw || typeof raw !== "object") return false;
  if (raw.backdropBlend !== "cutout" || !sanitizeSafeMediaUrl(raw.processedImageUrl)) {
    return false;
  }
  const orig = sanitizeSafeMediaUrl(raw.originalImageUrl);
  const src = (currentSourceUrl || "").trim();
  if (orig && src && orig !== src && sanitizeSafeMediaUrl(raw.processedImageUrl) !== src) {
    return false;
  }
  return true;
}

export function hasCustomImageBackdropMatching(
  raw?: ImagePresentationConfig | null
): boolean {
  if (!raw || typeof raw !== "object") return false;
  const n = normalizeImagePresentation(raw);
  return Boolean(
    n.backdropBlend !== undefined ||
      (n.processedImageUrl && n.backdropBlend === "cutout")
  );
}

export function hasCustomImageFrameBackground(
  raw?: ImagePresentationConfig | null,
  viewport: "desktop" | "mobile" | "any" = "any"
): boolean {
  if (!raw || typeof raw !== "object") return false;
  const n = normalizeImagePresentation(raw);
  const desktopBgChanged =
    n.backgroundMode !== "inherit" ||
    n.backgroundPaddingPx !== undefined ||
    (n.framePosition !== undefined && n.framePosition !== "center");
  const mobileBgChanged =
    (n.mobileBackgroundMode !== undefined &&
      (n.mobileBackgroundMode !== "inherit" || n.backgroundMode !== "inherit")) ||
    n.mobileBackgroundPaddingPx !== undefined ||
    (n.mobileFramePosition !== undefined && n.mobileFramePosition !== "center");

  if (viewport === "desktop") return desktopBgChanged;
  if (viewport === "mobile") return mobileBgChanged;
  return desktopBgChanged || mobileBgChanged;
}

export function hasCustomImagePresentation(
  raw?: ImagePresentationConfig | null,
  viewport: "desktop" | "mobile" | "any" = "any"
): boolean {
  if (!raw || typeof raw !== "object") return false;
  const n = normalizeImagePresentation(raw);
  const desktopChanged =
    n.desktopScale !== IMG_SCALE_DEFAULT ||
    n.desktopOffsetX !== IMG_OFFSET_DEFAULT ||
    n.desktopOffsetY !== IMG_OFFSET_DEFAULT ||
    n.desktopWidthPct !== undefined ||
    n.desktopMaxHeightPx !== undefined ||
    hasCustomImageFrameBackground(n, "desktop");
  const mobileChanged =
    n.mobileScale !== IMG_SCALE_DEFAULT ||
    n.mobileOffsetX !== IMG_OFFSET_DEFAULT ||
    n.mobileOffsetY !== IMG_OFFSET_DEFAULT ||
    n.mobileWidthPct !== undefined ||
    n.mobileMaxHeightPx !== undefined ||
    hasCustomImageFrameBackground(n, "mobile");
  const sharedChanged =
    n.objectFit !== undefined ||
    n.aspectRatio !== undefined ||
    n.autoBackgroundMatch === false ||
    hasCustomImageBackdropMatching(n);

  if (viewport === "desktop") return desktopChanged || sharedChanged;
  if (viewport === "mobile") return mobileChanged || sharedChanged;
  return desktopChanged || mobileChanged || sharedChanged;
}

/**
 * Strips default-only configurations to `undefined` so untouched CMS records remain byte-clean.
 */
export function sanitizeImagePresentationForStorage(
  raw?: ImagePresentationConfig | null
): ImagePresentationConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const n = normalizeImagePresentation(raw);
  if (!hasCustomImagePresentation(n, "any")) return undefined;
  const out: ImagePresentationConfig = {};
  if (n.desktopScale !== IMG_SCALE_DEFAULT) out.desktopScale = n.desktopScale;
  if (n.desktopOffsetX !== IMG_OFFSET_DEFAULT) out.desktopOffsetX = n.desktopOffsetX;
  if (n.desktopOffsetY !== IMG_OFFSET_DEFAULT) out.desktopOffsetY = n.desktopOffsetY;
  if (n.desktopWidthPct !== undefined) out.desktopWidthPct = n.desktopWidthPct;
  if (n.desktopMaxHeightPx !== undefined) out.desktopMaxHeightPx = n.desktopMaxHeightPx;
  if (n.mobileScale !== IMG_SCALE_DEFAULT) out.mobileScale = n.mobileScale;
  if (n.mobileOffsetX !== IMG_OFFSET_DEFAULT) out.mobileOffsetX = n.mobileOffsetX;
  if (n.mobileOffsetY !== IMG_OFFSET_DEFAULT) out.mobileOffsetY = n.mobileOffsetY;
  if (n.mobileWidthPct !== undefined) out.mobileWidthPct = n.mobileWidthPct;
  if (n.mobileMaxHeightPx !== undefined) out.mobileMaxHeightPx = n.mobileMaxHeightPx;
  if (n.objectFit) out.objectFit = n.objectFit;
  if (n.aspectRatio) out.aspectRatio = n.aspectRatio;

  // Desktop frame background settings
  if (n.backgroundMode !== "inherit") {
    out.backgroundMode = n.backgroundMode;
    if (n.backgroundMode === "theme") {
      out.themeBackground = n.themeBackground || "store-light";
    } else if (n.backgroundMode === "custom" && n.backgroundColor) {
      out.backgroundColor = n.backgroundColor;
    } else if (n.backgroundMode === "gradient" && n.backgroundGradient) {
      out.backgroundGradient = n.backgroundGradient;
    }
  }
  if (n.backgroundPaddingPx !== undefined) out.backgroundPaddingPx = n.backgroundPaddingPx;
  if (n.framePosition && n.framePosition !== "center") out.framePosition = n.framePosition;

  // Mobile-independent frame background settings
  if (n.mobileBackgroundMode !== undefined) {
    // Persist explicit "inherit" on mobile ONLY when desktop has a non-inherit mode so mobile can override it back to section bg
    if (n.mobileBackgroundMode !== "inherit" || n.backgroundMode !== "inherit") {
      out.mobileBackgroundMode = n.mobileBackgroundMode;
      if (n.mobileBackgroundMode === "theme") {
        out.mobileThemeBackground = n.mobileThemeBackground || "store-light";
      } else if (n.mobileBackgroundMode === "custom" && n.mobileBackgroundColor) {
        out.mobileBackgroundColor = n.mobileBackgroundColor;
      } else if (n.mobileBackgroundMode === "gradient" && n.mobileBackgroundGradient) {
        out.mobileBackgroundGradient = n.mobileBackgroundGradient;
      }
    }
  }
  if (n.mobileBackgroundPaddingPx !== undefined) {
    out.mobileBackgroundPaddingPx = n.mobileBackgroundPaddingPx;
  }
  if (n.mobileFramePosition && n.mobileFramePosition !== "center") {
    out.mobileFramePosition = n.mobileFramePosition;
  } else if (
    n.mobileFramePosition === "center" &&
    n.framePosition &&
    n.framePosition !== "center"
  ) {
    out.mobileFramePosition = "center";
  }

  // Non-destructive backdrop matching & derived cutout metadata
  if (n.backdropBlend) {
    if (n.backdropBlend === "cutout") {
      if (n.processedImageUrl) {
        out.backdropBlend = "cutout";
        out.processedImageUrl = n.processedImageUrl;
        if (n.originalImageUrl) out.originalImageUrl = n.originalImageUrl;
        if (n.cutoutTolerance !== undefined && n.cutoutTolerance !== CUTOUT_TOLERANCE_DEFAULT) {
          out.cutoutTolerance = n.cutoutTolerance;
        }
        if (n.cutoutEdgeSoftness !== undefined && n.cutoutEdgeSoftness !== CUTOUT_EDGE_SOFTNESS_DEFAULT) {
          out.cutoutEdgeSoftness = n.cutoutEdgeSoftness;
        }
        if (n.preserveContactShadow === false) {
          out.preserveContactShadow = false;
        }
      }
    } else {
      out.backdropBlend = n.backdropBlend;
      // Preserve previously generated cutout if user temporarily switches blend mode
      if (n.processedImageUrl) out.processedImageUrl = n.processedImageUrl;
      if (n.originalImageUrl) out.originalImageUrl = n.originalImageUrl;
    }
  }
  if (n.detectedBackdropHex && (out.backdropBlend || out.processedImageUrl)) {
    out.detectedBackdropHex = n.detectedBackdropHex;
  }
  if (n.autoBackgroundMatch === false) {
    out.autoBackgroundMatch = false;
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export interface EffectiveFrameBackground {
  mode: ImageBackgroundMode;
  themeBackground: WebsiteThemeBgKey;
  backgroundColor: string;
  backgroundGradient: string;
  paddingPx?: number;
  framePosition: ImageFramePosition;
  isMobileOverride: boolean;
}

export function getEffectiveFrameBackgroundForViewport(
  raw: ImagePresentationConfig | NormalizedImagePresentation | null | undefined,
  isMobile: boolean
): EffectiveFrameBackground {
  const n = normalizeImagePresentation(raw);
  if (!isMobile) {
    return {
      mode: n.backgroundMode,
      themeBackground: n.themeBackground || "store-light",
      backgroundColor: n.backgroundColor || "#f5f5f7",
      backgroundGradient: n.backgroundGradient || IMAGE_BACKGROUND_GRADIENT_PRESETS[0].css,
      paddingPx: n.backgroundPaddingPx,
      framePosition: n.framePosition || "center",
      isMobileOverride: false,
    };
  }

  const hasMobileModeOverride = n.mobileBackgroundMode !== undefined;
  const mode = hasMobileModeOverride ? n.mobileBackgroundMode! : n.backgroundMode;
  const themeBackground =
    hasMobileModeOverride
      ? n.mobileThemeBackground || n.themeBackground || "store-light"
      : n.themeBackground || "store-light";
  const backgroundColor =
    hasMobileModeOverride
      ? n.mobileBackgroundColor || n.backgroundColor || "#f5f5f7"
      : n.backgroundColor || "#f5f5f7";
  const backgroundGradient =
    hasMobileModeOverride
      ? n.mobileBackgroundGradient || n.backgroundGradient || IMAGE_BACKGROUND_GRADIENT_PRESETS[0].css
      : n.backgroundGradient || IMAGE_BACKGROUND_GRADIENT_PRESETS[0].css;
  const paddingPx =
    n.mobileBackgroundPaddingPx !== undefined ? n.mobileBackgroundPaddingPx : n.backgroundPaddingPx;
  const framePosition = n.mobileFramePosition || n.framePosition || "center";

  const isMobileOverride =
    hasMobileModeOverride ||
    n.mobileBackgroundPaddingPx !== undefined ||
    n.mobileFramePosition !== undefined;

  return {
    mode,
    themeBackground,
    backgroundColor,
    backgroundGradient,
    paddingPx,
    framePosition,
    isMobileOverride,
  };
}

export function resolveImageFrameAlignment(position?: ImageFramePosition): {
  justifyContent: CSSProperties["justifyContent"];
  alignItems: CSSProperties["alignItems"];
  objectPosition: string;
} {
  switch (position) {
    case "top":
      return { justifyContent: "center", alignItems: "flex-start", objectPosition: "center top" };
    case "bottom":
      return { justifyContent: "center", alignItems: "flex-end", objectPosition: "center bottom" };
    case "left":
      return { justifyContent: "flex-start", alignItems: "center", objectPosition: "left center" };
    case "right":
      return { justifyContent: "flex-end", alignItems: "center", objectPosition: "right center" };
    case "top-left":
      return { justifyContent: "flex-start", alignItems: "flex-start", objectPosition: "left top" };
    case "top-right":
      return { justifyContent: "flex-end", alignItems: "flex-start", objectPosition: "right top" };
    case "bottom-left":
      return { justifyContent: "flex-start", alignItems: "flex-end", objectPosition: "left bottom" };
    case "bottom-right":
      return { justifyContent: "flex-end", alignItems: "flex-end", objectPosition: "right bottom" };
    case "center":
    default:
      return { justifyContent: "center", alignItems: "center", objectPosition: "center center" };
  }
}

/**
 * Determines the effective CSS surface (HEX or CSS gradient) sitting directly behind
 * the image for dark/light blend decisions.
 */
export function resolveEffectiveSurfaceBehindImage(
  raw: ImagePresentationConfig | NormalizedImagePresentation | null | undefined,
  options?: { isMobile?: boolean; sectionBackground?: string }
): { css: string; isDark: boolean; isExplicitCustomFrame: boolean } {
  const eff = getEffectiveFrameBackgroundForViewport(raw, Boolean(options?.isMobile));
  if (eff.mode === "white") {
    return { css: "#ffffff", isDark: false, isExplicitCustomFrame: true };
  }
  if (eff.mode === "theme") {
    const def = WEBSITE_THEME_BACKGROUNDS[eff.themeBackground] || WEBSITE_THEME_BACKGROUNDS["store-light"];
    return { css: def.hex, isDark: def.isDark, isExplicitCustomFrame: true };
  }
  if (eff.mode === "custom") {
    const hex = normalizeHexColor(eff.backgroundColor) || "#f5f5f7";
    return { css: hex, isDark: isDarkCssSurface(hex), isExplicitCustomFrame: true };
  }
  if (eff.mode === "gradient") {
    const grad = sanitizeCssGradient(eff.backgroundGradient) || IMAGE_BACKGROUND_GRADIENT_PRESETS[0].css;
    return { css: grad, isDark: isDarkCssSurface(grad), isExplicitCustomFrame: true };
  }
  // inherit or transparent -> use actual surrounding section background
  const parsed = parseSectionBackgroundCss(options?.sectionBackground);
  return { css: parsed.cssValue, isDark: parsed.isDark, isExplicitCustomFrame: false };
}

/**
 * Computes non-destructive CSS styles for an image's immediate frame container (background,
 * padding, and alignment). Strictly independent from the parent website section background.
 * Returns `baseStyle` untouched when backgroundMode === "inherit" and no padding/position is set,
 * unless `clearContainerTintOnInherit` is enabled (which clears residual inner wrapper tints
 * so transparent PNGs naturally inherit the surrounding section background).
 */
export function resolveImageFrameStyle(
  raw?: ImagePresentationConfig | null,
  options?: {
    isMobile?: boolean;
    baseStyle?: CSSProperties;
    /** When true, explicitly sets transparent background in inherit mode so residual wrapper tints never block section background inheritance. */
    clearContainerTintOnInherit?: boolean;
  }
): CSSProperties | undefined {
  const baseStyle = options?.baseStyle;
  const eff = getEffectiveFrameBackgroundForViewport(raw, Boolean(options?.isMobile));
  const hasCustomMode = eff.mode !== "inherit";
  const hasCustomPadding = eff.paddingPx !== undefined;
  const hasCustomPosition = eff.framePosition !== "center";
  const shouldClearTint =
    Boolean(options?.clearContainerTintOnInherit) && eff.mode === "inherit";

  if (!hasCustomMode && !hasCustomPadding && !hasCustomPosition && !shouldClearTint) {
    return baseStyle;
  }

  const style: CSSProperties = { ...(baseStyle || {}) };
  let hasOpaqueCustomFrame = false;

  if (shouldClearTint) {
    style.backgroundColor = "transparent";
    style.backgroundImage = "none";
  } else if (eff.mode === "theme") {
    const def = WEBSITE_THEME_BACKGROUNDS[eff.themeBackground] || WEBSITE_THEME_BACKGROUNDS["store-light"];
    style.backgroundColor = def.hex;
    style.backgroundImage = "none";
    hasOpaqueCustomFrame = true;
  } else if (eff.mode === "white") {
    style.backgroundColor = "#ffffff";
    style.backgroundImage = "none";
    hasOpaqueCustomFrame = true;
  } else if (eff.mode === "transparent") {
    style.backgroundColor = "transparent";
    style.backgroundImage = "none";
  } else if (eff.mode === "custom") {
    const validHex = normalizeHexColor(eff.backgroundColor);
    if (validHex) {
      style.backgroundColor = validHex;
      style.backgroundImage = "none";
      hasOpaqueCustomFrame = true;
    }
  } else if (eff.mode === "gradient") {
    const validGrad = sanitizeCssGradient(eff.backgroundGradient);
    if (validGrad) {
      style.backgroundColor = "transparent";
      style.backgroundImage = validGrad;
      hasOpaqueCustomFrame = true;
    }
  }

  if (hasOpaqueCustomFrame) {
    style.overflow = "hidden";
  }

  if (hasCustomPadding && eff.paddingPx !== undefined) {
    style.padding = `${eff.paddingPx}px`;
    style.boxSizing = "border-box";
  }

  if (hasCustomPosition) {
    const align = resolveImageFrameAlignment(eff.framePosition);
    style.display = "flex";
    style.justifyContent = align.justifyContent;
    style.alignItems = align.alignItems;
  }

  return style;
}

/**
 * Computes safe mix-blend-mode for an image based on explicit backdropBlend, active cutout,
 * frame background mode, and effective surface luminance so page CSS `mix-blend-mode: multiply`
 * never turns products black on dark sections/frames or color-tints transparent PNGs.
 */
export function resolveImageMixBlendMode(
  raw?: ImagePresentationConfig | NormalizedImagePresentation | null,
  options?: { isMobile?: boolean; sectionBackground?: string }
): CSSProperties["mixBlendMode"] | undefined {
  const surface = resolveEffectiveSurfaceBehindImage(raw, options);
  if (!raw || typeof raw !== "object") {
    // On dark sections (e.g. black #000000 hero), ensure any stylesheet `mix-blend-mode: multiply`
    // can never make a product invisible.
    return surface.isDark ? "normal" : undefined;
  }
  const n = normalizeImagePresentation(raw);
  const eff = getEffectiveFrameBackgroundForViewport(n, Boolean(options?.isMobile));

  if (n.backdropBlend === "cutout" || n.backdropBlend === "none") {
    return "normal";
  }
  if (n.backdropBlend === "multiply") {
    // Prevent invisible product if user switched frame/section to dark while multiply was selected
    return surface.isDark ? "normal" : "multiply";
  }
  if (n.backdropBlend === "screen") {
    return surface.isDark ? "screen" : "normal";
  }
  if (n.backdropBlend === "auto") {
    const detRgb = hexToRgb(n.detectedBackdropHex);
    const detLum = detRgb ? rgbLuminance(detRgb[0], detRgb[1], detRgb[2]) : undefined;
    // Only apply multiply automatically for truly pure/near-white backdrops (#FAFAFA-#FFFFFF, luma >= 0.98);
    // light grey (#F5F5F7, luma ~0.962) would darken into a visible grey box over pastel/tinted tiles!
    if (!surface.isDark && (detLum === undefined || detLum >= 0.98)) {
      return "multiply";
    }
    if (surface.isDark && detLum !== undefined && detLum <= 0.12) {
      return "screen";
    }
    return "normal";
  }
  // Protect transparent PNGs and non-white custom/gradient/theme/dark frames from stylesheet
  // `mix-blend-mode: multiply`, which would otherwise turn products black on dark surfaces
  // or tint white/silver highlights into custom/gradient frame colours.
  if (
    surface.isDark ||
    eff.mode === "transparent" ||
    eff.mode === "custom" ||
    eff.mode === "gradient" ||
    (eff.mode === "theme" && eff.themeBackground !== "page-white")
  ) {
    return "normal";
  }
  return undefined;
}

/**
 * Computes aspect-ratio-safe CSS inline styles for any CMS-managed image element.
 * Returns `baseStyle` untouched when default on light surfaces so existing public images render identically.
 */
export function resolveImagePresentationStyle(
  raw?: ImagePresentationConfig | null,
  options?: {
    isMobile?: boolean;
    defaultFit?: ImagePresentationFit;
    defaultPosition?: string;
    sectionBackground?: string;
    baseStyle?: CSSProperties;
  }
): CSSProperties | undefined {
  const baseStyle = options?.baseStyle;
  const isMobile = Boolean(options?.isMobile);
  const resolvedBlend = resolveImageMixBlendMode(raw, {
    isMobile,
    sectionBackground: options?.sectionBackground,
  });

  if (!raw || !hasCustomImagePresentation(raw, "any")) {
    if (resolvedBlend) {
      return { ...(baseStyle || {}), mixBlendMode: resolvedBlend };
    }
    return baseStyle;
  }
  const n = normalizeImagePresentation(raw);
  const effFrame = getEffectiveFrameBackgroundForViewport(n, isMobile);

  const scale = isMobile ? n.mobileScale : n.desktopScale;
  const offsetX = isMobile ? n.mobileOffsetX : n.desktopOffsetX;
  const offsetY = isMobile ? n.mobileOffsetY : n.desktopOffsetY;
  const widthPct = isMobile ? n.mobileWidthPct : n.desktopWidthPct;
  const maxHeightPx = isMobile ? n.mobileMaxHeightPx : n.desktopMaxHeightPx;

  const hasImgSpecificChange =
    scale !== IMG_SCALE_DEFAULT ||
    offsetX !== IMG_OFFSET_DEFAULT ||
    offsetY !== IMG_OFFSET_DEFAULT ||
    widthPct !== undefined ||
    maxHeightPx !== undefined ||
    n.objectFit !== undefined ||
    n.aspectRatio !== undefined ||
    effFrame.framePosition !== "center" ||
    resolvedBlend !== undefined;

  if (!hasImgSpecificChange) {
    return baseStyle;
  }

  const effectiveFit = n.objectFit || options?.defaultFit;
  const style: CSSProperties = { ...(baseStyle || {}) };

  if (resolvedBlend) {
    style.mixBlendMode = resolvedBlend;
  }

  if (effectiveFit === "natural") {
    style.objectFit = "none";
  } else if (effectiveFit === "cover" || effectiveFit === "contain") {
    style.objectFit = effectiveFit;
  }

  // When explicit Object Fit: Cover is selected, ensure the <img> fills its frame box so
  // CSS `object-fit: cover` and cover `object-position` pan visibly rather than staying auto-height.
  if (n.objectFit === "cover") {
    style.width = widthPct !== undefined ? `${widthPct}%` : "100%";
    style.height = maxHeightPx !== undefined ? `${maxHeightPx}px` : "100%";
  }

  if (effFrame.framePosition !== "center") {
    const align = resolveImageFrameAlignment(effFrame.framePosition);
    style.objectPosition = align.objectPosition;
    // Override any stylesheet `margin-inline: auto` that would otherwise lock flex children to center
    if (
      effFrame.framePosition === "left" ||
      effFrame.framePosition === "top-left" ||
      effFrame.framePosition === "bottom-left"
    ) {
      style.marginLeft = 0;
      style.marginRight = "auto";
    } else if (
      effFrame.framePosition === "right" ||
      effFrame.framePosition === "top-right" ||
      effFrame.framePosition === "bottom-right"
    ) {
      style.marginLeft = "auto";
      style.marginRight = 0;
    }
  }

  if (widthPct !== undefined) {
    style.width = `${widthPct}%`;
    if (
      effFrame.framePosition === "center" ||
      effFrame.framePosition === "top" ||
      effFrame.framePosition === "bottom"
    ) {
      style.marginInline = "auto";
    }
  }
  if (maxHeightPx !== undefined) {
    style.maxHeight = `${maxHeightPx}px`;
  }
  if (n.aspectRatio && n.aspectRatio !== "auto") {
    style.aspectRatio = n.aspectRatio.replace("/", " / ");
  }

  const hasScaleOrOffset =
    scale !== IMG_SCALE_DEFAULT || offsetX !== IMG_OFFSET_DEFAULT || offsetY !== IMG_OFFSET_DEFAULT;

  if (hasScaleOrOffset) {
    if (effectiveFit === "cover") {
      const posX = Math.min(100, Math.max(0, 50 + offsetX));
      const posY = Math.min(100, Math.max(0, 50 + offsetY));
      style.objectPosition = `${posX}% ${posY}%`;
      if (scale !== IMG_SCALE_DEFAULT) {
        style.transform = `scale(${Number((scale / 100).toFixed(4))})`;
        style.transformOrigin = `${posX}% ${posY}%`;
      }
    } else {
      const transforms: string[] = [];
      if (offsetX !== 0 || offsetY !== 0) {
        transforms.push(`translate3d(${offsetX}%, ${offsetY}%, 0)`);
      }
      if (scale !== IMG_SCALE_DEFAULT) {
        transforms.push(`scale(${Number((scale / 100).toFixed(4))})`);
      }
      if (transforms.length > 0) {
        style.transform = transforms.join(" ");
        style.transformOrigin =
          effFrame.framePosition !== "center"
            ? resolveImageFrameAlignment(effFrame.framePosition).objectPosition
            : options?.defaultPosition || "center center";
      }
    }
  }

  return style;
}

export interface ImageBackdropInspection {
  status: "transparent" | "solid-opaque" | "photo-opaque" | "unknown";
  detectedHex?: string;
  reason: string;
}

/**
 * Inspects an image URL's border/corner pixels (non-destructive, CORS-safe) to give
 * administrators honest guidance about whether the source asset has real alpha transparency
 * or a baked-in opaque backdrop that requires matching or a transparent PNG/WebP replacement.
 */
export function inspectImageBackdrop(imageUrl?: string | null): Promise<ImageBackdropInspection> {
  if (!imageUrl || typeof window === "undefined") {
    return Promise.resolve({
      status: "unknown",
      reason: "No image loaded yet.",
    });
  }

  const lower = imageUrl.toLowerCase().split("?")[0];
  const isJpegExt = /\.(jpe?g)$/.test(lower);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const finish = (result: ImageBackdropInspection) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      finish({
        status: isJpegExt ? "photo-opaque" : "unknown",
        reason: isJpegExt
          ? "JPEG images do not carry transparency — frame background adjusts the space around the photo."
          : "Could not sample image transparency automatically.",
      });
    }, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = Math.min(64, img.naturalWidth || 64);
        const h = Math.min(64, img.naturalHeight || 64);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          finish({
            status: isJpegExt ? "photo-opaque" : "unknown",
            reason: "Canvas inspection unavailable in this browser.",
          });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const pts: Array<[number, number]> = [
          [1, 1],
          [w - 2, 1],
          [1, h - 2],
          [w - 2, h - 2],
          [Math.floor(w / 2), 1],
          [Math.floor(w / 2), h - 2],
          [1, Math.floor(h / 2)],
          [w - 2, Math.floor(h / 2)],
        ];
        const samples = pts.map(([x, y]) => ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data);
        const transparentCount = samples.filter((d) => d[3] < 235).length;

        if (transparentCount >= 2) {
          finish({
            status: "transparent",
            reason:
              "Transparent source asset detected — the selected frame or section background shows cleanly behind the subject.",
          });
          return;
        }

        // Check if corner pixels share a near-uniform baked solid background colour
        const corners = samples.slice(0, 4);
        const avgR = Math.round(corners.reduce((a, d) => a + d[0], 0) / 4);
        const avgG = Math.round(corners.reduce((a, d) => a + d[1], 0) / 4);
        const avgB = Math.round(corners.reduce((a, d) => a + d[2], 0) / 4);
        const maxDrift = Math.max(
          ...corners.map((d) => Math.max(Math.abs(d[0] - avgR), Math.abs(d[1] - avgG), Math.abs(d[2] - avgB)))
        );

        const toHex = (n: number) => n.toString(16).padStart(2, "0");
        const detectedHex = `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`.toLowerCase();

        if (maxDrift <= 18) {
          finish({
            status: "solid-opaque",
            detectedHex,
            reason: `Opaque solid backdrop (${detectedHex.toUpperCase()}) baked into source photo. Changing frame colour will not erase pixels inside the photo — match the frame to ${detectedHex.toUpperCase()} for clean blending, or upload a transparent PNG/WebP cut-out.`,
          });
          return;
        }

        finish({
          status: "photo-opaque",
          reason:
            "Opaque full-frame photograph (no transparency). Background settings style the surrounding frame & padding without applying CSS filters or altering product colours. For a cut-out look, upload a transparent PNG/WebP.",
        });
      } catch {
        finish({
          status: isJpegExt ? "photo-opaque" : "unknown",
          reason: isJpegExt
            ? "JPEG source file has an opaque background baked in — match the frame background around it or replace with a transparent PNG/WebP."
            : "Cross-origin image pixels cannot be inspected directly. If this image has a baked solid backdrop, match the frame colour or upload a transparent PNG/WebP.",
        });
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish({
        status: "unknown",
        reason: "Image preview could not be inspected.",
      });
    };

    img.src = imageUrl;
  });
}

const PreviewViewportContext = createContext<"desktop" | "mobile" | null>(null);

/**
 * Wraps Admin Desktop/Mobile preview frames so every nested Store, Category, Homepage,
 * and Product renderer automatically receives the active preview viewport without prop drilling.
 */
export function PreviewViewportProvider({
  device,
  children,
}: {
  device: "desktop" | "mobile" | "none" | null;
  children: ReactNode;
}) {
  const val = device === "desktop" || device === "mobile" ? device : null;
  return createElement(PreviewViewportContext.Provider, { value: val }, children);
}

/**
 * Shared SSR-safe responsive mobile viewport hook (<= 768px) for CMS image presentation.
 * Automatically honors an enclosing `PreviewViewportProvider` when inside Admin previews.
 */
export function useIsMobileViewport(): boolean {
  const previewOverride = useContext(PreviewViewportContext);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(max-width: 768px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 768px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (previewOverride === "mobile") return true;
  if (previewOverride === "desktop") return false;
  return isMobile;
}
