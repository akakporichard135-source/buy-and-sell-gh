import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eraser,
  Eye,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  Monitor,
  MoveHorizontal,
  MoveVertical,
  Palette,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  Undo2,
  ZoomIn,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useOptionalCms } from "../../cms/CmsContext";
import { useResolvedMediaUrl } from "../../cms/localMediaStore";
import { useUnifiedStudioImageUrl } from "../../cms/unifiedProductCutout";
import {
  applyAutoBackgroundMatchToPresentation,
  evaluateAutoBackgroundMatch,
  type AutoBackgroundMatchPlan,
} from "../../cms/autoBackgroundMatch";
import {
  analyzeImageBackdropInBrowser,
  CUTOUT_EDGE_SOFTNESS_DEFAULT,
  CUTOUT_EDGE_SOFTNESS_MAX,
  CUTOUT_EDGE_SOFTNESS_MIN,
  CUTOUT_TOLERANCE_DEFAULT,
  CUTOUT_TOLERANCE_MAX,
  CUTOUT_TOLERANCE_MIN,
  exportCutoutFileFromImage,
  generateCutoutPreviewInBrowser,
  parseSectionBackgroundCss,
  type BackdropAnalysis,
  type BrowserCutoutPreviewResult,
} from "../../cms/imageBackgroundProcessor";
import {
  getEffectiveFrameBackgroundForViewport,
  hasActiveImageCutout,
  hasCustomImageFrameBackground,
  hasCustomImagePresentation,
  IMAGE_BACKGROUND_GRADIENT_PRESETS,
  IMG_MAX_HEIGHT_MAX,
  IMG_MAX_HEIGHT_MIN,
  IMG_OFFSET_MAX,
  IMG_OFFSET_MIN,
  IMG_PADDING_MAX,
  IMG_PADDING_MIN,
  IMG_SCALE_DEFAULT,
  IMG_SCALE_MAX,
  IMG_SCALE_MIN,
  IMG_WIDTH_MAX,
  IMG_WIDTH_MIN,
  normalizeHexColor,
  normalizeImagePresentation,
  preservePresentationOnImageReplace,
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  sanitizeCssGradient,
  sanitizeImagePresentationForStorage,
  sectionSurfaceToCssStyle,
  WEBSITE_THEME_BACKGROUNDS,
  WEBSITE_THEME_BG_LIST,
  type ImagePresentationPreset,
} from "../../cms/imagePresentation";
import type {
  ImageBackdropBlendMode,
  ImageBackgroundMode,
  ImageFramePosition,
  ImagePresentationAspect,
  ImagePresentationConfig,
  ImagePresentationFit,
  WebsiteThemeBgKey,
} from "../../cms/types";

export interface AdminImagePresentationControlsProps {
  slotId: string;
  imageUrl?: string;
  value?: ImagePresentationConfig;
  preset?: ImagePresentationPreset;
  defaultFit?: ImagePresentationFit;
  label?: string;
  /** Surrounding website section/card background (HEX, rgb(), or CSS linear/radial gradient) for accurate live matching */
  sectionBackground?: string;
  /** Optional custom uploader for derived transparent cutouts; defaults cleanly to CmsContext.uploadMedia */
  onUploadProcessedImage?: (file: File, label: string) => Promise<string>;
  /** Optional local pixel analysis computed directly from a freshly uploaded File before CDN round-trip */
  uploadedFileAnalysis?: { url?: string; analysis: BackdropAnalysis } | null;
  onChange: (next: ImagePresentationConfig | undefined) => void;
}

const SCALE_PRESETS = [75, 90, 100, 115, 130, 150] as const;
const PADDING_PRESETS = [0, 8, 16, 24, 32] as const;

const ASPECT_OPTIONS: Array<{ value: ImagePresentationAspect; label: string }> = [
  { value: "auto", label: "Auto (Natural)" },
  { value: "16/9", label: "16:9 Wide" },
  { value: "3/2", label: "3:2 Editorial" },
  { value: "4/3", label: "4:3 Studio" },
  { value: "1/1", label: "1:1 Square" },
  { value: "4/5", label: "4:5 Portrait" },
  { value: "21/9", label: "21:9 Cinema" },
];

const FIT_OPTIONS: Array<{ value: ImagePresentationFit; label: string }> = [
  { value: "contain", label: "Contain" },
  { value: "cover", label: "Cover" },
  { value: "natural", label: "Natural" },
];

const BG_MODE_OPTIONS: Array<{
  value: ImageBackgroundMode;
  label: string;
  shortLabel: string;
  recommended?: boolean;
}> = [
  {
    value: "inherit",
    label: "Inherit Section Background (Recommended Default)",
    shortLabel: "Inherit Section",
    recommended: true,
  },
  { value: "theme", label: "Website Theme Background", shortLabel: "Website Theme" },
  { value: "white", label: "White Background (#FFFFFF)", shortLabel: "White" },
  { value: "transparent", label: "Preserve Transparency (Transparent Frame)", shortLabel: "Transparent" },
  { value: "custom", label: "Custom Background Colour", shortLabel: "Custom Colour" },
  { value: "gradient", label: "Gradient Background", shortLabel: "Gradient" },
];

const BLEND_MODE_OPTIONS: Array<{
  value: Exclude<ImageBackdropBlendMode, "cutout">;
  label: string;
  hint: string;
}> = [
  { value: "auto", label: "Auto Match", hint: "Blends pure white on light & black on dark" },
  { value: "none", label: "Original Image BG", hint: "Keep original pixels untouched (no CSS blend)" },
  { value: "multiply", label: "Blend White → Light", hint: "CSS multiply (hides pure white on light sections)" },
  { value: "screen", label: "Blend Black → Dark", hint: "CSS screen (hides pure black on dark sections)" },
];

const FRAME_POSITION_GRID: Array<{ value: ImageFramePosition; label: string; short: string }> = [
  { value: "top-left", label: "Top Left", short: "↖" },
  { value: "top", label: "Top", short: "↑" },
  { value: "top-right", label: "Top Right", short: "↗" },
  { value: "left", label: "Left", short: "←" },
  { value: "center", label: "Center", short: "•" },
  { value: "right", label: "Right", short: "→" },
  { value: "bottom-left", label: "Bottom Left", short: "↙" },
  { value: "bottom", label: "Bottom", short: "↓" },
  { value: "bottom-right", label: "Bottom Right", short: "↘" },
];

const CHECKERBOARD_BG: CSSProperties = {
  backgroundImage:
    "linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)",
  backgroundSize: "12px 12px",
  backgroundPosition: "0 0, 0 6px, 6px -6px, -6px 0px",
};

