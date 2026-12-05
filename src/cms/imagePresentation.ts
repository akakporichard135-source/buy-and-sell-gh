import { useEffect, useState, type CSSProperties } from "react";
import type { ImagePresentationConfig, ImagePresentationFit, ImagePresentationAspect } from "./types";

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

export type ImagePresentationPreset = "hero" | "banner" | "card" | "editorial" | "product";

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
  };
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
    n.desktopMaxHeightPx !== undefined;
  const mobileChanged =
    n.mobileScale !== IMG_SCALE_DEFAULT ||
    n.mobileOffsetX !== IMG_OFFSET_DEFAULT ||
    n.mobileOffsetY !== IMG_OFFSET_DEFAULT ||
    n.mobileWidthPct !== undefined ||
    n.mobileMaxHeightPx !== undefined;
  const sharedChanged = n.objectFit !== undefined || n.aspectRatio !== undefined;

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
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Computes aspect-ratio-safe CSS inline styles for any CMS-managed image.
 * Returns `undefined` when untouched so existing public images render identically.
 */
export function resolveImagePresentationStyle(
  raw?: ImagePresentationConfig | null,
  options?: {
    isMobile?: boolean;
    defaultFit?: ImagePresentationFit;
    defaultPosition?: string;
    baseStyle?: CSSProperties;
  }
): CSSProperties | undefined {
  const baseStyle = options?.baseStyle;
  if (!raw || !hasCustomImagePresentation(raw, "any")) {
    return baseStyle;
  }
  const n = normalizeImagePresentation(raw);
  const isMobile = Boolean(options?.isMobile);

  const scale = isMobile ? n.mobileScale : n.desktopScale;
  const offsetX = isMobile ? n.mobileOffsetX : n.desktopOffsetX;
  const offsetY = isMobile ? n.mobileOffsetY : n.desktopOffsetY;
  const widthPct = isMobile ? n.mobileWidthPct : n.desktopWidthPct;
  const maxHeightPx = isMobile ? n.mobileMaxHeightPx : n.desktopMaxHeightPx;

  const effectiveFit = n.objectFit || options?.defaultFit;
  const style: CSSProperties = { ...(baseStyle || {}) };

  if (effectiveFit === "natural") {
    style.objectFit = "none";
  } else if (effectiveFit === "cover" || effectiveFit === "contain") {
    style.objectFit = effectiveFit;
  }

  if (widthPct !== undefined) {
    style.width = `${widthPct}%`;
    style.marginInline = "auto";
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
        style.transformOrigin = options?.defaultPosition || "center center";
      }
    }
  }

  return style;
}

/**
 * Shared SSR-safe responsive mobile viewport hook (<= 768px) for CMS image presentation.
 */
export function useIsMobileViewport(): boolean {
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

  return isMobile;
}
