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

/**
 * Local bundled assets whose original white-studio photography must be preserved intact
 * (silver/white aluminum gradients, multi-item white charger kits, or coiled white cables
 * where automatic flood-fill erodes bright highlights or leaves interior halo artifacts).
 */
export const PROTECTED_ORIGINAL_ASSET_PATHS: ReadonlySet<string> = new Set([
  "/products/colors/macbook-pro/silver-lid.webp",
  "/products/colors/ipad-pro/silver-13-m5.jpg",
  "/products/colors/ipad-pro/silver-11-m4.jpg",
  "/products/colors/ipad-pro/silver-11-m2.jpg",
  "/products/colors/ipad-pro/silver-129-m2.jpg",
  "/products/colors/ipad-standard/silver-a16.jpg",
  "/products/colors/ipad-standard/silver-10th.jpg",
  "/products/colors/ipad-mini-6/starlight-studio.jpg",
  "/products/mac-redesign/essentials-mac-accessories.webp",
  "/products/accessories-redesign/prod-60w-cable.webp",
  "/products/accessories-redesign/prod-usbc-cable.webp",
]);

export interface BorderCompositeCheck {
  isCroppedComposite: boolean;
  touchedEdges: number;
  maxEdgeSpan: number;
  edgeSpans: { top: number; bottom: number; left: number; right: number };
}

/**
 * Inspects all 4 inset image borders against the detected backdrop colour.
 * Rejects cropped multi-object flat-lays (e.g. Mac mini desk scenes with cut-off display
 * stands and keyboards) and lifestyle portraits where foreground objects bleed across
 * multiple frame edges or span more than 55% of any border.
 */
export function detectCroppedCompositeBorders(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgRgb: [number, number, number]
): BorderCompositeCheck {
  if (width < 16 || height < 16) {
    return {
      isCroppedComposite: false,
      touchedEdges: 0,
      maxEdgeSpan: 0,
      edgeSpans: { top: 0, bottom: 0, left: 0, right: 0 },
    };
  }

  const bgLab = rgbToLab(bgRgb[0], bgRgb[1], bgRgb[2]);
  const inset = Math.min(4, Math.max(2, Math.floor(Math.min(width, height) * 0.015)));
  const isForeground = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 40) return false;
    const d = deltaELab(rgbToLab(data[idx], data[idx + 1], data[idx + 2]), bgLab);
    return d > 15;
  };

  let topHits = 0;
  let bottomHits = 0;
  const xStep = Math.max(1, Math.floor(width / 120));
  let xSamples = 0;
  for (let x = inset; x < width - inset; x += xStep) {
    xSamples += 1;
    if (isForeground(x, inset)) topHits += 1;
    if (isForeground(x, height - 1 - inset)) bottomHits += 1;
  }

  let leftHits = 0;
  let rightHits = 0;
  const yStep = Math.max(1, Math.floor(height / 120));
  let ySamples = 0;
  for (let y = inset; y < height - inset; y += yStep) {
    ySamples += 1;
    if (isForeground(inset, y)) leftHits += 1;
    if (isForeground(width - 1 - inset, y)) rightHits += 1;
  }

  const top = xSamples > 0 ? topHits / xSamples : 0;
  const bottom = xSamples > 0 ? bottomHits / xSamples : 0;
  const left = ySamples > 0 ? leftHits / ySamples : 0;
  const right = ySamples > 0 ? rightHits / ySamples : 0;
  const spans = [top, bottom, left, right];
  const touchedEdges = spans.filter((s) => s > 0.15).length;
  const maxEdgeSpan = Math.max(...spans);
  const isCroppedComposite = touchedEdges >= 2 || maxEdgeSpan > 0.55;

  return {
    isCroppedComposite,
    touchedEdges,
    maxEdgeSpan: Number(maxEdgeSpan.toFixed(3)),
    edgeSpans: {
      top: Number(top.toFixed(3)),
      bottom: Number(bottom.toFixed(3)),
      left: Number(left.toFixed(3)),
      right: Number(right.toFixed(3)),
    },
  };
}

/**
 * Removes detached 1–3px JPEG outer-border hairlines (e.g. faint frame lines on scraped
 * retail shots) strictly when the pixels 3px inward are already transparent.
 */
