import { useEffect, useState } from "react";
import {
  analyzeImageBackdropInBrowser,
  hexToRgb,
  isDarkCssSurface,
  parseSectionBackgroundCss,
  rgbLuminance,
  type BackdropAnalysis,
} from "../../cms/imageBackgroundProcessor";

export interface OverlayRegionAnalysis {
  meanLuminance: number;
  stdDev: number;
  darkPixelRatio: number;
  lightPixelRatio: number;
  sampleCount: number;
}

export type AdaptiveContrastReason =
  | "pixel-dark-top"
  | "pixel-light-top"
  | "pixel-busy-dark"
  | "pixel-busy-light"
  | "solid-bg-override"
  | "configured-fallback";

export interface AdaptiveOverlayContrastResult {
  /** Effective ink polarity: "dark" = white text on dark surface; "light" = dark charcoal text on light surface */
  effectiveTheme: "light" | "dark";
  scrimStrength: "none" | "soft" | "strong";
  scrimCss?: string;
  reason: AdaptiveContrastReason;
}

const DARK_SCRIM_SOFT =
  "linear-gradient(180deg, rgba(10, 10, 14, 0.76) 0%, rgba(10, 10, 14, 0.44) 54%, rgba(10, 10, 14, 0) 100%)";
const DARK_SCRIM_STRONG =
  "linear-gradient(180deg, rgba(10, 10, 14, 0.94) 0%, rgba(10, 10, 14, 0.80) 48%, rgba(10, 10, 14, 0.34) 78%, rgba(10, 10, 14, 0) 100%)";
const LIGHT_SCRIM_SOFT =
  "linear-gradient(180deg, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.48) 54%, rgba(255, 255, 255, 0) 100%)";
const LIGHT_SCRIM_STRONG =
  "linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(255, 255, 255, 0.84) 48%, rgba(255, 255, 255, 0.36) 78%, rgba(255, 255, 255, 0) 100%)";

/**
 * Pure, unit-testable pixel analyzer for the top copy zone of an overlay Store card.
 * Accounts for `object-fit: cover` aspect cropping and composites semi-transparent pixels
 * over the card's actual fallback background color before computing luminance statistics.
 */
export function analyzeCardOverlayRegionFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: {
    cardAspect?: number;
    objectFit?: "cover" | "contain" | "natural";
    objectPosition?: string;
    topBandRatio?: number;
    fallbackBgHex?: string;
  }
): OverlayRegionAnalysis {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return {
      meanLuminance: 0.5,
      stdDev: 0,
      darkPixelRatio: 0,
      lightPixelRatio: 0,
      sampleCount: 0,
    };
  }

  const cardAspect = options?.cardAspect ?? 400 / 500;
  const objectFit = options?.objectFit ?? "cover";
  const objectPosition = (options?.objectPosition || "center bottom").toLowerCase();
  const topBandRatio = Math.min(0.75, Math.max(0.2, options?.topBandRatio ?? 0.44));
  const bgRgb = hexToRgb(options?.fallbackBgHex) || [255, 255, 255];

  let cropX = 0;
  let cropY = 0;
  let cropW = width;
  let cropH = height;

  if (objectFit === "cover") {
    const imgAspect = width / height;
    if (imgAspect > cardAspect * 1.01) {
      // Image wider than portrait card -> horizontally cropped
      cropW = Math.max(1, Math.round(height * cardAspect));
      cropX = objectPosition.includes("left")
        ? 0
        : objectPosition.includes("right")
        ? width - cropW
        : Math.round((width - cropW) / 2);
    } else if (imgAspect < cardAspect * 0.99) {
      // Image taller than card -> vertically cropped
      cropH = Math.max(1, Math.round(width / cardAspect));
      cropY = objectPosition.includes("top")
        ? 0
        : objectPosition.includes("bottom")
        ? height - cropH
        : Math.round((height - cropH) / 2);
    }
  }

  // Sample the top band where eyebrow, title, subtitle, and price render
  const bandStartY = Math.max(0, cropY);
  const bandEndY = Math.min(height, cropY + Math.max(1, Math.round(cropH * topBandRatio)));
  const bandStartX = Math.max(0, cropX);
  const bandEndX = Math.min(width, cropX + cropW);

  const stepX = Math.max(1, Math.floor((bandEndX - bandStartX) / 40));
  const stepY = Math.max(1, Math.floor((bandEndY - bandStartY) / 24));

  let sum = 0;
  let sumSq = 0;
  let darkCount = 0;
  let lightCount = 0;
  let count = 0;

  for (let y = bandStartY; y < bandEndY; y += stepY) {
    for (let x = bandStartX; x < bandEndX; x += stepX) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3] / 255;
      const r = data[idx] * a + bgRgb[0] * (1 - a);
      const g = data[idx + 1] * a + bgRgb[1] * (1 - a);
      const b = data[idx + 2] * a + bgRgb[2] * (1 - a);
      const lum = rgbLuminance(r, g, b);
      sum += lum;
      sumSq += lum * lum;
      if (lum < 0.42) darkCount++;
      if (lum > 0.72) lightCount++;
      count++;
    }
  }

  if (count === 0) {
    return {
      meanLuminance: rgbLuminance(bgRgb[0], bgRgb[1], bgRgb[2]),
      stdDev: 0,
      darkPixelRatio: 0,
      lightPixelRatio: 0,
      sampleCount: 0,
    };
  }

  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  return {
    meanLuminance: Number(mean.toFixed(4)),
    stdDev: Number(Math.sqrt(variance).toFixed(4)),
    darkPixelRatio: Number((darkCount / count).toFixed(4)),
    lightPixelRatio: Number((lightCount / count).toFixed(4)),
    sampleCount: count,
  };
}

/**
 * Deterministic contrast resolver guaranteeing WCAG-legible typography over any Store card
 * background color or full-bleed product photograph (fixes dark text on dark photos such as
 * MacBook Pro 14", white text on white JPGs such as AirPods Pro 3 / iPad Air / Special Offers,
 * and busy backgrounds such as Showroom / Accessories / Power & Workspace).
 */
export function resolveAdaptiveOverlayCardContrast(params: {
  configuredTheme?: "light" | "dark";
  backgroundColor?: string;
  hasOverlayImage?: boolean;
  regionAnalysis?: OverlayRegionAnalysis | null;
}): AdaptiveOverlayContrastResult {
  const configured: "light" | "dark" = params.configuredTheme === "dark" ? "dark" : "light";
  const hasImage = Boolean(params.hasOverlayImage);
  const analysis = params.regionAnalysis;

  // 1. Pixel-verified top copy region takes priority when available
  if (hasImage && analysis && analysis.sampleCount > 0) {
    const { meanLuminance, stdDev, darkPixelRatio, lightPixelRatio } = analysis;

    // Predominantly dark top region -> white typography + dark readability scrim
    if (meanLuminance < 0.44 || (darkPixelRatio >= 0.62 && meanLuminance < 0.52)) {
      const isBusy = stdDev >= 0.14 || lightPixelRatio >= 0.12;
      return {
        effectiveTheme: "dark",
        scrimStrength: isBusy ? "strong" : "soft",
        scrimCss: isBusy ? DARK_SCRIM_STRONG : DARK_SCRIM_SOFT,
        reason: isBusy ? "pixel-busy-dark" : "pixel-dark-top",
      };
    }

    // Predominantly bright/light top region -> dark charcoal typography
    if (meanLuminance > 0.62 && darkPixelRatio < 0.28) {
      const isBusy = stdDev >= 0.11 || darkPixelRatio >= 0.025;
      return {
        effectiveTheme: "light",
        scrimStrength: isBusy ? "strong" : "none",
        scrimCss: isBusy ? LIGHT_SCRIM_STRONG : undefined,
        reason: isBusy ? "pixel-busy-light" : "pixel-light-top",
      };
    }

    // Mixed / mid-tone / high-contrast busy top zone -> pick higher-contrast polarity + strong scrim
    const useDarkInk = meanLuminance >= 0.53;
    if (useDarkInk) {
      return {
        effectiveTheme: "light",
        scrimStrength: "strong",
        scrimCss: LIGHT_SCRIM_STRONG,
        reason: "pixel-busy-light",
      };
    }
    return {
      effectiveTheme: "dark",
      scrimStrength: "strong",
      scrimCss: DARK_SCRIM_STRONG,
      reason: "pixel-busy-dark",
    };
  }

  // 2. Synchronous fallback before pixels load (or if external third-party URL blocks CORS):
  // Respect an explicit dark solid backgroundColor even if card.theme was left as "light"
  if (params.backgroundColor && params.backgroundColor.trim() !== "") {
    const bgIsDark = isDarkCssSurface(params.backgroundColor);
    const derivedTheme: "light" | "dark" = bgIsDark ? "dark" : "light";
    if (derivedTheme !== configured) {
      return {
        effectiveTheme: derivedTheme,
        scrimStrength: hasImage ? "soft" : "none",
        scrimCss: hasImage ? (derivedTheme === "dark" ? DARK_SCRIM_SOFT : LIGHT_SCRIM_SOFT) : undefined,
        reason: "solid-bg-override",
      };
    }
  }

  return {
    effectiveTheme: configured,
    scrimStrength: hasImage ? "soft" : "none",
    scrimCss: hasImage ? (configured === "dark" ? DARK_SCRIM_SOFT : LIGHT_SCRIM_SOFT) : undefined,
    reason: "configured-fallback",
  };
}

