import {
  analyzeImageBackdropInBrowser,
  deltaELab,
  hexToRgb,
  parseSectionBackgroundCss,
  rgbToLab,
  type BackdropAnalysis,
} from "./imageBackgroundProcessor";
import {
  normalizeImagePresentation,
  preservePresentationOnImageReplace,
  sanitizeImagePresentationForStorage,
} from "./imagePresentation";
import type { ImagePresentationConfig } from "./types";

export type AutoBackgroundMatchKind =
  | "transparent-asset"
  | "exact-surface-match"
  | "white-on-light-blend"
  | "mismatched-solid-backdrop"
  | "complex-photo"
  | "unknown";

export interface AutoBackgroundMatchPlan {
  kind: AutoBackgroundMatchKind;
  destinationLabel: string;
  sectionBackground: string;
  sectionLabel: string;
  sectionIsDark: boolean;
  hasTransparency: boolean;
  detectedBackdropHex?: string;
  mismatchDetected: boolean;
  mismatchDeltaE?: number;
  suggestCutoutPreview: boolean;
  recommendedPatch: Partial<ImagePresentationConfig>;
  summary: string;
  detail: string;
}

/**
 * Pure, deterministic decision engine for Automatic Background Matching.
 *
 * Given an uploaded image's pixel backdrop analysis and its actual destination section surface
 * (HEX, rgb(), or CSS gradient), selects the safest, highest-fidelity presentation mode:
 * - Transparent PNG/WebP -> preserves alpha untouched & inherits section background (no multiply tinting).
 * - Solid backdrop already matching section surface -> keeps original pixels untouched.
 * - Pure/near-white backdrop on light/pastel section -> lossless `auto` multiply blend + optional cutout preview.
 * - Mismatched solid white/grey/coloured/dark backdrop -> preserves original pixels safely AND flags
 *   a mismatch with non-destructive Background Removal Preview so the admin inspects before applying.
 * - Complex photograph -> preserves original pixels untouched with honest guidance.
 */
export function evaluateAutoBackgroundMatch(params: {
  analysis: BackdropAnalysis;
  sectionBackground?: string;
  previousPresentation?: ImagePresentationConfig | null;
  destinationLabel?: string;
}): AutoBackgroundMatchPlan {
  const { analysis, previousPresentation } = params;
  const parsedSection = parseSectionBackgroundCss(params.sectionBackground);
  const destinationLabel = params.destinationLabel?.trim() || "this section";
  const prevNorm = normalizeImagePresentation(previousPresentation);

  // 1. Transparent PNG / Transparent WebP: preserve alpha transparency untouched!
  if (analysis.suitability === "already-transparent") {
    const keepTransparentMode = prevNorm.backgroundMode === "transparent";
    return {
      kind: "transparent-asset",
      destinationLabel,
      sectionBackground: parsedSection.cssValue,
      sectionLabel: parsedSection.label,
      sectionIsDark: parsedSection.isDark,
      hasTransparency: true,
      mismatchDetected: false,
      suggestCutoutPreview: false,
      recommendedPatch: {
        backgroundMode: keepTransparentMode ? "transparent" : "inherit",
        backdropBlend: "none",
        detectedBackdropHex: undefined,
        processedImageUrl: undefined,
        originalImageUrl: undefined,
      },
      summary: `Transparent image preserved — automatically inheriting ${parsedSection.label}.`,
      detail:
        "Alpha transparency was detected and preserved without flattening. The destination section background shows naturally behind the product.",
    };
  }

  // 2. Uniform solid or soft studio gradient backdrop detected (white, light grey, dark, or coloured)
  if (
    (analysis.suitability === "uniform-solid" || analysis.suitability === "soft-gradient") &&
    analysis.detectedHex
  ) {
    const detectedHex = analysis.detectedHex.toLowerCase();
    const detRgb = hexToRgb(detectedHex);
    const secRgb = hexToRgb(parsedSection.representativeHex);
    const deltaE =
      detRgb && secRgb
        ? Number(deltaELab(rgbToLab(detRgb[0], detRgb[1], detRgb[2]), rgbToLab(secRgb[0], secRgb[1], secRgb[2])).toFixed(1))
        : undefined;

    const isSolidSection = parsedSection.kind !== "gradient";
    // CIELAB Just Noticeable Difference (JND ≈ 2.2): #FFFFFF vs #F5F5F7 has ΔE ≈ 3.4 and reads as a visible rectangle
    const isExactSurfaceMatch = isSolidSection && deltaE !== undefined && deltaE <= 2.2;

    if (isExactSurfaceMatch) {
      return {
        kind: "exact-surface-match",
        destinationLabel,
        sectionBackground: parsedSection.cssValue,
        sectionLabel: parsedSection.label,
        sectionIsDark: parsedSection.isDark,
        hasTransparency: false,
        detectedBackdropHex: detectedHex,
        mismatchDetected: false,
        mismatchDeltaE: deltaE,
        suggestCutoutPreview: false,
        recommendedPatch: {
          backgroundMode: "inherit",
          backdropBlend: "none",
          detectedBackdropHex: detectedHex,
        },
        summary: `Image backdrop (${detectedHex.toUpperCase()}) already matches ${parsedSection.label}.`,
        detail:
          "Original uploaded pixels match the surrounding section cleanly — no destructive processing required.",
      };
    }

    const isPureWhiteBackdrop =
      analysis.backdropLuminance !== undefined && analysis.backdropLuminance >= 0.98;

    // Pure white backdrop on a light/pastel section blends losslessly via multiply (zero pixel mutation)
    if (isPureWhiteBackdrop && !parsedSection.isDark) {
      return {
        kind: "white-on-light-blend",
        destinationLabel,
        sectionBackground: parsedSection.cssValue,
        sectionLabel: parsedSection.label,
        sectionIsDark: false,
        hasTransparency: false,
        detectedBackdropHex: detectedHex,
        mismatchDetected: false,
        mismatchDeltaE: deltaE,
        suggestCutoutPreview: analysis.canAutoRemove,
        recommendedPatch: {
          backgroundMode: "inherit",
          backdropBlend: "auto",
          detectedBackdropHex: detectedHex,
        },
        summary: `White backdrop (${detectedHex.toUpperCase()}) auto-blended into ${parsedSection.label}.`,
        detail:
          "Pure white backdrop dissolves naturally into the light section without modifying the original upload. You can also preview a transparent cutout copy below.",
      };
    }

    // Mismatched solid backdrop (e.g. white JPG on black hero, grey JPG on white/pastel, coloured backdrop on any clashing surface)
    // Never silently delete pixels — keep original intact & invite live Background Removal Preview!
    return {
      kind: "mismatched-solid-backdrop",
      destinationLabel,
      sectionBackground: parsedSection.cssValue,
      sectionLabel: parsedSection.label,
      sectionIsDark: parsedSection.isDark,
      hasTransparency: false,
      detectedBackdropHex: detectedHex,
      mismatchDetected: true,
      mismatchDeltaE: deltaE,
      suggestCutoutPreview: analysis.canAutoRemove,
      recommendedPatch: {
        backgroundMode: "inherit",
        backdropBlend: "none",
        detectedBackdropHex: detectedHex,
      },
      summary: `Background mismatch: solid ${detectedHex.toUpperCase()} backdrop on ${parsedSection.label}.`,
      detail: analysis.canAutoRemove
        ? "Original upload preserved safely. Open Background Removal Preview below to inspect a non-destructive transparent cutout before applying."
        : "Original upload preserved safely. Match the frame colour or upload a transparent PNG/WebP for seamless blending.",
    };
  }

  // 3. Complex photographic/textured scene — never auto-cutout
  if (analysis.suitability === "complex-scene") {
    return {
      kind: "complex-photo",
      destinationLabel,
      sectionBackground: parsedSection.cssValue,
      sectionLabel: parsedSection.label,
      sectionIsDark: parsedSection.isDark,
      hasTransparency: false,
      mismatchDetected: false,
      suggestCutoutPreview: false,
      recommendedPatch: {
        backgroundMode: "inherit",
        backdropBlend: "none",
        detectedBackdropHex: undefined,
      },
      summary: `Full-frame photograph detected for ${parsedSection.label} — original pixels preserved.`,
      detail:
        "Automatic cutout is skipped for complex scenes to protect product details, shadows, and reflections. Adjust Object Fit (Cover/Contain) or Frame Background instead.",
    };
  }

  // 4. Unknown / CORS-restricted external image
  return {
    kind: "unknown",
    destinationLabel,
    sectionBackground: parsedSection.cssValue,
    sectionLabel: parsedSection.label,
    sectionIsDark: parsedSection.isDark,
    hasTransparency: false,
    mismatchDetected: false,
    suggestCutoutPreview: false,
    recommendedPatch: {
      backgroundMode: prevNorm.backgroundMode,
    },
    summary: `Image ready for ${parsedSection.label}.`,
    detail: analysis.reason,
  };
}

