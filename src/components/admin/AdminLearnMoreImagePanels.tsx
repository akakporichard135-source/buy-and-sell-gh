import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Trash2,
  Upload,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { SUPPORTED_IMAGE_ACCEPT } from "../../cms/homepageBuilderUtils";
import type { BackdropAnalysis } from "../../cms/imageBackgroundProcessor";
import { resolveEffectiveImageUrl } from "../../cms/imagePresentation";
import { useResolvedMediaUrl } from "../../cms/localMediaStore";
import {
  extractAllLearnMoreImages,
  getLearnMoreTargetSectionBackground,
  validateLearnMoreMediaUrl,
  type LearnMoreImageSlot,
  type LearnMoreMediaTarget,
} from "../../cms/learnMoreMedia";
import type { LearnMoreContent } from "../../cms/learnMoreRepository";
import type { ImagePresentationConfig } from "../../cms/types";
import type { EditorialTone } from "../../catalog/editorialStories";
import { AdminImagePresentationControls } from "./AdminImagePresentationControls";
import { learnMoreMediaSlotKey } from "./AdminLearnMoreInteractiveInspectors";

const FOCAL_POSITIONS = [
  { value: "top left", label: "Top Left" },
  { value: "center top", label: "Top" },
  { value: "top right", label: "Top Right" },
  { value: "left center", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right center", label: "Right" },
  { value: "bottom left", label: "Bottom Left" },
  { value: "center bottom", label: "Bottom" },
  { value: "bottom right", label: "Bottom Right" },
];

function PreviewImg({
  src,
  alt = "",
  fit = "contain",
  position = "center",
  presentation,
  style,
}: {
  src?: string | null;
  alt?: string;
  fit?: "contain" | "cover";
  position?: string;
  presentation?: ImagePresentationConfig;
  style?: React.CSSProperties;
}) {
  const effectiveRaw = resolveEffectiveImageUrl(src || "", presentation);
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const finalSrc = resolvedUrl || effectiveRaw;
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [finalSrc]);

  if (!finalSrc || errored) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          color: "#86868b",
          fontSize: 12,
          padding: 16,
          textAlign: "center",
        }}
      >
        <ImageIcon size={22} style={{ opacity: 0.55 }} />
        <span>{errored ? "Image preview failed to load" : "No image assigned"}</span>
      </div>
    );
  }

  return (
    <img
      src={finalSrc}
      alt={alt}
      loading="lazy"
      onError={() => setErrored(true)}
      style={{
        width: "100%",
        height: "100%",
        objectFit: fit,
        objectPosition: position,
        ...style,
      }}
    />
  );
}

interface AllImagesPanelProps {
  content: LearnMoreContent;
  onUploadFile: (
    e: React.ChangeEvent<HTMLInputElement>,
    target: LearnMoreMediaTarget
  ) => Promise<boolean>;
  onOpenMediaLibrary: (target: LearnMoreMediaTarget) => void;
  onApplyUrl: (url: string, target: LearnMoreMediaTarget) => void;
  onJumpToSection: (outlineKey: string) => void;
}