/**
 * Simple solid-surface theme helper for non-overlay cards (e.g. BentoMiniCard, Help cards)
 * so dark custom backgroundColors always receive light ink and light colors receive dark ink.
 */
export function resolveSolidCardTheme(
  configuredTheme?: "light" | "dark",
  backgroundColor?: string
): "light" | "dark" {
  if (backgroundColor && backgroundColor.trim() !== "") {
    return isDarkCssSurface(backgroundColor) ? "dark" : "light";
  }
  return configuredTheme === "dark" ? "dark" : "light";
}

const overlayAnalysisCache = new Map<string, OverlayRegionAnalysis | null>();

async function inspectOverlayImageInBrowser(
  imageUrl: string,
  options: {
    cardAspect: number;
    objectFit: "cover" | "contain" | "natural";
    objectPosition: string;
    fallbackBgHex: string;
  }
): Promise<OverlayRegionAnalysis | null> {
  const cacheKey = `${imageUrl}|${options.cardAspect}|${options.objectFit}|${options.objectPosition}|${options.fallbackBgHex}`;
  if (overlayAnalysisCache.has(cacheKey)) {
    return overlayAnalysisCache.get(cacheKey) ?? null;
  }
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  const result = await new Promise<OverlayRegionAnalysis | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (!natW || !natH) {
          resolve(null);
          return;
        }
        const scale = Math.min(1, 160 / Math.max(natW, natH));
        const w = Math.max(8, Math.round(natW * scale));
        const h = Math.max(8, Math.round(natH * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        resolve(
          analyzeCardOverlayRegionFromPixels(imageData.data, w, h, {
            cardAspect: options.cardAspect,
            objectFit: options.objectFit,
            objectPosition: options.objectPosition,
            fallbackBgHex: options.fallbackBgHex,
          })
        );
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });

  overlayAnalysisCache.set(cacheKey, result);
  return result;
}

/**
 * React hook used by Store overlay cards (Shelf 1 Vibrant cards & Shelves 2–6 Editorial tiles)
 * to automatically verify top-copy pixel luminance and switch ink + readability scrim whenever
 * a dark photo is placed in a light card or a white photo is placed in a dark card.
 */
