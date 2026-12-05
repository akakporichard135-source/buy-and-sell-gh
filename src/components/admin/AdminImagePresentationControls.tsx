import {
  ChevronDown,
  Copy,
  Monitor,
  MoveHorizontal,
  MoveVertical,
  RotateCcw,
  Sliders,
  Smartphone,
  ZoomIn,
} from "lucide-react";
import { useState } from "react";
import {
  hasCustomImagePresentation,
  IMG_MAX_HEIGHT_MAX,
  IMG_MAX_HEIGHT_MIN,
  IMG_OFFSET_MAX,
  IMG_OFFSET_MIN,
  IMG_SCALE_DEFAULT,
  IMG_SCALE_MAX,
  IMG_SCALE_MIN,
  IMG_WIDTH_MAX,
  IMG_WIDTH_MIN,
  normalizeImagePresentation,
  resolveImagePresentationStyle,
  sanitizeImagePresentationForStorage,
  type ImagePresentationPreset,
} from "../../cms/imagePresentation";
import type {
  ImagePresentationAspect,
  ImagePresentationConfig,
  ImagePresentationFit,
} from "../../cms/types";

export interface AdminImagePresentationControlsProps {
  slotId: string;
  imageUrl?: string;
  value?: ImagePresentationConfig;
  preset?: ImagePresentationPreset;
  defaultFit?: ImagePresentationFit;
  label?: string;
  onChange: (next: ImagePresentationConfig | undefined) => void;
}

const SCALE_PRESETS = [75, 90, 100, 115, 130, 150] as const;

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

export function AdminImagePresentationControls({
  slotId,
  imageUrl,
  value,
  preset = "card",
  defaultFit = "contain",
  label = "Image Scale & Presentation",
  onChange,
}: AdminImagePresentationControlsProps) {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  const norm = normalizeImagePresentation(value);
  const isCustom = hasCustomImagePresentation(value, "any");

  const activeScale = viewport === "mobile" ? norm.mobileScale : norm.desktopScale;
  const activeOffsetX = viewport === "mobile" ? norm.mobileOffsetX : norm.desktopOffsetX;
  const activeOffsetY = viewport === "mobile" ? norm.mobileOffsetY : norm.desktopOffsetY;
  const activeWidthPct = viewport === "mobile" ? norm.mobileWidthPct : norm.desktopWidthPct;
  const activeMaxHeightPx = viewport === "mobile" ? norm.mobileMaxHeightPx : norm.desktopMaxHeightPx;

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
    });
  };

  const previewStyle = resolveImagePresentationStyle(norm, {
    isMobile: viewport === "mobile",
    defaultFit,
  });

  const summaryParts: string[] = [];
  if (norm.desktopScale !== IMG_SCALE_DEFAULT) summaryParts.push(`D ${norm.desktopScale}%`);
  if (norm.mobileScale !== IMG_SCALE_DEFAULT) summaryParts.push(`M ${norm.mobileScale}%`);
  if (norm.desktopWidthPct) summaryParts.push(`W ${norm.desktopWidthPct}%`);
  if (norm.desktopMaxHeightPx) summaryParts.push(`H ${norm.desktopMaxHeightPx}px`);
  if (norm.objectFit) summaryParts.push(norm.objectFit);
  if (norm.aspectRatio) summaryParts.push(norm.aspectRatio);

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
            {isCustom ? summaryParts.join(" · ") || "Custom" : "Default (100%)"}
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
                onClick={handleCopyDesktopToMobile}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-bold"
                title="Copy Desktop scale, dimensions & position to Mobile"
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

          {/* Live Admin Preview */}
          {imageUrl && (
            <div className="rounded-lg border border-slate-200 bg-[#f5f5f7] p-2 flex flex-col items-center gap-1">
              <div
                className={`relative overflow-hidden rounded-md bg-white border border-slate-200/80 flex items-center justify-center ${
                  viewport === "mobile" ? "w-44 h-36" : "w-full h-36"
                }`}
              >
                <img
                  src={imageUrl}
                  alt="Live image presentation preview"
                  data-testid={`img-pres-preview-${slotId}`}
                  className="max-h-full max-w-full transition-transform duration-200"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: defaultFit === "natural" ? "none" : defaultFit,
                    ...(previewStyle || {}),
                  }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                {viewport === "desktop" ? "Desktop" : "Mobile"} Live Preview · Scale {activeScale}% · X{" "}
                {activeOffsetX >= 0 ? "+" : ""}
                {activeOffsetX}% · Y {activeOffsetY >= 0 ? "+" : ""}
                {activeOffsetY}%
                {activeWidthPct ? ` · W ${activeWidthPct}%` : ""}
                {activeMaxHeightPx ? ` · MaxH ${activeMaxHeightPx}px` : ""}
              </span>
            </div>
          )}

          {/* 1. Scale / Zoom */}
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
                      commit(viewport === "mobile" ? { mobileScale: p } : { desktopScale: p })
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
                      viewport === "mobile"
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
                  viewport === "mobile"
                    ? { mobileScale: Number(e.target.value) }
                    : { desktopScale: Number(e.target.value) }
                )
              }
              className="w-full accent-[#d4af37]"
            />
          </div>

          {/* 2. Horizontal & Vertical Position */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    viewport === "mobile"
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
                    viewport === "mobile"
                      ? { mobileOffsetY: Number(e.target.value) }
                      : { desktopOffsetY: Number(e.target.value) }
                  )
                }
                className="w-full accent-slate-900"
              />
            </div>
          </div>

          {/* 3. Width, Max Height, Object-Fit & Aspect Ratio */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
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
                    commit(viewport === "mobile" ? { mobileWidthPct: val } : { desktopWidthPct: val });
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
                      viewport === "mobile" ? { mobileMaxHeightPx: val } : { desktopMaxHeightPx: val }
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