export function LearnMoreAllImagesPanel({
  content,
  onUploadFile,
  onOpenMediaLibrary,
  onApplyUrl,
  onJumpToSection,
}: AllImagesPanelProps) {
  const slots = useMemo(() => extractAllLearnMoreImages(content), [content]);
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [editingUrlId, setEditingUrlId] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState<string>("");
  const [urlError, setUrlError] = useState<string>("");

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of slots) {
      counts.set(s.sectionGroup, (counts.get(s.sectionGroup) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [slots]);

  const filteredSlots = useMemo(() => {
    if (groupFilter === "all") return slots;
    return slots.filter((s) => s.sectionGroup === groupFilter);
  }, [slots, groupFilter]);

  const startUrlEdit = (slot: LearnMoreImageSlot) => {
    setEditingUrlId(slot.id);
    setDraftUrl(slot.url || "");
    setUrlError("");
  };

  const commitUrlEdit = (slot: LearnMoreImageSlot) => {
    const check = validateLearnMoreMediaUrl(draftUrl);
    if (!check.valid) {
      setUrlError(check.reason || "Invalid URL.");
      return;
    }
    onApplyUrl(draftUrl.trim(), slot.target);
    setEditingUrlId(null);
    setUrlError("");
  };

  return (
    <div className="vlearn-inspector-cards" data-testid="learn-more-all-images-panel">
      <div className="vlearn-editor-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              All Images on {content.story.name} ({slots.length})
            </h3>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "#6e6e73" }}>
              Every image displayed on this public Learn More page — grouped by exact section and
              role. Replace any image via Upload, Media Library, or direct URL, then Save Draft or
              Publish Live.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button
              type="button"
              className={`vlearn-cat-chip ${groupFilter === "all" ? "is-active" : ""}`}
              onClick={() => setGroupFilter("all")}
            >
              <span>All</span>
              <span className="vlearn-cat-count">{slots.length}</span>
            </button>
            {groups.map(([group, count]) => (
              <button
                key={group}
                type="button"
                className={`vlearn-cat-chip ${groupFilter === group ? "is-active" : ""}`}
                onClick={() => setGroupFilter(group)}
              >
                <span>{group}</span>
                <span className="vlearn-cat-count">{count}</span>
              </button>
            ))}
          </div>
        </div>

        {filteredSlots.length === 0 ? (
          <div style={{ textAlign: "center", padding: "36px 16px", color: "#86868b" }}>
            <ImageIcon size={28} style={{ opacity: 0.45, marginBottom: 8 }} />
            <p style={{ margin: 0, fontSize: 13 }}>No images found in this filter.</p>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
              gap: 12,
            }}
          >
            {filteredSlots.map((slot) => {
              const isStaged = slot.url.startsWith("local-media://");
              const isSupabase = slot.url.includes("/storage/v1/object/");
              const isEditing = editingUrlId === slot.id;
              const shortSource = isStaged
                ? "Staged locally (uploads on Publish)"
                : slot.url.split("/").pop()?.split("?")[0] || slot.url || "Empty";

              return (
                <div
                  key={slot.id}
                  data-testid={`all-images-card-${slot.id}`}
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: 14,
                    background: "#ffffff",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div
                    style={{
                      position: "relative",
                      aspectRatio: "16 / 10",
                      background: "#f8fafc",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 10,
                      borderBottom: "1px solid #f1f5f9",
                    }}
                  >
                    <PreviewImg src={slot.url} alt={slot.alt} fit="contain" />
                    <div
                      style={{
                        position: "absolute",
                        top: 8,
                        left: 8,
                        right: 8,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                        pointerEvents: "none",
                      }}
                    >
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: 999,
                          background: "rgba(15, 23, 42, 0.85)",
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: 700,
                          letterSpacing: "0.03em",
                          textTransform: "uppercase",
                        }}
                      >
                        {slot.sectionGroup}
                      </span>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: 999,
                          background: isStaged
                            ? "#fef3c7"
                            : isSupabase
                            ? "#dcfce7"
                            : "#f1f5f9",
                          color: isStaged ? "#92400e" : isSupabase ? "#166534" : "#334155",
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {isStaged ? "Staged" : isSupabase ? "Uploaded" : "Studio Asset"}
                      </span>
                    </div>
                  </div>

                  <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                    <div>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "#9a6f08",
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                        }}
                      >
                        {slot.roleLabel}
                        {!slot.enabled ? " · Hidden Section" : ""}
                      </div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: "#1d1d1f",
                          marginTop: 2,
                          lineHeight: 1.3,
                        }}
                      >
                        {slot.sectionTitle}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#6e6e73",
                          fontFamily: "monospace",
                          marginTop: 3,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={slot.url}
                      >
                        {shortSource}
                      </div>
                      {slot.mobileUrl && (
                        <div style={{ fontSize: 10.5, color: "#047857", marginTop: 2, fontWeight: 600 }}>
                          ✓ Custom mobile image set
                        </div>
                      )}
                    </div>

                    {isEditing && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <input
                          type="text"
                          className="vlearn-input"
                          value={draftUrl}
                          placeholder="/products/... or https://..."
                          onChange={(e) => {
                            setDraftUrl(e.target.value);
                            setUrlError("");
                          }}
                        />
                        {urlError && (
                          <div
                            style={{
                              fontSize: 11,
                              color: "#be123c",
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 4,
                            }}
                          >
                            <AlertCircle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                            <span>{urlError}</span>
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
                            onClick={() => commitUrlEdit(slot)}
                          >
                            <CheckCircle2 size={12} /> Apply URL
                          </button>
                          <button
                            type="button"
                            className="vlearn-btn vlearn-btn-sm"
                            onClick={() => {
                              setEditingUrlId(null);
                              setUrlError("");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                        marginTop: "auto",
                        paddingTop: 6,
                        borderTop: "1px solid #f1f5f9",
                      }}
                    >
                      <label
                        className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
                        style={{ cursor: "pointer" }}
                        data-testid={`all-images-upload-${slot.id}`}
                      >
                        <Upload size={12} /> Replace
                        <input
                          type="file"
                          accept={SUPPORTED_IMAGE_ACCEPT}
                          style={{ display: "none" }}
                          onChange={(e) => void onUploadFile(e, slot.target)}
                        />
                      </label>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        data-testid={`all-images-library-${slot.id}`}
                        onClick={() => onOpenMediaLibrary(slot.target)}
                      >
                        <ImageIcon size={12} /> Library
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        onClick={() => startUrlEdit(slot)}
                        title="Edit URL directly"
                      >
                        URL
                      </button>
                      <button
                        type="button"
                        className="vlearn-btn vlearn-btn-sm"
                        onClick={() => onJumpToSection(slot.outlineKey)}
                        title="Open full section inspector"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface StorySlotInspectorProps {
  activeItemKey: string;
  content: LearnMoreContent;
  onChangeContent: (next: LearnMoreContent) => void;
  onSelectOutlineKey?: (key: string) => void;
  onUploadFile: (
    e: React.ChangeEvent<HTMLInputElement>,
    target: LearnMoreMediaTarget
  ) => Promise<boolean>;
  onOpenMediaLibrary: (target: LearnMoreMediaTarget) => void;
  onUploadProcessedImage?: (file: File, label: string) => Promise<string>;
  uploadedAnalysisBySlot?: Record<string, { url?: string; analysis: BackdropAnalysis }>;
}

export function LearnMoreStorySlotInspector({
  activeItemKey,
  content,
  onChangeContent,
  onSelectOutlineKey,
  onUploadFile,
  onOpenMediaLibrary,
  onUploadProcessedImage,
  uploadedAnalysisBySlot = {},
}: StorySlotInspectorProps) {
  const [urlError, setUrlError] = useState("");
  const clone = <T,>(v: T): T => structuredClone(v);

  // 1. Editorial Highlight Inspector ("highlight:<idx>")
  if (content.kind === "editorial" && activeItemKey.startsWith("highlight:")) {
    const idx = Number.parseInt(activeItemKey.split(":")[1] || "", 10);
    const hl = Number.isFinite(idx) ? content.story.highlights?.[idx] : undefined;
    if (!hl) return null;

    const target: LearnMoreMediaTarget = { field: "highlightImage", highlightIndex: idx };
    const mobileTarget: LearnMoreMediaTarget = { field: "highlightMobileImage", highlightIndex: idx };

    const updateHighlight = (updater: (item: NonNullable<typeof hl>) => void) => {
      const next = clone(content);
      if (next.kind === "editorial" && next.story.highlights?.[idx]) {
        updater(next.story.highlights[idx]);
        next.story.cmsHighlightsManaged = true;
        onChangeContent(next);
      }
    };

    return (
      <div className="vlearn-inspector-cards" data-testid={`highlight-inspector-${idx}`}>
        <div
          className={`vlearn-live-stage-card ${hl.tone === "ink" || hl.tone === "plum" ? "is-dark" : "is-light"}`}
        >
          <div className="vlearn-stage-top-bar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span className="vlearn-stage-badge">
              HIGHLIGHTS CAROUSEL · CARD #{idx + 1} OF {content.story.highlights.length}
              {hl.enabled === false ? " · HIDDEN" : ""}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                title={hl.enabled === false ? "Show Highlight" : "Hide Highlight"}
                onClick={() =>
                  updateHighlight((item) => {
                    item.enabled = item.enabled === false ? true : false;
                  })
                }
              >
                {hl.enabled === false ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                disabled={idx === 0}
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    const arr = [...next.story.highlights];
                    [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
                    next.story.highlights = arr;
                    next.story.cmsHighlightsManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.(`highlight:${idx - 1}`);
                  }
                }}
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                disabled={idx === content.story.highlights.length - 1}
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    const arr = [...next.story.highlights];
                    [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                    next.story.highlights = arr;
                    next.story.cmsHighlightsManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.(`highlight:${idx + 1}`);
                  }
                }}
              >
                <ArrowDown size={12} />
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.highlights = next.story.highlights.filter((_, i) => i !== idx);
                    next.story.cmsHighlightsManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.("highlights-header");
                  }
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
          <div className="vlearn-stage-inner is-layout-stacked">
            <div className="vlearn-stage-copy" style={{ textAlign: "center" }}>
              <span className="vlearn-stage-eyebrow">{hl.label}</span>
              <h3 className="vlearn-stage-headline">{hl.title}</h3>
            </div>
            <div className="vlearn-stage-art" style={{ maxHeight: 240, width: "100%" }}>
              <PreviewImg
                src={hl.image?.src}
                alt={hl.image?.alt || hl.title}
                fit={hl.image?.fit || "contain"}
                position={hl.image?.position || "center"}
                presentation={hl.image?.imagePresentation}
                style={{ maxHeight: 220 }}
              />
            </div>
          </div>
        </div>

        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">Highlight Copy &amp; Theme</h3>
          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Eyebrow Label</label>
              <input
                type="text"
                className="vlearn-input"
                value={hl.label}
                onChange={(e) =>
                  updateHighlight((item) => {
                    item.label = e.target.value;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Card Theme Tone</label>
              <select
                className="vlearn-select"
                value={hl.tone || "light"}
                onChange={(e) =>
                  updateHighlight((item) => {
                    item.tone = e.target.value as EditorialTone;
                  })
                }
              >
                <option value="light">Light (#f5f5f7)</option>
                <option value="ink">Dark (#050505)</option>
                <option value="blue">Cool Blue Accent</option>
                <option value="plum">Plum Accent (Dark)</option>
                <option value="sage">Sage Accent</option>
              </select>
            </div>
          </div>
          <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
            <label className="vlearn-form-label">Highlight Headline</label>
            <input
              type="text"
              className="vlearn-input"
              value={hl.title}
              onChange={(e) =>
                updateHighlight((item) => {
                  item.title = e.target.value;
                })
              }
            />
          </div>
        </div>

        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">Highlight Image (Desktop &amp; Mobile)</h3>
          <div className="vlearn-media-picker-card">
            <div className="vlearn-media-preview-box">
              <PreviewImg
                src={hl.image?.src}
                alt={hl.image?.alt || hl.title}
                fit={hl.image?.fit || "contain"}
                position={hl.image?.position || "center"}
                presentation={hl.image?.imagePresentation}
              />
            </div>
            <div className="vlearn-media-actions">
              <label className="vlearn-btn vlearn-btn-primary">
                <Upload size={14} /> Upload Desktop Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, target)}
                />
              </label>
              <label className="vlearn-btn">
                <Upload size={14} /> Upload Mobile Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, mobileTarget)}
                />
              </label>
              <button
                type="button"
                className="vlearn-btn"
                data-testid={`highlight-open-library-${idx}`}
                onClick={() => onOpenMediaLibrary(target)}
              >
                <ImageIcon size={14} /> Choose from Media Library
              </button>
            </div>

            {urlError && (
              <div style={{ marginTop: 8, color: "#be123c", fontSize: 12, fontWeight: 600 }}>
                {urlError}
              </div>
            )}

            <div className="vlearn-grid-2" style={{ marginTop: 10 }}>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Desktop Image URL</label>
                <input
                  type="text"
                  className="vlearn-input"
                  data-testid={`highlight-url-input-${idx}`}
                  value={hl.image?.src || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    const check = validateLearnMoreMediaUrl(val);
                    setUrlError(check.valid ? "" : check.reason || "");
                    updateHighlight((item) => {
                      item.image = {
                        ...(item.image || { alt: item.title }),
                        src: val,
                        cmsAssetOverride: true,
                      };
                    });
                  }}
                />
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Mobile Image URL (Optional)</label>
                <input
                  type="text"
                  className="vlearn-input"
                  placeholder="Uses desktop image if empty"
                  value={hl.image?.mobileSrc || ""}
                  onChange={(e) =>
                    updateHighlight((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        mobileSrc: e.target.value || undefined,
                        cmsAssetOverride: true,
                      };
                    })
                  }
                />
              </div>
            </div>

            <div className="vlearn-grid-3" style={{ marginTop: 10 }}>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Alt Text</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={hl.image?.alt || ""}
                  onChange={(e) =>
                    updateHighlight((item) => {
                      item.image = { ...(item.image || { src: "" }), alt: e.target.value };
                    })
                  }
                />
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Image Fit</label>
                <select
                  className="vlearn-select"
                  value={hl.image?.fit || "contain"}
                  onChange={(e) =>
                    updateHighlight((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        fit: e.target.value as "contain" | "cover",
                      };
                    })
                  }
                >
                  <option value="contain">Contain (Full product visible)</option>
                  <option value="cover">Cover (Fill card frame)</option>
                </select>
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Focal Position</label>
                <select
                  className="vlearn-select"
                  value={hl.image?.position || "center"}
                  onChange={(e) =>
                    updateHighlight((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        position: e.target.value,
                      };
                    })
                  }
                >
                  {FOCAL_POSITIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <AdminImagePresentationControls
                slotId={`lm-highlight-${idx}`}
                imageUrl={hl.image?.src}
                value={hl.image?.imagePresentation}
                preset="editorial"
                label={`Highlight #${idx + 1} Background Matching, Scale & Framing`}
                sectionBackground={getLearnMoreTargetSectionBackground(content, target)}
                onUploadProcessedImage={onUploadProcessedImage}
                uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(target)] || null}
                onChange={(nextPres) =>
                  updateHighlight((item) => {
                    item.image = {
                      ...(item.image || { src: "", alt: item.title }),
                      imagePresentation: nextPres,
                    };
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Editorial Story Chapter Inspector ("chapter:<idx>")
  if (content.kind === "editorial" && activeItemKey.startsWith("chapter:")) {
    const idx = Number.parseInt(activeItemKey.split(":")[1] || "", 10);
    const ch = Number.isFinite(idx) ? content.story.chapters?.[idx] : undefined;
    if (!ch) return null;

    const target: LearnMoreMediaTarget = { field: "chapterImage", chapterIndex: idx };
    const mobileTarget: LearnMoreMediaTarget = { field: "chapterMobileImage", chapterIndex: idx };

    const updateChapter = (updater: (item: NonNullable<typeof ch>) => void) => {
      const next = clone(content);
      if (next.kind === "editorial" && next.story.chapters?.[idx]) {
        updater(next.story.chapters[idx]);
        next.story.cmsChaptersManaged = true;
        onChangeContent(next);
      }
    };

    return (
      <div className="vlearn-inspector-cards" data-testid={`chapter-inspector-${idx}`}>
        <div
          className={`vlearn-live-stage-card ${ch.tone === "ink" || ch.tone === "plum" ? "is-dark" : "is-light"}`}
        >
          <div className="vlearn-stage-top-bar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span className="vlearn-stage-badge">
              EDITORIAL CHAPTER · #{idx + 1} OF {content.story.chapters.length} ({ch.layout.toUpperCase()})
              {ch.enabled === false ? " · HIDDEN" : ""}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                title={ch.enabled === false ? "Show Chapter" : "Hide Chapter"}
                onClick={() =>
                  updateChapter((item) => {
                    item.enabled = item.enabled === false ? true : false;
                  })
                }
              >
                {ch.enabled === false ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                disabled={idx === 0}
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    const arr = [...next.story.chapters];
                    [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
                    next.story.chapters = arr;
                    next.story.cmsChaptersManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.(`chapter:${idx - 1}`);
                  }
                }}
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                disabled={idx === content.story.chapters.length - 1}
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    const arr = [...next.story.chapters];
                    [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                    next.story.chapters = arr;
                    next.story.cmsChaptersManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.(`chapter:${idx + 1}`);
                  }
                }}
              >
                <ArrowDown size={12} />
              </button>
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                onClick={() => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.chapters = next.story.chapters.filter((_, i) => i !== idx);
                    next.story.cmsChaptersManaged = true;
                    onChangeContent(next);
                    onSelectOutlineKey?.("chapters-manager");
                  }
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
          <div className="vlearn-stage-inner is-layout-split-right">
            <div className="vlearn-stage-copy" style={{ textAlign: "left" }}>
              <span className="vlearn-stage-eyebrow">{ch.label}</span>
              <h3 className="vlearn-stage-headline">{ch.title}</h3>
              {ch.copy && <p className="vlearn-stage-tagline">{ch.copy}</p>}
            </div>
            <div className="vlearn-stage-art" style={{ maxHeight: 240 }}>
              <PreviewImg
                src={ch.image?.src}
                alt={ch.image?.alt || ch.title}
                fit={ch.image?.fit || "contain"}
                position={ch.image?.position || "center"}
                presentation={ch.image?.imagePresentation}
                style={{ maxHeight: 220 }}
              />
            </div>
          </div>
        </div>

        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">Chapter Story Content</h3>
          <div className="vlearn-grid-3">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Chapter Label</label>
              <input
                type="text"
                className="vlearn-input"
                value={ch.label}
                onChange={(e) =>
                  updateChapter((item) => {
                    item.label = e.target.value;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Layout Style</label>
              <select
                className="vlearn-select"
                value={ch.layout || "split"}
                onChange={(e) =>
                  updateChapter((item) => {
                    item.layout = e.target.value as "stage" | "split";
                  })
                }
              >
                <option value="split">Split Two-Column</option>
                <option value="stage">Centered Full Stage</option>
              </select>
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Section Theme Tone</label>
              <select
                className="vlearn-select"
                value={ch.tone || "light"}
                onChange={(e) =>
                  updateChapter((item) => {
                    item.tone = e.target.value as EditorialTone;
                  })
                }
              >
                <option value="light">Light (#f5f5f7)</option>
                <option value="ink">Dark (#050505)</option>
                <option value="blue">Cool Blue Accent</option>
                <option value="plum">Plum Accent (Dark)</option>
                <option value="sage">Sage Accent</option>
              </select>
            </div>
          </div>
          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Chapter Headline</label>
            <input
              type="text"
              className="vlearn-input"
              value={ch.title}
              onChange={(e) =>
                updateChapter((item) => {
                  item.title = e.target.value;
                })
              }
            />
          </div>
          <div className="vlearn-form-group">
            <label className="vlearn-form-label">Editorial Description</label>
            <textarea
              className="vlearn-textarea"
              rows={3}
              value={ch.copy || ""}
              onChange={(e) =>
                updateChapter((item) => {
                  item.copy = e.target.value;
                })
              }
            />
          </div>
          <div className="vlearn-grid-3">
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Metric Value (Optional)</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder="e.g. 18 hrs"
                value={ch.metric?.value || ""}
                onChange={(e) =>
                  updateChapter((item) => {
                    const val = e.target.value;
                    const lbl = item.metric?.label || "";
                    item.metric = val || lbl ? { value: val, label: lbl } : undefined;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Metric Label (Optional)</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder="e.g. All-day battery"
                value={ch.metric?.label || ""}
                onChange={(e) =>
                  updateChapter((item) => {
                    const lbl = e.target.value;
                    const val = item.metric?.value || "";
                    item.metric = val || lbl ? { value: val, label: lbl } : undefined;
                  })
                }
              />
            </div>
            <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
              <label className="vlearn-form-label">Spec Pills (comma-separated)</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder="e.g. A19 Pro, Ceramic Shield"
                value={(ch.pills || []).join(", ")}
                onChange={(e) =>
                  updateChapter((item) => {
                    const pills = e.target.value
                      .split(",")
                      .map((p) => p.trim())
                      .filter(Boolean);
                    item.pills = pills.length > 0 ? pills : undefined;
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">Chapter Image (Desktop &amp; Mobile)</h3>
          <div className="vlearn-media-picker-card">
            <div className="vlearn-media-preview-box">
              <PreviewImg
                src={ch.image?.src}
                alt={ch.image?.alt || ch.title}
                fit={ch.image?.fit || "contain"}
                position={ch.image?.position || "center"}
                presentation={ch.image?.imagePresentation}
              />
            </div>
            <div className="vlearn-media-actions">
              <label className="vlearn-btn vlearn-btn-primary">
                <Upload size={14} /> Upload Desktop Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, target)}
                />
              </label>
              <label className="vlearn-btn">
                <Upload size={14} /> Upload Mobile Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, mobileTarget)}
                />
              </label>
              <button
                type="button"
                className="vlearn-btn"
                data-testid={`chapter-open-library-${idx}`}
                onClick={() => onOpenMediaLibrary(target)}
              >
                <ImageIcon size={14} /> Choose from Media Library
              </button>
            </div>

            {urlError && (
              <div style={{ marginTop: 8, color: "#be123c", fontSize: 12, fontWeight: 600 }}>
                {urlError}
              </div>
            )}

            <div className="vlearn-grid-2" style={{ marginTop: 10 }}>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Desktop Image URL</label>
                <input
                  type="text"
                  className="vlearn-input"
                  data-testid={`chapter-url-input-${idx}`}
                  value={ch.image?.src || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    const check = validateLearnMoreMediaUrl(val);
                    setUrlError(check.valid ? "" : check.reason || "");
                    updateChapter((item) => {
                      item.image = {
                        ...(item.image || { alt: item.title }),
                        src: val,
                        cmsAssetOverride: true,
                      };
                    });
                  }}
                />
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Mobile Image URL (Optional)</label>
                <input
                  type="text"
                  className="vlearn-input"
                  placeholder="Uses desktop image if empty"
                  value={ch.image?.mobileSrc || ""}
                  onChange={(e) =>
                    updateChapter((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        mobileSrc: e.target.value || undefined,
                        cmsAssetOverride: true,
                      };
                    })
                  }
                />
              </div>
            </div>

            <div className="vlearn-grid-3" style={{ marginTop: 10 }}>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Alt Text</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={ch.image?.alt || ""}
                  onChange={(e) =>
                    updateChapter((item) => {
                      item.image = { ...(item.image || { src: "" }), alt: e.target.value };
                    })
                  }
                />
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Image Fit</label>
                <select
                  className="vlearn-select"
                  value={ch.image?.fit || "contain"}
                  onChange={(e) =>
                    updateChapter((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        fit: e.target.value as "contain" | "cover",
                      };
                    })
                  }
                >
                  <option value="contain">Contain (Full artwork visible)</option>
                  <option value="cover">Cover (Fill frame)</option>
                </select>
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Focal Position</label>
                <select
                  className="vlearn-select"
                  value={ch.image?.position || "center"}
                  onChange={(e) =>
                    updateChapter((item) => {
                      item.image = {
                        ...(item.image || { src: "", alt: item.title }),
                        position: e.target.value,
                      };
                    })
                  }
                >
                  {FOCAL_POSITIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <AdminImagePresentationControls
                slotId={`lm-chapter-${idx}`}
                imageUrl={ch.image?.src}
                value={ch.image?.imagePresentation}
                preset="editorial"
                label={`Chapter #${idx + 1} Background Matching, Scale & Framing`}
                sectionBackground={getLearnMoreTargetSectionBackground(content, target)}
                onUploadProcessedImage={onUploadProcessedImage}
                uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(target)] || null}
                onChange={(nextPres) =>
                  updateChapter((item) => {
                    item.image = {
                      ...(item.image || { src: "", alt: item.title }),
                      imagePresentation: nextPres,
                    };
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Editorial Final CTA Image & Banner Inspector ("final-image")
  if (content.kind === "editorial" && activeItemKey === "final-image") {
    const img = content.story.finalImage;
    const banner = content.story.finalBanner || { enabled: true };
    const target: LearnMoreMediaTarget = { field: "finalImage" };
    const mobileTarget: LearnMoreMediaTarget = { field: "finalMobileImage" };

    return (
      <div className="vlearn-inspector-cards" data-testid="final-image-inspector">
        <div className="vlearn-editor-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 className="vlearn-card-section-heading" style={{ margin: 0 }}>
              Final Conversion Banner Copy &amp; Visibility
            </h3>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={banner.enabled !== false}
                onChange={(e) => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.finalBanner = { ...(next.story.finalBanner || {}), enabled: e.target.checked };
                    onChangeContent(next);
                  }
                }}
              />
              Visible
            </label>
          </div>
          <div className="vlearn-grid-2">
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Banner Eyebrow Override</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder={content.story.eyebrow || "BUY & SELL GH"}
                value={banner.eyebrow || ""}
                onChange={(e) => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.finalBanner = { ...(next.story.finalBanner || {}), eyebrow: e.target.value || undefined };
                    onChangeContent(next);
                  }
                }}
              />
            </div>
            <div className="vlearn-form-group">
              <label className="vlearn-form-label">Banner Headline Override</label>
              <input
                type="text"
                className="vlearn-input"
                placeholder={content.story.name}
                value={banner.title || ""}
                onChange={(e) => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.finalBanner = { ...(next.story.finalBanner || {}), title: e.target.value || undefined };
                    onChangeContent(next);
                  }
                }}
              />
            </div>
          </div>
          <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
            <label className="vlearn-form-label">Banner Subtitle Override</label>
            <input
              type="text"
              className="vlearn-input"
              placeholder={content.story.tagline}
              value={banner.subtitle || ""}
              onChange={(e) => {
                const next = clone(content);
                if (next.kind === "editorial") {
                  next.story.finalBanner = { ...(next.story.finalBanner || {}), subtitle: e.target.value || undefined };
                  onChangeContent(next);
                }
              }}
            />
          </div>
        </div>

        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">Final Conversion Banner Image</h3>
          <div className="vlearn-media-picker-card">
            <div className="vlearn-media-preview-box">
              <PreviewImg
                src={img?.src}
                alt={img?.alt || content.story.name}
                fit={img?.fit || "contain"}
                position={img?.position || "center"}
                presentation={img?.imagePresentation}
              />
            </div>
            <div className="vlearn-media-actions">
              <label className="vlearn-btn vlearn-btn-primary">
                <Upload size={14} /> Upload Desktop Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, target)}
                />
              </label>
              <label className="vlearn-btn">
                <Upload size={14} /> Upload Mobile Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, mobileTarget)}
                />
              </label>
              <button
                type="button"
                className="vlearn-btn"
                onClick={() => onOpenMediaLibrary(target)}
              >
                <ImageIcon size={14} /> Choose from Media Library
              </button>
            </div>
            <div className="vlearn-grid-2" style={{ marginTop: 10 }}>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Desktop Image URL</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={img?.src || ""}
                  onChange={(e) => {
                    const next = clone(content);
                    if (next.kind === "editorial") {
                      next.story.finalImage = {
                        ...(next.story.finalImage || { alt: next.story.name }),
                        src: e.target.value,
                        cmsAssetOverride: true,
                      };
                      onChangeContent(next);
                    }
                  }}
                />
              </div>
              <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                <label className="vlearn-form-label">Alt Text</label>
                <input
                  type="text"
                  className="vlearn-input"
                  value={img?.alt || ""}
                  onChange={(e) => {
                    const next = clone(content);
                    if (next.kind === "editorial") {
                      next.story.finalImage = {
                        ...(next.story.finalImage || { src: "" }),
                        alt: e.target.value,
                      };
                      onChangeContent(next);
                    }
                  }}
                />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <AdminImagePresentationControls
                slotId="lm-final-banner"
                imageUrl={img?.src}
                value={img?.imagePresentation}
                preset="editorial"
                label="Final Banner Background Matching, Scale & Framing"
                sectionBackground="#f5f5f7"
                onUploadProcessedImage={onUploadProcessedImage}
                uploadedFileAnalysis={uploadedAnalysisBySlot[learnMoreMediaSlotKey(target)] || null}
                onChange={(nextPres) => {
                  const next = clone(content);
                  if (next.kind === "editorial") {
                    next.story.finalImage = {
                      ...(next.story.finalImage || { src: "", alt: next.story.name }),
                      imagePresentation: nextPres,
                    };
                    onChangeContent(next);
                  }
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. Catalog Story Visual Slots ("catalog-highlight:<idx>", "catalog-design", "catalog-color", "catalog-gallery:<idx>")
  if (content.kind === "catalog" && activeItemKey.startsWith("catalog-")) {
    const slots = extractAllLearnMoreImages(content);
    const slot = slots.find((s) => s.outlineKey === activeItemKey);
    if (!slot) return null;

    return (
      <div className="vlearn-inspector-cards" data-testid={`catalog-slot-inspector-${slot.id}`}>
        <div className="vlearn-editor-card">
          <h3 className="vlearn-card-section-heading">
            {slot.roleLabel} — {slot.sectionTitle}
          </h3>
          <div className="vlearn-media-picker-card">
            <div className="vlearn-media-preview-box">
              <PreviewImg src={slot.url} alt={slot.alt} fit="contain" />
            </div>
            <div className="vlearn-media-actions">
              <label className="vlearn-btn vlearn-btn-primary">
                <Upload size={14} /> Upload Replacement Image
                <input
                  type="file"
                  accept={SUPPORTED_IMAGE_ACCEPT}
                  style={{ display: "none" }}
                  onChange={(e) => void onUploadFile(e, slot.target)}
                />
              </label>
              <button
                type="button"
                className="vlearn-btn"
                onClick={() => onOpenMediaLibrary(slot.target)}
              >
                <ImageIcon size={14} /> Choose from Media Library
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vlearn-inspector-empty">
      <Layers size={36} style={{ opacity: 0.4, marginBottom: 10 }} />
      <h3>Select a Section to Edit</h3>
      <p>Pick any Hero, Highlight, Chapter, or Custom Section card from the outline.</p>
    </div>
  );
}
