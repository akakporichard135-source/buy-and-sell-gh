import type { CSSProperties } from "react";
import type {
  HomepageMediaFit,
  ImagePresentationConfig,
  ResponsiveImageTransform,
} from "./types";
import {
  getEffectiveFrameBackgroundForViewport,
  hasCustomImageFrameBackground,
  resolveImageFrameAlignment,
  resolveImageFrameStyle,
  resolveImageMixBlendMode,
  sanitizeImagePresentationForStorage,
} from "./imagePresentation";

export const HERO_IMAGE_SCALE_MIN = 50;
export const HERO_IMAGE_SCALE_MAX = 180;
export const HERO_IMAGE_SCALE_DEFAULT = 100;

export const HERO_IMAGE_OFFSET_MIN = -45;
export const HERO_IMAGE_OFFSET_MAX = 45;
export const HERO_IMAGE_OFFSET_DEFAULT = 0;

export type NormalizedHeroImageTransform = Required<ResponsiveImageTransform>;

export const DEFAULT_HERO_IMAGE_TRANSFORM: NormalizedHeroImageTransform = {
  desktopScale: HERO_IMAGE_SCALE_DEFAULT,
  desktopOffsetX: HERO_IMAGE_OFFSET_DEFAULT,
  desktopOffsetY: HERO_IMAGE_OFFSET_DEFAULT,
  mobileScale: HERO_IMAGE_SCALE_DEFAULT,
  mobileOffsetX: HERO_IMAGE_OFFSET_DEFAULT,
  mobileOffsetY: HERO_IMAGE_OFFSET_DEFAULT,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)));
}

export function normalizeHeroImageTransform(
  raw?: ResponsiveImageTransform | null
): NormalizedHeroImageTransform {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_HERO_IMAGE_TRANSFORM };
  }
  return {
    desktopScale: clampNumber(
      raw.desktopScale,
      HERO_IMAGE_SCALE_MIN,
      HERO_IMAGE_SCALE_MAX,
      HERO_IMAGE_SCALE_DEFAULT
    ),
    desktopOffsetX: clampNumber(
      raw.desktopOffsetX,
      HERO_IMAGE_OFFSET_MIN,
      HERO_IMAGE_OFFSET_MAX,
      HERO_IMAGE_OFFSET_DEFAULT
    ),
    desktopOffsetY: clampNumber(
      raw.desktopOffsetY,
      HERO_IMAGE_OFFSET_MIN,
      HERO_IMAGE_OFFSET_MAX,
      HERO_IMAGE_OFFSET_DEFAULT
    ),
    mobileScale: clampNumber(
      raw.mobileScale,
      HERO_IMAGE_SCALE_MIN,
      HERO_IMAGE_SCALE_MAX,
      HERO_IMAGE_SCALE_DEFAULT
    ),
    mobileOffsetX: clampNumber(
      raw.mobileOffsetX,
      HERO_IMAGE_OFFSET_MIN,
      HERO_IMAGE_OFFSET_MAX,
      HERO_IMAGE_OFFSET_DEFAULT
    ),
    mobileOffsetY: clampNumber(
      raw.mobileOffsetY,
      HERO_IMAGE_OFFSET_MIN,
      HERO_IMAGE_OFFSET_MAX,
      HERO_IMAGE_OFFSET_DEFAULT
    ),
  };
}

export function hasCustomHeroImageTransform(
  raw?: ResponsiveImageTransform | null,
  viewport: "desktop" | "mobile" | "any" = "any"
): boolean {
  const n = normalizeHeroImageTransform(raw);
  const desktopChanged =
    n.desktopScale !== HERO_IMAGE_SCALE_DEFAULT ||
    n.desktopOffsetX !== HERO_IMAGE_OFFSET_DEFAULT ||
    n.desktopOffsetY !== HERO_IMAGE_OFFSET_DEFAULT;
  const mobileChanged =
    n.mobileScale !== HERO_IMAGE_SCALE_DEFAULT ||
    n.mobileOffsetX !== HERO_IMAGE_OFFSET_DEFAULT ||
    n.mobileOffsetY !== HERO_IMAGE_OFFSET_DEFAULT;

  if (viewport === "desktop") return desktopChanged;
  if (viewport === "mobile") return mobileChanged;
  return desktopChanged || mobileChanged;
}

/**
 * Preserves ALL ImagePresentationConfig properties (scale, offset, dimensions, objectFit,
 * aspectRatio, and desktop/mobile frame background, gradient, padding & alignment) while
 * stripping default-only payloads down to `undefined` for byte-clean Supabase JSONB storage.
 */
export function sanitizeHeroImageTransformForStorage(
  raw?: ImagePresentationConfig | ResponsiveImageTransform | null
): ImagePresentationConfig | undefined {
  return sanitizeImagePresentationForStorage(raw as ImagePresentationConfig | null | undefined);
}

