import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Image as ImageIcon,
  Images,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Upload,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { SUPPORTED_IMAGE_ACCEPT } from "../../cms/homepageBuilderUtils";
import type { BackdropAnalysis } from "../../cms/imageBackgroundProcessor";
import {
  resolveEffectiveImageUrl,
  resolveEffectiveSurfaceBehindImage,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  sectionSurfaceToCssStyle,
} from "../../cms/imagePresentation";
import { useResolvedMediaUrl } from "../../cms/localMediaStore";
import {
  getLearnMoreTargetPresentation,
  restoreLearnMoreTargetOriginalImage,
  setLearnMoreTargetAlt,
  setLearnMoreTargetFitAndPosition,
  setLearnMoreTargetPresentation,
  validateLearnMoreMediaUrl,
  type LearnMoreImageSlot,
  type LearnMoreMediaTarget,
  type LearnMoreSectionNavItem,
} from "../../cms/learnMoreMedia";
import type { LearnMoreContent } from "../../cms/learnMoreRepository";
import { useUnifiedStudioImageUrl } from "../../cms/unifiedProductCutout";
import type { ImagePresentationConfig } from "../../cms/types";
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

export function getLearnMoreAssetSourceMeta(slot: LearnMoreImageSlot): {
  label: string;
  tone: "builtin" | "upload" | "staged" | "override";
} {
  if (slot.url.startsWith("local-media://")) {
    return { label: "Staged Upload", tone: "staged" };
  }
  if (slot.assetSource === "custom-upload") {
    return { label: "Custom Upload", tone: "upload" };
  }
  if (slot.assetSource === "override") {
    return { label: "Media Override", tone: "override" };
  }
  return { label: "Built-in Asset", tone: "builtin" };
}