export function stripDetachedBorderHairlines(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  if (width < 20 || height < 20) return;
  const band = 3;
  const checkDepth = 4;

  // Top & bottom border bands
  for (let x = 0; x < width; x++) {
    if (data[(checkDepth * width + x) * 4 + 3] < 20) {
      for (let y = 0; y < band; y++) {
        const idx = (y * width + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
    if (data[((height - 1 - checkDepth) * width + x) * 4 + 3] < 20) {
      for (let y = height - band; y < height; y++) {
        const idx = (y * width + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }

  // Left & right border bands
  for (let y = 0; y < height; y++) {
    if (data[(y * width + checkDepth) * 4 + 3] < 20) {
      for (let x = 0; x < band; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
    if (data[(y * width + (width - 1 - checkDepth)) * 4 + 3] < 20) {
      for (let x = width - band; x < width; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
}

export interface CutoutQualityReport {
  passed: boolean;
  reason?: string;
  significantComponents: number;
  largestComponentRatio: number;
  jaggedLines: number;
  coreErasedRatio: number;
  meanSubjectLuminance: number;
}

/**
 * Post-cutout structural quality gate evaluated BEFORE creating a blob or swapping React state.
 * Rejects fragmented multi-island cutouts, sawtooth gradient leaks across silver/white hardware,
 * and hollowed-out glossy white subjects so the intact original image is preserved instead.
 */
export function validateCutoutQuality(
  outputData: Uint8ClampedArray,
  width: number,
  height: number,
  options?: {
    preservedForegroundRatio?: number;
    removedPixelRatio?: number;
    backdropLuminance?: number;
  }
): CutoutQualityReport {
  const preserved = options?.preservedForegroundRatio ?? 0.5;
  const removed = options?.removedPixelRatio ?? 0.2;
  const bgLum = options?.backdropLuminance ?? 0.95;

  if (width < 8 || height < 8 || preserved < 0.10 || removed < 0.02) {
    return {
      passed: false,
      reason: "insufficient-foreground-or-noop",
      significantComponents: 0,
      largestComponentRatio: 0,
      jaggedLines: 0,
      coreErasedRatio: 1,
      meanSubjectLuminance: 0,
    };
  }

  // Downsample onto a lightweight grid (max 160px) for fast deterministic component & edge checks
  const maxDim = 160;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const gw = Math.max(8, Math.round(width * scale));
  const gh = Math.max(8, Math.round(height * scale));
  const mask = new Uint8Array(gw * gh);
  let opaqueCount = 0;
  let lumSum = 0;

  const coreX0 = Math.floor(gw * 0.32);
  const coreX1 = Math.max(coreX0 + 1, Math.ceil(gw * 0.68));
  const coreY0 = Math.floor(gh * 0.32);
  const coreY1 = Math.max(coreY0 + 1, Math.ceil(gh * 0.68));
  let coreTotal = 0;
  let coreErased = 0;

  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(height - 1, Math.floor((gy + 0.5) / scale));
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) / scale));
      const sIdx = (sy * width + sx) * 4;
      const a = outputData[sIdx + 3];
      const op = a >= 90 ? 1 : 0;
      mask[gy * gw + gx] = op;
      if (op) {
        opaqueCount += 1;
        lumSum +=
          (0.299 * outputData[sIdx] +
            0.587 * outputData[sIdx + 1] +
            0.114 * outputData[sIdx + 2]) /
          255;
      }
      if (gx >= coreX0 && gx < coreX1 && gy >= coreY0 && gy < coreY1) {
        coreTotal += 1;
        if (a < 40) coreErased += 1;
      }
    }
  }

  const coreErasedRatio = coreTotal > 0 ? coreErased / coreTotal : 0;
  const meanSubjectLuminance = opaqueCount > 0 ? lumSum / opaqueCount : 0;

  if (coreErasedRatio > 0.82) {
    return {
      passed: false,
      reason: "hollow-center-erased",
      significantComponents: 0,
      largestComponentRatio: 0,
      jaggedLines: 0,
      coreErasedRatio: Number(coreErasedRatio.toFixed(3)),
      meanSubjectLuminance: Number(meanSubjectLuminance.toFixed(3)),
    };
  }

  // 4-connected component analysis
  const visited = new Uint8Array(gw * gh);
  const queue = new Int32Array(gw * gh);
  const compSizes: number[] = [];
  const minSignificant = Math.max(8, Math.floor(gw * gh * 0.004));

  for (let i = 0; i < gw * gh; i++) {
    if (!mask[i] || visited[i]) continue;
    visited[i] = 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % gw;
      const cy = (cur - cx) / gw;
      if (cx > 0) {
        const n = cur - 1;
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cx + 1 < gw) {
        const n = cur + 1;
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy > 0) {
        const n = cur - gw;
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy + 1 < gh) {
        const n = cur + gw;
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    if (tail >= minSignificant) {
      compSizes.push(tail);
    }
  }
  compSizes.sort((a, b) => b - a);
  const significantComponents = compSizes.length;
  const largestComponentRatio =
    opaqueCount > 0 && compSizes.length > 0 ? compSizes[0] / opaqueCount : 0;

  if (significantComponents >= 4 && largestComponentRatio < 0.55) {
    return {
      passed: false,
      reason: "fragmented-multi-component-cutout",
      significantComponents,
      largestComponentRatio: Number(largestComponentRatio.toFixed(3)),
      jaggedLines: 0,
      coreErasedRatio: Number(coreErasedRatio.toFixed(3)),
      meanSubjectLuminance: Number(meanSubjectLuminance.toFixed(3)),
    };
  }

  // Sawtooth gradient-leak scan (rows & columns with >= 12 opaque/transparent toggles)
  let jaggedLines = 0;
  for (let y = 1; y < gh - 1; y++) {
    let trans = 0;
    let prev = mask[y * gw];
    for (let x = 1; x < gw; x++) {
      const cur = mask[y * gw + x];
      if (cur !== prev) {
        trans += 1;
        prev = cur;
      }
    }
    if (trans >= 12) jaggedLines += 1;
  }
  for (let x = 1; x < gw - 1; x++) {
    let trans = 0;
    let prev = mask[x];
    for (let y = 1; y < gh; y++) {
      const cur = mask[y * gw + x];
      if (cur !== prev) {
        trans += 1;
        prev = cur;
      }
    }
    if (trans >= 12) jaggedLines += 1;
  }

  if (jaggedLines >= 4) {
    return {
      passed: false,
      reason: "sawtooth-gradient-erosion",
      significantComponents,
      largestComponentRatio: Number(largestComponentRatio.toFixed(3)),
      jaggedLines,
      coreErasedRatio: Number(coreErasedRatio.toFixed(3)),
      meanSubjectLuminance: Number(meanSubjectLuminance.toFixed(3)),
    };
  }

  // White/glossy-silver subject protection on pure white backdrops:
  // if a bright white product splits into 3+ disconnected parts or develops sawtooth leaks, abort.
  if (bgLum >= 0.92 && meanSubjectLuminance >= 0.84 && (significantComponents >= 3 || jaggedLines >= 2)) {
    return {
      passed: false,
      reason: "white-subject-erosion-guard",
      significantComponents,
      largestComponentRatio: Number(largestComponentRatio.toFixed(3)),
      jaggedLines,
      coreErasedRatio: Number(coreErasedRatio.toFixed(3)),
      meanSubjectLuminance: Number(meanSubjectLuminance.toFixed(3)),
    };
  }

  return {
    passed: true,
    significantComponents,
    largestComponentRatio: Number(largestComponentRatio.toFixed(3)),
    jaggedLines,
    coreErasedRatio: Number(coreErasedRatio.toFixed(3)),
    meanSubjectLuminance: Number(meanSubjectLuminance.toFixed(3)),
  };
}

/**
 * Computes tight lossless trim bounds when a studio cutout sits inside excess empty
 * transparent margins (e.g. portrait uploads with 45% empty whitespace above a laptop),
 * preserving a symmetrical 4% breathing margin so no product pixel is ever cropped.
 */
export function computeSafeTrimBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { sx: number; sy: number; sw: number; sh: number; trimmed: boolean } {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: width, sh: height, trimmed: false };
  }
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (cw < 16 || ch < 16 || (cw / width >= 0.82 && ch / height >= 0.82)) {
    return { sx: 0, sy: 0, sw: width, sh: height, trimmed: false };
  }
  const pad = Math.max(4, Math.round(Math.max(cw, ch) * 0.04));
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(width - 1, maxX + pad);
  const ey = Math.min(height - 1, maxY + pad);
  return { sx, sy, sw: ex - sx + 1, sh: ey - sy + 1, trimmed: true };
}

function isNeutralNearWhiteSurface(hex?: string): boolean {
  if (!hex) return false;
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum >= 0.9 && spread <= 14;
}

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
  // Already a bundled transparent studio cutout, protected original, data URI, blob URI, or local-media draft
  const cleanNoQuery = trimmed.split("?")[0].split("#")[0];
  if (
    isBundledTransparentCutout(trimmed) ||
    PROTECTED_ORIGINAL_ASSET_PATHS.has(cleanNoQuery) ||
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
  const neutralLightSection =
    !parsedSection.isDark &&
    parsedSection.kind !== "gradient" &&
    isNeutralNearWhiteSurface(parsedSection.representativeHex);
  const shadowMode = neutralLightSection ? "shadow" : "clean";
  const cacheKey = `${url}::${parsedSection.isDark ? "dark" : "light"}::${shadowMode}::${parsedSection.representativeHex || "grad"}`;
  const existing = runtimeCutoutCache.get(cacheKey);
  if (existing) return existing;

  // Reuse a previously generated transparent cutout ONLY when its contact-shadow mode matches
  // (prevents light-floor shadows created for white cards from leaving milky smudges on pastel cards).
  const sharedTransparentKey = `${url}::__transparent_${shadowMode}__`;
  const existingTransparent = runtimeCutoutCache.get(sharedTransparentKey);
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

      // Strict eligibility: ONLY genuinely uniform solid studio backdrops qualify for automatic
      // runtime extraction. Already-transparent PNGs, soft-gradient editorial sweeps, and complex
      // lifestyle scenes MUST stay intact untouched.
      if (
        analysis.suitability !== "uniform-solid" ||
        analysis.uniformityRatio < 0.88 ||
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

      // Reject cropped multi-object flat-lays & lifestyle scenes touching multiple frame edges
      const borderCheck = detectCroppedCompositeBorders(imgData.data, w, h, analysis.detectedRgb);
      if (borderCheck.isCroppedComposite) {
        const compositeOutcome: CachedCutoutOutcome = {
          url,
          wasCutout: false,
          detectedHex: analysis.detectedHex,
        };
        runtimeCutoutCache.set(cacheKey, compositeOutcome);
        return compositeOutcome;
      }

      // If the image's studio backdrop already matches a solid light section surface within ΔE <= 1.5
      // (e.g. #f4f3f7 AirPods on #f5f5f7 Store strip, ΔE = 0.9; #ffffff MacBook Neo on #ffffff, ΔE = 0),
      // keep the original pixels untouched. Off-white #f6f5f8 boxes on pure #ffffff (ΔE = 2.39) still unify cleanly.
      if (!parsedSection.isDark && parsedSection.representativeHex && parsedSection.kind !== "gradient") {
        const sectionRgb = hexToRgb(parsedSection.representativeHex);
        if (sectionRgb) {
          const surfaceDelta = deltaELab(
            rgbToLab(analysis.detectedRgb[0], analysis.detectedRgb[1], analysis.detectedRgb[2]),
            rgbToLab(sectionRgb[0], sectionRgb[1], sectionRgb[2])
          );
          if (surfaceDelta <= 1.5) {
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
      // Preserve subtle light contact shadows ONLY on neutral near-white surfaces (#ffffff / #f5f5f7),
      // never on saturated pastel/coloured cards where floor reflections appear as white halos.
      const bgLum = analysis.backdropLuminance ?? 0.95;
      const isUltraUniformLight = analysis.uniformityRatio >= 0.92 && bgLum >= 0.90;
      const tolerance = isUltraUniformLight ? 7 : 12;

      const result = removeUniformBackgroundFromImageData(imgData.data, w, h, {
        tolerance,
        edgeSoftness: 2,
        preserveContactShadow: neutralLightSection && bgLum >= 0.88,
        allowSoftGradient: false,
      });

      if (!result.success || !result.outputData) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      // Clean 1-3px detached JPEG outer frame hairlines before structural validation & trimming
      stripDetachedBorderHairlines(result.outputData, w, h);

      // Post-cutout structural validation gate: abort and keep crisp original if fragmented,
      // hollow-erased, sawtooth-leaked, or over-removed.
      const quality = validateCutoutQuality(result.outputData, w, h, {
        preservedForegroundRatio: result.preservedForegroundRatio,
        removedPixelRatio: result.removedPixelRatio,
        backdropLuminance: bgLum,
      });
      if (!quality.passed) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      // Trim excessive empty transparent whitespace (e.g. portrait uploads with 45% empty top margin)
      const trim = computeSafeTrimBounds(result.outputData, w, h);
      const outCanvas = document.createElement("canvas");
      outCanvas.width = trim.sw;
      outCanvas.height = trim.sh;
      const outCtx = outCanvas.getContext("2d");
      if (!outCtx) {
        runtimeCutoutCache.set(cacheKey, fallback);
        return fallback;
      }

      const fullData = new ImageData(new Uint8ClampedArray(result.outputData), w, h);
      ctx.clearRect(0, 0, w, h);
      ctx.putImageData(fullData, 0, 0);
      outCtx.clearRect(0, 0, trim.sw, trim.sh);
      outCtx.drawImage(canvas, trim.sx, trim.sy, trim.sw, trim.sh, 0, 0, trim.sw, trim.sh);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), "image/png")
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
      runtimeCutoutCache.set(sharedTransparentKey, cutoutOutcome);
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
  const neutralLightSection =
    !parsedSection.isDark &&
    parsedSection.kind !== "gradient" &&
    isNeutralNearWhiteSurface(parsedSection.representativeHex);
  const shadowMode = neutralLightSection ? "shadow" : "clean";
  const cacheKey = `${effectiveUrl}::${parsedSection.isDark ? "dark" : "light"}::${shadowMode}::${parsedSection.representativeHex || "grad"}`;
  const anyTransparentKey = `${effectiveUrl}::__transparent_${shadowMode}__`;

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