export function useAdaptiveOverlayCardContrast(params: {
  imageUrl?: string;
  configuredTheme?: "light" | "dark";
  backgroundColor?: string;
  objectFit?: "cover" | "contain" | "natural";
  objectPosition?: string;
  cardAspect?: number;
}): AdaptiveOverlayContrastResult {
  const cleanUrl = (params.imageUrl || "").trim();
  const parsedBg = parseSectionBackgroundCss(
    params.backgroundColor || (params.configuredTheme === "dark" ? "#0b0b0d" : "#ffffff")
  );
  const objectFit = params.objectFit || "cover";
  const objectPosition = params.objectPosition || "center bottom";
  const cardAspect = params.cardAspect ?? 400 / 500;
  const fallbackBgHex = parsedBg.representativeHex || (params.configuredTheme === "dark" ? "#0b0b0d" : "#ffffff");
  const cacheKey = cleanUrl
    ? `${cleanUrl}|${cardAspect}|${objectFit}|${objectPosition}|${fallbackBgHex}`
    : "";

  const [regionAnalysis, setRegionAnalysis] = useState<OverlayRegionAnalysis | null>(() =>
    cacheKey && overlayAnalysisCache.has(cacheKey) ? overlayAnalysisCache.get(cacheKey) ?? null : null
  );

  useEffect(() => {
    if (!cleanUrl) {
      setRegionAnalysis(null);
      return;
    }
    if (overlayAnalysisCache.has(cacheKey)) {
      setRegionAnalysis(overlayAnalysisCache.get(cacheKey) ?? null);
      return;
    }
    let cancelled = false;
    void inspectOverlayImageInBrowser(cleanUrl, {
      cardAspect,
      objectFit,
      objectPosition,
      fallbackBgHex,
    }).then((res) => {
      if (!cancelled) {
        setRegionAnalysis(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, cleanUrl, cardAspect, objectFit, objectPosition, fallbackBgHex]);

  return resolveAdaptiveOverlayCardContrast({
    configuredTheme: params.configuredTheme,
    backgroundColor: params.backgroundColor,
    hasOverlayImage: Boolean(cleanUrl),
    regionAnalysis,
  });
}

const familyBlendCache = new Map<string, "multiply" | "normal">();

/**
 * Prevents off-white/grey-tinted PNGs in the Store top Product Family Strip from darkening
 * into grey rectangles under unconditional CSS `mix-blend-mode: multiply`, while still
 * allowing pure `#FAFAFA–#FFFFFF` JPEG studio cutouts to dissolve naturally into `#f5f5f7`.
 */
export function resolveSmartLightStripBlend(analysis: BackdropAnalysis | null): "multiply" | "normal" {
  if (!analysis) return "normal";
  if (analysis.suitability === "already-transparent") return "normal";
  if (
    (analysis.suitability === "uniform-solid" || analysis.suitability === "soft-gradient") &&
    analysis.backdropLuminance !== undefined &&
    analysis.backdropLuminance >= 0.965
  ) {
    return "multiply";
  }
  return "normal";
}

export function useSmartLightStripBlend(imageUrl?: string, explicitBlend?: string): "multiply" | "normal" | undefined {
  const cleanUrl = (imageUrl || "").trim();
  const [blend, setBlend] = useState<"multiply" | "normal">(() =>
    cleanUrl && familyBlendCache.has(cleanUrl) ? familyBlendCache.get(cleanUrl)! : "normal"
  );

  useEffect(() => {
    if (explicitBlend || !cleanUrl) return;
    if (familyBlendCache.has(cleanUrl)) {
      setBlend(familyBlendCache.get(cleanUrl)!);
      return;
    }
    let cancelled = false;
    void analyzeImageBackdropInBrowser(cleanUrl).then((res) => {
      const next = resolveSmartLightStripBlend(res);
      familyBlendCache.set(cleanUrl, next);
      if (!cancelled) setBlend(next);
    });
    return () => {
      cancelled = true;
    };
  }, [cleanUrl, explicitBlend]);

  if (explicitBlend) return undefined;
  return blend;
}