function parseGradientStops(css?: string): {
  kind: "linear" | "radial";
  angle: number;
  from: string;
  to: string;
} {
  if (!css) return { kind: "linear", angle: 180, from: "#f5f5f7", to: "#ffffff" };
  const isRadial = /^radial-gradient/i.test(css.trim());
  const angleMatch = css.match(/linear-gradient\(\s*(\d+)deg/i);
  const hexes = css.match(/#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}/g) || [];
  return {
    kind: isRadial ? "radial" : "linear",
    angle: angleMatch ? Math.min(360, Math.max(0, Number(angleMatch[1]))) : 180,
    from: normalizeHexColor(hexes[0]) || "#f5f5f7",
    to: normalizeHexColor(hexes[1]) || "#ffffff",
  };
}

function buildGradientCss(kind: "linear" | "radial", angle: number, from: string, to: string): string {
  if (kind === "radial") {
    return `radial-gradient(circle at center, ${from} 0%, ${to} 100%)`;
  }
  return `linear-gradient(${angle}deg, ${from} 0%, ${to} 100%)`;
}

export interface ImageFrameBackgroundFieldsProps {
  slotId: string;
  viewport: "desktop" | "mobile";
  value?: ImagePresentationConfig;
  imageUrl?: string;
  sectionBackground?: string;
  onUploadProcessedImage?: (file: File, label: string) => Promise<string>;
  /** Optional callback to propagate a temporary in-progress cutout preview data URL to the parent preview stage */
  onLiveCutoutPreviewChange?: (previewUrl: string | null) => void;
  /** Optional signal counter to open the non-destructive background removal preview automatically on mismatch */
  autoOpenCutoutSignal?: number;
  /** Latest Automatic Background Match evaluation plan for clear inline guidance */
  autoMatchPlan?: AutoBackgroundMatchPlan | null;
  /** Triggers manual Automatic Background Matching immediately on the current image */
  onRunAutoMatch?: () => void;
  onCommit: (patch: Partial<ImagePresentationConfig>) => void;
}

/**
 * Shared reusable Image Frame Background, Safe Non-Destructive Background Removal,
 * Visual Blending, Padding & Frame Positioning panel used across AdminImagePresentationControls
 * and HeroImageTransformControls.
 */
export function ImageFrameBackgroundFields({
  slotId,
  viewport,
  value,
  imageUrl,
  sectionBackground,
  onUploadProcessedImage,
  onLiveCutoutPreviewChange,
  autoOpenCutoutSignal,
  autoMatchPlan,
  onRunAutoMatch,
  onCommit,
}: ImageFrameBackgroundFieldsProps) {
  const cms = useOptionalCms();
  const isMobile = viewport === "mobile";
  const norm = normalizeImagePresentation(value);
  const eff = getEffectiveFrameBackgroundForViewport(norm, isMobile);
  const parsedSection = parseSectionBackgroundCss(sectionBackground);

  // Original source image is always preserved separately from any applied cutout
  const activeCutout = hasActiveImageCutout(norm, imageUrl);
  const sourceImageForAnalysis =
    (activeCutout && norm.originalImageUrl) ? norm.originalImageUrl : imageUrl;
  const { resolvedUrl: resolvedSourceImage } = useResolvedMediaUrl(sourceImageForAnalysis);
  const analyzableSourceUrl =
    sourceImageForAnalysis && sourceImageForAnalysis.startsWith("local-media://")
      ? resolvedSourceImage || ""
      : resolvedSourceImage || sourceImageForAnalysis || "";

  const [hexDraft, setHexDraft] = useState(eff.backgroundColor);
  const [gradDraft, setGradDraft] = useState(eff.backgroundGradient);
  const [analysis, setAnalysis] = useState<BackdropAnalysis | null>(null);

  // Safe non-destructive background removal studio state
  const [cutoutOpen, setCutoutOpen] = useState(false);
  const [tolerance, setTolerance] = useState<number>(norm.cutoutTolerance ?? CUTOUT_TOLERANCE_DEFAULT);
  const [edgeSoftness, setEdgeSoftness] = useState<number>(
    norm.cutoutEdgeSoftness ?? CUTOUT_EDGE_SOFTNESS_DEFAULT
  );
  const [preserveShadow, setPreserveShadow] = useState<boolean>(norm.preserveContactShadow !== false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [applyingCutout, setApplyingCutout] = useState(false);
  const [cutoutPreview, setCutoutPreview] = useState<BrowserCutoutPreviewResult | null>(null);
  const [cutoutStatus, setCutoutStatus] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [previewBackdrop, setPreviewBackdrop] = useState<"section" | "checkerboard">("section");
  const lastHandledAutoOpenRef = useRef(0);

  useEffect(() => {
    setHexDraft(eff.backgroundColor);
  }, [eff.backgroundColor, viewport]);

  useEffect(() => {
    setGradDraft(eff.backgroundGradient);
  }, [eff.backgroundGradient, viewport]);

  useEffect(() => {
    let cancelled = false;
    setCutoutOpen(false);
    setCutoutPreview(null);
    setCutoutStatus(null);
    onLiveCutoutPreviewChange?.(null);

    // If the underlying image was replaced with a different asset while stale cutout metadata
    // from the previous image remained, drop ONLY the stale cutout/backdrop metadata so ALL
    // frame background, padding, position, scale, offset, fit, and mobile settings survive intact.
    if (
      imageUrl &&
      norm.processedImageUrl &&
      norm.originalImageUrl &&
      norm.originalImageUrl !== imageUrl &&
      norm.processedImageUrl !== imageUrl
    ) {
      const preserved = preservePresentationOnImageReplace(norm, imageUrl);
      onCommit({
        processedImageUrl: undefined,
        originalImageUrl: undefined,
        cutoutTolerance: undefined,
        cutoutEdgeSoftness: undefined,
        preserveContactShadow: undefined,
        detectedBackdropHex: undefined,
        backdropBlend: preserved?.backdropBlend,
      });
    }

    if (!analyzableSourceUrl) {
      setAnalysis(null);
      return;
    }
    void analyzeImageBackdropInBrowser(analyzableSourceUrl).then((res) => {
      if (cancelled) return;
      setAnalysis(res);
      // If the uploaded asset is already a transparent PNG/WebP, clear any stale solid-backdrop
      // hex or blend hint carried over from a previously replaced opaque photo.
      if (res.suitability === "already-transparent" && !activeCutout && norm.detectedBackdropHex) {
        onCommit({
          detectedBackdropHex: undefined,
          ...(norm.backdropBlend === "auto" ? { backdropBlend: undefined } : {}),
        });
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceImageForAnalysis, analyzableSourceUrl]);

  useEffect(() => {
    if (
      autoOpenCutoutSignal &&
      autoOpenCutoutSignal > lastHandledAutoOpenRef.current &&
      analyzableSourceUrl
    ) {
      lastHandledAutoOpenRef.current = autoOpenCutoutSignal;
      setCutoutOpen(true);
    }
  }, [autoOpenCutoutSignal, analyzableSourceUrl]);

  // Regenerate live non-destructive cutout preview whenever studio is open & sliders adjust
  useEffect(() => {
    if (!cutoutOpen || !analyzableSourceUrl) {
      onLiveCutoutPreviewChange?.(null);
      return;
    }
    let cancelled = false;
    setPreviewBusy(true);
    const timer = window.setTimeout(() => {
      void generateCutoutPreviewInBrowser(analyzableSourceUrl, {
        tolerance,
        edgeSoftness,
        preserveContactShadow: preserveShadow,
      }).then((res) => {
        if (cancelled) return;
        setCutoutPreview(res);
        setPreviewBusy(false);
        onLiveCutoutPreviewChange?.(res.success && res.previewDataUrl ? res.previewDataUrl : null);
      });
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutoutOpen, analyzableSourceUrl, tolerance, edgeSoftness, preserveShadow]);

  const setBgMode = (nextMode: ImageBackgroundMode) => {
    if (isMobile) {
      const patch: Partial<ImagePresentationConfig> = { mobileBackgroundMode: nextMode };
      if (nextMode === "theme" && !norm.mobileThemeBackground) {
        patch.mobileThemeBackground = eff.themeBackground;
      } else if (nextMode === "custom" && !norm.mobileBackgroundColor) {
        patch.mobileBackgroundColor = eff.backgroundColor;
      } else if (nextMode === "gradient" && !norm.mobileBackgroundGradient) {
        patch.mobileBackgroundGradient = eff.backgroundGradient;
      }
      onCommit(patch);
    } else {
      const patch: Partial<ImagePresentationConfig> = { backgroundMode: nextMode };
      if (nextMode === "theme" && !norm.themeBackground) {
        patch.themeBackground = eff.themeBackground;
      } else if (nextMode === "custom" && !norm.backgroundColor) {
        patch.backgroundColor = eff.backgroundColor;
      } else if (nextMode === "gradient" && !norm.backgroundGradient) {
        patch.backgroundGradient = eff.backgroundGradient;
      }
      onCommit(patch);
    }
  };

  const setCustomHex = (rawHex: string) => {
    setHexDraft(rawHex);
    const valid = normalizeHexColor(rawHex);
    if (!valid) return;
    if (isMobile) {
      onCommit({ mobileBackgroundMode: "custom", mobileBackgroundColor: valid });
    } else {
      onCommit({ backgroundMode: "custom", backgroundColor: valid });
    }
  };

  const setThemeKey = (key: WebsiteThemeBgKey) => {
    if (isMobile) {
      onCommit({ mobileBackgroundMode: "theme", mobileThemeBackground: key });
    } else {
      onCommit({ backgroundMode: "theme", themeBackground: key });
    }
  };

  const setGradientCss = (rawCss: string) => {
    setGradDraft(rawCss);
    const valid = sanitizeCssGradient(rawCss);
    if (!valid) return;
    if (isMobile) {
      onCommit({ mobileBackgroundMode: "gradient", mobileBackgroundGradient: valid });
    } else {
      onCommit({ backgroundMode: "gradient", backgroundGradient: valid });
    }
  };

  const setPadding = (px: number | undefined) => {
    if (isMobile) {
      onCommit({ mobileBackgroundPaddingPx: px });
    } else {
      onCommit({ backgroundPaddingPx: px });
    }
  };

  const setFramePosition = (pos: ImageFramePosition) => {
    if (isMobile) {
      onCommit({ mobileFramePosition: pos });
    } else {
      onCommit({ framePosition: pos });
    }
  };

  const setBlendMode = (blend: Exclude<ImageBackdropBlendMode, "cutout">) => {
    setCutoutOpen(false);
    onLiveCutoutPreviewChange?.(null);
    onCommit({
      backdropBlend: blend,
      detectedBackdropHex: analysis?.detectedHex || norm.detectedBackdropHex,
    });
  };

  const handleApplyCutout = async () => {
    if (!sourceImageForAnalysis || !analyzableSourceUrl) return;
    setApplyingCutout(true);
    setCutoutStatus(null);
    try {
      const { file, analysis: exportAnalysis } = await exportCutoutFileFromImage(
        analyzableSourceUrl,
        slotId,
        {
          tolerance,
          edgeSoftness,
          preserveContactShadow: preserveShadow,
        }
      );

      let uploadedUrl = "";
      if (onUploadProcessedImage) {
        uploadedUrl = await onUploadProcessedImage(file, `${slotId} background-matched cutout`);
      } else if (cms?.uploadMedia) {
        const uploaded = await cms.uploadMedia(file, "storefront", `${slotId} cutout`);
        uploadedUrl = uploaded.url;
      } else {
        // Fallback for isolated/local previews without CMS provider
        uploadedUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Could not read cutout image."));
          reader.readAsDataURL(file);
        });
      }

      if (!uploadedUrl) {
        throw new Error("Cutout upload returned an empty URL.");
      }

      onCommit({
        backdropBlend: "cutout",
        originalImageUrl: sourceImageForAnalysis,
        processedImageUrl: uploadedUrl,
        cutoutTolerance: tolerance,
        cutoutEdgeSoftness: edgeSoftness,
        preserveContactShadow: preserveShadow,
        detectedBackdropHex: exportAnalysis.detectedHex || analysis?.detectedHex,
      });

      setCutoutOpen(false);
      onLiveCutoutPreviewChange?.(null);
      setCutoutStatus({
        type: "success",
        text: "Transparent cutout applied! Original upload was preserved — click Save Draft or Publish Live to persist.",
      });
    } catch (err) {
      setCutoutStatus({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not apply background removal. Original image remains untouched.",
      });
    } finally {
      setApplyingCutout(false);
    }
  };

  const handleResetToOriginalImage = () => {
    setCutoutOpen(false);
    setCutoutPreview(null);
    onLiveCutoutPreviewChange?.(null);
    onCommit({
      backdropBlend: undefined,
      processedImageUrl: undefined,
      originalImageUrl: undefined,
      cutoutTolerance: undefined,
      cutoutEdgeSoftness: undefined,
      preserveContactShadow: undefined,
    });
    setCutoutStatus({
      type: "success",
      text: "Restored original uploaded image.",
    });
  };

  const clearMobileBackgroundOverride = () => {
    onCommit({
      mobileBackgroundMode: undefined,
      mobileThemeBackground: undefined,
      mobileBackgroundColor: undefined,
      mobileBackgroundGradient: undefined,
      mobileBackgroundPaddingPx: undefined,
      mobileFramePosition: undefined,
    });
  };

  const parsedGrad = parseGradientStops(eff.backgroundGradient);
  const canShowCutoutTool = Boolean(
    sourceImageForAnalysis &&
      (analysis?.canAutoRemove || activeCutout)
  );

  return (
    <div
      data-testid={`img-pres-bg-panel-${slotId}`}
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2.5"
    >
      {/* Header & Section vs Image Distinction */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-800">
          <Palette size={12} className="text-[#b17d12] shrink-0" />
          <span>Image Background &amp; Blending ({isMobile ? "Mobile" : "Desktop"})</span>
        </div>
        {isMobile && norm.backgroundMode !== "inherit" && !eff.isMobileOverride && (
          <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[9.5px] font-semibold">
            Using Desktop frame · edit below for Mobile override
          </span>
        )}
        {isMobile && eff.isMobileOverride && (
          <button
            type="button"
            data-testid={`img-pres-bg-clear-mobile-${slotId}`}
            onClick={clearMobileBackgroundOverride}
            className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 text-[9.5px] font-bold"
          >
            Mobile override active · Sync to Desktop
          </button>
        )}
      </div>

      <p className="text-[10px] text-slate-500 leading-snug">
        Actual section surface: <strong>{parsedSection.label}</strong>. Frame settings style{" "}
        <strong>only this image&apos;s frame</strong> — the surrounding website section remains untouched.
      </p>

      {/* 0. Automatic Background Matching Toggle & Live Status */}
      <div
        data-testid={`img-pres-auto-match-bar-${slotId}`}
        className={`rounded-md border px-2.5 py-2 space-y-1.5 ${
          autoMatchPlan?.mismatchDetected && !activeCutout
            ? "bg-amber-50/90 border-amber-300 text-amber-950"
            : autoMatchPlan?.hasTransparency || activeCutout
            ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
            : "bg-white border-slate-200 text-slate-800"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[10px] font-bold cursor-pointer">
            <input
              type="checkbox"
              data-testid={`img-pres-auto-match-toggle-${slotId}`}
              checked={norm.autoBackgroundMatch !== false}
              onChange={(e) =>
                onCommit({ autoBackgroundMatch: e.target.checked ? undefined : false })
              }
              className="rounded border-slate-300 accent-slate-900"
            />
            <span>Automatic Background Matching on Upload</span>
          </label>
          {onRunAutoMatch && sourceImageForAnalysis && (
            <button
              type="button"
              data-testid={`img-pres-auto-match-run-${slotId}`}
              onClick={onRunAutoMatch}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[9.5px] font-bold transition"
            >
              <Sparkles size={10} className="text-[#d4af37]" />
              <span>Auto-Match Now</span>
            </button>
          )}
        </div>
        {autoMatchPlan && (
          <div data-testid={`img-pres-auto-match-summary-${slotId}`} className="text-[9.5px] leading-snug">
            <span className="font-bold">{autoMatchPlan.summary}</span>{" "}
            <span className="opacity-85">{autoMatchPlan.detail}</span>
          </div>
        )}
      </div>

      {/* 1. Six Frame Background Options */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(122px,1fr))] gap-1.5">
        {BG_MODE_OPTIONS.map((opt) => {
          const active = eff.mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              data-testid={`img-pres-bg-mode-${opt.value}-${slotId}`}
              aria-pressed={active}
              onClick={() => setBgMode(opt.value)}
              title={opt.label}
              className={`px-2 py-1.5 rounded-md border text-[10px] font-bold text-left transition flex items-center gap-1.5 whitespace-nowrap ${
                active
                  ? "bg-slate-900 border-slate-900 text-white shadow-2xs"
                  : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span
                className="w-3 h-3 rounded-xs border border-slate-300/80 shrink-0"
                style={
                  opt.value === "white"
                    ? { backgroundColor: "#ffffff" }
                    : opt.value === "transparent"
                    ? CHECKERBOARD_BG
                    : opt.value === "custom"
                    ? { backgroundColor: eff.backgroundColor }
                    : opt.value === "gradient"
                    ? { backgroundImage: eff.backgroundGradient }
                    : opt.value === "theme"
                    ? {
                        backgroundColor:
                          WEBSITE_THEME_BACKGROUNDS[eff.themeBackground]?.hex || "#f5f5f7",
                      }
                    : sectionSurfaceToCssStyle(sectionBackground)
                }
              />
              <span className="truncate">{opt.shortLabel}</span>
              {opt.recommended && (
                <span
                  className={`ml-auto text-[8.5px] px-1 rounded ${
                    active ? "bg-[#d4af37] text-[#111]" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  Rec
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Mode-specific Controls */}
      {eff.mode === "theme" && (
        <div className="space-y-1.5 pt-0.5">
          <div className="text-[10px] font-bold text-slate-600">
            Buy &amp; Sell GH Website Theme Surface
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEBSITE_THEME_BG_LIST.map((sw) => {
              const selected = eff.themeBackground === sw.key;
              return (
                <button
                  key={sw.key}
                  type="button"
                  data-testid={`img-pres-bg-theme-${sw.key}-${slotId}`}
                  onClick={() => setThemeKey(sw.key)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap transition ${
                    selected
                      ? "border-[#d4af37] ring-1 ring-[#d4af37]/40 bg-[#fbf8ef] text-slate-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded border border-slate-300 shrink-0"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span>{sw.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {eff.mode === "custom" && (
        <div className="space-y-1.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-700">
              <span>Colour Picker</span>
              <input
                type="color"
                aria-label={`${viewport} custom image background colour picker`}
                data-testid={`img-pres-bg-picker-${slotId}`}
                value={normalizeHexColor(eff.backgroundColor) || "#f5f5f7"}
                onChange={(e) => setCustomHex(e.target.value)}
                className="h-7 w-9 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-700">
              <span>HEX</span>
              <input
                type="text"
                aria-label={`${viewport} custom image background HEX colour`}
                data-testid={`img-pres-bg-hex-${slotId}`}
                value={hexDraft}
                onChange={(e) => setCustomHex(e.target.value)}
                onBlur={() => setHexDraft(eff.backgroundColor)}
                placeholder="#f5f5f7"
                className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-bold text-slate-800"
              />
            </label>
            {parsedSection.representativeHex && (
              <button
                type="button"
                data-testid={`img-pres-bg-match-section-${slotId}`}
                onClick={() => setCustomHex(parsedSection.representativeHex!)}
                className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                Match Section ({parsedSection.representativeHex.toUpperCase()})
              </button>
            )}
            {analysis?.detectedHex && analysis.suitability !== "already-transparent" && (
              <button
                type="button"
                data-testid={`img-pres-bg-match-edge-${slotId}`}
                onClick={() => setCustomHex(analysis.detectedHex!)}
                className="px-2 py-1 rounded-md border border-[#d4af37]/60 bg-[#fbf8ef] hover:bg-[#f5ebd0] text-[10px] font-bold text-[#8c6411]"
              >
                Match Photo Edge ({analysis.detectedHex.toUpperCase()})
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {["#ffffff", "#f5f5f7", "#fbf8ef", "#f7f4ec", "#e8ecf2", "#1d1d1f", "#000000"].map(
              (hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex.toUpperCase()}
                  onClick={() => setCustomHex(hex)}
                  className={`w-5 h-5 rounded border transition ${
                    eff.backgroundColor === hex
                      ? "border-[#d4af37] ring-2 ring-[#d4af37]/40 scale-105"
                      : "border-slate-300"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              )
            )}
          </div>
        </div>
      )}

      {eff.mode === "gradient" && (
        <div className="space-y-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {IMAGE_BACKGROUND_GRADIENT_PRESETS.map((gp) => (
              <button
                key={gp.id}
                type="button"
                data-testid={`img-pres-bg-grad-preset-${gp.id}-${slotId}`}
                onClick={() => setGradientCss(gp.css)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-semibold transition ${
                  eff.backgroundGradient === gp.css
                    ? "border-[#d4af37] bg-[#fbf8ef] text-slate-900"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded border border-slate-300 shrink-0"
                  style={{ backgroundImage: gp.css }}
                />
                <span>{gp.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              <span>Style</span>
              <select
                value={parsedGrad.kind}
                onChange={(e) =>
                  setGradientCss(
                    buildGradientCss(
                      e.target.value as "linear" | "radial",
                      parsedGrad.angle,
                      parsedGrad.from,
                      parsedGrad.to
                    )
                  )
                }
                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700"
              >
                <option value="linear">Linear</option>
                <option value="radial">Radial</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              <span>Start</span>
              <input
                type="color"
                value={parsedGrad.from}
                onChange={(e) =>
                  setGradientCss(
                    buildGradientCss(parsedGrad.kind, parsedGrad.angle, e.target.value, parsedGrad.to)
                  )
                }
                className="h-6 w-8 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              <span>End</span>
              <input
                type="color"
                value={parsedGrad.to}
                onChange={(e) =>
                  setGradientCss(
                    buildGradientCss(parsedGrad.kind, parsedGrad.angle, parsedGrad.from, e.target.value)
                  )
                }
                className="h-6 w-8 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
              />
            </label>
            {parsedGrad.kind === "linear" && (
              <label className="flex items-center gap-1 font-bold text-slate-600">
                <span>Angle</span>
                <input
                  type="number"
                  min={0}
                  max={360}
                  value={parsedGrad.angle}
                  onChange={(e) => {
                    const deg = Math.min(360, Math.max(0, Number(e.target.value) || 0));
                    setGradientCss(buildGradientCss("linear", deg, parsedGrad.from, parsedGrad.to));
                  }}
                  className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px]"
                />
                <span>°</span>
              </label>
            )}
          </div>

          <input
            type="text"
            aria-label={`${viewport} CSS background gradient`}
            data-testid={`img-pres-bg-gradient-${slotId}`}
            value={gradDraft}
            onChange={(e) => setGradientCss(e.target.value)}
            onBlur={() => setGradDraft(eff.backgroundGradient)}
            placeholder="linear-gradient(180deg, #f5f5f7 0%, #ffffff 100%)"
            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10.5px] text-slate-700"
          />
        </div>
      )}

      {/* 2. Image Background Matching & Safe Non-Destructive Removal */}
      {sourceImageForAnalysis && (
        <div
          data-testid={`img-pres-matching-section-${slotId}`}
          className="rounded-lg border border-slate-200/90 bg-white p-2.5 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-800">
              <Layers size={12} className="text-[#b17d12] shrink-0" />
              <span>Image Background Matching</span>
              {activeCutout && (
                <span
                  data-testid={`img-pres-cutout-active-badge-${slotId}`}
                  className="px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[9px] font-bold"
                >
                  Transparent Cutout Active
                </span>
              )}
            </span>

            {activeCutout && (
              <button
                type="button"
                data-testid={`img-pres-restore-original-${slotId}`}
                onClick={handleResetToOriginalImage}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[9.5px] font-bold transition"
              >
                <Undo2 size={10} />
                <span>Reset to Original Image</span>
              </button>
            )}
          </div>

          {/* Pixel Blending Modes (always available for fast non-destructive matching) */}
          <div className="flex flex-wrap items-center gap-1">
            {BLEND_MODE_OPTIONS.map((opt) => {
              const selected = !activeCutout && (norm.backdropBlend || "none") === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`img-pres-blend-${opt.value}-${slotId}`}
                  title={opt.hint}
                  onClick={() => setBlendMode(opt.value)}
                  className={`px-2 py-1 rounded-md border text-[9.5px] font-bold transition ${
                    selected
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {canShowCutoutTool && (
              <button
                type="button"
                data-testid={`img-pres-cutout-toggle-${slotId}`}
                onClick={() => {
                  setCutoutOpen((prev) => !prev);
                  setCutoutStatus(null);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[9.5px] font-bold transition ${
                  cutoutOpen || activeCutout
                    ? "bg-[#fbf8ef] border-[#d4af37] text-[#8c6411]"
                    : "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                }`}
              >
                <Eraser size={10} />
                <span>
                  {cutoutOpen
                    ? "Close Removal Studio"
                    : activeCutout
                    ? "Refine Cutout"
                    : "Remove Solid Background"}
                </span>
              </button>
            )}
          </div>

          {/* Honest Diagnostic Notice */}
          {analysis && analysis.suitability !== "unknown" && (
            <div
              data-testid={`img-pres-backdrop-notice-${slotId}`}
              className={`rounded-md border px-2.5 py-1.5 text-[10px] leading-relaxed flex items-start gap-2 ${
                activeCutout || analysis.suitability === "already-transparent"
                  ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                  : analysis.canAutoRemove
                  ? "bg-amber-50/85 border-amber-200 text-amber-950"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              {activeCutout || analysis.suitability === "already-transparent" ? (
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : analysis.canAutoRemove ? (
                <AlertCircle size={13} className="text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <Info size={13} className="text-slate-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0 flex-1">
                <div>
                  {activeCutout
                    ? "Derived transparent cutout is active. Your original uploaded image is preserved and can be restored at any time."
                    : analysis.reason}
                </div>
                {!activeCutout && analysis.detectedHex && analysis.suitability !== "already-transparent" && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {analysis.canAutoRemove && !cutoutOpen && (
                      <button
                        type="button"
                        data-testid={`img-pres-quick-remove-bg-${slotId}`}
                        onClick={() => setCutoutOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[9.5px] hover:bg-slate-800"
                      >
                        <Eraser size={10} />
                        <span>Preview Background Removal</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCustomHex(analysis.detectedHex!)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-950 font-bold text-[9.5px] hover:bg-amber-100"
                    >
                      <Sparkles size={10} />
                      <span>Match Frame to {analysis.detectedHex.toUpperCase()}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Safe Non-Destructive Background Removal Interactive Preview Studio */}
          {cutoutOpen && (
            <div
              data-testid={`img-pres-cutout-studio-${slotId}`}
              className="rounded-lg border border-[#d4af37]/50 bg-[#fbf8ef]/60 p-2.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold text-slate-900 inline-flex items-center gap-1">
                  <Eye size={11} className="text-[#b17d12]" />
                  <span>Preview Before Saving (Non-Destructive)</span>
                </span>
                <div className="inline-flex rounded-md bg-white border border-slate-200 p-0.5 text-[9.5px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewBackdrop("section")}
                    className={`px-2 py-0.5 rounded ${
                      previewBackdrop === "section"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    On Section BG
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBackdrop("checkerboard")}
                    className={`px-2 py-0.5 rounded ${
                      previewBackdrop === "checkerboard"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Transparency Grid
                  </button>
                </div>
              </div>

              {/* Side-by-Side Original vs Cutout Comparison */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="text-[9.5px] font-bold text-slate-500 text-center">
                    Original Upload
                  </div>
                  <div
                    className="h-28 rounded-md border border-slate-200 overflow-hidden flex items-center justify-center p-1.5"
                    style={
                      previewBackdrop === "checkerboard"
                        ? CHECKERBOARD_BG
                        : sectionSurfaceToCssStyle(sectionBackground)
                    }
                  >
                    <img
                      src={analyzableSourceUrl || sourceImageForAnalysis}
                      alt="Original upload comparison"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[9.5px] font-bold text-slate-800 text-center">
                    Matched Cutout Preview
                  </div>
                  <div
                    data-testid={`img-pres-cutout-preview-box-${slotId}`}
                    className="h-28 rounded-md border border-[#d4af37]/70 overflow-hidden flex items-center justify-center p-1.5 relative"
                    style={
                      previewBackdrop === "checkerboard"
                        ? CHECKERBOARD_BG
                        : sectionSurfaceToCssStyle(sectionBackground)
                    }
                  >
                    {previewBusy ? (
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white/90 text-[10px] font-bold text-slate-700">
                        <Loader2 size={12} className="animate-spin" />
                        <span>Processing...</span>
                      </div>
                    ) : cutoutPreview?.success && cutoutPreview.previewDataUrl ? (
                      <img
                        src={cutoutPreview.previewDataUrl}
                        alt="Background removed preview"
                        data-testid={`img-pres-cutout-preview-img-${slotId}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-rose-700 bg-white/95 px-2 py-1 rounded border border-rose-200 text-center">
                        {cutoutPreview?.error || "Adjust tolerance to isolate background"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tolerance, Edge Softness & Shadow Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                <div className="space-y-0.5">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Color Tolerance</span>
                    <span className="font-mono text-slate-500">{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Background removal tolerance"
                    data-testid={`img-pres-cutout-tolerance-${slotId}`}
                    min={CUTOUT_TOLERANCE_MIN}
                    max={CUTOUT_TOLERANCE_MAX}
                    step={1}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-[#d4af37]"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Edge Smoothness</span>
                    <span className="font-mono text-slate-500">{edgeSoftness}px</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Background removal edge smoothness"
                    data-testid={`img-pres-cutout-softness-${slotId}`}
                    min={CUTOUT_EDGE_SOFTNESS_MIN}
                    max={CUTOUT_EDGE_SOFTNESS_MAX}
                    step={0.5}
                    value={edgeSoftness}
                    onChange={(e) => setEdgeSoftness(Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>
              </div>

              {analysis?.backdropLuminance !== undefined && analysis.backdropLuminance >= 0.84 && (
                <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveShadow}
                    onChange={(e) => setPreserveShadow(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Preserve soft natural floor shadow beneath product</span>
                </label>
              )}

              {cutoutPreview?.warning && (
                <p className="text-[9.5px] text-amber-800 font-semibold">{cutoutPreview.warning}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#d4af37]/30">
                <span className="text-[9.5px] text-slate-600">
                  Saves as a separate transparent copy — original upload is never overwritten.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCutoutOpen(false);
                      onLiveCutoutPreviewChange?.(null);
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 text-[10px] font-bold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid={`img-pres-cutout-apply-${slotId}`}
                    disabled={applyingCutout || previewBusy || !cutoutPreview?.success}
                    onClick={() => void handleApplyCutout()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold disabled:opacity-40"
                  >
                    {applyingCutout ? (
                      <>
                        <Loader2 size={11} className="animate-spin" />
                        <span>Saving Cutout...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={11} className="text-[#d4af37]" />
                        <span>Apply Background Removal</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {cutoutStatus && (
            <div
              data-testid={`img-pres-cutout-status-${slotId}`}
              className={`rounded-md border px-2.5 py-1.5 text-[10px] font-semibold flex items-center gap-1.5 ${
                cutoutStatus.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {cutoutStatus.type === "success" ? (
                <CheckCircle2 size={12} className="shrink-0" />
              ) : (
                <AlertCircle size={12} className="shrink-0" />
              )}
              <span>{cutoutStatus.text}</span>
            </div>
          )}
        </div>
      )}

      {/* 3. Padding & Image Frame Positioning */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(195px,1fr))] gap-3 pt-1.5 border-t border-slate-200/70">
        {/* Background Padding */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <span className="font-bold text-slate-700 whitespace-nowrap">Image Frame Padding</span>
            <span className="font-mono text-slate-500 whitespace-nowrap">
              {eff.paddingPx !== undefined ? `${eff.paddingPx}px` : "Auto"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setPadding(undefined)}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold transition ${
                eff.paddingPx === undefined
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              Auto
            </button>
            {PADDING_PRESETS.map((px) => (
              <button
                key={px}
                type="button"
                onClick={() => setPadding(px)}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold transition ${
                  eff.paddingPx === px
                    ? "bg-[#d4af37] text-[#111]"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {px}px
              </button>
            ))}
          </div>
          <input
            type="range"
            aria-label={`${viewport} image frame padding`}
            data-testid={`img-pres-bg-padding-${slotId}`}
            min={IMG_PADDING_MIN}
            max={IMG_PADDING_MAX}
            value={eff.paddingPx ?? 0}
            onChange={(e) => setPadding(Number(e.target.value))}
            className="w-full accent-slate-900"
          />
        </div>

        {/* Image Frame Positioning (3x3 alignment grid + select) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <span className="inline-flex items-center gap-1 font-bold text-slate-700 whitespace-nowrap">
              <LayoutGrid size={10} className="text-slate-500 shrink-0" />
              <span>Image Frame Position</span>
            </span>
            <span className="font-mono text-slate-500 whitespace-nowrap">{eff.framePosition}</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md border border-slate-200 bg-white shrink-0"
              role="group"
              aria-label="Image frame alignment grid"
            >
              {FRAME_POSITION_GRID.map((pos) => (
                <button
                  key={pos.value}
                  type="button"
                  title={pos.label}
                  data-testid={`img-pres-bg-pos-${pos.value}-${slotId}`}
                  onClick={() => setFramePosition(pos.value)}
                  className={`w-5 h-5 rounded-xs text-[10px] font-bold flex items-center justify-center transition ${
                    eff.framePosition === pos.value
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  {pos.short}
                </button>
              ))}
            </div>
            <select
              aria-label={`${viewport} image frame position`}
              data-testid={`img-pres-bg-position-${slotId}`}
              value={eff.framePosition}
              onChange={(e) => setFramePosition(e.target.value as ImageFramePosition)}
              className="flex-1 min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
            >
              {FRAME_POSITION_GRID.map((pos) => (
                <option key={pos.value} value={pos.value}>
                  {pos.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminImagePresentationControls({
  slotId,
  imageUrl,
  value,
  preset = "card",
  defaultFit = "contain",
  label = "Image Background, Scale & Framing",
  sectionBackground,
  onUploadProcessedImage,
  uploadedFileAnalysis,
  onChange,
}: AdminImagePresentationControlsProps) {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [liveCutoutPreviewUrl, setLiveCutoutPreviewUrl] = useState<string | null>(null);
  const [showAlphaGrid, setShowAlphaGrid] = useState(false);
  const [autoMatchPlan, setAutoMatchPlan] = useState<AutoBackgroundMatchPlan | null>(null);
  const [autoOpenCutoutSignal, setAutoOpenCutoutSignal] = useState(0);

  const norm = normalizeImagePresentation(value);
  const prevImageUrlRef = useRef<string | undefined>(imageUrl);
  const consumedUploadAnalysisRef = useRef<BackdropAnalysis | null>(null);
  const isCustom = hasCustomImagePresentation(value, "any");
  const isMobile = viewport === "mobile";

  const applyPlanToSlot = (
    analysisResult: BackdropAnalysis,
    targetUrl: string | undefined,
    openMismatchPreview: boolean
  ) => {
    const plan = evaluateAutoBackgroundMatch({
      analysis: analysisResult,
      sectionBackground,
      previousPresentation: value,
      destinationLabel: label || slotId,
    });
    setAutoMatchPlan(plan);
    const nextPres = applyAutoBackgroundMatchToPresentation(value, plan, targetUrl);
    onChange(nextPres);
    if (openMismatchPreview && plan.mismatchDetected && plan.suggestCutoutPreview) {
      setOpen(true);
      setAutoOpenCutoutSignal((n) => n + 1);
    }
  };

  const { resolvedUrl: resolvedSlotImageUrl } = useResolvedMediaUrl(imageUrl);
  const analyzableSlotImageUrl =
    imageUrl && imageUrl.startsWith("local-media://")
      ? resolvedSlotImageUrl || ""
      : resolvedSlotImageUrl || imageUrl || "";

  // Automatic Background Matching whenever an administrator uploads or replaces the slot image.
  // Never mutates existing saved CMS records on initial mount (only fires when `imageUrl` changes).
  useEffect(() => {
    const previousUrl = prevImageUrlRef.current;
    if (!imageUrl) {
      prevImageUrlRef.current = imageUrl;
      return;
    }
    if (norm.autoBackgroundMatch === false) {
      prevImageUrlRef.current = imageUrl;
      return;
    }

    const canUseUploadedAnalysis =
      uploadedFileAnalysis &&
      uploadedFileAnalysis.analysis !== consumedUploadAnalysisRef.current &&
      (!uploadedFileAnalysis.url || uploadedFileAnalysis.url === imageUrl);

    if (imageUrl === previousUrl && !canUseUploadedAnalysis) return;
    if (!canUseUploadedAnalysis && !analyzableSlotImageUrl) return;
    prevImageUrlRef.current = imageUrl;

    // Skip if the URL change is simply activating an already-applied cutout for this asset
    if (
      norm.backdropBlend === "cutout" &&
      (norm.processedImageUrl === imageUrl || norm.originalImageUrl === imageUrl)
    ) {
      return;
    }

    let cancelled = false;
    const run = async () => {
      if (canUseUploadedAnalysis && uploadedFileAnalysis) {
        consumedUploadAnalysisRef.current = uploadedFileAnalysis.analysis;
      }
      const localAnalysis = canUseUploadedAnalysis && uploadedFileAnalysis
        ? uploadedFileAnalysis.analysis
        : await analyzeImageBackdropInBrowser(analyzableSlotImageUrl);
      if (cancelled) return;
      applyPlanToSlot(localAnalysis, imageUrl, true);
    };
    void run();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl, analyzableSlotImageUrl, sectionBackground, uploadedFileAnalysis]);

  const handleManualAutoMatch = async () => {
    if (!imageUrl || !analyzableSlotImageUrl) return;
    const analysisResult = await analyzeImageBackdropInBrowser(analyzableSlotImageUrl);
    applyPlanToSlot(analysisResult, imageUrl, true);
  };

  const activeScale = isMobile ? norm.mobileScale : norm.desktopScale;
  const activeOffsetX = isMobile ? norm.mobileOffsetX : norm.desktopOffsetX;
  const activeOffsetY = isMobile ? norm.mobileOffsetY : norm.desktopOffsetY;
  const activeWidthPct = isMobile ? norm.mobileWidthPct : norm.desktopWidthPct;
  const activeMaxHeightPx = isMobile ? norm.mobileMaxHeightPx : norm.desktopMaxHeightPx;
  const effBg = getEffectiveFrameBackgroundForViewport(norm, isMobile);
  const activeCutout = hasActiveImageCutout(norm, imageUrl);

  const showAspectRatio = preset === "banner" || preset === "editorial" || preset === "card" || preset === "hero";

  const commit = (patch: Partial<ImagePresentationConfig>) => {
    const next = sanitizeImagePresentationForStorage({
      ...norm,
      ...patch,
    });
    onChange(next);
  };

  const handleCopyDesktopToMobile = () => {
    commit({
      mobileScale: norm.desktopScale,
      mobileOffsetX: norm.desktopOffsetX,
      mobileOffsetY: norm.desktopOffsetY,
      mobileWidthPct: norm.desktopWidthPct,
      mobileMaxHeightPx: norm.desktopMaxHeightPx,
      mobileBackgroundMode: norm.backgroundMode,
      mobileThemeBackground: norm.themeBackground,
      mobileBackgroundColor: norm.backgroundColor,
      mobileBackgroundGradient: norm.backgroundGradient,
      mobileBackgroundPaddingPx: norm.backgroundPaddingPx,
      mobileFramePosition: norm.framePosition,
    });
  };

  const rawEffectivePreviewImgUrl = liveCutoutPreviewUrl || resolveEffectiveImageUrl(imageUrl, norm);
  const { resolvedUrl: resolvedEffectivePreviewUrl } = useResolvedMediaUrl(
    liveCutoutPreviewUrl ? undefined : rawEffectivePreviewImgUrl
  );
  const basePreviewImgUrl = liveCutoutPreviewUrl || resolvedEffectivePreviewUrl || rawEffectivePreviewImgUrl;
  const { src: unifiedPreviewImgUrl } = useUnifiedStudioImageUrl(basePreviewImgUrl, norm, {
    sectionBackground,
    fit: defaultFit,
    isMobile,
    enabled: !liveCutoutPreviewUrl,
  });
  const effectivePreviewImgUrl = liveCutoutPreviewUrl || unifiedPreviewImgUrl || basePreviewImgUrl;
  const previewStyle = resolveImagePresentationStyle(norm, {
    isMobile,
    defaultFit,
    sectionBackground,
  });

  const previewFrameStyle = resolveImageFrameStyle(norm, {
    isMobile,
  });

  const parsedSection = parseSectionBackgroundCss(sectionBackground);
  const sectionStageStyle = sectionSurfaceToCssStyle(sectionBackground);

  const summaryParts: string[] = [];
  if (activeCutout) summaryParts.push("Cutout");
  else if (norm.backdropBlend && norm.backdropBlend !== "none") summaryParts.push(`Blend:${norm.backdropBlend}`);
  if (norm.desktopScale !== IMG_SCALE_DEFAULT) summaryParts.push(`D ${norm.desktopScale}%`);
  if (norm.mobileScale !== IMG_SCALE_DEFAULT) summaryParts.push(`M ${norm.mobileScale}%`);
  if (norm.desktopWidthPct) summaryParts.push(`W ${norm.desktopWidthPct}%`);
  if (norm.desktopMaxHeightPx) summaryParts.push(`H ${norm.desktopMaxHeightPx}px`);
  if (norm.objectFit) summaryParts.push(norm.objectFit);
  if (norm.aspectRatio) summaryParts.push(norm.aspectRatio);
  if (hasCustomImageFrameBackground(norm, "any")) {
    if (norm.backgroundMode === "custom" && norm.backgroundColor) {
      summaryParts.push(`BG ${norm.backgroundColor.toUpperCase()}`);
    } else if (norm.backgroundMode === "theme" && norm.themeBackground) {
      summaryParts.push(`BG ${WEBSITE_THEME_BACKGROUNDS[norm.themeBackground]?.shortLabel || "Theme"}`);
    } else if (norm.backgroundMode !== "inherit") {
      summaryParts.push(`BG ${norm.backgroundMode}`);
    } else if (norm.mobileBackgroundMode && norm.mobileBackgroundMode !== "inherit") {
      summaryParts.push(`M-BG ${norm.mobileBackgroundMode}`);
    }
    if (norm.backgroundPaddingPx !== undefined) summaryParts.push(`Pad ${norm.backgroundPaddingPx}px`);
    if (norm.framePosition && norm.framePosition !== "center") summaryParts.push(norm.framePosition);
  }

  return (
    <div
      data-testid={`img-presentation-controls-${slotId}`}
      className="rounded-xl border border-slate-200 bg-slate-50/75 overflow-hidden"
    >
      <button
        type="button"
        data-testid={`img-presentation-toggle-${slotId}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 transition"
      >
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 min-w-0">
          <Sliders size={12} className="text-[#b17d12] shrink-0" />
          <span className="truncate">{label}</span>
          {autoMatchPlan?.mismatchDetected && !activeCutout && (
            <span
              data-testid={`img-pres-mismatch-pill-${slotId}`}
              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border bg-amber-100 border-amber-300 text-amber-900 shrink-0"
            >
              BG Mismatch · Preview Cutout
            </span>
          )}
          <span
            className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border ${
              isCustom
                ? "bg-[#fbf8ef] border-[#d4af37]/60 text-[#8c6411]"
                : "bg-white border-slate-200 text-slate-500"
            }`}
          >
            {isCustom ? summaryParts.join(" · ") || "Custom" : "Inherit Section"}
          </span>
        </span>
        <ChevronDown
          size={14}
          className={`text-slate-500 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          data-testid={`img-presentation-body-${slotId}`}
          className="px-3 pb-3 pt-2.5 border-t border-slate-200/80 bg-white space-y-3"
        >
          {/* Viewport Switcher (Desktop Preview / Mobile Preview) & Reset to Default */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                data-testid={`img-pres-vp-desktop-${slotId}`}
                onClick={() => setViewport("desktop")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold transition ${
                  viewport === "desktop"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Monitor size={11} />
                <span>Desktop Preview</span>
              </button>
              <button
                type="button"
                data-testid={`img-pres-vp-mobile-${slotId}`}
                onClick={() => setViewport("mobile")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold transition ${
                  viewport === "mobile"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Smartphone size={11} />
                <span>Mobile Preview</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid={`img-pres-copy-d2m-${slotId}`}
                onClick={handleCopyDesktopToMobile}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-bold"
                title="Copy Desktop scale, dimensions, position & frame background to Mobile"
              >
                <Copy size={10} />
                <span>Desktop → Mobile</span>
              </button>
              <button
                type="button"
                data-testid={`img-pres-reset-${slotId}`}
                disabled={!isCustom}
                onClick={() => {
                  setLiveCutoutPreviewUrl(null);
                  onChange(undefined);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-[10px] font-bold disabled:opacity-40"
              >
                <RotateCcw size={10} />
                <span>Reset to Default</span>
              </button>
            </div>
          </div>

          {/* Live Admin Preview — Image Frame shown directly against Actual Website Section Background */}
          {effectivePreviewImgUrl && (
            <div
              data-testid={`img-pres-preview-section-${slotId}`}
              className="rounded-lg border border-slate-200 p-3 flex flex-col items-center gap-1.5 transition-colors"
              style={
                showAlphaGrid && (effBg.mode === "transparent" || effBg.mode === "inherit")
                  ? CHECKERBOARD_BG
                  : sectionStageStyle
              }
            >
              <div className="w-full flex flex-wrap items-center justify-between gap-1 text-[9.5px] font-semibold">
                <span className="px-1.5 py-0.5 rounded bg-white/90 text-slate-700 border border-slate-200/80">
                  Section BG: {parsedSection.label}
                </span>
                <div className="flex items-center gap-1">
                  {(effBg.mode === "transparent" || effBg.mode === "inherit") && (
                    <button
                      type="button"
                      data-testid={`img-pres-alpha-grid-toggle-${slotId}`}
                      onClick={() => setShowAlphaGrid((prev) => !prev)}
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold transition ${
                        showAlphaGrid
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white/90 text-slate-700 border-slate-200/80 hover:bg-white"
                      }`}
                      title="Toggle transparency checkerboard to inspect PNG alpha edges"
                    >
                      {showAlphaGrid ? "Show Section BG" : "Alpha Grid"}
                    </button>
                  )}
                  <span className="px-1.5 py-0.5 rounded bg-white/90 text-slate-700 border border-slate-200/80">
                    Frame:{" "}
                    {effBg.mode === "custom"
                      ? effBg.backgroundColor.toUpperCase()
                      : effBg.mode === "inherit"
                      ? "Inherit Section"
                      : effBg.mode === "theme"
                      ? WEBSITE_THEME_BACKGROUNDS[effBg.themeBackground]?.shortLabel || "Theme"
                      : effBg.mode}
                    {liveCutoutPreviewUrl ? " · Cutout Preview" : activeCutout ? " · Cutout" : ""}
                  </span>
                </div>
              </div>

              <div
                data-testid={`img-pres-preview-frame-${slotId}`}
                data-bg-mode={effBg.mode}
                className={`relative overflow-hidden flex items-center justify-center transition-colors ${
                  effBg.mode === "inherit" || effBg.mode === "transparent"
                    ? "border border-transparent"
                    : "rounded-md border border-slate-300/40"
                } ${isMobile ? "w-44 h-36" : "w-full h-44"}`}
                style={{
                  ...(effBg.mode === "inherit" || effBg.mode === "transparent"
                    ? { backgroundColor: "transparent", backgroundImage: "none" }
                    : {}),
                  ...(previewFrameStyle || {}),
                }}
              >
                <img
                  src={effectivePreviewImgUrl}
                  alt="Live image presentation preview"
                  data-testid={`img-pres-preview-${slotId}`}
                  className="max-h-full max-w-full transition-transform duration-200"
                  style={{
                    width: previewStyle?.width || "100%",
                    height: "100%",
                    objectFit: defaultFit === "natural" ? "none" : defaultFit,
                    ...(previewStyle || {}),
                    // Keep compact preview safely bounded inside the preview stage
                    ...(previewStyle?.maxHeight
                      ? { maxHeight: `min(100%, ${previewStyle.maxHeight})` }
                      : {}),
                    ...(previewStyle?.objectFit === "cover"
                      ? { height: "100%", width: previewStyle.width || "100%" }
                      : {}),
                    ...(liveCutoutPreviewUrl ? { mixBlendMode: "normal" } : {}),
                  }}
                />
              </div>

              <span className="px-2 py-0.5 rounded bg-white/90 text-[10px] font-mono text-slate-600 border border-slate-200/70">
                {isMobile ? "Mobile" : "Desktop"} · Scale {activeScale}% · X{" "}
                {activeOffsetX >= 0 ? "+" : ""}
                {activeOffsetX}% · Y {activeOffsetY >= 0 ? "+" : ""}
                {activeOffsetY}%
                {effBg.paddingPx !== undefined ? ` · Pad ${effBg.paddingPx}px` : ""}
                {effBg.framePosition !== "center" ? ` · ${effBg.framePosition}` : ""}
              </span>
            </div>
          )}

          {/* 1. Image Frame Background & Safe Background Matching Controls */}
          <ImageFrameBackgroundFields
            slotId={slotId}
            viewport={viewport}
            value={norm}
            imageUrl={imageUrl}
            sectionBackground={sectionBackground}
            onUploadProcessedImage={onUploadProcessedImage}
            onLiveCutoutPreviewChange={setLiveCutoutPreviewUrl}
            autoOpenCutoutSignal={autoOpenCutoutSignal}
            autoMatchPlan={autoMatchPlan}
            onRunAutoMatch={() => void handleManualAutoMatch()}
            onCommit={commit}
          />

          {/* 2. Scale / Zoom */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700">
                <ZoomIn size={11} className="text-slate-500" />
                <span>Image Scale / Zoom ({viewport})</span>
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {SCALE_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      commit(isMobile ? { mobileScale: p } : { desktopScale: p })
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition ${
                      activeScale === p
                        ? "bg-[#d4af37] text-[#111]"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {p}%
                  </button>
                ))}
                <input
                  type="number"
                  aria-label={`${viewport} scale percentage`}
                  data-testid={`img-pres-scale-input-${slotId}`}
                  min={IMG_SCALE_MIN}
                  max={IMG_SCALE_MAX}
                  value={activeScale}
                  onChange={(e) =>
                    commit(
                      isMobile
                        ? { mobileScale: Number(e.target.value) }
                        : { desktopScale: Number(e.target.value) }
                    )
                  }
                  className="w-14 rounded border border-slate-200 px-1.5 py-0.5 text-right font-mono text-[10.5px] font-bold text-slate-800"
                />
              </div>
            </div>
            <input
              type="range"
              aria-label={`${viewport} scale slider`}
              data-testid={`img-pres-scale-slider-${slotId}`}
              min={IMG_SCALE_MIN}
              max={IMG_SCALE_MAX}
              value={activeScale}
              onChange={(e) =>
                commit(
                  isMobile
                    ? { mobileScale: Number(e.target.value) }
                    : { desktopScale: Number(e.target.value) }
                )
              }
              className="w-full accent-[#d4af37]"
            />
          </div>

          {/* 3. Horizontal & Vertical Position */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                  <MoveHorizontal size={11} className="text-slate-500" />
                  <span>Horizontal (X)</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {activeOffsetX >= 0 ? "+" : ""}
                  {activeOffsetX}%
                </span>
              </div>
              <input
                type="range"
                aria-label={`${viewport} horizontal offset`}
                min={IMG_OFFSET_MIN}
                max={IMG_OFFSET_MAX}
                value={activeOffsetX}
                onChange={(e) =>
                  commit(
                    isMobile
                      ? { mobileOffsetX: Number(e.target.value) }
                      : { desktopOffsetX: Number(e.target.value) }
                  )
                }
                className="w-full accent-slate-900"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                  <MoveVertical size={11} className="text-slate-500" />
                  <span>Vertical (Y)</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {activeOffsetY >= 0 ? "+" : ""}
                  {activeOffsetY}%
                </span>
              </div>
              <input
                type="range"
                aria-label={`${viewport} vertical offset`}
                min={IMG_OFFSET_MIN}
                max={IMG_OFFSET_MAX}
                value={activeOffsetY}
                onChange={(e) =>
                  commit(
                    isMobile
                      ? { mobileOffsetY: Number(e.target.value) }
                      : { desktopOffsetY: Number(e.target.value) }
                  )
                }
                className="w-full accent-slate-900"
              />
            </div>
          </div>

          {/* 4. Image Width, Maximum Image Height, Object Fit & Aspect Ratio */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(115px,1fr))] gap-2 text-[10.5px]">
            <div>
              <label className="block font-bold text-slate-600 mb-0.5">Image Width (%)</label>
              <input
                type="number"
                aria-label={`${viewport} image width percentage`}
                data-testid={`img-pres-width-${slotId}`}
                min={IMG_WIDTH_MIN}
                max={IMG_WIDTH_MAX}
                placeholder="Auto"
                value={activeWidthPct ?? ""}
                onChange={(e) => {
                  const val = e.target.value === "" ? undefined : Number(e.target.value);
                  commit(isMobile ? { mobileWidthPct: val } : { desktopWidthPct: val });
                }}
                className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-0.5">Max Height (px)</label>
              <input
                type="number"
                aria-label={`${viewport} maximum image height`}
                data-testid={`img-pres-max-height-${slotId}`}
                min={IMG_MAX_HEIGHT_MIN}
                max={IMG_MAX_HEIGHT_MAX}
                placeholder="Auto"
                value={activeMaxHeightPx ?? ""}
                onChange={(e) => {
                  const val = e.target.value === "" ? undefined : Number(e.target.value);
                  commit(
                    isMobile ? { mobileMaxHeightPx: val } : { desktopMaxHeightPx: val }
                  );
                }}
                className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 mb-0.5">Object Fit</label>
              <select
                data-testid={`img-pres-fit-${slotId}`}
                value={norm.objectFit || ""}
                onChange={(e) =>
                  commit({
                    objectFit: (e.target.value || undefined) as ImagePresentationFit | undefined,
                  })
                }
                className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
              >
                <option value="">Default ({defaultFit})</option>
                {FIT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {showAspectRatio && (
              <div>
                <label className="block font-bold text-slate-600 mb-0.5">Aspect Ratio</label>
                <select
                  data-testid={`img-pres-aspect-${slotId}`}
                  value={norm.aspectRatio || "auto"}
                  onChange={(e) =>
                    commit({
                      aspectRatio:
                        e.target.value === "auto"
                          ? undefined
                          : (e.target.value as ImagePresentationAspect),
                    })
                  }
                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
                >
                  {ASPECT_OPTIONS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