export function LearnMoreSurfaceThumb({
  src,
  alt = "",
  fit = "contain",
  position = "center",
  sectionBackground = "#f5f5f7",
  presentation,
  isMobile = false,
  className,
}: {
  src?: string | null;
  alt?: string;
  fit?: "contain" | "cover";
  position?: string;
  sectionBackground?: string;
  presentation?: ImagePresentationConfig;
  isMobile?: boolean;
  className?: string;
}) {
  const effectiveRaw = resolveEffectiveImageUrl(src || "", presentation);
  const { resolvedUrl } = useResolvedMediaUrl(effectiveRaw);
  const preUnified = resolvedUrl || effectiveRaw;
  const surface = resolveEffectiveSurfaceBehindImage(presentation, {
    isMobile,
    sectionBackground,
  });
  const { src: unifiedSrc } = useUnifiedStudioImageUrl(preUnified, presentation, {
    sectionBackground,
    fit,
    isMobile,
    enabled: true,
  });
  const finalSrc = unifiedSrc || preUnified;
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [finalSrc]);

  const outerBgStyle = sectionSurfaceToCssStyle(sectionBackground || "#f5f5f7");
  const frameStyle = resolveImageFrameStyle(presentation, {
    isMobile,
    clearContainerTintOnInherit: true,
  });
  const imgStyle = resolveImagePresentationStyle(presentation, {
    isMobile,
    defaultFit: fit,
    defaultPosition: position,
    sectionBackground,
    baseStyle: {
      width: "100%",
      height: "100%",
      objectFit: fit,
      objectPosition: position,
      display: "block",
    },
  });

  return (
    <div
      className={`vlearn-surface-thumb ${surface.isDark ? "is-dark-surface" : "is-light-surface"} ${className || ""}`}
      style={outerBgStyle}
    >
      <div className="vlearn-surface-thumb-frame" style={frameStyle}>
        {!finalSrc || errored ? (
          <div className="vlearn-surface-thumb-empty">
            <ImageIcon size={22} style={{ opacity: 0.55 }} />
            <span>{errored ? "Preview unavailable" : "No image assigned"}</span>
          </div>
        ) : (
          <img
            src={finalSrc}
            alt={alt}
            loading="lazy"
            onError={() => setErrored(true)}
            style={imgStyle}
          />
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   Compact Sticky Section Navigator
   ============================================================================ */

export interface LearnMoreSectionNavigatorProps {
  pageName: string;
  items: LearnMoreSectionNavItem[];
  totalImages: number;
  activeItemKey: string;
  activeSectionFilter: string | null;
  onSelectOverview: () => void;
  onSelectSection: (outlineKey: string) => void;
  onFilterBySection: (navKey: string | null) => void;
  onAddSection?: () => void;
}

export function LearnMoreSectionNavigator({
  pageName,
  items,
  totalImages,
  activeItemKey,
  activeSectionFilter,
  onSelectOverview,
  onSelectSection,
  onFilterBySection,
  onAddSection,
}: LearnMoreSectionNavigatorProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [mobileOpen, setMobileOpen] = useState(false);

  // Auto-expand a parent group whenever one of its children is actively selected
  useEffect(() => {
    for (const item of items) {
      if (item.children?.some((c) => c.outlineKey === activeItemKey)) {
        setExpandedGroups((prev) =>
          prev[item.navKey] ? prev : { ...prev, [item.navKey]: true }
        );
      }
    }
  }, [activeItemKey, items]);

  const activeLabel = (() => {
    if (activeItemKey === "all-images") {
      if (activeSectionFilter) {
        const matched = items.find((i) => i.navKey === activeSectionFilter);
        return matched ? `Images: ${matched.label}` : `All Images (${totalImages})`;
      }
      return `All Images (${totalImages})`;
    }
    for (const item of items) {
      if (item.outlineKey === activeItemKey) return item.label;
      const child = item.children?.find((c) => c.outlineKey === activeItemKey);
      if (child) return child.label;
    }
    return "Sections";
  })();

  const toggleGroup = (navKey: string) => {
    setExpandedGroups((prev) => ({ ...prev, [navKey]: !prev[navKey] }));
  };

  return (
    <aside
      className={`vlearn-secnav ${mobileOpen ? "is-mobile-open" : ""}`}
      aria-label={`Section navigator for ${pageName}`}
      data-testid="learn-more-section-navigator"
    >
      {/* Mobile / Tablet compact toggle bar */}
      <button
        type="button"
        className="vlearn-secnav-mobile-toggle"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        data-testid="secnav-mobile-toggle"
      >
        <span className="vlearn-secnav-mobile-label">
          <Layers size={14} />
          <strong>Section Navigator:</strong> {activeLabel}
        </span>
        <span className="vlearn-secnav-mobile-caret">
          {items.length} sections {mobileOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>

      <div className="vlearn-secnav-inner">
        <div className="vlearn-secnav-head">
          <span className="vlearn-secnav-title">Sections</span>
          <span className="vlearn-secnav-meta">{items.length} blocks</span>
        </div>

        {/* Pinned Visual Image Overview Entry */}
        <button
          type="button"
          data-testid="sec-nav-all-images"
          className={`vlearn-secnav-overview-btn ${
            activeItemKey === "all-images" && !activeSectionFilter ? "is-active" : ""
          }`}
          onClick={() => {
            onFilterBySection(null);
            onSelectOverview();
            setMobileOpen(false);
          }}
        >
          <span className="vlearn-secnav-row-label">
            <Images size={14} />
            <span>Image Overview</span>
          </span>
          <span className="vlearn-secnav-count is-gold">{totalImages}</span>
        </button>

        <nav className="vlearn-secnav-list" aria-label="Page sections">
          {items.map((item) => {
            const hasChildren = Boolean(item.children && item.children.length > 0);
            const isExpanded = Boolean(expandedGroups[item.navKey]);
            const isDirectActive = activeItemKey === item.outlineKey;
            const hasActiveChild = Boolean(
              item.children?.some((child) => child.outlineKey === activeItemKey)
            );
            const isFilteredHere =
              activeItemKey === "all-images" && activeSectionFilter === item.navKey;

            return (
              <div
                key={item.navKey}
                className={`vlearn-secnav-group ${!item.enabled ? "is-hidden-sec" : ""}`}
              >
                <div
                  className={`vlearn-secnav-item-row ${
                    isDirectActive || hasActiveChild || isFilteredHere ? "is-active" : ""
                  }`}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      className="vlearn-secnav-chevron"
                      onClick={() => toggleGroup(item.navKey)}
                      aria-label={
                        isExpanded
                          ? `Collapse ${item.label}`
                          : `Expand ${item.label} (${item.children?.length})`
                      }
                      aria-expanded={isExpanded}
                      data-testid={`sec-nav-expand-${item.navKey}`}
                    >
                      {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </button>
                  ) : (
                    <span className="vlearn-secnav-spacer" aria-hidden="true" />
                  )}

                  <button
                    type="button"
                    className="vlearn-secnav-item-btn"
                    data-testid={`sec-nav-item-${item.navKey}`}
                    onClick={() => {
                      onSelectSection(item.outlineKey);
                      setMobileOpen(false);
                    }}
                    title={`Open ${item.label} editor`}
                  >
                    <span className="vlearn-secnav-item-text">{item.label}</span>
                    {!item.enabled && (
                      <EyeOff
                        size={11}
                        className="vlearn-secnav-hidden-icon"
                        aria-label="Hidden section"
                      />
                    )}
                  </button>

                  {item.imageCount > 0 ? (
                    <button
                      type="button"
                      className={`vlearn-secnav-count ${isFilteredHere ? "is-filtered" : ""}`}
                      data-testid={`sec-nav-filter-${item.navKey}`}
                      title={`Filter Visual Image Overview to ${item.label} (${item.imageCount} image${
                        item.imageCount === 1 ? "" : "s"
                      })`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onFilterBySection(isFilteredHere ? null : item.navKey);
                        onSelectOverview();
                        setMobileOpen(false);
                      }}
                    >
                      {item.imageCount}
                    </button>
                  ) : (
                    <span className="vlearn-secnav-count is-zero" title="Text-only section">
                      0
                    </span>
                  )}
                </div>

                {hasChildren && isExpanded && (
                  <div className="vlearn-secnav-children">
                    {item.children!.map((child) => {
                      const isChildActive = activeItemKey === child.outlineKey;
                      return (
                        <button
                          key={child.outlineKey}
                          type="button"
                          data-testid={`sec-nav-child-${child.outlineKey}`}
                          className={`vlearn-secnav-child-btn ${isChildActive ? "is-active" : ""} ${
                            !child.enabled ? "is-hidden-sec" : ""
                          }`}
                          onClick={() => {
                            onSelectSection(child.outlineKey);
                            setMobileOpen(false);
                          }}
                          title={`Jump to ${child.label}`}
                        >
                          <span className="vlearn-secnav-child-label">{child.label}</span>
                          {child.imageCount > 0 && (
                            <span className="vlearn-secnav-child-img-count">
                              {child.imageCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {onAddSection && (
          <div className="vlearn-secnav-foot">
            <button
              type="button"
              className="vlearn-secnav-add-btn"
              onClick={() => {
                onAddSection();
                setMobileOpen(false);
              }}
              data-testid="secnav-add-section-btn"
            >
              <Plus size={13} /> Add Section
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

/* ============================================================================
   Click-to-Edit Image Slot Side Panel / Drawer
   ============================================================================ */

export interface LearnMoreImageEditorDrawerProps {
  slot: LearnMoreImageSlot;
  slotPosition: { index: number; total: number };
  content: LearnMoreContent;
  bundledContent?: LearnMoreContent | null;
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  onClose: () => void;
  onNavigateSlot: (direction: "prev" | "next") => void;
  onSaveDraft: () => void;
  onChangeContent: (next: LearnMoreContent) => void;
  onUploadFile: (
    e: React.ChangeEvent<HTMLInputElement>,
    target: LearnMoreMediaTarget
  ) => Promise<boolean>;
  onOpenMediaLibrary: (target: LearnMoreMediaTarget) => void;
  onApplyUrl: (url: string, target: LearnMoreMediaTarget) => void;
  onJumpToSection: (outlineKey: string) => void;
  onUploadProcessedImage?: (file: File, label: string) => Promise<string>;
  uploadedAnalysisBySlot?: Record<string, { url?: string; analysis: BackdropAnalysis }>;
}

export function LearnMoreImageEditorDrawer({
  slot,
  slotPosition,
  content,
  bundledContent,
  hasUnsavedChanges,
  isSaving,
  onClose,
  onNavigateSlot,
  onSaveDraft,
  onChangeContent,
  onUploadFile,
  onOpenMediaLibrary,
  onApplyUrl,
  onJumpToSection,
  onUploadProcessedImage,
  uploadedAnalysisBySlot = {},
}: LearnMoreImageEditorDrawerProps) {
  const [urlDraft, setUrlDraft] = useState(slot.url || "");
  const [urlError, setUrlError] = useState("");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [restoreNotice, setRestoreNotice] = useState<string>("");

  useEffect(() => {
    setUrlDraft(slot.url || "");
    setUrlError("");
    setRestoreNotice("");
    setPreviewViewport("desktop");
  }, [slot.id, slot.url]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const sourceMeta = getLearnMoreAssetSourceMeta(slot);
  const currentPres = getLearnMoreTargetPresentation(content, slot.target);
  const slotKey = learnMoreMediaSlotKey(slot.target);
  const hasCutoutOriginal = Boolean(
    currentPres?.originalImageUrl && currentPres?.processedImageUrl
  );
  const hasBundledOriginal = Boolean(
    slot.bundledDefaultUrl &&
      slot.bundledDefaultUrl.trim() !== (slot.url || "").trim()
  );
  const canRestoreOriginal = hasCutoutOriginal || hasBundledOriginal;

  const commitDirectUrl = () => {
    const check = validateLearnMoreMediaUrl(urlDraft);
    if (!check.valid) {
      setUrlError(check.reason || "Invalid image URL.");
      return;
    }
    setUrlError("");
    onApplyUrl(urlDraft.trim(), slot.target);
  };

  const handleRestoreOriginal = () => {
    const res = restoreLearnMoreTargetOriginalImage(content, slot.target, bundledContent);
    if (res.restoredUrl) {
      onChangeContent(res.next);
      setRestoreNotice(
        res.source === "cutout-original"
          ? "Restored original uploaded image before background cutout."
          : "Restored built-in studio image for this slot (uploaded assets preserved)."
      );
    }
  };

  const activePreviewUrl =
    previewViewport === "mobile" && slot.mobileUrl ? slot.mobileUrl : slot.url;

  return (
    <div
      className="vlearn-imgdrawer-shell"
      role="region"
      aria-label={`Editing image ${slot.sectionTitle}`}
      data-testid="image-slot-editor-drawer"
      data-slot-id={slot.id}
    >
      {/* Mobile / Medium Drawer Backdrop */}
      <div
        className="vlearn-imgdrawer-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="vlearn-imgdrawer-panel">
        {/* Sticky Drawer Header */}
        <div className="vlearn-imgdrawer-header">
          <div className="vlearn-imgdrawer-header-top">
            <div className="vlearn-imgdrawer-meta-pills">
              <span className="vlearn-img-pill is-type">{slot.imageTypeLabel}</span>
              <span className={`vlearn-img-pill is-source-${sourceMeta.tone}`}>
                {sourceMeta.label}
              </span>
              {hasUnsavedChanges ? (
                <span
                  className="vlearn-img-pill is-unsaved"
                  data-testid="drawer-unsaved-badge"
                >
                  ● Unsaved
                </span>
              ) : (
                <span
                  className="vlearn-img-pill is-saved"
                  data-testid="drawer-saved-badge"
                >
                  <Check size={10} /> Saved
                </span>
              )}
            </div>

            <div className="vlearn-imgdrawer-header-controls">
              <button
                type="button"
                className="vlearn-icon-btn"
                disabled={slotPosition.index <= 0}
                onClick={() => onNavigateSlot("prev")}
                title="Previous image"
                aria-label="Previous image"
                data-testid="drawer-prev-slot-btn"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="vlearn-imgdrawer-counter">
                {slotPosition.index + 1} / {slotPosition.total}
              </span>
              <button
                type="button"
                className="vlearn-icon-btn"
                disabled={slotPosition.index >= slotPosition.total - 1}
                onClick={() => onNavigateSlot("next")}
                title="Next image"
                aria-label="Next image"
                data-testid="drawer-next-slot-btn"
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="vlearn-icon-btn"
                onClick={onClose}
                title="Close image editor (Esc)"
                aria-label="Close image editor"
                data-testid="drawer-close-btn"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <h3 className="vlearn-imgdrawer-title">{slot.sectionTitle}</h3>
          <div className="vlearn-imgdrawer-subtitle">
            <span>{slot.sectionGroup}</span>
            <span>·</span>
            <span>{slot.roleLabel}</span>
            {!slot.enabled && <span className="vlearn-imgdrawer-hidden-tag">Hidden Section</span>}
          </div>

          <div className="vlearn-imgdrawer-quickbar">
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm vlearn-btn-gold"
              disabled={isSaving || !hasUnsavedChanges}
              onClick={onSaveDraft}
              data-testid="drawer-save-draft-btn"
            >
              <Save size={12} /> {isSaving ? "Saving..." : "Save Draft"}
            </button>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm"
              onClick={() => onJumpToSection(slot.outlineKey)}
              data-testid="drawer-jump-section-btn"
              title="Open full section copy & settings editor"
            >
              <ExternalLink size={12} /> Open Section Form
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="vlearn-imgdrawer-body">
          {/* 1. Live Surface-Matched Preview */}
          <div className="vlearn-imgdrawer-section">
            <div className="vlearn-imgdrawer-section-head">
              <span className="vlearn-imgdrawer-label">Live Section Preview</span>
              {slot.mobileTarget && (
                <div className="vlearn-imgdrawer-vp-toggle">
                  <button
                    type="button"
                    className={`vlearn-mini-toggle ${previewViewport === "desktop" ? "is-active" : ""}`}
                    onClick={() => setPreviewViewport("desktop")}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    className={`vlearn-mini-toggle ${previewViewport === "mobile" ? "is-active" : ""}`}
                    onClick={() => setPreviewViewport("mobile")}
                  >
                    Mobile
                  </button>
                </div>
              )}
            </div>
            <div className="vlearn-imgdrawer-preview-wrap">
              <LearnMoreSurfaceThumb
                src={activePreviewUrl}
                alt={slot.alt}
                fit={slot.fit || "contain"}
                position={slot.position || "center"}
                sectionBackground={slot.sectionBackground || "#f5f5f7"}
                presentation={currentPres}
                isMobile={previewViewport === "mobile"}
              />
            </div>
            <div className="vlearn-imgdrawer-file-caption" title={activePreviewUrl}>
              {activePreviewUrl
                ? activePreviewUrl.startsWith("local-media://")
                  ? "Staged locally (uploads permanently on Publish Live)"
                  : activePreviewUrl
                : "No image URL assigned"}
            </div>
          </div>

          {/* 2. Replace Image & Restore Original */}
          <div className="vlearn-imgdrawer-section">
            <div className="vlearn-imgdrawer-section-head">
              <span className="vlearn-imgdrawer-label">Replace Image</span>
            </div>

            <div className="vlearn-imgdrawer-action-row">
              <label
                className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
                style={{ cursor: "pointer" }}
                data-testid="drawer-upload-btn"
              >
                <Upload size={13} /> Upload New Image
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
                onClick={() => onOpenMediaLibrary(slot.target)}
                data-testid="drawer-library-btn"
              >
                <ImageIcon size={13} /> Built-In Media Library
              </button>

              {canRestoreOriginal && (
                <button
                  type="button"
                  className="vlearn-btn vlearn-btn-sm"
                  onClick={handleRestoreOriginal}
                  data-testid="drawer-restore-original-btn"
                  title={
                    hasCutoutOriginal
                      ? "Restore the original un-cutout image"
                      : "Restore this slot's original built-in asset"
                  }
                >
                  <RotateCcw size={13} />{" "}
                  {hasCutoutOriginal ? "Restore Original Upload" : "Restore Built-In Image"}
                </button>
              )}
            </div>

            {restoreNotice && (
              <div className="vlearn-imgdrawer-notice is-success">
                <CheckCircle2 size={13} />
                <span>{restoreNotice}</span>
              </div>
            )}

            <div className="vlearn-imgdrawer-url-row">
              <input
                type="text"
                className="vlearn-input"
                value={urlDraft}
                data-testid="drawer-url-input"
                placeholder="/products/... or https://..."
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  setUrlError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitDirectUrl();
                  }
                }}
              />
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm"
                disabled={urlDraft.trim() === (slot.url || "").trim()}
                onClick={commitDirectUrl}
                data-testid="drawer-apply-url-btn"
              >
                Apply URL
              </button>
            </div>
            {urlError && (
              <div className="vlearn-imgdrawer-notice is-error">
                <AlertCircle size={13} />
                <span>{urlError}</span>
              </div>
            )}
          </div>

          {/* 3. Optional Mobile Override */}
          {slot.mobileTarget && (
            <div className="vlearn-imgdrawer-section">
              <div className="vlearn-imgdrawer-section-head">
                <span className="vlearn-imgdrawer-label">
                  <Smartphone size={12} /> Mobile Image Override (Optional)
                </span>
                {slot.mobileUrl && (
                  <button
                    type="button"
                    className="vlearn-link-btn"
                    style={{ fontSize: 11 }}
                    onClick={() => onApplyUrl("", slot.mobileTarget!)}
                  >
                    Use desktop image
                  </button>
                )}
              </div>
              <div className="vlearn-imgdrawer-action-row">
                <label className="vlearn-btn vlearn-btn-sm" style={{ cursor: "pointer" }}>
                  <Upload size={12} />{" "}
                  {slot.mobileUrl ? "Replace Mobile Image" : "Upload Mobile Image"}
                  <input
                    type="file"
                    accept={SUPPORTED_IMAGE_ACCEPT}
                    style={{ display: "none" }}
                    onChange={(e) => void onUploadFile(e, slot.mobileTarget!)}
                  />
                </label>
                <button
                  type="button"
                  className="vlearn-btn vlearn-btn-sm"
                  onClick={() => onOpenMediaLibrary(slot.mobileTarget!)}
                >
                  <ImageIcon size={12} /> Library (Mobile)
                </button>
              </div>
              {slot.mobileUrl && (
                <div className="vlearn-imgdrawer-mobile-note">
                  ✓ Custom mobile asset active
                </div>
              )}
            </div>
          )}

          {/* 4. Alternative Text */}
          {slot.supportsAlt && (
            <div className="vlearn-imgdrawer-section">
              <label className="vlearn-form-label" htmlFor={`drawer-alt-${slot.id}`}>
                Alternative Text (SEO &amp; Accessibility)
              </label>
              <input
                id={`drawer-alt-${slot.id}`}
                type="text"
                className="vlearn-input"
                data-testid="drawer-alt-input"
                value={slot.alt}
                placeholder="Describe this product photograph..."
                onChange={(e) =>
                  onChangeContent(setLearnMoreTargetAlt(content, slot.target, e.target.value))
                }
              />
            </div>
          )}

          {/* 5. Native Fit & Focal Point (when slot stores native fit/position) */}
          {slot.supportsFitAndPosition && (
            <div className="vlearn-imgdrawer-section">
              <div className="vlearn-grid-2">
                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label" htmlFor={`drawer-fit-${slot.id}`}>
                    Image Fit
                  </label>
                  <select
                    id={`drawer-fit-${slot.id}`}
                    className="vlearn-select"
                    data-testid="drawer-fit-select"
                    value={slot.fit || "contain"}
                    onChange={(e) =>
                      onChangeContent(
                        setLearnMoreTargetFitAndPosition(content, slot.target, {
                          fit: e.target.value as "contain" | "cover",
                        })
                      )
                    }
                  >
                    <option value="contain">Contain (Full device visible)</option>
                    <option value="cover">Cover (Fill editorial frame)</option>
                  </select>
                </div>

                <div className="vlearn-form-group" style={{ marginBottom: 0 }}>
                  <label className="vlearn-form-label" htmlFor={`drawer-pos-${slot.id}`}>
                    Focal Point
                  </label>
                  <select
                    id={`drawer-pos-${slot.id}`}
                    className="vlearn-select"
                    data-testid="drawer-position-select"
                    value={slot.position || "center"}
                    onChange={(e) =>
                      onChangeContent(
                        setLearnMoreTargetFitAndPosition(content, slot.target, {
                          position: e.target.value,
                        })
                      )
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
            </div>
          )}

          {/* 6. Full Background Matching, Scale, Position & Presentation Controls */}
          <div className="vlearn-imgdrawer-section vlearn-imgdrawer-presentation">
            <AdminImagePresentationControls
              slotId={`lm-overview-${slot.id}`}
              imageUrl={slot.url}
              value={currentPres}
              preset={
                slot.imageType === "hero"
                  ? "hero"
                  : slot.imageType === "finish" || slot.imageType === "gallery"
                  ? "product"
                  : "editorial"
              }
              defaultFit={slot.fit || "contain"}
              label="Scale, Positioning & Background Matching"
              sectionBackground={slot.sectionBackground || "#f5f5f7"}
              onUploadProcessedImage={onUploadProcessedImage}
              uploadedFileAnalysis={uploadedAnalysisBySlot[slotKey] || null}
              onChange={(nextPres) =>
                onChangeContent(setLearnMoreTargetPresentation(content, slot.target, nextPres))
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
