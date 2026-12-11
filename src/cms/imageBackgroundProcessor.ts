/**
 * Safe, non-destructive image backdrop analysis and uniform-background removal engine.
 *
 * Design principles:
 * 1. Never permanently overwrite the original uploaded image — derived transparent cutouts
 *    are generated into a new File / URL while preserving `originalImageUrl`.
 * 2. Exterior-only flood-fill from image borders in perceptual CIE Lab color space with
 *    Sobel edge awareness so white/silver/dark product interiors, screens, cameras, and
 *    accessories are preserved untouched.
 * 3. Smooth anti-aliased alpha matte + edge color decontamination (un-premultiplication)
 *    eliminates white/grey/dark halos on any target section colour or gradient.
 * 4. Honest suitability detection — if an image has a complex photographic/lifestyle
 *    background or is blocked by CORS, clearly report the limitation rather than pretending
 *    automatic removal works.
 */

export type BackdropSuitability =
  | "already-transparent"
  | "uniform-solid"
  | "soft-gradient"
  | "complex-scene"
  | "cors-restricted"
  | "unknown";

export interface BackdropAnalysis {
  suitability: BackdropSuitability;
  canAutoRemove: boolean;
  detectedHex?: string;
  detectedRgb?: [number, number, number];
  backdropLuminance?: number;
  uniformityRatio: number;
  transparentBorderRatio: number;
  recommendedBlend: "none" | "multiply" | "screen" | "cutout";
  reason: string;
}

export interface CutoutOptions {
  /** Perceptual CIE Lab distance threshold (4–48, default 18) */
  tolerance?: number;
  /** Anti-aliased edge feathering / decontamination radius in px (0–4, default 2) */
  edgeSoftness?: number;
  /** Preserve subtle neutral floor shadows on bright studio backdrops (default true) */
  preserveContactShadow?: boolean;
  /** Allow processing even on soft-gradient backdrops (default true) */
  allowSoftGradient?: boolean;
}

export interface CutoutProcessResult {
  success: boolean;
  analysis: BackdropAnalysis;
  outputData?: Uint8ClampedArray;
  width: number;
  height: number;
  removedPixelRatio: number;
  preservedForegroundRatio: number;
  warning?: string;
  error?: string;
}

export interface ParsedSectionBackground {
  kind: "hex" | "gradient" | "css";
  cssValue: string;
  isDark: boolean;
  /** Best representative HEX color (first stop for gradients) for color pickers / matching */
  representativeHex?: string;
  label: string;
}

export const CUTOUT_TOLERANCE_MIN = 4;
export const CUTOUT_TOLERANCE_MAX = 48;
export const CUTOUT_TOLERANCE_DEFAULT = 18;

export const CUTOUT_EDGE_SOFTNESS_MIN = 0;
export const CUTOUT_EDGE_SOFTNESS_MAX = 4;
export const CUTOUT_EDGE_SOFTNESS_DEFAULT = 2;

export function clampCutoutTolerance(val: unknown): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return CUTOUT_TOLERANCE_DEFAULT;
  return Math.round(Math.min(CUTOUT_TOLERANCE_MAX, Math.max(CUTOUT_TOLERANCE_MIN, n)));
}

