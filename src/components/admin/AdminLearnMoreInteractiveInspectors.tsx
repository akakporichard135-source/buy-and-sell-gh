import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import type {
  EditorialAssuranceConfig,
  EditorialInformation,
  EditorialStory,
  EditorialTone,
} from "../../catalog/editorialStories";
import {
  getLearnMoreInteractiveExperience,
  type EditorialComparisonColumn,
  type EditorialCuratedItem,
  type EditorialFeatureTab,
  type EditorialFinishOption,
} from "../../catalog/learnMoreModules";
import { getProductFamily, productBuyPath, productStoryPath } from "../../catalog/productExperience";
import { useProductCatalog } from "../../catalog/ProductCatalogContext";
import { SUPPORTED_IMAGE_ACCEPT } from "../../cms/homepageBuilderUtils";
import type { BackdropAnalysis } from "../../cms/imageBackgroundProcessor";
import { resolveEffectiveImageUrl } from "../../cms/imagePresentation";
import {
  getLearnMoreTargetSectionBackground,
  type LearnMoreMediaTarget,
} from "../../cms/learnMoreMedia";
import type { LearnMoreContent } from "../../cms/learnMoreRepository";
import { useResolvedMediaUrl } from "../../cms/localMediaStore";
import type { ImagePresentationConfig } from "../../cms/types";
import { resolveCatalogueProductImage, resolveProductImage } from "../../utils/productImages";
import { getCardPriceDisplay } from "../../utils/productPricing";
import { AdminImagePresentationControls } from "./AdminImagePresentationControls";

function MiniPreviewImg({
  src,
  alt = "",
  presentation,
  style,
}: {
  src?: string | null;
  alt?: string;
  presentation?: ImagePresentationConfig;
  style?: React.CSSProperties;
}) {
  const effectiveRaw = resolveEffectiveImageUrl(src || "", presentation);
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const finalSrc = resolvedUrl || effectiveRaw;
  if (!finalSrc) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
          fontSize: 11,
        }}
      >
        <ImageIcon size={18} />
      </div>
    );
  }
  return (
    <img
      src={finalSrc}
      alt={alt}
      loading="lazy"
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        ...style,
      }}
    />
  );
}

export function learnMoreMediaSlotKey(target: LearnMoreMediaTarget): string {
  return [
    target.sectionId || "story",
    target.field,
    target.finishIndex ?? "",
    target.galleryIndex ?? "",
    target.sizeKey ?? "",
    target.tabIndex ?? "",
    target.columnIndex ?? "",
    target.curatedIndex ?? "",
    target.highlightIndex ?? "",
    target.chapterIndex ?? "",
    target.itemIndex ?? "",
  ].join(":");
}

const DEFAULT_ASSURANCE_CARDS = [
  {
    title: "Verified Original Hardware",
    description:
      "Every sealed Brand New and inspected UK Used device is verified for authenticity, serial integrity, and warranty support.",
  },
  {
    title: "Dome Pillar 2 & Ghana Delivery",
    description:
      "Collect in person at our Dome Pillar 2 showroom in Accra or arrange fast doorstep dispatch anywhere across Ghana.",
  },
  {
    title: "Flexible Local Payments",
    description:
      "Checkout smoothly with Mobile Money (MTN, Telecel, AT), Payment on Pickup, or Pay on Delivery upon confirmation.",
  },
  {
    title: "Trade-In & Installments",
    description:
      "Offset your upgrade with fair trade-in credit or ask our team about structured monthly installment options.",
  },
];

export interface LearnMoreInteractiveInspectorProps {
  activeItemKey: string;
  content: LearnMoreContent;
  onChangeContent: (next: LearnMoreContent) => void;
  onSelectOutlineKey: (key: string) => void;
  onUploadFile: (
    e: React.ChangeEvent<HTMLInputElement>,
    target: LearnMoreMediaTarget
  ) => Promise<boolean>;
  onOpenMediaLibrary: (target: LearnMoreMediaTarget) => void;
  onUploadProcessedImage: (file: File, label: string) => Promise<string>;
  uploadedAnalysisBySlot: Record<string, { url?: string; analysis: BackdropAnalysis }>;
}