export function resetHeroImageTransformViewport(
  raw: ImagePresentationConfig | ResponsiveImageTransform | null | undefined,
  viewport: "desktop" | "mobile" | "all"
): ImagePresentationConfig | undefined {
  if (viewport === "all") return undefined;
  const ext = (raw || {}) as ImagePresentationConfig;
  const current = normalizeHeroImageTransform(raw);
  if (viewport === "desktop") {
    return sanitizeImagePresentationForStorage({
      ...ext,
      ...current,
      desktopScale: HERO_IMAGE_SCALE_DEFAULT,
      desktopOffsetX: HERO_IMAGE_OFFSET_DEFAULT,
      desktopOffsetY: HERO_IMAGE_OFFSET_DEFAULT,
      desktopWidthPct: undefined,
      desktopMaxHeightPx: undefined,
      backgroundMode: "inherit",
      themeBackground: undefined,
      backgroundColor: undefined,
      backgroundGradient: undefined,
      backgroundPaddingPx: undefined,
      framePosition: undefined,
    });
  }
  return sanitizeImagePresentationForStorage({
    ...ext,
    ...current,
    mobileScale: HERO_IMAGE_SCALE_DEFAULT,
    mobileOffsetX: HERO_IMAGE_OFFSET_DEFAULT,
    mobileOffsetY: HERO_IMAGE_OFFSET_DEFAULT,
    mobileWidthPct: undefined,
    mobileMaxHeightPx: undefined,
    mobileBackgroundMode: undefined,
    mobileThemeBackground: undefined,
    mobileBackgroundColor: undefined,
    mobileBackgroundGradient: undefined,
    mobileBackgroundPaddingPx: undefined,
    mobileFramePosition: undefined,
  });
}

export function copyDesktopToMobileHeroTransform(
  raw?: ImagePresentationConfig | ResponsiveImageTransform | null
): ImagePresentationConfig | undefined {
  const ext = (raw || {}) as ImagePresentationConfig;
  const current = normalizeHeroImageTransform(raw);
  return sanitizeImagePresentationForStorage({
    ...ext,
    ...current,
    mobileScale: current.desktopScale,
    mobileOffsetX: current.desktopOffsetX,
    mobileOffsetY: current.desktopOffsetY,
    mobileWidthPct: ext.desktopWidthPct,
    mobileMaxHeightPx: ext.desktopMaxHeightPx,
    mobileBackgroundMode: ext.backgroundMode,
    mobileThemeBackground: ext.themeBackground,
    mobileBackgroundColor: ext.backgroundColor,
    mobileBackgroundGradient: ext.backgroundGradient,
    mobileBackgroundPaddingPx: ext.backgroundPaddingPx,
    mobileFramePosition: ext.framePosition,
  });
}

export function resolveAnchorCoords(pos?: string): { x: number; y: number; css: string } {
  switch ((pos || "").trim().toLowerCase()) {
    case "top":
    case "center top":
      return { x: 50, y: 0, css: "center top" };
    case "bottom":
    case "center bottom":
      return { x: 50, y: 100, css: "center bottom" };
    case "left":
    case "left center":
      return { x: 0, y: 50, css: "left center" };
    case "right":
    case "right center":
      return { x: 100, y: 50, css: "right center" };
    case "left top":
      return { x: 0, y: 0, css: "left top" };
    case "right top":
      return { x: 100, y: 0, css: "right top" };
    case "left bottom":
      return { x: 0, y: 100, css: "left bottom" };
    case "right bottom":
      return { x: 100, y: 100, css: "right bottom" };
    case "center":
    case "center center":
      return { x: 50, y: 50, css: "center center" };
    default:
      return { x: 50, y: 100, css: pos?.trim() || "center bottom" };
  }
}

export interface ResolvedHeroImagePresentation {
  style: CSSProperties;
  frameStyle?: CSSProperties;
  hasCustomFrameBackground: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  isCustomized: boolean;
}

/**
 * Computes proportional, aspect-ratio-safe CSS presentation styles for Homepage Hero images.
 * - Strictly preserves aspect ratio via uniform scale() + object-fit (never independent X/Y stretch).
 * - In `contain` mode (default): anchors transform-origin to `mediaPosition` (e.g. `center bottom`)
 *   so scaling up/down never crops the anchored base edge, while independent X/Y offsets translate
 *   smoothly on both axes regardless of container aspect ratio.
 * - In `cover` mode: shifts `object-position` cleanly within 0%..100% and zooms proportionally
 *   around the chosen focal point so full-bleed heroes never expose unintended bare gaps when panned.
 * - When all controls for the active viewport are at default (100% / 0% / 0%), emits zero CSS
 *   transform properties so existing campaigns render identically to before.
 */