/**
 * Merges an Automatic Background Match recommendation onto an existing slot presentation
 * while preserving scale, position, padding, dimensions, objectFit, aspectRatio, and mobile settings.
 */
export function applyAutoBackgroundMatchToPresentation(
  previousPresentation: ImagePresentationConfig | null | undefined,
  plan: AutoBackgroundMatchPlan,
  nextImageUrl?: string | null
): ImagePresentationConfig | undefined {
  const basePreserved = preservePresentationOnImageReplace(previousPresentation, nextImageUrl) || {};
  const merged: ImagePresentationConfig = {
    ...basePreserved,
    ...plan.recommendedPatch,
  };
  return sanitizeImagePresentationForStorage(merged);
}

/**
 * Inspects a newly selected local File (PNG, WebP, JPG, AVIF) directly from browser memory
 * without CORS restrictions and without flattening or re-encoding the image.
 */
export async function analyzeUploadedImageFileInBrowser(file: File): Promise<BackdropAnalysis> {
  if (typeof window === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return {
      suitability: "unknown",
      canAutoRemove: false,
      uniformityRatio: 0,
      transparentBorderRatio: 0,
      recommendedBlend: "none",
      reason: "Browser image inspection unavailable in this environment.",
    };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await analyzeImageBackdropInBrowser(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * One-call reusable helper for any Admin uploader across Buy & Sell GH.
 * Analyzes the uploaded file (or URL fallback) against the destination section's real CSS background
 * and computes both the human-readable plan and the sanitized next ImagePresentationConfig.
 */
export async function autoMatchUploadedImageInBrowser(params: {
  file?: File;
  imageUrl?: string;
  sectionBackground?: string;
  destinationLabel?: string;
  previousPresentation?: ImagePresentationConfig | null;
}): Promise<{
  analysis: BackdropAnalysis;
  plan: AutoBackgroundMatchPlan;
  nextPresentation: ImagePresentationConfig | undefined;
}> {
  const analysis = params.file
    ? await analyzeUploadedImageFileInBrowser(params.file)
    : await analyzeImageBackdropInBrowser(params.imageUrl);

  const plan = evaluateAutoBackgroundMatch({
    analysis,
    sectionBackground: params.sectionBackground,
    previousPresentation: params.previousPresentation,
    destinationLabel: params.destinationLabel,
  });

  const nextPresentation = applyAutoBackgroundMatchToPresentation(
    params.previousPresentation,
    plan,
    params.imageUrl
  );

  return { analysis, plan, nextPresentation };
}