export function LearnMoreInteractiveInspector({
  activeItemKey,
  content,
  onChangeContent,
  onSelectOutlineKey,
  onUploadFile,
  onOpenMediaLibrary,
  onUploadProcessedImage,
  uploadedAnalysisBySlot,
}: LearnMoreInteractiveInspectorProps) {
  const { products } = useProductCatalog();
  const [selectedFinishIdx, setSelectedFinishIdx] = useState(0);
  const [selectedTabIdx, setSelectedTabIdx] = useState(0);
  const [sizeInputDraft, setSizeInputDraft] = useState<string | null>(null);

  const sortedCatalogProducts = useMemo(
    () =>
      [...products]
        .filter((p) => !p.archived)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  if (content.kind !== "editorial") return null;

  const clone = <T,>(v: T): T => structuredClone(v);

  const ensureInteractive = (next: Extract<LearnMoreContent, { kind: "editorial" }>) => {
    if (!next.story.interactive) {
      const bundled = getLearnMoreInteractiveExperience(next.story.slug);
      next.story.interactive = bundled ? structuredClone(bundled) : {};
    }
    next.story.cmsInteractiveManaged = true;
    return next.story.interactive;
  };

  const currentInteractive =
    content.story.interactive ?? getLearnMoreInteractiveExperience(content.story.slug) ?? {};

  // =========================================================================
  // 1. HIGHLIGHTS CAROUSEL MANAGER ("highlights-header")
  // =========================================================================
  if (activeItemKey === "highlights-header") {
    const header = content.story.highlightsHeader || {
      enabled: true,
      eyebrow: "Highlights",
      title: "Get the highlights.",
    };
    const highlights = content.story.highlights || [];

    const updateStory = (fn: (story: EditorialStory) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        fn(next.story);
        next.story.cmsHighlightsManaged = true;
        onChangeContent(next);
      }
    };

    const addHighlight = () => {
      const nextIdx = highlights.length;
      updateStory((story) => {
        story.highlights = [
          ...(story.highlights || []),
          {
            label: "New Highlight",
            title: "Describe a standout product capability.",
            image: { src: story.hero?.src || "", alt: story.name, fit: "contain" },
            tone: "light",
            enabled: true,
          },
        ];
      });
      onSelectOutlineKey(`highlight:${nextIdx}`);
    };

    const moveHighlight = (idx: number, dir: -1 | 1) => {
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= highlights.length) return;
      updateStory((story) => {
        const arr = [...story.highlights];
        [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
        story.highlights = arr;
      });
    };

    const removeHighlight = (idx: number) => {
      updateStory((story) => {
        story.highlights = story.highlights.filter((_, i) => i !== idx);
      });
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="highlights-manager-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <div>
              <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
                Highlights Carousel Section
              </h3>
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "#6e6e73" }}>
                Control the carousel heading, visibility, and card order. Click any card below to edit its artwork &amp; background matching.
              </p>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={header.enabled !== false}
                onChange={(e) =>
                  updateStory((story) => {
                    story.highlightsHeader = { ...header, enabled: e.target.checked };
                  })
                }
              />
              Visible
            </label>
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Section Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={header.eyebrow || ""}
                onChange={(e) =>
                  updateStory((story) => {
                    story.highlightsHeader = { ...header, eyebrow: e.target.value };
                  })
                }
              />
            </div>
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Section Heading</label>
              <input
                type="text"
                className="vlearn-input"
                value={header.title || ""}
                onChange={(e) =>
                  updateStory((story) => {
                    story.highlightsHeader = { ...header, title: e.target.value };
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Highlight Cards ({highlights.length})
            </h3>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
              data-testid="add-highlight-card-btn"
              onClick={addHighlight}
            >
              <Plus size={13} /> Add Highlight Card
            </button>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {highlights.map((hl, idx) => (
              <div
                key={`hl-row-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid #e5e7eb",
                  background: hl.enabled === false ? "#f8fafc" : "#fff",
                  opacity: hl.enabled === false ? 0.65 : 1,
                }}
              >
                <div style={{ width: 46, height: 34, borderRadius: 6, overflow: "hidden", background: "#f1f5f9", flexShrink: 0 }}>
                  <MiniPreviewImg src={hl.image?.src} alt={hl.title} presentation={hl.image?.imagePresentation} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#9a6f08", textTransform: "uppercase" }}>
                    {hl.label}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {hl.title}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => onSelectOutlineKey(`highlight:${idx}`)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    title={hl.enabled === false ? "Show card" : "Hide card"}
                    onClick={() =>
                      updateStory((story) => {
                        story.highlights[idx].enabled = story.highlights[idx].enabled === false ? true : false;
                      })
                    }
                  >
                    {hl.enabled === false ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                  <button type="button" className="vlearn-btn vlearn-btn-sm" disabled={idx === 0} onClick={() => moveHighlight(idx, -1)}>
                    <ArrowUp size={12} />
                  </button>
                  <button type="button" className="vlearn-btn vlearn-btn-sm" disabled={idx === highlights.length - 1} onClick={() => moveHighlight(idx, 1)}>
                    <ArrowDown size={12} />
                  </button>
                  <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => removeHighlight(idx)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. FINISH STUDIO & COLOUR-SPECIFIC GALLERY EDITOR ("finish-studio")
  // =========================================================================
  if (activeItemKey === "finish-studio") {
    const showcase = currentInteractive.finishShowcase;

    const updateShowcase = (
      fn: (
        sc: NonNullable<typeof showcase>,
        story: EditorialStory
      ) => void
    ) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        const inter = ensureInteractive(next);
        if (!inter.finishShowcase) {
          inter.finishShowcase = {
            enabled: true,
            eyebrow: "TAKE A CLOSER LOOK",
            title: `Explore ${next.story.name} finishes.`,
            subtitle: "Choose a finish to inspect colour-specific photos before configuring your device.",
            tone: "light",
            showThumbnails: false,
            showCounter: true,
            showDots: true,
            autoplay: false,
            autoplayIntervalMs: 4500,
            finishes: [],
          };
        }
        fn(inter.finishShowcase, next.story);
        onChangeContent(next);
      }
    };

    if (!showcase) {
      return (
        <div className="vlearn-inspector-cards" data-testid="finish-studio-inspector-empty">
          <div className="vlearn-editor-card" style={{ textAlign: "center", padding: 32 }}>
            <Sparkles size={28} style={{ color: "#d4af37", marginBottom: 8 }} />
            <h3 style={{ margin: "0 0 6px" }}>No Finish &amp; Product Gallery Configured Yet</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6e6e73" }}>
              Add an interactive swipeable product gallery with thumbnails, pagination dots, image counter, and colour-specific device switching.
            </p>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-primary"
              data-testid="enable-finish-studio-btn"
              onClick={() =>
                updateShowcase((sc, story) => {
                  sc.enabled = true;
                  sc.finishes = [
                    {
                      name: "Signature Finish",
                      swatchHex: "#1d1d1f",
                      description: `Authentic ${story.name} finish verified in Accra.`,
                      image: story.hero?.src || "",
                      alt: story.name,
                      gallery: story.hero?.src
                        ? [{ label: "Studio View", src: story.hero.src, alt: story.name }]
                        : [],
                      buyQueryColor: "Signature Finish",
                    },
                  ];
                })
              }
            >
              <Plus size={14} /> Create Finish &amp; Product Gallery
            </button>
          </div>
        </div>
      );
    }

    const finishes = showcase.finishes || [];
    const safeFinIdx = finishes.length > 0 ? Math.min(selectedFinishIdx, finishes.length - 1) : 0;
    const activeFinish = finishes[safeFinIdx];
    const finishBg = getLearnMoreTargetSectionBackground(content, {
      field: "finishImage",
      finishIndex: safeFinIdx,
    });
    const sizeCsv = sizeInputDraft ?? (showcase.sizeOptions || []).join(", ");

    const addFinish = () => {
      const nextIdx = finishes.length;
      updateShowcase((sc, story) => {
        const newFin: EditorialFinishOption = {
          name: `Finish ${nextIdx + 1}`,
          swatchHex: "#5a6b7c",
          description: "Describe this physical finish.",
          image: story.hero?.src || "",
          alt: `${story.name} Finish ${nextIdx + 1}`,
          gallery: [],
          buyQueryColor: `Finish ${nextIdx + 1}`,
        };
        sc.finishes = [...(sc.finishes || []), newFin];
      });
      setSelectedFinishIdx(nextIdx);
    };

    const moveFinish = (idx: number, dir: -1 | 1) => {
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= finishes.length) return;
      updateShowcase((sc) => {
        const arr = [...sc.finishes];
        [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
        sc.finishes = arr;
      });
      setSelectedFinishIdx(targetIdx);
    };

    const removeFinish = (idx: number) => {
      updateShowcase((sc) => {
        sc.finishes = sc.finishes.filter((_, i) => i !== idx);
      });
      setSelectedFinishIdx(Math.max(0, idx - 1));
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="finish-studio-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <div>
              <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
                Finish &amp; Product Gallery Studio
              </h3>
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "#6e6e73" }}>
                Each finish has its own strictly isolated photo gallery, thumbnails, pagination dots, and Buy destination query.
              </p>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                data-testid="finish-studio-enabled-toggle"
                checked={showcase.enabled !== false}
                onChange={(e) => updateShowcase((sc) => { sc.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={showcase.eyebrow || ""}
                onChange={(e) => updateShowcase((sc) => { sc.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Section Theme Background</label>
              <select
                className="vlearn-select"
                data-testid="finish-studio-tone-select"
                value={showcase.tone || "light"}
                onChange={(e) => updateShowcase((sc) => { sc.tone = e.target.value as EditorialTone; })}
              >
                <option value="light">Light (#f5f5f7)</option>
                <option value="ink">Dark (#070709)</option>
                <option value="plum">Plum Dark</option>
                <option value="blue">Cool Blue</option>
                <option value="sage">Sage</option>
              </select>
            </div>
          </div>

          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Section Heading</label>
            <input
              type="text"
              className="vlearn-input"
              data-testid="finish-studio-title-input"
              value={showcase.title || ""}
              onChange={(e) => updateShowcase((sc) => { sc.title = e.target.value; })}
            />
          </div>

          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Subtitle</label>
            <textarea
              className="vlearn-textarea"
              rows={2}
              value={showcase.subtitle || ""}
              onChange={(e) => updateShowcase((sc) => { sc.subtitle = e.target.value; })}
            />
          </div>

          <div className="vlearn-grid-3">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Buy Destination Path</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder={content.story.buyPath || "/shop/..."}
                value={showcase.buyPathOverride || ""}
                onChange={(e) =>
                  updateShowcase((sc) => {
                    sc.buyPathOverride = e.target.value.trim() || undefined;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Buy CTA Prefix</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder="Buy in"
                value={showcase.buyLabelPrefix || ""}
                onChange={(e) =>
                  updateShowcase((sc) => {
                    sc.buyLabelPrefix = e.target.value || undefined;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Size Tabs (comma-separated)</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder="e.g. 11-inch, 13-inch"
                value={sizeCsv}
                onChange={(e) => {
                  setSizeInputDraft(e.target.value);
                  const parts = e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  updateShowcase((sc) => {
                    sc.sizeOptions = parts.length > 0 ? parts : undefined;
                  });
                }}
                onBlur={() => setSizeInputDraft(null)}
              />
            </div>
          </div>

          {/* Gallery Display & Editorial Autoplay Controls */}
          <div
            style={{
              marginTop: 8,
              padding: 12,
              borderRadius: 12,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              display: "grid",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "#1d1d1f" }}>
              Gallery Presentation &amp; Editorial Autoplay Controls
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12 }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={Boolean(showcase.showThumbnails)}
                  onChange={(e) => updateShowcase((sc) => { sc.showThumbnails = e.target.checked; })}
                />
                Thumbnails Row
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showcase.showCounter !== false}
                  onChange={(e) => updateShowcase((sc) => { sc.showCounter = e.target.checked; })}
                />
                Image Counter (1 / N)
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showcase.showDots !== false}
                  onChange={(e) => updateShowcase((sc) => { sc.showDots = e.target.checked; })}
                />
                Pagination Dots
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  data-testid="finish-studio-autoplay-toggle"
                  checked={Boolean(showcase.autoplay)}
                  onChange={(e) => updateShowcase((sc) => { sc.autoplay = e.target.checked; })}
                />
                Editorial Autoplay (current colour only)
              </label>
            </div>
            {showcase.autoplay && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}>
                <label className="vlearn-form-label" style={{ margin: 0 }}>
                  Slide Interval (ms):
                </label>
                <input
                  type="number"
                  min={2500}
                  max={12000}
                  step={500}
                  className="vlearn-input"
                  style={{ width: 110 }}
                  value={showcase.autoplayIntervalMs || 4500}
                  onChange={(e) =>
                    updateShowcase((sc) => {
                      sc.autoplayIntervalMs = Math.max(2500, Number(e.target.value) || 4500);
                    })
                  }
                />
                <span style={{ fontSize: 11, color: "#64748b" }}>
                  Pauses on hover, drag, zoom &amp; reduced-motion. Never changes customer&apos;s selected finish.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Finish Swatch Selector Strip */}
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Device Finishes &amp; Colour-Isolated Galleries ({finishes.length})
            </h3>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
              data-testid="finish-studio-add-finish"
              onClick={addFinish}
            >
              <Plus size={13} /> Add Finish
            </button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {finishes.map((fin, idx) => (
              <button
                key={`${fin.name}-${idx}`}
                type="button"
                data-testid={`admin-finish-pill-${idx}`}
                onClick={() => setSelectedFinishIdx(idx)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  padding: "6px 12px",
                  borderRadius: 999,
                  border: idx === safeFinIdx ? "2px solid #d4af37" : "1px solid #d1d5db",
                  background: idx === safeFinIdx ? "#fffbeb" : "#fff",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    background: fin.swatchHex,
                    border: "1px solid rgba(0,0,0,0.2)",
                  }}
                />
                <span>{fin.name}</span>
                <span style={{ fontSize: 10.5, color: "#64748b" }}>
                  ({Math.max(fin.gallery?.length || 0, fin.image ? 1 : 0)} img)
                </span>
              </button>
            ))}
          </div>

          {activeFinish && (
            <div style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>
                  Editing Finish #{safeFinIdx + 1}: {activeFinish.name}
                </strong>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={safeFinIdx === 0}
                    onClick={() => moveFinish(safeFinIdx, -1)}
                  >
                    <ArrowUp size={12} /> Move Left
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={safeFinIdx === finishes.length - 1}
                    onClick={() => moveFinish(safeFinIdx, 1)}
                  >
                    <ArrowDown size={12} /> Move Right
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={finishes.length <= 1}
                    onClick={() => removeFinish(safeFinIdx)}
                  >
                    <Trash2 size={12} /> Remove Finish
                  </button>
                </div>
              </div>

              <div className="vlearn-grid-3">
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Finish Name</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    data-testid="admin-finish-name-input"
                    value={activeFinish.name}
                    onChange={(e) =>
                      updateShowcase((sc) => {
                        sc.finishes[safeFinIdx].name = e.target.value;
                      })
                    }
                  />
                </div>
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Swatch Hex Color</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(activeFinish.swatchHex) ? activeFinish.swatchHex : "#1d1d1f"}
                      onChange={(e) =>
                        updateShowcase((sc) => {
                          sc.finishes[safeFinIdx].swatchHex = e.target.value;
                        })
                      }
                      style={{ width: 38, height: 36, padding: 2, borderRadius: 8, border: "1px solid #cbd5e1" }}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      value={activeFinish.swatchHex}
                      onChange={(e) =>
                        updateShowcase((sc) => {
                          sc.finishes[safeFinIdx].swatchHex = e.target.value;
                        })
                      }
                    />
                  </div>
                </div>
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Buy Configurator ?color=</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    placeholder={activeFinish.name}
                    value={activeFinish.buyQueryColor || ""}
                    onChange={(e) =>
                      updateShowcase((sc) => {
                        sc.finishes[safeFinIdx].buyQueryColor = e.target.value || undefined;
                      })
                    }
                  />
                </div>
              </div>

              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Finish Description</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={activeFinish.description || ""}
                  onChange={(e) =>
                    updateShowcase((sc) => {
                      sc.finishes[safeFinIdx].description = e.target.value;
                    })
                  }
                />
              </div>

              {/* Primary Finish Image */}
              <div style={{ padding: 12, borderRadius: 12, border: "1px solid #e5e7eb", background: "#fafafa" }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8 }}>
                  Primary {activeFinish.name} Photo
                </div>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                  <div style={{ width: 88, height: 68, borderRadius: 10, background: finishBg, border: "1px solid #e2e8f0", overflow: "hidden" }}>
                    <MiniPreviewImg
                      src={activeFinish.image}
                      alt={activeFinish.alt}
                      presentation={activeFinish.imagePresentation}
                    />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, flex: 1 }}>
                    <label className="vlearn-btn vlearn-btn-sm vlearn-btn-primary" style={{ cursor: "pointer" }}>
                      <Upload size={12} /> Upload Photo
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) =>
                          void onUploadFile(e, { field: "finishImage", finishIndex: safeFinIdx })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="vlearn-btn vlearn-btn-sm"
                      onClick={() => onOpenMediaLibrary({ field: "finishImage", finishIndex: safeFinIdx })}
                    >
                      <ImageIcon size={12} /> Media Library
                    </button>
                    <input
                      type="text"
                      className="vlearn-input"
                      style={{ minWidth: 200, flex: 1 }}
                      placeholder="/products/..."
                      value={activeFinish.image || ""}
                      onChange={(e) =>
                        updateShowcase((sc) => {
                          sc.finishes[safeFinIdx].image = e.target.value;
                        })
                      }
                    />
                  </div>
                </div>
                <AdminImagePresentationControls
                  slotId={`lm-finish-primary-${safeFinIdx}`}
                  imageUrl={activeFinish.image}
                  value={activeFinish.imagePresentation}
                  preset="editorial"
                  label={`${activeFinish.name} Primary Background & Framing`}
                  sectionBackground={finishBg}
                  onUploadProcessedImage={onUploadProcessedImage}
                  uploadedFileAnalysis={
                    uploadedAnalysisBySlot[
                      learnMoreMediaSlotKey({ field: "finishImage", finishIndex: safeFinIdx })
                    ] || null
                  }
                  onChange={(nextPres) =>
                    updateShowcase((sc) => {
                      sc.finishes[safeFinIdx].imagePresentation = nextPres;
                    })
                  }
                />
              </div>

              {/* Colour-Specific Gallery Images */}
              <div style={{ padding: 12, borderRadius: 12, border: "1px solid #e5e7eb", background: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>
                      {activeFinish.name} Gallery Angles ({activeFinish.gallery?.length || 0})
                    </div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>
                      Only these photos load when the customer chooses {activeFinish.name}. Thumbnails, counter &amp; dots sync automatically.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <label
                      className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
                      style={{ cursor: "pointer" }}
                      data-testid="finish-gallery-upload-append"
                    >
                      <Upload size={12} /> Upload Angle
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) =>
                          void onUploadFile(e, {
                            field: "finishGalleryAppend",
                            finishIndex: safeFinIdx,
                            galleryAppend: true,
                          })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="vlearn-btn vlearn-btn-sm"
                      onClick={() =>
                        onOpenMediaLibrary({
                          field: "finishGalleryAppend",
                          finishIndex: safeFinIdx,
                          galleryAppend: true,
                        })
                      }
                    >
                      <ImageIcon size={12} /> + From Library
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  {(activeFinish.gallery || []).map((ang, gIdx) => {
                    const gTarget: LearnMoreMediaTarget = {
                      field: "finishGalleryImage",
                      finishIndex: safeFinIdx,
                      galleryIndex: gIdx,
                    };
                    return (
                      <div
                        key={`ang-${safeFinIdx}-${gIdx}`}
                        data-testid={`finish-gallery-item-${safeFinIdx}-${gIdx}`}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          border: "1px solid #e2e8f0",
                          background: "#f8fafc",
                          display: "grid",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                          <div style={{ width: 64, height: 50, borderRadius: 8, background: finishBg, border: "1px solid #cbd5e1", overflow: "hidden", flexShrink: 0 }}>
                            <MiniPreviewImg src={ang.src} alt={ang.alt} presentation={ang.imagePresentation} />
                          </div>
                          <input
                            type="text"
                            className="vlearn-input"
                            style={{ width: 150 }}
                            placeholder="Angle label"
                            value={ang.label}
                            onChange={(e) =>
                              updateShowcase((sc) => {
                                if (sc.finishes[safeFinIdx].gallery?.[gIdx]) {
                                  sc.finishes[safeFinIdx].gallery![gIdx].label = e.target.value;
                                }
                              })
                            }
                          />
                          <input
                            type="text"
                            className="vlearn-input"
                            style={{ flex: 1, minWidth: 180 }}
                            placeholder="/products/..."
                            value={ang.src}
                            onChange={(e) =>
                              updateShowcase((sc) => {
                                if (sc.finishes[safeFinIdx].gallery?.[gIdx]) {
                                  sc.finishes[safeFinIdx].gallery![gIdx].src = e.target.value;
                                }
                              })
                            }
                          />
                          <div style={{ display: "flex", gap: 4 }}>
                            <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }} title="Replace image">
                              <Upload size={11} />
                              <input
                                type="file"
                                accept={SUPPORTED_IMAGE_ACCEPT}
                                style={{ display: "none" }}
                                onChange={(e) => void onUploadFile(e, gTarget)}
                              />
                            </label>
                            <button
                              type="button"
                              className="vlearn-btn vlearn-btn-sm"
                              title="Pick from Library"
                              onClick={() => onOpenMediaLibrary(gTarget)}
                            >
                              <ImageIcon size={11} />
                            </button>
                            <button
                              type="button"
                              className="vlearn-btn vlearn-btn-sm"
                              disabled={gIdx === 0}
                              onClick={() =>
                                updateShowcase((sc) => {
                                  const arr = [...(sc.finishes[safeFinIdx].gallery || [])];
                                  [arr[gIdx], arr[gIdx - 1]] = [arr[gIdx - 1], arr[gIdx]];
                                  sc.finishes[safeFinIdx].gallery = arr;
                                })
                              }
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              className="vlearn-btn vlearn-btn-sm"
                              disabled={gIdx === (activeFinish.gallery?.length || 0) - 1}
                              onClick={() =>
                                updateShowcase((sc) => {
                                  const arr = [...(sc.finishes[safeFinIdx].gallery || [])];
                                  [arr[gIdx], arr[gIdx + 1]] = [arr[gIdx + 1], arr[gIdx]];
                                  sc.finishes[safeFinIdx].gallery = arr;
                                })
                              }
                            >
                              <ArrowDown size={11} />
                            </button>
                            <button
                              type="button"
                              className="vlearn-btn vlearn-btn-sm"
                              onClick={() =>
                                updateShowcase((sc) => {
                                  sc.finishes[safeFinIdx].gallery = (
                                    sc.finishes[safeFinIdx].gallery || []
                                  ).filter((_, i) => i !== gIdx);
                                })
                              }
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                        <AdminImagePresentationControls
                          slotId={`lm-finish-${safeFinIdx}-gal-${gIdx}`}
                          imageUrl={ang.src}
                          value={ang.imagePresentation}
                          preset="editorial"
                          label={`Slide ${gIdx + 1} (${ang.label || "Angle"}) Background & Framing`}
                          sectionBackground={finishBg}
                          onUploadProcessedImage={onUploadProcessedImage}
                          uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(gTarget)] || null}
                          onChange={(nextPres) =>
                            updateShowcase((sc) => {
                              if (sc.finishes[safeFinIdx].gallery?.[gIdx]) {
                                sc.finishes[safeFinIdx].gallery![gIdx].imagePresentation = nextPres;
                              }
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Size-Specific Images */}
              {showcase.sizeOptions && showcase.sizeOptions.length > 0 && (
                <div style={{ padding: 12, borderRadius: 12, border: "1px solid #e5e7eb", background: "#fafafa" }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8 }}>
                    Size-Specific Lead Images for {activeFinish.name}
                  </div>
                  <div style={{ display: "grid", gap: 8 }}>
                    {showcase.sizeOptions.map((sz) => {
                      const szImg = activeFinish.sizeImages?.[sz];
                      const szTarget: LearnMoreMediaTarget = {
                        field: "finishSizeImage",
                        finishIndex: safeFinIdx,
                        sizeKey: sz,
                      };
                      return (
                        <div key={sz} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontSize: 12, fontWeight: 700, minWidth: 74 }}>{sz}</span>
                          <div style={{ width: 52, height: 40, borderRadius: 6, background: finishBg, border: "1px solid #cbd5e1", overflow: "hidden" }}>
                            <MiniPreviewImg src={szImg?.src} alt={sz} />
                          </div>
                          <input
                            type="text"
                            className="vlearn-input"
                            style={{ flex: 1, minWidth: 160 }}
                            placeholder="Optional size-specific image URL"
                            value={szImg?.src || ""}
                            onChange={(e) =>
                              updateShowcase((sc) => {
                                const fin = sc.finishes[safeFinIdx];
                                if (!fin.sizeImages) fin.sizeImages = {};
                                if (!e.target.value.trim()) {
                                  delete fin.sizeImages[sz];
                                } else {
                                  fin.sizeImages[sz] = {
                                    src: e.target.value,
                                    alt: `${fin.name} ${sz}`,
                                  };
                                }
                              })
                            }
                          />
                          <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }}>
                            <Upload size={11} /> Upload
                            <input
                              type="file"
                              accept={SUPPORTED_IMAGE_ACCEPT}
                              style={{ display: "none" }}
                              onChange={(e) => void onUploadFile(e, szTarget)}
                            />
                          </label>
                          <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => onOpenMediaLibrary(szTarget)}>
                            Library
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. FEATURE DEEP-DIVE TABS EDITOR ("feature-tabs")
  // =========================================================================
  if (activeItemKey === "feature-tabs") {
    const group = currentInteractive.featureTabs;

    const updateGroup = (
      fn: (g: NonNullable<typeof group>, story: EditorialStory) => void
    ) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        const inter = ensureInteractive(next);
        if (!inter.featureTabs) {
          inter.featureTabs = {
            enabled: true,
            eyebrow: "DEEP DIVE",
            title: `Engineered around what matters.`,
            subtitle: "Explore each feature pillar.",
            tone: "light",
            tabs: [],
          };
        }
        fn(inter.featureTabs, next.story);
        onChangeContent(next);
      }
    };

    if (!group) {
      return (
        <div className="vlearn-inspector-cards" data-testid="feature-tabs-inspector-empty">
          <div className="vlearn-editor-card" style={{ textAlign: "center", padding: 32 }}>
            <Layers size={28} style={{ color: "#d4af37", marginBottom: 8 }} />
            <h3 style={{ margin: "0 0 6px" }}>No Feature Tabs Module Yet</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6e6e73" }}>
              Add interactive tabbed storytelling for Display, Chip, Camera, Battery, or Connectivity.
            </p>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-primary"
              onClick={() =>
                updateGroup((g, story) => {
                  g.enabled = true;
                  g.tabs = [
                    {
                      id: "design",
                      label: "Design",
                      eyebrow: "DESIGN",
                      title: `Built to impress.`,
                      copy: story.tagline || "",
                      image: { src: story.hero?.src || "", alt: story.name, fit: "contain" },
                    },
                  ];
                })
              }
            >
              <Plus size={14} /> Create Feature Tabs Module
            </button>
          </div>
        </div>
      );
    }

    const tabs = group.tabs || [];
    const safeTabIdx = tabs.length > 0 ? Math.min(selectedTabIdx, tabs.length - 1) : 0;
    const activeTab = tabs[safeTabIdx];
    const tabBg = getLearnMoreTargetSectionBackground(content, {
      field: "featureTabImage",
      tabIndex: safeTabIdx,
    });

    const addTab = () => {
      const idx = tabs.length;
      updateGroup((g, story) => {
        const newTab: EditorialFeatureTab = {
          id: `tab-${Date.now()}`,
          label: `Feature ${idx + 1}`,
          eyebrow: "FEATURE",
          title: "Feature headline",
          copy: "Describe how this capability benefits everyday customers in Ghana.",
          pills: ["Key Spec"],
          image: { src: story.hero?.src || "", alt: story.name, fit: "contain" },
        };
        g.tabs = [...g.tabs, newTab];
      });
      setSelectedTabIdx(idx);
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="feature-tabs-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Interactive Feature Deep-Dive Tabs
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={group.enabled !== false}
                onChange={(e) => updateGroup((g) => { g.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={group.eyebrow}
                onChange={(e) => updateGroup((g) => { g.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Section Theme</label>
              <select
                className="vlearn-select"
                value={group.tone || "light"}
                onChange={(e) => updateGroup((g) => { g.tone = e.target.value as EditorialTone; })}
              >
                <option value="light">Light (#ffffff / #f5f5f7)</option>
                <option value="ink">Dark (#070709)</option>
              </select>
            </div>
          </div>

          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Section Heading</label>
            <input
              type="text"
              className="vlearn-input"
              value={group.title}
              onChange={(e) => updateGroup((g) => { g.title = e.target.value; })}
            />
          </div>

          <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
            <label className="vlearn-form-label">Subtitle</label>
            <input
              type="text"
              className="vlearn-input"
              value={group.subtitle || ""}
              onChange={(e) => updateGroup((g) => { g.subtitle = e.target.value; })}
            />
          </div>
        </div>

        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Tabs ({tabs.length})
            </h3>
            <button type="button" className="vlearn-btn vlearn-btn-sm vlearn-btn-primary" onClick={addTab}>
              <Plus size={13} /> Add Tab
            </button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            {tabs.map((tab, idx) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTabIdx(idx)}
                className={`vlearn-cat-chip ${idx === safeTabIdx ? "is-active" : ""}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab && (
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 13 }}>Tab #{safeTabIdx + 1}: {activeTab.label}</strong>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={safeTabIdx === 0}
                    onClick={() => {
                      updateGroup((g) => {
                        const arr = [...g.tabs];
                        [arr[safeTabIdx], arr[safeTabIdx - 1]] = [arr[safeTabIdx - 1], arr[safeTabIdx]];
                        g.tabs = arr;
                      });
                      setSelectedTabIdx(safeTabIdx - 1);
                    }}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={safeTabIdx === tabs.length - 1}
                    onClick={() => {
                      updateGroup((g) => {
                        const arr = [...g.tabs];
                        [arr[safeTabIdx], arr[safeTabIdx + 1]] = [arr[safeTabIdx + 1], arr[safeTabIdx]];
                        g.tabs = arr;
                      });
                      setSelectedTabIdx(safeTabIdx + 1);
                    }}
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={tabs.length <= 1}
                    onClick={() => {
                      updateGroup((g) => {
                        g.tabs = g.tabs.filter((_, i) => i !== safeTabIdx);
                      });
                      setSelectedTabIdx(Math.max(0, safeTabIdx - 1));
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              <div className="vlearn-grid-2">
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Tab Pill Label</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    value={activeTab.label}
                    onChange={(e) => updateGroup((g) => { g.tabs[safeTabIdx].label = e.target.value; })}
                  />
                </div>
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Tab Eyebrow</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    value={activeTab.eyebrow || ""}
                    onChange={(e) => updateGroup((g) => { g.tabs[safeTabIdx].eyebrow = e.target.value; })}
                  />
                </div>
              </div>

              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Tab Headline</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={activeTab.title}
                  onChange={(e) => updateGroup((g) => { g.tabs[safeTabIdx].title = e.target.value; })}
                />
              </div>

              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Description</label>
                <textarea
                  className="vlearn-textarea"
                  rows={3}
                  value={activeTab.copy}
                  onChange={(e) => updateGroup((g) => { g.tabs[safeTabIdx].copy = e.target.value; })}
                />
              </div>

              <div className="vlearn-grid-3">
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Highlight Stat Value</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    placeholder="e.g. 48MP"
                    value={activeTab.metric?.value || ""}
                    onChange={(e) =>
                      updateGroup((g) => {
                        const val = e.target.value;
                        const lbl = g.tabs[safeTabIdx].metric?.label || "";
                        g.tabs[safeTabIdx].metric = val || lbl ? { value: val, label: lbl } : undefined;
                      })
                    }
                  />
                </div>
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Highlight Stat Label</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    placeholder="e.g. Pro Fusion Camera"
                    value={activeTab.metric?.label || ""}
                    onChange={(e) =>
                      updateGroup((g) => {
                        const lbl = e.target.value;
                        const val = g.tabs[safeTabIdx].metric?.value || "";
                        g.tabs[safeTabIdx].metric = val || lbl ? { value: val, label: lbl } : undefined;
                      })
                    }
                  />
                </div>
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label">Spec Chips (comma-separated)</label>
                  <input
                    type="text"
                    className="vlearn-input"
                    value={(activeTab.pills || []).join(", ")}
                    onChange={(e) =>
                      updateGroup((g) => {
                        const pills = e.target.value
                          .split(",")
                          .map((p) => p.trim())
                          .filter(Boolean);
                        g.tabs[safeTabIdx].pills = pills.length > 0 ? pills : undefined;
                      })
                    }
                  />
                </div>
              </div>

              {/* Tab Media */}
              <div style={{ padding: 12, borderRadius: 12, border: "1px solid #e5e7eb", background: "#fafafa", display: "grid", gap: 10 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ width: 88, height: 64, borderRadius: 8, background: tabBg, border: "1px solid #cbd5e1", overflow: "hidden" }}>
                    <MiniPreviewImg
                      src={activeTab.image?.src}
                      alt={activeTab.image?.alt}
                      presentation={activeTab.image?.imagePresentation}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flex: 1 }}>
                    <label className="vlearn-btn vlearn-btn-sm vlearn-btn-primary" style={{ cursor: "pointer" }}>
                      <Upload size={12} /> Upload Desktop
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) =>
                          void onUploadFile(e, { field: "featureTabImage", tabIndex: safeTabIdx })
                        }
                      />
                    </label>
                    <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }}>
                      <Upload size={12} /> Upload Mobile
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) =>
                          void onUploadFile(e, { field: "featureTabMobileImage", tabIndex: safeTabIdx })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="vlearn-btn vlearn-btn-sm"
                      onClick={() => onOpenMediaLibrary({ field: "featureTabImage", tabIndex: safeTabIdx })}
                    >
                      <ImageIcon size={12} /> Library
                    </button>
                  </div>
                </div>
                <div className="vlearn-grid-2">
                  <input
                    type="text"
                    className="vlearn-input"
                    placeholder="Desktop Image URL"
                    value={activeTab.image?.src || ""}
                    onChange={(e) =>
                      updateGroup((g) => {
                        g.tabs[safeTabIdx].image = {
                          ...(g.tabs[safeTabIdx].image || { alt: activeTab.title }),
                          src: e.target.value,
                        };
                      })
                    }
                  />
                  <select
                    className="vlearn-select"
                    value={activeTab.image?.fit || "contain"}
                    onChange={(e) =>
                      updateGroup((g) => {
                        g.tabs[safeTabIdx].image = {
                          ...(g.tabs[safeTabIdx].image || { src: "", alt: activeTab.title }),
                          fit: e.target.value as "contain" | "cover",
                        };
                      })
                    }
                  >
                    <option value="contain">Contain</option>
                    <option value="cover">Cover</option>
                  </select>
                </div>
                <AdminImagePresentationControls
                  slotId={`lm-tab-${safeTabIdx}`}
                  imageUrl={activeTab.image?.src}
                  value={activeTab.image?.imagePresentation}
                  preset="editorial"
                  label={`Tab "${activeTab.label}" Background & Framing`}
                  sectionBackground={tabBg}
                  onUploadProcessedImage={onUploadProcessedImage}
                  uploadedFileAnalysis={
                    uploadedAnalysisBySlot[
                      learnMoreMediaSlotKey({ field: "featureTabImage", tabIndex: safeTabIdx })
                    ] || null
                  }
                  onChange={(nextPres) =>
                    updateGroup((g) => {
                      g.tabs[safeTabIdx].image.imagePresentation = nextPres;
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. EDITORIAL CHAPTERS MANAGER ("chapters-manager")
  // =========================================================================
  if (activeItemKey === "chapters-manager") {
    const chapters = content.story.chapters || [];
    const updateStory = (fn: (story: EditorialStory) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        fn(next.story);
        next.story.cmsChaptersManaged = true;
        onChangeContent(next);
      }
    };

    const addChapter = () => {
      const idx = chapters.length;
      updateStory((story) => {
        story.chapters = [
          ...(story.chapters || []),
          {
            id: `chapter-${Date.now()}`,
            label: "New Chapter",
            title: "Story chapter headline.",
            copy: "Write clear editorial storytelling highlighting real capabilities.",
            image: { src: story.hero?.src || "", alt: story.name, fit: "contain" },
            tone: idx % 2 === 0 ? "light" : "ink",
            layout: "split",
            enabled: true,
          },
        ];
      });
      onSelectOutlineKey(`chapter:${idx}`);
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="chapters-manager-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div>
              <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
                Editorial Story Chapters ({chapters.length})
              </h3>
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "#6e6e73" }}>
                Reorder, hide, delete, or add chapters. Click Edit on any chapter to customize its media, metrics, pills &amp; background matching.
              </p>
            </div>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
              data-testid="add-chapter-btn"
              onClick={addChapter}
            >
              <Plus size={13} /> Add Chapter
            </button>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {chapters.map((ch, idx) => (
              <div
                key={ch.id || idx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid #e5e7eb",
                  opacity: ch.enabled === false ? 0.65 : 1,
                }}
              >
                <div style={{ width: 46, height: 34, borderRadius: 6, overflow: "hidden", background: "#f1f5f9", flexShrink: 0 }}>
                  <MiniPreviewImg src={ch.image?.src} alt={ch.title} presentation={ch.image?.imagePresentation} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#9a6f08", textTransform: "uppercase" }}>
                    {ch.label} · {ch.layout}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {ch.title}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => onSelectOutlineKey(`chapter:${idx}`)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    onClick={() =>
                      updateStory((story) => {
                        story.chapters[idx].enabled = story.chapters[idx].enabled === false ? true : false;
                      })
                    }
                  >
                    {ch.enabled === false ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={idx === 0}
                    onClick={() =>
                      updateStory((story) => {
                        const arr = [...story.chapters];
                        [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
                        story.chapters = arr;
                      })
                    }
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    disabled={idx === chapters.length - 1}
                    onClick={() =>
                      updateStory((story) => {
                        const arr = [...story.chapters];
                        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                        story.chapters = arr;
                      })
                    }
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    onClick={() =>
                      updateStory((story) => {
                        story.chapters = story.chapters.filter((_, i) => i !== idx);
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. SIDE-BY-SIDE COMPARISON MATRIX EDITOR ("comparison")
  // =========================================================================
  if (activeItemKey === "comparison") {
    const matrix = currentInteractive.comparison;

    const updateMatrix = (fn: (m: NonNullable<typeof matrix>) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        const inter = ensureInteractive(next);
        if (!inter.comparison) {
          inter.comparison = {
            enabled: true,
            eyebrow: "COMPARE MODELS",
            title: "Compare the lineup.",
            subtitle: "Live Ghana Cedi pricing synced with Store inventory.",
            columns: [],
          };
        }
        fn(inter.comparison);
        onChangeContent(next);
      }
    };

    if (!matrix) {
      return (
        <div className="vlearn-inspector-cards" data-testid="comparison-inspector-empty">
          <div className="vlearn-editor-card" style={{ textAlign: "center", padding: 32 }}>
            <Layers size={28} style={{ color: "#d4af37", marginBottom: 8 }} />
            <h3 style={{ margin: "0 0 6px" }}>No Comparison Table Configured</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6e6e73" }}>
              Add side-by-side comparison cards synced with live GH₵ pricing and Buy links.
            </p>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-primary"
              onClick={() =>
                updateMatrix((m) => {
                  m.enabled = true;
                  m.columns = [];
                })
              }
            >
              <Plus size={14} /> Create Comparison Table
            </button>
          </div>
        </div>
      );
    }

    const addColumn = () => {
      updateMatrix((m) => {
        const col: EditorialComparisonColumn = {
          slug: content.story.slug,
          name: content.story.name,
          tagline: content.story.tagline || "Flagship performance",
          image: content.story.hero?.src || "",
          alt: content.story.name,
          fallbackPriceText: "Confirm price",
          buyPath: content.story.buyPath || "/store",
          specs: [{ label: "Chip", value: "Apple Silicon" }],
        };
        m.columns = [...m.columns, col];
      });
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="comparison-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Comparison Table &amp; Product Assignment
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={matrix.enabled !== false}
                onChange={(e) => updateMatrix((m) => { m.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>
          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={matrix.eyebrow}
                onChange={(e) => updateMatrix((m) => { m.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Title</label>
              <input
                type="text"
                className="vlearn-input"
                value={matrix.title}
                onChange={(e) => updateMatrix((m) => { m.title = e.target.value; })}
              />
            </div>
          </div>
          <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
            <label className="vlearn-form-label">Subtitle</label>
            <input
              type="text"
              className="vlearn-input"
              value={matrix.subtitle || ""}
              onChange={(e) => updateMatrix((m) => { m.subtitle = e.target.value; })}
            />
          </div>
        </div>

        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Comparison Columns ({matrix.columns.length})
            </h3>
            <button type="button" className="vlearn-btn vlearn-btn-sm vlearn-btn-primary" onClick={addColumn}>
              <Plus size={13} /> Add Model Column
            </button>
          </div>

          <div style={{ display: "grid", gap: 14 }}>
            {matrix.columns.map((col, cIdx) => {
              const target: LearnMoreMediaTarget = { field: "comparisonImage", columnIndex: cIdx };
              return (
                <div
                  key={`${col.slug}-${cIdx}`}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>
                      Column #{cIdx + 1}: {col.name}
                    </strong>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        disabled={cIdx === 0}
                        onClick={() =>
                          updateMatrix((m) => {
                            const arr = [...m.columns];
                            [arr[cIdx], arr[cIdx - 1]] = [arr[cIdx - 1], arr[cIdx]];
                            m.columns = arr;
                          })
                        }
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        disabled={cIdx === matrix.columns.length - 1}
                        onClick={() =>
                          updateMatrix((m) => {
                            const arr = [...m.columns];
                            [arr[cIdx], arr[cIdx + 1]] = [arr[cIdx + 1], arr[cIdx]];
                            m.columns = arr;
                          })
                        }
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        onClick={() =>
                          updateMatrix((m) => {
                            m.columns = m.columns.filter((_, i) => i !== cIdx);
                          })
                        }
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Quick Product Assignment */}
                  <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                    <label className="vlearn-form-label">Assign Store Product (syncs live GH₵ price)</label>
                    <select
                      className="vlearn-select"
                      value={col.slug}
                      onChange={(e) => {
                        const slugVal = e.target.value;
                        const prod = sortedCatalogProducts.find((p) => p.slug === slugVal);
                        updateMatrix((m) => {
                          m.columns[cIdx].slug = slugVal;
                          if (prod) {
                            const fam = getProductFamily(prod);
                            const img = resolveCatalogueProductImage(prod) || resolveProductImage(prod);
                            const price = getCardPriceDisplay(prod);
                            m.columns[cIdx].name = prod.name;
                            m.columns[cIdx].buyPath = productBuyPath(fam, prod.slug);
                            m.columns[cIdx].learnMorePath = productStoryPath(fam, prod.slug);
                            if (img?.src) m.columns[cIdx].image = img.src;
                            if (price?.current) m.columns[cIdx].fallbackPriceText = price.current;
                          }
                        });
                      }}
                    >
                      <option value={col.slug}>Current: {col.slug}</option>
                      {sortedCatalogProducts.map((p) => (
                        <option key={p.id} value={p.slug}>
                          {p.name} ({p.slug})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="vlearn-grid-3">
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Model Name"
                      value={col.name}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].name = e.target.value; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Badge (e.g. Flagship)"
                      value={col.badge || ""}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].badge = e.target.value || undefined; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Fallback Price (GH₵)"
                      value={col.fallbackPriceText || ""}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].fallbackPriceText = e.target.value || undefined; })}
                    />
                  </div>

                  <div className="vlearn-grid-3">
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Tagline"
                      value={col.tagline}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].tagline = e.target.value; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Buy Path"
                      value={col.buyPath}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].buyPath = e.target.value; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Learn More Path (optional)"
                      value={col.learnMorePath || ""}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].learnMorePath = e.target.value || undefined; })}
                    />
                  </div>

                  {/* Image & Auto Background Match */}
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ width: 58, height: 48, borderRadius: 8, background: "#fff", border: "1px solid #cbd5e1", overflow: "hidden" }}>
                      <MiniPreviewImg src={col.image} alt={col.alt} presentation={col.imagePresentation} />
                    </div>
                    <input
                      type="text"
                      className="vlearn-input"
                      style={{ flex: 1, minWidth: 160 }}
                      value={col.image}
                      onChange={(e) => updateMatrix((m) => { m.columns[cIdx].image = e.target.value; })}
                    />
                    <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }}>
                      <Upload size={11} /> Upload
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) => void onUploadFile(e, target)}
                      />
                    </label>
                    <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => onOpenMediaLibrary(target)}>
                      Library
                    </button>
                  </div>

                  <AdminImagePresentationControls
                    slotId={`lm-compare-${cIdx}`}
                    imageUrl={col.image}
                    value={col.imagePresentation}
                    preset="card"
                    label={`${col.name} Background & Framing`}
                    sectionBackground="#ffffff"
                    onUploadProcessedImage={onUploadProcessedImage}
                    uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(target)] || null}
                    onChange={(nextPres) =>
                      updateMatrix((m) => {
                        m.columns[cIdx].imagePresentation = nextPres;
                      })
                    }
                  />

                  {/* Spec rows */}
                  <div style={{ display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>Comparison Spec Rows</span>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        onClick={() =>
                          updateMatrix((m) => {
                            m.columns[cIdx].specs = [...m.columns[cIdx].specs, { label: "Spec", value: "Detail" }];
                          })
                        }
                      >
                        <Plus size={11} /> Add Spec
                      </button>
                    </div>
                    {col.specs.map((sp, sIdx) => (
                      <div key={`sp-${cIdx}-${sIdx}`} style={{ display: "flex", gap: 6 }}>
                        <input
                          type="text"
                          className="vlearn-input"
                          style={{ width: 130 }}
                          placeholder="Label"
                          value={sp.label}
                          onChange={(e) =>
                            updateMatrix((m) => {
                              m.columns[cIdx].specs[sIdx].label = e.target.value;
                            })
                          }
                        />
                        <input
                          type="text"
                          className="vlearn-input"
                          style={{ flex: 1 }}
                          placeholder="Value"
                          value={sp.value}
                          onChange={(e) =>
                            updateMatrix((m) => {
                              m.columns[cIdx].specs[sIdx].value = e.target.value;
                            })
                          }
                        />
                        <button
                          type="button"
                          className="vlearn-btn vlearn-btn-sm"
                          onClick={() =>
                            updateMatrix((m) => {
                              m.columns[cIdx].specs = m.columns[cIdx].specs.filter((_, i) => i !== sIdx);
                            })
                          }
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. EVERYTHING TO KNOW INFO GRID EDITOR ("information")
  // =========================================================================
  if (activeItemKey === "information") {
    const info = content.story.information || {
      enabled: true,
      eyebrow: "EVERYTHING TO KNOW",
      title: "Designed around what matters most.",
      intro: "",
      items: [],
    };

    const updateInfo = (fn: (inf: EditorialInformation) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        if (!next.story.information) {
          next.story.information = { ...info, items: [...info.items] };
        }
        fn(next.story.information);
        next.story.cmsInformationManaged = true;
        onChangeContent(next);
      }
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="information-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Everything to Know — Information Grid
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={info.enabled !== false}
                onChange={(e) => updateInfo((inf) => { inf.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={info.eyebrow || ""}
                onChange={(e) => updateInfo((inf) => { inf.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Heading</label>
              <input
                type="text"
                className="vlearn-input"
                value={info.title || ""}
                onChange={(e) => updateInfo((inf) => { inf.title = e.target.value; })}
              />
            </div>
          </div>

          <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
            <label className="vlearn-form-label">Intro Paragraph</label>
            <textarea
              className="vlearn-textarea"
              rows={2}
              value={info.intro || ""}
              onChange={(e) => updateInfo((inf) => { inf.intro = e.target.value; })}
            />
          </div>
        </div>

        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Detail Cards ({info.items.length})
            </h3>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
              onClick={() =>
                updateInfo((inf) => {
                  inf.items = [
                    ...inf.items,
                    { category: "Specs", heading: "Key capability", description: "Provide clear verified details." },
                  ];
                })
              }
            >
              <Plus size={13} /> Add Card
            </button>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {info.items.map((item, idx) => (
              <div key={`info-${idx}`} style={{ padding: 10, borderRadius: 10, border: "1px solid #e2e8f0", background: "#f8fafc", display: "grid", gap: 8 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    type="text"
                    className="vlearn-input"
                    style={{ width: 150 }}
                    placeholder="Category"
                    value={item.category}
                    onChange={(e) => updateInfo((inf) => { inf.items[idx].category = e.target.value; })}
                  />
                  <input
                    type="text"
                    className="vlearn-input"
                    style={{ flex: 1 }}
                    placeholder="Card Heading"
                    value={item.heading}
                    onChange={(e) => updateInfo((inf) => { inf.items[idx].heading = e.target.value; })}
                  />
                  <button
                    type="button"
                    className="vlearn-btn vlearn-btn-sm"
                    onClick={() => updateInfo((inf) => { inf.items = inf.items.filter((_, i) => i !== idx); })}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
                <textarea
                  className="vlearn-textarea"
                  rows={2}
                  value={item.description}
                  onChange={(e) => updateInfo((inf) => { inf.items[idx].description = e.target.value; })}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 7. CURATED SHELF / ESSENTIALS EDITOR ("curated-shelf")
  // =========================================================================
  if (activeItemKey === "curated-shelf") {
    const shelf = currentInteractive.curatedShowcase;

    const updateShelf = (fn: (s: NonNullable<typeof shelf>) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        const inter = ensureInteractive(next);
        if (!inter.curatedShowcase) {
          inter.curatedShowcase = {
            enabled: true,
            eyebrow: "ESSENTIALS",
            title: `Pairs beautifully with ${next.story.name}.`,
            subtitle: "Live pricing synced from Buy & Sell GH Accra Store.",
            ctaLabel: "Browse Store",
            ctaPath: "/store",
            items: [],
          };
        }
        fn(inter.curatedShowcase);
        onChangeContent(next);
      }
    };

    if (!shelf) {
      return (
        <div className="vlearn-inspector-cards" data-testid="curated-shelf-inspector-empty">
          <div className="vlearn-editor-card" style={{ textAlign: "center", padding: 32 }}>
            <Sparkles size={28} style={{ color: "#d4af37", marginBottom: 8 }} />
            <h3 style={{ margin: "0 0 6px" }}>No Curated Product Shelf Yet</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6e6e73" }}>
              Showcase companion devices, accessories, or gift picks with live GH₵ pricing and direct Buy buttons.
            </p>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-primary"
              onClick={() =>
                updateShelf((s) => {
                  s.enabled = true;
                  s.items = [];
                })
              }
            >
              <Plus size={14} /> Create Curated Product Shelf
            </button>
          </div>
        </div>
      );
    }

    const addItem = () => {
      const firstProd = sortedCatalogProducts[0];
      updateShelf((s) => {
        const newItem: EditorialCuratedItem = {
          productSlug: firstProd?.slug || "airpods-pro-3",
          eyebrow: "Essential",
          customTitle: firstProd?.name || "Companion Pick",
          customDescription: "Available in Accra with instant confirmation.",
        };
        s.items = [...s.items, newItem];
      });
    };

    return (
      <div className="vlearn-inspector-cards" data-testid="curated-shelf-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Curated Product Shelf &amp; Assignments
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={shelf.enabled !== false}
                onChange={(e) => updateShelf((s) => { s.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={shelf.eyebrow}
                onChange={(e) => updateShelf((s) => { s.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Heading</label>
              <input
                type="text"
                className="vlearn-input"
                value={shelf.title}
                onChange={(e) => updateShelf((s) => { s.title = e.target.value; })}
              />
            </div>
          </div>

          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Subtitle</label>
            <input
              type="text"
              className="vlearn-input"
              value={shelf.subtitle || ""}
              onChange={(e) => updateShelf((s) => { s.subtitle = e.target.value; })}
            />
          </div>

          <div className="vlearn-grid-2">
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Header CTA Label</label>
              <input
                type="text"
                className="vlearn-input"
                value={shelf.ctaLabel || ""}
                onChange={(e) => updateShelf((s) => { s.ctaLabel = e.target.value || undefined; })}
              />
            </div>
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Header CTA Destination</label>
              <input
                type="text"
                className="vlearn-input"
                value={shelf.ctaPath || ""}
                onChange={(e) => updateShelf((s) => { s.ctaPath = e.target.value || undefined; })}
              />
            </div>
          </div>
        </div>

        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Assigned Products ({shelf.items.length})
            </h3>
            <button type="button" className="vlearn-btn vlearn-btn-sm vlearn-btn-primary" onClick={addItem}>
              <Plus size={13} /> Add Product Card
            </button>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {shelf.items.map((item, idx) => {
              const target: LearnMoreMediaTarget = { field: "curatedItemImage", curatedIndex: idx };
              return (
                <div
                  key={`${item.productSlug}-${idx}`}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong style={{ fontSize: 12.5 }}>Card #{idx + 1}: {item.customTitle || item.productSlug}</strong>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        disabled={idx === 0}
                        onClick={() =>
                          updateShelf((s) => {
                            const arr = [...s.items];
                            [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
                            s.items = arr;
                          })
                        }
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        disabled={idx === shelf.items.length - 1}
                        onClick={() =>
                          updateShelf((s) => {
                            const arr = [...s.items];
                            [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                            s.items = arr;
                          })
                        }
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        onClick={() => updateShelf((s) => { s.items = s.items.filter((_, i) => i !== idx); })}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>

                  <div className="vlearn-grid-2">
                    <select
                      className="vlearn-select"
                      value={item.productSlug}
                      onChange={(e) => {
                        const slugVal = e.target.value;
                        const prod = sortedCatalogProducts.find((p) => p.slug === slugVal);
                        updateShelf((s) => {
                          s.items[idx].productSlug = slugVal;
                          if (prod) {
                            s.items[idx].customTitle = prod.name;
                          }
                        });
                      }}
                    >
                      <option value={item.productSlug}>Product: {item.productSlug}</option>
                      {sortedCatalogProducts.map((p) => (
                        <option key={p.id} value={p.slug}>
                          {p.name} ({p.slug})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Eyebrow (e.g. Audio)"
                      value={item.eyebrow || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].eyebrow = e.target.value || undefined; })}
                    />
                  </div>

                  <div className="vlearn-grid-2">
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Custom Title"
                      value={item.customTitle || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].customTitle = e.target.value || undefined; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Custom Description"
                      value={item.customDescription || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].customDescription = e.target.value || undefined; })}
                    />
                  </div>

                  <div className="vlearn-grid-2">
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Buy URL override (optional)"
                      value={item.buyPath || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].buyPath = e.target.value || undefined; })}
                    />
                    <input
                      type="text"
                      className="vlearn-input"
                      placeholder="Learn More URL override (optional)"
                      value={item.learnMorePath || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].learnMorePath = e.target.value || undefined; })}
                    />
                  </div>

                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ width: 52, height: 42, borderRadius: 6, background: "#fff", border: "1px solid #cbd5e1", overflow: "hidden" }}>
                      <MiniPreviewImg src={item.fallbackImage} alt={item.customTitle || item.productSlug} presentation={item.imagePresentation} />
                    </div>
                    <input
                      type="text"
                      className="vlearn-input"
                      style={{ flex: 1, minWidth: 160 }}
                      placeholder="Custom image URL (or leave blank to use catalog photo)"
                      value={item.fallbackImage || ""}
                      onChange={(e) => updateShelf((s) => { s.items[idx].fallbackImage = e.target.value || undefined; })}
                    />
                    <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }}>
                      <Upload size={11} /> Upload
                      <input
                        type="file"
                        accept={SUPPORTED_IMAGE_ACCEPT}
                        style={{ display: "none" }}
                        onChange={(e) => void onUploadFile(e, target)}
                      />
                    </label>
                    <button type="button" className="vlearn-btn vlearn-btn-sm" onClick={() => onOpenMediaLibrary(target)}>
                      Library
                    </button>
                  </div>

                  {item.fallbackImage && (
                    <AdminImagePresentationControls
                      slotId={`lm-curated-${idx}`}
                      imageUrl={item.fallbackImage}
                      value={item.imagePresentation}
                      preset="card"
                      label={`Card #${idx + 1} Background & Framing`}
                      sectionBackground="#ffffff"
                      onUploadProcessedImage={onUploadProcessedImage}
                      uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(target)] || null}
                      onChange={(nextPres) =>
                        updateShelf((s) => {
                          s.items[idx].imagePresentation = nextPres;
                        })
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 8. ACCRA SHOPPING ASSURANCE STRIP EDITOR ("assurance")
  // =========================================================================
  if (activeItemKey === "assurance") {
    const assurance: EditorialAssuranceConfig = content.story.assurance || {
      enabled: true,
      eyebrow: "BUY & SELL GH ACCRA",
      title: `Why buy ${content.story.name} from Buy & Sell GH.`,
      items: DEFAULT_ASSURANCE_CARDS,
    };

    const updateAssurance = (fn: (a: EditorialAssuranceConfig) => void) => {
      const next = clone(content);
      if (next.kind === "editorial") {
        if (!next.story.assurance) {
          next.story.assurance = {
            ...assurance,
            items: structuredClone(assurance.items || DEFAULT_ASSURANCE_CARDS),
          };
        }
        fn(next.story.assurance);
        onChangeContent(next);
      }
    };

    const cards = assurance.items || DEFAULT_ASSURANCE_CARDS;

    return (
      <div className="vlearn-inspector-cards" data-testid="assurance-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Buy &amp; Sell GH Accra Assurance Strip
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={assurance.enabled !== false}
                onChange={(e) => updateAssurance((a) => { a.enabled = e.target.checked; })}
              />
              Visible
            </label>
          </div>
          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow</label>
              <input
                type="text"
                className="vlearn-input"
                value={assurance.eyebrow || ""}
                onChange={(e) => updateAssurance((a) => { a.eyebrow = e.target.value; })}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Heading</label>
              <input
                type="text"
                className="vlearn-input"
                value={assurance.title || ""}
                onChange={(e) => updateAssurance((a) => { a.title = e.target.value; })}
              />
            </div>
          </div>

          <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
            {cards.map((card, idx) => (
              <div key={`assur-${idx}`} style={{ padding: 10, borderRadius: 10, border: "1px solid #e2e8f0", background: "#f8fafc", display: "grid", gap: 6 }}>
                <input
                  type="text"
                  className="vlearn-input"
                  value={card.title}
                  onChange={(e) =>
                    updateAssurance((a) => {
                      const nextCards = [...(a.items || DEFAULT_ASSURANCE_CARDS)];
                      nextCards[idx] = { ...nextCards[idx], title: e.target.value };
                      a.items = nextCards;
                    })
                  }
                />
                <textarea
                  className="vlearn-textarea"
                  rows={2}
                  value={card.description}
                  onChange={(e) =>
                    updateAssurance((a) => {
                      const nextCards = [...(a.items || DEFAULT_ASSURANCE_CARDS)];
                      nextCards[idx] = { ...nextCards[idx], description: e.target.value };
                      a.items = nextCards;
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