export function resolveHeroImagePresentationStyle(params: {
  transform?: ImagePresentationConfig | ResponsiveImageTransform | null;
  isMobile: boolean;
  mediaFit?: HomepageMediaFit;
  mediaPosition?: string;
  mixBlendMode?: "normal" | "multiply";
  sectionBackground?: string;
}): ResolvedHeroImagePresentation {
  const ext = (params.transform || {}) as ImagePresentationConfig;
  const resolvedObjectFit =
    ext.objectFit === "natural"
      ? "none"
      : ext.objectFit === "cover"
      ? "cover"
      : ext.objectFit === "contain"
      ? "contain"
      : params.mediaFit === "cover"
      ? "cover"
      : "contain";
  const mediaFit: HomepageMediaFit = resolvedObjectFit === "cover" ? "cover" : "contain";
  const effFrame = getEffectiveFrameBackgroundForViewport(ext, params.isMobile);
  const frameStyle = resolveImageFrameStyle(ext, { isMobile: params.isMobile });
  const hasCustomFrameBackground = hasCustomImageFrameBackground(
    ext,
    params.isMobile ? "mobile" : "desktop"
  ) || Boolean(frameStyle);

  const anchor = resolveAnchorCoords(
    effFrame.framePosition !== "center"
      ? resolveImageFrameAlignment(effFrame.framePosition).objectPosition
      : params.mediaPosition || (mediaFit === "cover" ? "center" : "bottom")
  );
  const normalized = normalizeHeroImageTransform(params.transform);

  const scale = params.isMobile ? normalized.mobileScale : normalized.desktopScale;
  const offsetX = params.isMobile ? normalized.mobileOffsetX : normalized.desktopOffsetX;
  const offsetY = params.isMobile ? normalized.mobileOffsetY : normalized.desktopOffsetY;
  const widthPct = params.isMobile ? ext.mobileWidthPct : ext.desktopWidthPct;
  const maxHeightPx = params.isMobile ? ext.mobileMaxHeightPx : ext.desktopMaxHeightPx;
  const aspectRatio = ext.aspectRatio && ext.aspectRatio !== "auto" ? ext.aspectRatio.replace("/", " / ") : undefined;

  const hasTransformOnly =
    scale !== HERO_IMAGE_SCALE_DEFAULT ||
    offsetX !== HERO_IMAGE_OFFSET_DEFAULT ||
    offsetY !== HERO_IMAGE_OFFSET_DEFAULT;

  const resolvedBlendOverride = resolveImageMixBlendMode(ext, {
    isMobile: params.isMobile,
    sectionBackground: params.sectionBackground,
  });
  const effectiveMixBlend = resolvedBlendOverride || params.mixBlendMode;

  const isCustomized =
    hasTransformOnly ||
    Boolean(widthPct) ||
    Boolean(maxHeightPx) ||
    Boolean(ext.objectFit) ||
    Boolean(aspectRatio) ||
    Boolean(ext.backdropBlend) ||
    hasCustomFrameBackground;

  const baseStyle: CSSProperties = {
    objectFit: resolvedObjectFit,
    objectPosition: anchor.css,
    ...(effectiveMixBlend ? { mixBlendMode: effectiveMixBlend } : {}),
    ...(widthPct ? { width: `${widthPct}%`, marginInline: "auto" } : {}),
    ...(maxHeightPx ? { maxHeight: `${maxHeightPx}px` } : {}),
    ...(aspectRatio ? { aspectRatio } : {}),
  };

  if (!hasTransformOnly) {
    return {
      style: baseStyle,
      frameStyle,
      hasCustomFrameBackground,
      scale,
      offsetX,
      offsetY,
      isCustomized,
    };
  }

  const scaleFactor = Number((scale / 100).toFixed(4));

  if (mediaFit === "cover") {
    const posX = Math.min(100, Math.max(0, anchor.x + offsetX));
    const posY = Math.min(100, Math.max(0, anchor.y + offsetY));
    const focalCss = `${posX}% ${posY}%`;
    return {
      style: {
        ...baseStyle,
        objectPosition: focalCss,
        ...(scale !== HERO_IMAGE_SCALE_DEFAULT
          ? {
              transform: `scale(${scaleFactor})`,
              transformOrigin: focalCss,
            }
          : {}),
      },
      frameStyle,
      hasCustomFrameBackground,
      scale,
      offsetX,
      offsetY,
      isCustomized: true,
    };
  }

  // `contain` mode: uniform scale anchored to `anchor.css` + independent horizontal & vertical positioning
  const transformParts: string[] = [];
  if (offsetX !== 0 || offsetY !== 0) {
    transformParts.push(`translate3d(${offsetX}%, ${offsetY}%, 0)`);
  }
  if (scale !== HERO_IMAGE_SCALE_DEFAULT) {
    transformParts.push(`scale(${scaleFactor})`);
  }

  return {
    style: {
      ...baseStyle,
      transform: transformParts.join(" "),
      transformOrigin: anchor.css,
    },
    frameStyle,
    hasCustomFrameBackground,
    scale,
    offsetX,
    offsetY,
    isCustomized: true,
  };
}

export function isHeroFramingNearBoundary(params: {
  scale: number;
  offsetX: number;
  offsetY: number;
}): boolean {
  return (
    params.scale > 135 ||
    Math.abs(params.offsetX) > 28 ||
    params.offsetY < -24 ||
    params.offsetY > 28
  );
}
