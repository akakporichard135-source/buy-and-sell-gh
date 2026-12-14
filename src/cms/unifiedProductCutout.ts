import { createElement, useEffect, useState, type ImgHTMLAttributes } from "react";
import {
  analyzeBackdropFromPixels,
  deltaELab,
  hexToRgb,
  parseSectionBackgroundCss,
  removeUniformBackgroundFromImageData,
  rgbToLab,
} from "./imageBackgroundProcessor";
import {
  normalizeImagePresentation,
  resolveEffectiveImageUrl,
  useIsMobileViewport,
} from "./imagePresentation";
import { isBundledTransparentCutout } from "./transparentAssetManifest";
import type { ImagePresentationConfig } from "./types";

const MAX_RUNTIME_CUTOUT_DIM = 1280;
const MAX_CONCURRENT_CUTOUTS = 3;

interface CachedCutoutOutcome {
  url: string;
  wasCutout: boolean;
  detectedHex?: string;
}

const runtimeCutoutCache = new Map<string, CachedCutoutOutcome>();
const inflightCutouts = new Map<string, Promise<CachedCutoutOutcome>>();

let activeWorkers = 0;
const pendingQueue: Array<() => void> = [];

function scheduleCutoutWork<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeWorkers += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeWorkers = Math.max(0, activeWorkers - 1);
          const next = pendingQueue.shift();
          if (next) next();
        });
    };
    if (activeWorkers < MAX_CONCURRENT_CUTOUTS) {
      run();
    } else {
      pendingQueue.push(run);
    }
  });
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      finish(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

function isEligibleForRuntimeCutout(
  url: string,
  presentation?: ImagePresentationConfig | null,
  fit?: "contain" | "cover" | "natural",
  isMobile = false
): boolean {
  const trimmed = (url || "").trim();
  if (!trimmed) return false;
  // Already a bundled transparent studio cutout, data URI, blob URI, or local-media draft
  if (
    isBundledTransparentCutout(trimmed) ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("local-media://")
  ) {
    return false;
  }
  // Never strip backgrounds from full-bleed cover photography (lifestyle scenes, vibrant Store cards, banners)
  const effectiveFit = presentation?.objectFit || fit || "contain";
  if (effectiveFit === "cover") return false;

  // Respect explicit Admin presentation settings:
  // - explicit autoBackgroundMatch === false opt-out
  // - explicit custom cutout already applied (`backdropBlend === "cutout"`)
  // - explicit opaque custom frame (`white`, `custom`, `gradient`, `theme`)
  // Note: legacy auto-populated `backdropBlend: "none"` (saved with `detectedBackdropHex` before
  // runtime cutouts existed) is still unified unless `autoBackgroundMatch === false`.
  if (presentation && typeof presentation === "object") {
    const norm = normalizeImagePresentation(presentation);
    if (norm.autoBackgroundMatch === false) return false;
    if (norm.backdropBlend === "cutout") return false;
    if (norm.backdropBlend === "none" && !norm.detectedBackdropHex) return false;
    const activeBgMode =
      isMobile && norm.mobileBackgroundMode ? norm.mobileBackgroundMode : norm.backgroundMode;
    if (activeBgMode !== "inherit" && activeBgMode !== "transparent") return false;
  }

  return true;
}

/**
 * Performs non-destructive, in-memory pixel backdrop analysis and lossless transparent PNG
 * cutout generation for studio product images (including Supabase owner-uploaded JPEGs/PNGs)
 * whose baked studio background clashes with the surrounding website section.
 *
 * - Never modifies or overwrites the original uploaded asset.
 * - Never alters already-transparent PNGs/WebPs or complex lifestyle/environmental photographs.
 * - Preserves full native sharpness up to 1280px and interior hardware/screen pixels untouched.
 */
async function computeRuntimeUnifiedCutout(
  url: string,
  sectionBackground?: string
): Promise<CachedCutoutOutcome> {
  const parsedSection = parseSectionBackgroundCss(sectionBackground);
  const cacheKey = `${url}::${parsedSection.isDark ? "dark" : "light"}::${parsedSection.representativeHex || "grad"}`;
  const existing = runtimeCutoutCache.get(cacheKey);
  if (existing) return existing;

  // If we already generated a genuine transparent PNG blob for this exact URL on another section, reuse it!
  const anyTransparentKey = `${url}::__transparent__`;
  const existingTransparent = runtimeCutoutCache.get(anyTransparentKey);
  if (existingTransparent) {
    runtimeCutoutCache.set(cacheKey, existingTransparent);
    return existingTransparent;
  }

  const inflight = inflightCutouts.get(cacheKey);
  if (inflight) return inflight;

  const promise = scheduleCutoutWork(async (): Promise<CachedCutoutOutcome> => {
    const fallback: CachedCutoutOutcome = { url, wasCutout: false };
    try {
      const img = await loadCorsImage(url);
      if (!img || !img.naturalWidth || !img.naturalHeight) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      const longest = Math.max(img.naturalWidth, img.naturalHeight);
      const scale = longest > MAX_RUNTIME_CUTOUT_DIM ? MAX_RUNTIME_CUTOUT_DIM / longest : 1;
      const w = Math.max(4, Math.round(img.naturalWidth * scale));
      const h = Math.max(4, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);

      let imgData: ImageData;
      try {
        imgData = ctx.getImageData(0, 0, w, h);
      } catch {
        // CORS-restricted third-party URL — keep original safely
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      const analysis = analyzeBackdropFromPixels(imgData.data, w, h);

      // Already transparent or complex lifestyle scene -> preserve original pixels untouched
      if (
        analysis.suitability === "already-transparent" ||
        !analysis.canAutoRemove ||
        !analysis.detectedHex ||
        !analysis.detectedRgb
      ) {
        const cleanOutcome: CachedCutoutOutcome = {
          url,
          wasCutout: false,
          detectedHex: analysis.detectedHex,
        };
        runtimeCutoutCache.set(cacheKey, cleanOutcome);
        return cleanOutcome;
      }

      // If the image's studio backdrop already visually matches a solid light section surface
      // (ΔE <= 2.4, e.g. #f4f3f7 AirPods on #f5f5f7 Store strip or #ffffff MacBook Neo on #ffffff Mac nav),
      // keep the original pixels untouched to avoid unnecessary re-encoding or white-body over-removal.
      if (!parsedSection.isDark && parsedSection.representativeHex && parsedSection.kind !== "gradient") {
        const sectionRgb = hexToRgb(parsedSection.representativeHex);
        if (sectionRgb) {
          const surfaceDelta = deltaELab(
            rgbToLab(analysis.detectedRgb[0], analysis.detectedRgb[1], analysis.detectedRgb[2]),
            rgbToLab(sectionRgb[0], sectionRgb[1], sectionRgb[2])
          );
          if (surfaceDelta <= 2.4) {
            const matchedOutcome: CachedCutoutOutcome = {
              url,
              wasCutout: false,
              detectedHex: analysis.detectedHex,
            };
            runtimeCutoutCache.set(cacheKey, matchedOutcome);
            return matchedOutcome;
          }
        }
      }

      // Calibrated tight tolerance for uniform studio backdrops:
      // Ultra-uniform light studio backgrounds (uniformity >= 0.92, luma >= 0.90 — including pure white
      // #FFFFFF and studio off-white/lavender #F2F0F5) remove 100% of the rectangle at tolerance 7 while
      // strictly protecting white AirPods cases and silver/white iPhone titanium backs!
      const bgLum = analysis.backdropLuminance ?? 0.95;
      const isUltraUniformLight = analysis.uniformityRatio >= 0.92 && bgLum >= 0.90;
      const tolerance = isUltraUniformLight ? 7 : analysis.suitability === "soft-gradient" ? 18 : 13;

      const result = removeUniformBackgroundFromImageData(imgData.data, w, h, {
        tolerance,
        edgeSoftness: 2,
        preserveContactShadow: !parsedSection.isDark && bgLum >= 0.85,
        allowSoftGradient: true,
      });

      if (
        !result.success ||
        !result.outputData ||
        result.preservedForegroundRatio < 0.12 ||
        result.removedPixelRatio < 0.02
      ) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      // White-subject safety check: verify the central 36% × 36% core was not hollow-erased
      // (protects glossy white AirPods cases, white Apple Pencils, and white chargers on light studio shots).
      const coreX0 = Math.floor(w * 0.32);
      const coreX1 = Math.max(coreX0 + 1, Math.ceil(w * 0.68));
      const coreY0 = Math.floor(h * 0.32);
      const coreY1 = Math.max(coreY0 + 1, Math.ceil(h * 0.68));
      let coreTotal = 0;
      let coreErased = 0;
      for (let y = coreY0; y < coreY1; y += 2) {
        for (let x = coreX0; x < coreX1; x += 2) {
          coreTotal += 1;
          if (result.outputData[(y * w + x) * 4 + 3] < 40) {
            coreErased += 1;
          }
        }
      }
      if (coreTotal > 0 && coreErased / coreTotal > 0.85) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      const outData = new ImageData(new Uint8ClampedArray(result.outputData), w, h);
      ctx.clearRect(0, 0, w, h);
      ctx.putImageData(outData, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      const objectUrl = URL.createObjectURL(blob);
      // Pre-decode off-screen before swapping React state so the image never flashes blank
      await new Promise<void>((resolve) => {
        const pre = new Image();
        pre.onload = () => {
          if (typeof pre.decode === "function") {
            void pre.decode().catch(() => undefined).finally(resolve);
          } else {
            resolve();
          }
        };
        pre.onerror = () => resolve();
        pre.src = objectUrl;
      });
      const cutoutOutcome: CachedCutoutOutcome = {
        url: objectUrl,
        wasCutout: true,
        detectedHex: analysis.detectedHex,
      };
      runtimeCutoutCache.set(cacheKey, cutoutOutcome);
      runtimeCutoutCache.set(anyTransparentKey, cutoutOutcome);
      return cutoutOutcome;
    } catch {
      runtimeCutoutCache.set(cacheKey, fallback);
      return fallback;
    } finally {
      inflightCutouts.delete(cacheKey);
    }
  });

  inflightCutouts.set(cacheKey, promise);
  return promise;
}

/**
 * React hook that returns a seamlessly unified transparent URL for any studio product image:
 * 1. Local bundled assets resolve synchronously to verified `/products/cutouts/*.png` via `resolveEffectiveImageUrl`.
 * 2. Live Supabase owner-uploaded studio JPEGs/PNGs with mismatched solid/soft-gradient backdrops
 *    are non-destructively converted in memory to crisp lossless alpha PNGs without modifying originals.
 * 3. Complex lifestyle photos, already-transparent PNGs, `cover` editorial photos, and Admin-customized
 *    frames are preserved untouched.
 */
export function useUnifiedStudioImageUrl(
  rawUrl?: string | null,
  presentation?: ImagePresentationConfig | null,
  options?: {
    sectionBackground?: string;
    fit?: "contain" | "cover" | "natural";
    isMobile?: boolean;
    enabled?: boolean;
  }
): {
  src: string;
  isUnifiedCutout: boolean;
} {
  const effectiveUrl = resolveEffectiveImageUrl(rawUrl, presentation);
  const isMobile = Boolean(options?.isMobile);
  const fit = options?.fit;
  const sectionBackground = options?.sectionBackground;
  const enabled = options?.enabled !== false;

  const eligible =
    enabled && isEligibleForRuntimeCutout(effectiveUrl, presentation, fit, isMobile);

  const parsedSection = parseSectionBackgroundCss(sectionBackground);
  const cacheKey = `${effectiveUrl}::${parsedSection.isDark ? "dark" : "light"}::${parsedSection.representativeHex || "grad"}`;
  const anyTransparentKey = `${effectiveUrl}::__transparent__`;

  const syncCached = eligible
    ? runtimeCutoutCache.get(anyTransparentKey) || runtimeCutoutCache.get(cacheKey)
    : undefined;

  const [resolved, setResolved] = useState<{ base: string; out: string; cut: boolean }>(() => ({
    base: effectiveUrl,
    out: syncCached?.url || effectiveUrl,
    cut: Boolean(syncCached?.wasCutout || isBundledTransparentCutout(effectiveUrl)),
  }));

  useEffect(() => {
    if (!eligible || !effectiveUrl) {
      setResolved({
        base: effectiveUrl,
        out: effectiveUrl,
        cut: isBundledTransparentCutout(effectiveUrl),
      });
      return;
    }

    const cached = runtimeCutoutCache.get(anyTransparentKey) || runtimeCutoutCache.get(cacheKey);
    if (cached) {
      setResolved({ base: effectiveUrl, out: cached.url, cut: cached.wasCutout });
      return;
    }

    // Reset immediately when src changes so stale previous image never lingers
    setResolved({ base: effectiveUrl, out: effectiveUrl, cut: false });

    let cancelled = false;
    void computeRuntimeUnifiedCutout(effectiveUrl, sectionBackground).then((outcome) => {
      if (!cancelled) {
        setResolved({ base: effectiveUrl, out: outcome.url, cut: outcome.wasCutout });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [eligible, effectiveUrl, sectionBackground, cacheKey, anyTransparentKey]);

  const activeSrc = resolved.base === effectiveUrl ? resolved.out : syncCached?.url || effectiveUrl;
  const isUnifiedCutout =
    resolved.base === effectiveUrl
      ? resolved.cut
      : Boolean(syncCached?.wasCutout || isBundledTransparentCutout(effectiveUrl));

  return { src: activeSrc, isUnifiedCutout };
}

export interface UnifiedStudioImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src?: string | null;
  imagePresentation?: ImagePresentationConfig | null;
  sectionBackground?: string;
  fit?: "contain" | "cover" | "natural";
  disableAutoCutout?: boolean;
}

/**
 * Drop-in `<img>` component for studio product cards, nav strips, and category renderers
 * that unifies both local bundled cutouts and live Supabase owner-uploaded studio assets
 * without ever altering original uploads or applying destructive `mix-blend-mode` filters.
 */
export function UnifiedStudioImg({
  src,
  imagePresentation,
  sectionBackground,
  fit = "contain",
  disableAutoCutout = false,
  ...rest
}: UnifiedStudioImgProps) {
  const isMobile = useIsMobileViewport();
  const { src: unifiedSrc, isUnifiedCutout } = useUnifiedStudioImageUrl(src, imagePresentation, {
    sectionBackground,
    fit,
    isMobile,
    enabled: !disableAutoCutout,
  });

  if (!unifiedSrc) return null;

  return createElement("img", {
    ...rest,
    src: unifiedSrc,
    "data-unified-cutout": isUnifiedCutout ? "true" : undefined,
  });
}