export function clampCutoutEdgeSoftness(val: unknown): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return CUTOUT_EDGE_SOFTNESS_DEFAULT;
  return Math.round(Math.min(CUTOUT_EDGE_SOFTNESS_MAX, Math.max(CUTOUT_EDGE_SOFTNESS_MIN, n)) * 2) / 2;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b)
    .toString(16)
    .padStart(2, "0")}`;
}

export function hexToRgb(hex?: string | null): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

/**
 * Relative perceived luminance in [0, 1] (Rec. 709).
 */
export function rgbLuminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Converts sRGB (0–255) to CIE L*a*b* (D65 illuminant) for perceptually uniform
 * color difference calculations.
 */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const sr = r / 255;
  const sg = g / 255;
  const sb = b / 255;

  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const rl = lin(sr);
  const gl = lin(sg);
  const bl = lin(sb);

  // sRGB to XYZ (D65)
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const bb = 200 * (fy - fz);
  return [L, a, bb];
}

export function deltaELab(lab1: [number, number, number], lab2: [number, number, number]): number {
  const dL = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return Math.sqrt(dL * dL + da * da + db * db);
}

/**
 * Safely parses ANY website section background (HEX, rgb/rgba, or CSS linear/radial gradient)
 * so previews and auto-blending use the ACTUAL rendered section background rather than
 * assuming pure white (#FFFFFF) or pure black (#000000).
 */
export function parseSectionBackgroundCss(input?: string | null): ParsedSectionBackground {
  const fallback: ParsedSectionBackground = {
    kind: "hex",
    cssValue: "#f5f5f7",
    isDark: false,
    representativeHex: "#f5f5f7",
    label: "#F5F5F7",
  };
  if (!input || typeof input !== "string") return fallback;
  const trimmed = input.trim();
  if (!trimmed) return fallback;

  // 1. Check HEX colour
  const rgb = hexToRgb(trimmed);
  if (rgb) {
    const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
    return {
      kind: "hex",
      cssValue: hex,
      isDark: rgbLuminance(rgb[0], rgb[1], rgb[2]) < 0.36,
      representativeHex: hex,
      label: hex.toUpperCase(),
    };
  }

  // 2. Check safe CSS linear-gradient / radial-gradient
  if (
    /^(linear-gradient|radial-gradient)\([^;{}<>]+\)$/i.test(trimmed) &&
    !/url\s*\(|expression\s*\(|javascript:/i.test(trimmed)
  ) {
    const hexStops = trimmed.match(/#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}/g) || [];
    const rgbStops = hexStops
      .map((h) => hexToRgb(h))
      .filter((v): v is [number, number, number] => v !== null);
    const avgLum =
      rgbStops.length > 0
        ? rgbStops.reduce((acc, [r, g, b]) => acc + rgbLuminance(r, g, b), 0) / rgbStops.length
        : 0.9;
    const firstHex = rgbStops[0] ? rgbToHex(rgbStops[0][0], rgbStops[0][1], rgbStops[0][2]) : undefined;
    return {
      kind: "gradient",
      cssValue: trimmed,
      isDark: avgLum < 0.36,
      representativeHex: firstHex,
      label: firstHex ? `Gradient (${firstHex.toUpperCase()})` : "Section Gradient",
    };
  }

  // 3. Check rgb(...) / rgba(...)
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (rgbMatch) {
    const r = Math.min(255, Number(rgbMatch[1]));
    const g = Math.min(255, Number(rgbMatch[2]));
    const b = Math.min(255, Number(rgbMatch[3]));
    const hex = rgbToHex(r, g, b);
    return {
      kind: "css",
      cssValue: trimmed,
      isDark: rgbLuminance(r, g, b) < 0.36,
      representativeHex: hex,
      label: hex.toUpperCase(),
    };
  }

  // Named common CSS keywords
  const lower = trimmed.toLowerCase();
  if (lower === "black") {
    return { kind: "hex", cssValue: "#000000", isDark: true, representativeHex: "#000000", label: "#000000" };
  }
  if (lower === "white") {
    return { kind: "hex", cssValue: "#ffffff", isDark: false, representativeHex: "#ffffff", label: "#FFFFFF" };
  }

  return fallback;
}

export function isDarkCssSurface(input?: string | null): boolean {
  return parseSectionBackgroundCss(input).isDark;
}

/**
 * Analyzes an RGBA pixel buffer's perimeter to honestly classify its backdrop:
 * - already-transparent
 * - uniform-solid (suitable for safe auto background removal)
 * - soft-gradient (suitable with adaptive edge flood-fill)
 * - complex-scene (not suitable for automatic removal; use visual frame matching instead)
 */
export function analyzeBackdropFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number
): BackdropAnalysis {
  if (!data || width < 4 || height < 4) {
    return {
      suitability: "unknown",
      canAutoRemove: false,
      uniformityRatio: 0,
      transparentBorderRatio: 0,
      recommendedBlend: "none",
      reason: "Image dimensions are too small to inspect.",
    };
  }

  // Sample pixels evenly along all 4 outer edges (1px inset to avoid compression border artifacts)
  const samples: Array<{ r: number; g: number; b: number; a: number; lab: [number, number, number] }> = [];
  const stepX = Math.max(1, Math.floor(width / 48));
  const stepY = Math.max(1, Math.floor(height / 48));
  const insetX = width > 6 ? 1 : 0;
  const insetY = height > 6 ? 1 : 0;

  const pushAt = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    samples.push({ r, g, b, a, lab: rgbToLab(r, g, b) });
  };

  for (let x = insetX; x < width - insetX; x += stepX) {
    pushAt(x, insetY);
    pushAt(x, height - 1 - insetY);
  }
  for (let y = insetY; y < height - insetY; y += stepY) {
    pushAt(insetX, y);
    pushAt(width - 1 - insetX, y);
  }
  // Always include the exact 4 corners (inset by 1px)
  pushAt(insetX, insetY);
  pushAt(width - 1 - insetX, insetY);
  pushAt(insetX, height - 1 - insetY);
  pushAt(width - 1 - insetX, height - 1 - insetY);

  const transparentSamples = samples.filter((s) => s.a < 235);
  const transparentBorderRatio = samples.length > 0 ? transparentSamples.length / samples.length : 0;

  if (transparentBorderRatio >= 0.25) {
    return {
      suitability: "already-transparent",
      canAutoRemove: false,
      uniformityRatio: 1,
      transparentBorderRatio,
      recommendedBlend: "none",
      reason:
        "Transparent background detected — this image already blends cleanly into any white, grey, dark, custom-colour, or gradient section.",
    };
  }

  const opaqueSamples = samples.filter((s) => s.a >= 235);
  if (opaqueSamples.length === 0) {
    return {
      suitability: "already-transparent",
      canAutoRemove: false,
      uniformityRatio: 1,
      transparentBorderRatio: 1,
      recommendedBlend: "none",
      reason: "Transparent background detected.",
    };
  }

  // Quantize opaque border pixels into 16-level buckets per channel to find dominant backdrop cluster
  const buckets = new Map<string, { count: number; sumR: number; sumG: number; sumB: number }>();
  for (const s of opaqueSamples) {
    const key = `${s.r >> 4},${s.g >> 4},${s.b >> 4}`;
    const entry = buckets.get(key) || { count: 0, sumR: 0, sumG: 0, sumB: 0 };
    entry.count += 1;
    entry.sumR += s.r;
    entry.sumG += s.g;
    entry.sumB += s.b;
    buckets.set(key, entry);
  }

  let bestBucket = { count: 0, sumR: 0, sumG: 0, sumB: 0 };
  for (const entry of buckets.values()) {
    if (entry.count > bestBucket.count) bestBucket = entry;
  }

  const seedR = Math.round(bestBucket.sumR / Math.max(1, bestBucket.count));
  const seedG = Math.round(bestBucket.sumG / Math.max(1, bestBucket.count));
  const seedB = Math.round(bestBucket.sumB / Math.max(1, bestBucket.count));
  const seedLab = rgbToLab(seedR, seedG, seedB);

  // Refine dominant color average across all border pixels within ΔE <= 12 of seed
  let matchCount = 0;
  let refR = 0;
  let refG = 0;
  let refB = 0;
  let looseMatchCount = 0;
  for (const s of opaqueSamples) {
    const d = deltaELab(s.lab, seedLab);
    if (d <= 12) {
      matchCount += 1;
      refR += s.r;
      refG += s.g;
      refB += s.b;
    }
    if (d <= 26) {
      looseMatchCount += 1;
    }
  }

  const bgR = matchCount > 0 ? Math.round(refR / matchCount) : seedR;
  const bgG = matchCount > 0 ? Math.round(refG / matchCount) : seedG;
  const bgB = matchCount > 0 ? Math.round(refB / matchCount) : seedB;
  const detectedHex = rgbToHex(bgR, bgG, bgB);
  const lum = rgbLuminance(bgR, bgG, bgB);
  const uniformityRatio = matchCount / opaqueSamples.length;
  const looseRatio = looseMatchCount / opaqueSamples.length;

  // Measure smoothness between consecutive border samples (detects gentle studio gradients vs busy scenes)
  let smoothPairs = 0;
  let totalPairs = 0;
  for (let i = 1; i < opaqueSamples.length; i++) {
    totalPairs += 1;
    if (deltaELab(opaqueSamples[i - 1].lab, opaqueSamples[i].lab) <= 7.5) {
      smoothPairs += 1;
    }
  }
  const smoothRatio = totalPairs > 0 ? smoothPairs / totalPairs : 0;

  // Check if at least 2 of the 4 corners match the dominant backdrop
  const cornerLabs = [
    opaqueSamples[opaqueSamples.length - 4]?.lab,
    opaqueSamples[opaqueSamples.length - 3]?.lab,
    opaqueSamples[opaqueSamples.length - 2]?.lab,
    opaqueSamples[opaqueSamples.length - 1]?.lab,
  ].filter((v): v is [number, number, number] => Boolean(v));
  const matchingCorners = cornerLabs.filter((l) => deltaELab(l, seedLab) <= 18).length;

  if (uniformityRatio >= 0.72 && matchingCorners >= 2) {
    const isNearWhite = lum >= 0.94;
    const isNearBlack = lum <= 0.08;
    const bgName = isNearWhite
      ? "solid white"
      : isNearBlack
      ? "solid dark"
      : lum >= 0.8
      ? "solid light-grey/pastel"
      : "solid-colour";
    return {
      suitability: "uniform-solid",
      canAutoRemove: true,
      detectedHex,
      detectedRgb: [bgR, bgG, bgB],
      backdropLuminance: lum,
      uniformityRatio,
      transparentBorderRatio,
      recommendedBlend: "cutout",
      reason: `Baked ${bgName} background (${detectedHex.toUpperCase()}) detected inside the image file. Use Safe Background Removal below to create a clean transparent copy while keeping your original upload intact.`,
    };
  }

  if (looseRatio >= 0.65 && smoothRatio >= 0.78 && matchingCorners >= 2) {
    return {
      suitability: "soft-gradient",
      canAutoRemove: true,
      detectedHex,
      detectedRgb: [bgR, bgG, bgB],
      backdropLuminance: lum,
      uniformityRatio: looseRatio,
      transparentBorderRatio,
      recommendedBlend: "cutout",
      reason: `Soft studio backdrop (around ${detectedHex.toUpperCase()}) detected. Safe Background Removal can clear it — preview carefully and adjust Tolerance before applying.`,
    };
  }

  return {
    suitability: "complex-scene",
    canAutoRemove: false,
    detectedHex,
    detectedRgb: [bgR, bgG, bgB],
    backdropLuminance: lum,
    uniformityRatio,
    transparentBorderRatio,
    recommendedBlend: "none",
    reason:
      "Complex or photographic background detected — automatic background removal cannot safely isolate the product without risking clipped edges. Use Frame Background Matching, Cover fit, or upload a transparent PNG/WebP cut-out.",
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure pixel-buffer non-destructive uniform-background removal.
 * Works identically in browser Canvas and Node unit tests.
 *
 * Algorithm:
 * 1. Analyze perimeter and build dominant CIE Lab backdrop model.
 * 2. Compute luminance gradient map (Sobel magnitude) so sharp product boundaries stop expansion.
 * 3. Exterior-only BFS flood-fill starting strictly from border pixels matching the backdrop
 *    (never enters closed interior product details such as white/silver surfaces, screens, or cameras).
 * 4. Soft anti-aliased alpha matte across boundary band + optional subtle contact shadow preservation.
 * 5. Color decontamination (un-premultiplication) on semi-transparent boundary pixels to eliminate
 *    white/grey/dark halos against any target section background.
 */
export function removeUniformBackgroundFromImageData(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  options?: CutoutOptions
): CutoutProcessResult {
  const analysis = analyzeBackdropFromPixels(sourceData, width, height);

  if (analysis.suitability === "already-transparent") {
    return {
      success: true,
      analysis,
      outputData: new Uint8ClampedArray(sourceData),
      width,
      height,
      removedPixelRatio: 0,
      preservedForegroundRatio: 1,
      warning: "Image already has a transparent background — no removal needed.",
    };
  }

  if (
    !analysis.canAutoRemove ||
    !analysis.detectedRgb ||
    (analysis.suitability === "soft-gradient" && options?.allowSoftGradient === false)
  ) {
    return {
      success: false,
      analysis,
      width,
      height,
      removedPixelRatio: 0,
      preservedForegroundRatio: 1,
      error: analysis.reason,
    };
  }

  const tolerance = clampCutoutTolerance(options?.tolerance ?? CUTOUT_TOLERANCE_DEFAULT);
  const edgeSoftness = clampCutoutEdgeSoftness(options?.edgeSoftness ?? CUTOUT_EDGE_SOFTNESS_DEFAULT);
  const preserveContactShadow = options?.preserveContactShadow !== false;

  const [bgR, bgG, bgB] = analysis.detectedRgb;
  const bgLab = rgbToLab(bgR, bgG, bgB);
  const bgLum = analysis.backdropLuminance ?? rgbLuminance(bgR, bgG, bgB);
  const isSoftGradient = analysis.suitability === "soft-gradient";
  const totalPixels = width * height;

  // Precompute CIE Lab distance to dominant backdrop + grayscale luminance for gradient check
  const distMap = new Float32Array(totalPixels);
  const lumMap = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const r = sourceData[p];
    const g = sourceData[p + 1];
    const b = sourceData[p + 2];
    lumMap[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const lab = rgbToLab(r, g, b);
    distMap[i] = deltaELab(lab, bgLab);
  }

  // Sobel edge gradient magnitude (protects crisp low-contrast product edges like white AirPods/silver MacBooks)
  const edgeMap = new Float32Array(totalPixels);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const tl = lumMap[row - width + x - 1];
      const tc = lumMap[row - width + x];
      const tr = lumMap[row - width + x + 1];
      const ml = lumMap[row + x - 1];
      const mr = lumMap[row + x + 1];
      const bl = lumMap[row + width + x - 1];
      const bc = lumMap[row + width + x];
      const br = lumMap[row + width + x + 1];
      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      edgeMap[row + x] = Math.sqrt(gx * gx + gy * gy) * 0.25;
    }
  }

  // Exterior-only BFS flood fill:
  // bgState: 0 = foreground/unvisited, 1 = definite exterior background
  const bgState = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let qHead = 0;
  let qTail = 0;

  const hardThreshold = tolerance;
  const maxGradThreshold = isSoftGradient ? Math.min(54, tolerance * 1.45) : tolerance;
  const stepColorLimit = isSoftGradient ? 10.5 : 7.5;
  const strongEdgeStop = Math.max(12, tolerance * 0.85);

  const trySeed = (idx: number) => {
    if (bgState[idx] !== 0) return;
    if (sourceData[idx * 4 + 3] < 20 || distMap[idx] <= maxGradThreshold) {
      bgState[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  // Seed strictly along the 4 image perimeter borders
  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + (width - 1));
  }

  const neighbors = [-1, 1, -width, width];
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const curP = cur * 4;
    const cR = sourceData[curP];
    const cG = sourceData[curP + 1];
    const cB = sourceData[curP + 2];

    for (let n = 0; n < 4; n++) {
      const next = cur + neighbors[n];
      if (n === 0 && cx === 0) continue;
      if (n === 1 && cx === width - 1) continue;
      if (n === 2 && cy === 0) continue;
      if (n === 3 && cy === height - 1) continue;
      if (bgState[next] !== 0) continue;

      const nextA = sourceData[next * 4 + 3];
      if (nextA < 20) {
        bgState[next] = 1;
        queue[qTail++] = next;
        continue;
      }

      const dGlobal = distMap[next];
      if (dGlobal > maxGradThreshold) continue;

      // Guard against jumping across a crisp low-contrast product edge (e.g. white AirPods / silver laptop)
      const grad = edgeMap[next];
      if (grad > strongEdgeStop && dGlobal > hardThreshold * 0.42) continue;

      // For pixels beyond strict hardThreshold (soft studio gradients), require smooth local continuity
      if (dGlobal > hardThreshold) {
        const np = next * 4;
        const localDiff =
          Math.abs(sourceData[np] - cR) * 0.299 +
          Math.abs(sourceData[np + 1] - cG) * 0.587 +
          Math.abs(sourceData[np + 2] - cB) * 0.114;
        if (localDiff > stepColorLimit || grad > 10) continue;
      }

      bgState[next] = 1;
      queue[qTail++] = next;
    }
  }

  // Compute distance (in pixels, up to bandRadius) from every foreground pixel to the removed background
  // so soft feathering & color decontamination ONLY touch the outer silhouette edge, never product interiors.
  const bandRadius = Math.max(1, Math.ceil(edgeSoftness) + 1);
  const fgDistToBg = new Uint8Array(totalPixels);
  fgDistToBg.fill(255);

  let bHead = 0;
  let bTail = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (bgState[i] === 1) {
      fgDistToBg[i] = 0;
      queue[bTail++] = i;
    }
  }

  while (bHead < bTail) {
    const cur = queue[bHead++];
    const curDist = fgDistToBg[cur];
    if (curDist >= bandRadius) continue;
    const cx = cur % width;
    const cy = (cur - cx) / width;

    for (let n = 0; n < 4; n++) {
      const next = cur + neighbors[n];
      if (n === 0 && cx === 0) continue;
      if (n === 1 && cx === width - 1) continue;
      if (n === 2 && cy === 0) continue;
      if (n === 3 && cy === height - 1) continue;
      if (fgDistToBg[next] > curDist + 1) {
        fgDistToBg[next] = curDist + 1;
        queue[bTail++] = next;
      }
    }
  }

  // When preserving soft studio contact shadows on bright backdrops, compute a tiny 4px halo
  // distance from foreground into exterior bg pixels so ONLY soft shadows hugging the product
  // survive as subtle neutral alpha (corners and distant background always remain 100% transparent).
  const shadowRadius = 4;
  const canKeepShadow = preserveContactShadow && bgLum >= 0.84;
  const bgDistToFg = new Uint8Array(totalPixels);
  bgDistToFg.fill(255);
  if (canKeepShadow) {
    let sHead = 0;
    let sTail = 0;
    for (let i = 0; i < totalPixels; i++) {
      if (bgState[i] === 0 && sourceData[i * 4 + 3] >= 20) {
        bgDistToFg[i] = 0;
        queue[sTail++] = i;
      }
    }
    while (sHead < sTail) {
      const cur = queue[sHead++];
      const curDist = bgDistToFg[cur];
      if (curDist >= shadowRadius) continue;
      const cx = cur % width;
      const cy = (cur - cx) / width;
      for (let n = 0; n < 4; n++) {
        const next = cur + neighbors[n];
        if (n === 0 && cx === 0) continue;
        if (n === 1 && cx === width - 1) continue;
        if (n === 2 && cy === 0) continue;
        if (n === 3 && cy === height - 1) continue;
        if (bgDistToFg[next] > curDist + 1) {
          bgDistToFg[next] = curDist + 1;
          queue[sTail++] = next;
        }
      }
    }
  }

  // Build final RGBA buffer with smooth edge alpha + color decontamination + optional soft contact shadow
  const out = new Uint8ClampedArray(sourceData);
  const softUpper = tolerance + Math.max(8, edgeSoftness * 7);
  const softLower = Math.max(2, tolerance * 0.55);
  const bgChroma = Math.hypot(bgLab[1], bgLab[2]);

  let removedCount = 0;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const origA = sourceData[p + 3];
    if (origA === 0) {
      removedCount += 1;
      continue;
    }

    if (bgState[i] === 1) {
      // Preserve soft neutral studio contact shadow hugging the product on bright backdrops
      const dToFg = bgDistToFg[i];
      if (canKeepShadow && dToFg > 0 && dToFg <= shadowRadius) {
        const r = sourceData[p];
        const g = sourceData[p + 1];
        const b = sourceData[p + 2];
        const pxLab = rgbToLab(r, g, b);
        const pxChroma = Math.hypot(pxLab[1], pxLab[2]);
        const darkerBy = bgLab[0] - pxLab[0];
        if (pxChroma <= bgChroma + 5.5 && darkerBy > 3 && darkerBy < 28 && edgeMap[i] < 18) {
          const distFalloff = 1 - (dToFg - 1) / (shadowRadius + 0.5);
          const shadowAlpha = Math.min(0.4, (darkerBy / 48) * distFalloff * (origA / 255));
          const finalShadowA = Math.round(shadowAlpha * 255);
          if (finalShadowA >= 6) {
            out[p] = 15;
            out[p + 1] = 15;
            out[p + 2] = 18;
            out[p + 3] = finalShadowA;
            removedCount += 1;
            continue;
          }
        }
      }
      // Definite exterior background -> fully transparent
      out[p + 3] = 0;
      removedCount += 1;
      continue;
    }

    const dToBg = fgDistToBg[i];
    if (dToBg <= bandRadius && edgeSoftness > 0) {
      const r = sourceData[p];
      const g = sourceData[p + 1];
      const b = sourceData[p + 2];
      const dLab = distMap[i];

      // Subtle neutral studio floor shadow right next to a bright white/grey backdrop
      if (canKeepShadow && dToBg <= 2) {
        const pxLab = rgbToLab(r, g, b);
        const pxChroma = Math.hypot(pxLab[1], pxLab[2]);
        const darkerBy = bgLab[0] - pxLab[0];
        if (pxChroma <= bgChroma + 5.5 && darkerBy > 2.5 && darkerBy < 24 && edgeMap[i] < 14) {
          const shadowAlpha = Math.min(0.42, (darkerBy / 48) * (origA / 255));
          out[p] = 15;
          out[p + 1] = 15;
          out[p + 2] = 18;
          out[p + 3] = Math.round(shadowAlpha * 255);
          continue;
        }
      }

      // Compute smooth anti-aliased edge alpha strictly along the 1..edgeSoftness silhouette boundary
      if (dLab < softUpper) {
        const distWeight = dToBg === 1 ? 1 : 1 - (dToBg - 1) / (bandRadius + 0.5);
        const rawAlpha = smoothstep(softLower, softUpper, dLab);
        const blendedAlpha = 1 - distWeight * (1 - rawAlpha);
        const clampedAlpha = Math.max(0, Math.min(1, blendedAlpha));
        const finalA = Math.round(clampedAlpha * origA);

        if (finalA < 10) {
          out[p + 3] = 0;
          removedCount += 1;
          continue;
        }

        // Color decontamination (un-premultiplication) removes baked backdrop fringe/halo!
        if (clampedAlpha < 0.96) {
          const denom = Math.max(0.28, clampedAlpha);
          const unmixR = (r - (1 - clampedAlpha) * bgR) / denom;
          const unmixG = (g - (1 - clampedAlpha) * bgG) / denom;
          const unmixB = (b - (1 - clampedAlpha) * bgB) / denom;
          out[p] = Math.max(0, Math.min(255, Math.round(unmixR)));
          out[p + 1] = Math.max(0, Math.min(255, Math.round(unmixG)));
          out[p + 2] = Math.max(0, Math.min(255, Math.round(unmixB)));
        }
        out[p + 3] = finalA;
      }
    }
  }

  // Tiny 3x3 alpha smoothing strictly on the 1px silhouette seam (never blurs interior pixels!)
  if (edgeSoftness >= 1.5) {
    const smoothedAlpha = new Uint8ClampedArray(totalPixels);
    for (let i = 0; i < totalPixels; i++) smoothedAlpha[i] = out[i * 4 + 3];

    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        if (fgDistToBg[i] === 1 && out[i * 4 + 3] > 0 && out[i * 4 + 3] < 250) {
          const avg =
            (out[i * 4 + 3] * 4 +
              out[(i - 1) * 4 + 3] +
              out[(i + 1) * 4 + 3] +
              out[(i - width) * 4 + 3] +
              out[(i + width) * 4 + 3]) /
            8;
          smoothedAlpha[i] = Math.round(avg);
        }
      }
    }
    for (let i = 0; i < totalPixels; i++) {
      if (fgDistToBg[i] === 1) out[i * 4 + 3] = smoothedAlpha[i];
    }
  }

  const removedPixelRatio = removedCount / totalPixels;
  const preservedForegroundRatio = 1 - removedPixelRatio;

  // Safety guardrails: prevent erasing the product or claiming success when nothing was removed
  if (preservedForegroundRatio < 0.04) {
    return {
      success: false,
      analysis,
      width,
      height,
      removedPixelRatio,
      preservedForegroundRatio,
      error:
        "Tolerance is too high for this image — it would remove part of the product itself. Lower Tolerance (e.g. 8–14) or use Frame Background Matching instead.",
    };
  }

  if (removedPixelRatio < 0.015) {
    return {
      success: false,
      analysis,
      width,
      height,
      removedPixelRatio,
      preservedForegroundRatio,
      error:
        "No removable uniform outer background was found at this Tolerance. Try increasing Tolerance slightly or use Frame Matching.",
    };
  }

  return {
    success: true,
    analysis,
    outputData: out,
    width,
    height,
    removedPixelRatio,
    preservedForegroundRatio,
    warning:
      analysis.suitability === "soft-gradient"
        ? "Soft studio gradient removed — inspect product edges on the preview before saving."
        : undefined,
  };
}

/**
 * Loads an image URL onto an offscreen canvas safely (with CORS handling).
 */
function loadImageForCanvas(imageUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("Timed out loading image for background analysis."));
      }
    }, 6500);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error("Could not load image with pixel access."));
    };
    img.src = imageUrl;
  });
}

function drawScaledImageData(
  img: HTMLImageElement,
  maxDimension: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; imageData: ImageData } {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(natW, natH));
  const w = Math.max(4, Math.round(natW * scale));
  const h = Math.max(4, Math.round(natH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("2D Canvas is unavailable in this browser.");
  }
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  return { canvas, ctx, imageData };
}

/**
 * Browser-safe backdrop analyzer for Admin UI (fast 160px downscale, honest CORS handling).
 */
export async function analyzeImageBackdropInBrowser(imageUrl?: string | null): Promise<BackdropAnalysis> {
  if (!imageUrl || typeof window === "undefined") {
    return {
      suitability: "unknown",
      canAutoRemove: false,
      uniformityRatio: 0,
      transparentBorderRatio: 0,
      recommendedBlend: "none",
      reason: "No image loaded yet.",
    };
  }

  try {
    const img = await loadImageForCanvas(imageUrl);
    const { imageData } = drawScaledImageData(img, 160);
    return analyzeBackdropFromPixels(imageData.data, imageData.width, imageData.height);
  } catch {
    const lower = imageUrl.toLowerCase().split("?")[0];
    const isJpeg = /\.(jpe?g)$/.test(lower);
    return {
      suitability: "cors-restricted",
      canAutoRemove: false,
      uniformityRatio: 0,
      transparentBorderRatio: 0,
      recommendedBlend: isJpeg ? "multiply" : "none",
      reason: isJpeg
        ? "Cross-origin JPEG cannot be pixel-edited directly in the browser. Use Frame Background Matching or re-upload the image from your device to enable Safe Background Removal."
        : "Cross-origin image pixels cannot be inspected directly in the browser. Use Frame Background Matching or re-upload from your device to enable Safe Background Removal.",
    };
  }
}

export interface BrowserCutoutPreviewResult {
  success: boolean;
  previewDataUrl?: string;
  analysis: BackdropAnalysis;
  removedPixelRatio: number;
  preservedForegroundRatio: number;
  warning?: string;
  error?: string;
}

/**
 * Generates an interactive non-destructive cutout preview data URL (capped at 720px for instant feedback).
 */
export async function generateCutoutPreviewInBrowser(
  imageUrl: string,
  options?: CutoutOptions
): Promise<BrowserCutoutPreviewResult> {
  try {
    const img = await loadImageForCanvas(imageUrl);
    const { canvas, ctx, imageData } = drawScaledImageData(img, 720);
    const processed = removeUniformBackgroundFromImageData(
      imageData.data,
      imageData.width,
      imageData.height,
      options
    );
    if (!processed.success || !processed.outputData) {
      return {
        success: false,
        analysis: processed.analysis,
        removedPixelRatio: processed.removedPixelRatio,
        preservedForegroundRatio: processed.preservedForegroundRatio,
        error: processed.error || "Could not cleanly isolate a uniform background.",
      };
    }

    const outImgData = new ImageData(
      new Uint8ClampedArray(processed.outputData),
      processed.width,
      processed.height
    );
    ctx.putImageData(outImgData, 0, 0);
    const previewDataUrl = canvas.toDataURL("image/png");
    return {
      success: true,
      previewDataUrl,
      analysis: processed.analysis,
      removedPixelRatio: processed.removedPixelRatio,
      preservedForegroundRatio: processed.preservedForegroundRatio,
      warning: processed.warning,
    };
  } catch (err) {
    return {
      success: false,
      analysis: {
        suitability: "cors-restricted",
        canAutoRemove: false,
        uniformityRatio: 0,
        transparentBorderRatio: 0,
        recommendedBlend: "none",
        reason:
          "Browser security blocked direct pixel editing for this external image URL. Re-upload the image from your device or use Frame Background Matching.",
      },
      removedPixelRatio: 0,
      preservedForegroundRatio: 1,
      error:
        err instanceof Error
          ? err.message
          : "Unable to process image pixels for automatic background removal.",
    };
  }
}

/**
 * Generates a high-resolution derived transparent WebP/PNG File ready for non-destructive
 * upload as a NEW asset (never overwriting the original upload).
 */
export async function exportCutoutFileFromImage(
  imageUrl: string,
  baseName: string,
  options?: CutoutOptions
): Promise<{ file: File; analysis: BackdropAnalysis; removedPixelRatio: number }> {
  const img = await loadImageForCanvas(imageUrl);
  // Preserve full native sharpness up to 2400px (avoid unnecessary downsampling of crisp product photography)
  const { canvas, ctx, imageData } = drawScaledImageData(img, 2400);
  const processed = removeUniformBackgroundFromImageData(
    imageData.data,
    imageData.width,
    imageData.height,
    options
  );
  if (!processed.success || !processed.outputData) {
    throw new Error(processed.error || "Safe background removal could not isolate a uniform background.");
  }

  const outImgData = new ImageData(
    new Uint8ClampedArray(processed.outputData),
    processed.width,
    processed.height
  );
  ctx.putImageData(outImgData, 0, 0);

  const toBlobAsync = (mime: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), mime, quality));

  // Prefer lossless PNG first to preserve crisp edges, fine hardware details, and clean alpha
  // without lossy compression artifacts; fall back to high-quality WebP only when PNG exceeds 4.5MB.
  let blob = await toBlobAsync("image/png");
  if (!blob || blob.size > 4.5 * 1024 * 1024) {
    const highQualityWebp = await toBlobAsync("image/webp", 0.96);
    if (highQualityWebp && highQualityWebp.type === "image/webp" && (!blob || highQualityWebp.size < blob.size)) {
      blob = highQualityWebp;
    }
  }
  if (!blob) {
    throw new Error("Could not encode transparent cutout image.");
  }
  if (blob.size > 4.9 * 1024 * 1024) {
    // Re-encode at 1600px high-quality WebP only if still exceeding the 5MB Supabase upload limit
    const smaller = drawScaledImageData(img, 1600);
    const smallerProc = removeUniformBackgroundFromImageData(
      smaller.imageData.data,
      smaller.imageData.width,
      smaller.imageData.height,
      options
    );
    if (smallerProc.success && smallerProc.outputData) {
      smaller.ctx.putImageData(
        new ImageData(new Uint8ClampedArray(smallerProc.outputData), smallerProc.width, smallerProc.height),
        0,
        0
      );
      const compactBlob = await new Promise<Blob | null>((resolve) =>
        smaller.canvas.toBlob((b) => resolve(b), "image/webp", 0.92)
      );
      if (compactBlob && compactBlob.size < blob.size) {
        blob = compactBlob;
      }
    }
  }

  const ext = blob.type === "image/webp" ? "webp" : "png";
  const safeSlug =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "product";
  const file = new File([blob], `${safeSlug}-cutout.${ext}`, {
    type: blob.type || `image/${ext}`,
  });

  return {
    file,
    analysis: processed.analysis,
    removedPixelRatio: processed.removedPixelRatio,
  };
}
