import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Info,
  LayoutGrid,
  Monitor,
  MoveHorizontal,
  MoveVertical,
  Palette,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import {
  getEffectiveFrameBackgroundForViewport,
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
  inspectImageBackdrop,
  normalizeHexColor,
  normalizeImagePresentation,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  sanitizeCssGradient,
  sanitizeImagePresentationForStorage,
  WEBSITE_THEME_BACKGROUNDS,
  WEBSITE_THEME_BG_LIST,
  type ImageBackdropInspection,
  type ImagePresentationPreset,
} from "../../cms/imagePresentation";
import type {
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
  /** Optional surrounding website section background (HEX or CSS colour) for live visual comparison */
  sectionBackground?: string;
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
}> = [
  { value: "inherit", label: "Inherit Section Background", shortLabel: "Inherit Section" },
  { value: "theme", label: "Use Website Theme Background", shortLabel: "Website Theme" },
  { value: "white", label: "White Background", shortLabel: "White" },
  { value: "transparent", label: "Transparent Image Frame", shortLabel: "Transparent" },
  { value: "custom", label: "Custom Background Colour", shortLabel: "Custom Colour" },
  { value: "gradient", label: "Optional Gradient Background", shortLabel: "Gradient" },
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

function parseLinearGradientStops(css?: string): { angle: number; from: string; to: string } {
  if (!css) return { angle: 180, from: "#f5f5f7", to: "#ffffff" };
  const angleMatch = css.match(/linear-gradient\(\s*(\d+)deg/i);
  const hexes = css.match(/#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}/g) || [];
  return {
    angle: angleMatch ? Math.min(360, Math.max(0, Number(angleMatch[1]))) : 180,
    from: normalizeHexColor(hexes[0]) || "#f5f5f7",
    to: normalizeHexColor(hexes[1]) || "#ffffff",
  };
}

export interface ImageFrameBackgroundFieldsProps {
  slotId: string;
  viewport: "desktop" | "mobile";
  value?: ImagePresentationConfig;
  imageUrl?: string;
  sectionBackground?: string;
  onCommit: (patch: Partial<ImagePresentationConfig>) => void;
}

/**
 * Shared reusable Image Frame Background, Padding, Frame Position & Transparency Guidance
 * panel used across AdminImagePresentationControls and HeroImageTransformControls.
 * Adjusts ONLY the image frame — never mutates the surrounding website section background.
 */
export function ImageFrameBackgroundFields({
  slotId,
  viewport,
  value,
  imageUrl,
  sectionBackground,
  onCommit,
}: ImageFrameBackgroundFieldsProps) {
  const isMobile = viewport === "mobile";
  const norm = normalizeImagePresentation(value);
  const eff = getEffectiveFrameBackgroundForViewport(norm, isMobile);

  const [hexDraft, setHexDraft] = useState(eff.backgroundColor);
  const [gradDraft, setGradDraft] = useState(eff.backgroundGradient);
  const [inspection, setInspection] = useState<ImageBackdropInspection | null>(null);

  useEffect(() => {
    setHexDraft(eff.backgroundColor);
  }, [eff.backgroundColor, viewport]);

  useEffect(() => {
    setGradDraft(eff.backgroundGradient);
  }, [eff.backgroundGradient, viewport]);

  useEffect(() => {
    let cancelled = false;
    if (!imageUrl) {
      setInspection(null);
      return;
    }
    void inspectImageBackdrop(imageUrl).then((res) => {
      if (!cancelled) setInspection(res);
    });
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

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

  const parsedGrad = parseLinearGradientStops(eff.backgroundGradient);
  const normalizedSectionHex = normalizeHexColor(sectionBackground);

  return (
    <div
      data-testid={`img-pres-bg-panel-${slotId}`}
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2.5"
    >
      {/* Header & Section vs Image Distinction */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-800">
          <Palette size={12} className="text-[#b17d12] shrink-0" />
          <span>Image Frame Background &amp; Blending ({isMobile ? "Mobile" : "Desktop"})</span>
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
        Styles <strong>only this image&apos;s frame</strong> — the surrounding website section background remains separate and untouched.
      </p>

      {/* Background Mode Selector — container-intrinsic auto-fit grid prevents truncation in narrow card columns */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-1.5">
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
                    : { backgroundColor: normalizedSectionHex || "#e2e8f0" }
                }
              />
              <span>{opt.shortLabel}</span>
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
            {normalizedSectionHex && (
              <button
                type="button"
                onClick={() => setCustomHex(normalizedSectionHex)}
                className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                Match Section ({normalizedSectionHex.toUpperCase()})
              </button>
            )}
            {inspection?.status === "solid-opaque" && inspection.detectedHex && (
              <button
                type="button"
                data-testid={`img-pres-bg-match-edge-${slotId}`}
                onClick={() => setCustomHex(inspection.detectedHex!)}
                className="px-2 py-1 rounded-md border border-[#d4af37]/60 bg-[#fbf8ef] hover:bg-[#f5ebd0] text-[10px] font-bold text-[#8c6411]"
              >
                Match Photo Edge ({inspection.detectedHex.toUpperCase()})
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

          <div className="grid grid-cols-3 gap-2 text-[10px]">
            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              <span>Start</span>
              <input
                type="color"
                value={parsedGrad.from}
                onChange={(e) =>
                  setGradientCss(
                    `linear-gradient(${parsedGrad.angle}deg, ${e.target.value} 0%, ${parsedGrad.to} 100%)`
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
                    `linear-gradient(${parsedGrad.angle}deg, ${parsedGrad.from} 0%, ${e.target.value} 100%)`
                  )
                }
                className="h-6 w-8 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1 font-bold text-slate-600">
              <span>Angle</span>
              <input
                type="number"
                min={0}
                max={360}
                value={parsedGrad.angle}
                onChange={(e) => {
                  const deg = Math.min(360, Math.max(0, Number(e.target.value) || 0));
                  setGradientCss(
                    `linear-gradient(${deg}deg, ${parsedGrad.from} 0%, ${parsedGrad.to} 100%)`
                  );
                }}
                className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px]"
              />
              <span>°</span>
            </label>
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

      {/* Padding & Image Frame Positioning */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(195px,1fr))] gap-3 pt-1.5 border-t border-slate-200/70">
        {/* Background Padding */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <span className="font-bold text-slate-700 whitespace-nowrap">Background Padding</span>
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

      {/* Honest Transparency & Source Image Backdrop Notice */}
      {inspection && inspection.status !== "unknown" && (
        <div
          data-testid={`img-pres-backdrop-notice-${slotId}`}
          className={`rounded-md border px-2.5 py-2 text-[10px] leading-relaxed flex items-start gap-2 ${
            inspection.status === "transparent"
              ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
              : inspection.status === "solid-opaque"
              ? "bg-amber-50/85 border-amber-200 text-amber-950"
              : "bg-white border-slate-200 text-slate-700"
          }`}
        >
          {inspection.status === "transparent" ? (
            <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-0.5" />
          ) : inspection.status === "solid-opaque" ? (
            <AlertCircle size={13} className="text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Info size={13} className="text-slate-500 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0 flex-1">
            <div>{inspection.reason}</div>
            {inspection.status === "solid-opaque" && inspection.detectedHex && (
              <button
                type="button"
                onClick={() => setCustomHex(inspection.detectedHex!)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-950 font-bold text-[10px] hover:bg-amber-100"
              >
                <Sparkles size={10} />
                <span>Match frame to {inspection.detectedHex.toUpperCase()}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminImagePresentationControls({
  slotId,
  imageUrl,
  value,
  preset = "card",
  defaultFit = "contain",
  label = "Image Scale, Framing & Background",
  sectionBackground,
  onChange,
}: AdminImagePresentationControlsProps) {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  const norm = normalizeImagePresentation(value);
  const isCustom = hasCustomImagePresentation(value, "any");
  const isMobile = viewport === "mobile";

  const activeScale = isMobile ? norm.mobileScale : norm.desktopScale;
  const activeOffsetX = isMobile ? norm.mobileOffsetX : norm.desktopOffsetX;
  const activeOffsetY = isMobile ? norm.mobileOffsetY : norm.desktopOffsetY;
  const activeWidthPct = isMobile ? norm.mobileWidthPct : norm.desktopWidthPct;
  const activeMaxHeightPx = isMobile ? norm.mobileMaxHeightPx : norm.desktopMaxHeightPx;
  const effBg = getEffectiveFrameBackgroundForViewport(norm, isMobile);

  const showDimensions = preset !== "hero";
  const showAspectRatio = preset === "banner" || preset === "editorial" || preset === "card";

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

  const previewStyle = resolveImagePresentationStyle(norm, {
    isMobile,
    defaultFit,
  });

  const previewFrameStyle = resolveImageFrameStyle(norm, {
    isMobile,
  });

  const sectionBgCss = normalizeHexColor(sectionBackground) || "#f5f5f7";

  const summaryParts: string[] = [];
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
          <span
            className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border ${
              isCustom
                ? "bg-[#fbf8ef] border-[#d4af37]/60 text-[#8c6411]"
                : "bg-white border-slate-200 text-slate-500"
            }`}
          >
            {isCustom ? summaryParts.join(" · ") || "Custom" : "Default"}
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
          {/* Viewport Switcher & Quick Actions */}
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
                <span>Desktop</span>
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
                <span>Mobile</span>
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
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-[10px] font-bold disabled:opacity-40"
              >
                <RotateCcw size={10} />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Live Admin Preview — Image Frame shown directly against Actual Website Section Background */}
          {imageUrl && (
            <div
              data-testid={`img-pres-preview-section-${slotId}`}
              className="rounded-lg border border-slate-200 p-3 flex flex-col items-center gap-1.5 transition-colors"
              style={{ backgroundColor: sectionBgCss }}
            >
              <div className="w-full flex items-center justify-between text-[9.5px] font-semibold">
                <span className="px-1.5 py-0.5 rounded bg-white/85 text-slate-700 border border-slate-200/80">
                  Section BG ({sectionBgCss.toUpperCase()})
                </span>
                <span className="px-1.5 py-0.5 rounded bg-white/85 text-slate-700 border border-slate-200/80">
                  Frame: {effBg.mode === "custom" ? effBg.backgroundColor.toUpperCase() : effBg.mode}
                </span>
              </div>

              <div
                data-testid={`img-pres-preview-frame-${slotId}`}
                className={`relative overflow-hidden rounded-md border border-slate-300/60 flex items-center justify-center transition-colors ${
                  isMobile ? "w-44 h-36" : "w-full h-40"
                }`}
                style={{
                  ...(effBg.mode === "inherit"
                    ? { backgroundColor: "transparent" }
                    : effBg.mode === "transparent"
                    ? CHECKERBOARD_BG
                    : {}),
                  ...(previewFrameStyle || {}),
                }}
              >
                <img
                  src={imageUrl}
                  alt="Live image presentation preview"
                  data-testid={`img-pres-preview-${slotId}`}
                  className="max-h-full max-w-full transition-transform duration-200"
                  style={{
                    width: previewStyle?.width || "100%",
                    height: "100%",
                    objectFit: defaultFit === "natural" ? "none" : defaultFit,
                    ...(previewStyle || {}),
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

          {/* 1. Image Frame Background & Visual Blending Controls */}
          <ImageFrameBackgroundFields
            slotId={slotId}
            viewport={viewport}
            value={norm}
            imageUrl={imageUrl}
            sectionBackground={sectionBackground}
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

          {/* 4. Width, Max Height, Object-Fit & Aspect Ratio */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(115px,1fr))] gap-2 text-[10.5px]">
            {showDimensions && (
              <div>
                <label className="block font-bold text-slate-600 mb-0.5">Width (%)</label>
                <input
                  type="number"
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
            )}

            {showDimensions && (
              <div>
                <label className="block font-bold text-slate-600 mb-0.5">Max Height (px)</label>
                <input
                  type="number"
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
            )}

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
