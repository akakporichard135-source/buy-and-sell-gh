import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Grid,
  Image as ImageIcon,
  Layers,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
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
  type LearnMoreImageType,
  type LearnMoreMediaTarget,
} from "../../cms/learnMoreMedia";
import type { LearnMoreContent } from "../../cms/learnMoreRepository";
import type { ImagePresentationConfig } from "../../cms/types";
import type { EditorialTone } from "../../catalog/editorialStories";
import { AdminImagePresentationControls } from "./AdminImagePresentationControls";
import { learnMoreMediaSlotKey } from "./AdminLearnMoreInteractiveInspectors";
import {
  getLearnMoreAssetSourceMeta,
  LearnMoreImageEditorDrawer,
  LearnMoreSectionNavigator,
  LearnMoreSurfaceThumb,
} from "./LearnMoreImageWorkspaceParts";

export { LearnMoreImageEditorDrawer, LearnMoreSectionNavigator };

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

type ImageSourceFilter = "all" | "overrides" | "builtin";

interface AllImagesPanelProps {
  content: LearnMoreContent;
  bundledContent?: LearnMoreContent | null;
  slots?: LearnMoreImageSlot[];
  hasUnsavedChanges?: boolean;
  isSaving?: boolean;
  onSaveDraft?: () => void;
  onChangeContent?: (next: LearnMoreContent) => void;
  onUploadFile: (
    e: React.ChangeEvent<HTMLInputElement>,
    target: LearnMoreMediaTarget
  ) => Promise<boolean>;
  onOpenMediaLibrary: (target: LearnMoreMediaTarget) => void;
  onApplyUrl: (url: string, target: LearnMoreMediaTarget) => void;
  onJumpToSection: (outlineKey: string) => void;
  onUploadProcessedImage?: (file: File, label: string) => Promise<string>;
  uploadedAnalysisBySlot?: Record<string, { url?: string; analysis: BackdropAnalysis }>;
  activeSectionFilter?: string | null;
  sectionFilterLabel?: string | null;
  onClearSectionFilter?: () => void;
  selectedSlotId?: string | null;
  onSelectSlotId?: (slotId: string | null) => void;
}

export function LearnMoreAllImagesPanel({
  content,
  bundledContent,
  slots: passedSlots,
  hasUnsavedChanges = false,
  isSaving = false,
  onSaveDraft,
  onChangeContent,
  onUploadFile,
  onOpenMediaLibrary,
  onApplyUrl,
  onJumpToSection,
  onUploadProcessedImage,
  uploadedAnalysisBySlot = {},
  activeSectionFilter = null,
  sectionFilterLabel = null,
  onClearSectionFilter,
  selectedSlotId: controlledSlotId,
  onSelectSlotId,
}: AllImagesPanelProps) {
  const slots = useMemo(
    () => passedSlots ?? extractAllLearnMoreImages(content, bundledContent),
    [passedSlots, content, bundledContent]
  );

  const [internalSlotId, setInternalSlotId] = useState<string | null>(null);
  const activeSlotId = controlledSlotId !== undefined ? controlledSlotId : internalSlotId;
  const setActiveSlotId = (id: string | null) => {
    if (onSelectSlotId) onSelectSlotId(id);
    else setInternalSlotId(id);
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<ImageSourceFilter>("all");
  const [typeFilter, setTypeFilter] = useState<LearnMoreImageType | "all">("all");
  const [layoutMode, setLayoutMode] = useState<"grid" | "grouped">("grid");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Reset per-page filters when switching to a different Learn More page
  useEffect(() => {
    setSearchQuery("");
    setSourceFilter("all");
    setTypeFilter("all");
    setCollapsedGroups({});
  }, [content.story.slug]);

  // Dynamic image types strictly derived from actual media in the selected page
  const availableTypes = useMemo(() => {
    const map = new Map<LearnMoreImageType, { label: string; count: number }>();
    for (const s of slots) {
      if (activeSectionFilter && s.sectionNavKey !== activeSectionFilter) continue;
      const existing = map.get(s.imageType);
      if (existing) existing.count += 1;
      else map.set(s.imageType, { label: s.imageTypeLabel, count: 1 });
    }
    return Array.from(map.entries());
  }, [slots, activeSectionFilter]);

  // Reset type filter if it no longer exists under the active section filter
  useEffect(() => {
    if (typeFilter !== "all" && !availableTypes.some(([t]) => t === typeFilter)) {
      setTypeFilter("all");
    }
  }, [availableTypes, typeFilter]);

  const sourceCounts = useMemo(() => {
    let overrides = 0;
    let builtin = 0;
    for (const s of slots) {
      if (activeSectionFilter && s.sectionNavKey !== activeSectionFilter) continue;
      if (s.assetSource === "builtin") builtin += 1;
      else overrides += 1;
    }
    return { all: overrides + builtin, overrides, builtin };
  }, [slots, activeSectionFilter]);

  const filteredSlots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return slots.filter((s) => {
      if (activeSectionFilter && s.sectionNavKey !== activeSectionFilter) return false;
      if (sourceFilter === "overrides" && s.assetSource === "builtin") return false;
      if (sourceFilter === "builtin" && s.assetSource !== "builtin") return false;
      if (typeFilter !== "all" && s.imageType !== typeFilter) return false;
      if (!q) return true;
      const fileName = (s.url.split("/").pop()?.split("?")[0] || "").toLowerCase();
      return (
        s.sectionTitle.toLowerCase().includes(q) ||
        s.roleLabel.toLowerCase().includes(q) ||
        s.sectionGroup.toLowerCase().includes(q) ||
        s.imageTypeLabel.toLowerCase().includes(q) ||
        s.alt.toLowerCase().includes(q) ||
        fileName.includes(q)
      );
    });
  }, [slots, activeSectionFilter, sourceFilter, typeFilter, searchQuery]);

  const groupedSlots = useMemo(() => {
    const groups = new Map<string, LearnMoreImageSlot[]>();
    for (const slot of filteredSlots) {
      const list = groups.get(slot.sectionGroup);
      if (list) list.push(slot);
      else groups.set(slot.sectionGroup, [slot]);
    }
    return Array.from(groups.entries());
  }, [filteredSlots]);

  // Resolve currently open drawer slot (falls back cleanly if filtered out)
  const selectedSlot = useMemo(
    () => (activeSlotId ? slots.find((s) => s.id === activeSlotId) || null : null),
    [activeSlotId, slots]
  );

  const selectedSlotNavIndex = useMemo(() => {
    if (!selectedSlot) return -1;
    const inFiltered = filteredSlots.findIndex((s) => s.id === selectedSlot.id);
    if (inFiltered >= 0) return inFiltered;
    return slots.findIndex((s) => s.id === selectedSlot.id);
  }, [selectedSlot, filteredSlots, slots]);

  const navigationPool = useMemo(() => {
    if (!selectedSlot) return filteredSlots;
    return filteredSlots.some((s) => s.id === selectedSlot.id) ? filteredSlots : slots;
  }, [selectedSlot, filteredSlots, slots]);

  const handleNavigateDrawerSlot = (direction: "prev" | "next") => {
    if (selectedSlotNavIndex < 0) return;
    const nextIdx =
      direction === "prev" ? selectedSlotNavIndex - 1 : selectedSlotNavIndex + 1;
    const targetSlot = navigationPool[nextIdx];
    if (targetSlot) setActiveSlotId(targetSlot.id);
  };

  const hasAnyActiveFilter =
    Boolean(searchQuery.trim()) ||
    sourceFilter !== "all" ||
    typeFilter !== "all" ||
    Boolean(activeSectionFilter);

  const resetAllFilters = () => {
    setSearchQuery("");
    setSourceFilter("all");
    setTypeFilter("all");
    onClearSectionFilter?.();
  };

  const renderSlotCard = (slot: LearnMoreImageSlot) => {
    const sourceMeta = getLearnMoreAssetSourceMeta(slot);
    const isSelected = activeSlotId === slot.id;
    const shortFile = slot.url.startsWith("local-media://")
      ? "Staged locally (uploads on Publish)"
      : slot.url.split("/").pop()?.split("?")[0] || "No image assigned";

    return (
      <article
        key={slot.id}
        data-testid={`all-images-card-${slot.id}`}
        className={`vlearn-imgcard ${isSelected ? "is-selected" : ""} ${
          !slot.enabled ? "is-hidden-slot" : ""
        }`}
        onClick={() => setActiveSlotId(slot.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setActiveSlotId(slot.id);
          }
        }}
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        aria-label={`Edit image ${slot.sectionTitle} (${slot.roleLabel})`}
      >
        <div className="vlearn-imgcard-stage">
          <LearnMoreSurfaceThumb
            src={slot.url}
            alt={slot.alt}
            fit={slot.fit || "contain"}
            position={slot.position || "center"}
            sectionBackground={slot.sectionBackground || "#f5f5f7"}
            presentation={slot.presentation}
          />
          <div className="vlearn-imgcard-badges">
            <span className="vlearn-img-pill is-type-overlay">{slot.imageTypeLabel}</span>
            <span className={`vlearn-img-pill is-source-${sourceMeta.tone}`}>
              {sourceMeta.label}
            </span>
          </div>
          {isSelected && (
            <div className="vlearn-imgcard-editing-ribbon">
              <SlidersHorizontal size={11} /> Editing
            </div>
          )}
        </div>

        <div className="vlearn-imgcard-body">
          <div className="vlearn-imgcard-role">
            <span>{slot.roleLabel}</span>
            {!slot.enabled && <span className="vlearn-imgcard-hidden-badge">Hidden</span>}
          </div>
          <h4 className="vlearn-imgcard-title" title={slot.sectionTitle}>
            {slot.sectionTitle}
          </h4>
          <div className="vlearn-imgcard-section-row">
            <span className="vlearn-imgcard-section-pill">{slot.sectionGroup}</span>
            {slot.mobileUrl && (
              <span className="vlearn-imgcard-mobile-pill">✓ Mobile</span>
            )}
          </div>
          <div className="vlearn-imgcard-filename" title={slot.url || slot.alt}>
            {shortFile}
          </div>

          <div
            className="vlearn-imgcard-actions"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`vlearn-btn vlearn-btn-sm ${
                isSelected ? "vlearn-btn-gold" : "vlearn-btn-primary"
              }`}
              data-testid={`all-images-edit-${slot.id}`}
              onClick={() => setActiveSlotId(slot.id)}
            >
              <SlidersHorizontal size={12} /> {isSelected ? "Editing" : "Edit Image"}
            </button>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm"
              data-testid={`all-images-library-${slot.id}`}
              onClick={() => {
                setActiveSlotId(slot.id);
                onOpenMediaLibrary(slot.target);
              }}
              title="Choose replacement from Built-In Media Library"
            >
              <ImageIcon size={12} /> Library
            </button>
            <button
              type="button"
              className="vlearn-btn vlearn-btn-sm"
              data-testid={`all-images-section-${slot.id}`}
              onClick={() => onJumpToSection(slot.outlineKey)}
              title="Jump to full section form"
            >
              <Edit3 size={12} /> Section
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className={`vlearn-imgworkspace ${selectedSlot ? "has-drawer-open" : ""}`}
      data-testid="learn-more-all-images-panel"
    >
      <div className="vlearn-imgworkspace-main">
        {/* Top Overview Card Header & Search/Filter Toolbar */}
        <div className="vlearn-imgoverview-toolbar">
          <div className="vlearn-imgoverview-head">
            <div>
              <h3 className="vlearn-imgoverview-title">
                Visual Image Overview — {content.story.name}
              </h3>
              <p className="vlearn-imgoverview-sub">
                Showing <strong>{filteredSlots.length}</strong> of{" "}
                <strong>{slots.length}</strong> editable image
                {slots.length === 1 ? "" : "s"}. Click any thumbnail to open its live editor
                panel without losing your place.
              </p>
            </div>

            <div className="vlearn-imgoverview-head-right">
              {hasUnsavedChanges ? (
                <span className="vlearn-img-pill is-unsaved">● Unsaved Changes</span>
              ) : (
                <span className="vlearn-img-pill is-saved">
                  <Check size={10} /> All Saved
                </span>
              )}
              <div
                className="vlearn-mode-group"
                role="group"
                aria-label="Image overview layout"
              >
                <button
                  type="button"
                  className={`vlearn-device-btn ${layoutMode === "grid" ? "is-active" : ""}`}
                  onClick={() => setLayoutMode("grid")}
                  data-testid="overview-layout-grid"
                  title="Show all images in one flat grid"
                >
                  <Grid size={13} /> Grid
                </button>
                <button
                  type="button"
                  className={`vlearn-device-btn ${layoutMode === "grouped" ? "is-active" : ""}`}
                  onClick={() => setLayoutMode("grouped")}
                  data-testid="overview-layout-grouped"
                  title="Group images by collapsible page sections"
                >
                  <FolderTree size={13} /> By Section
                </button>
              </div>
            </div>
          </div>

          {/* Search & Source Filter Row */}
          <div className="vlearn-imgoverview-controls">
            <div className="vlearn-search-box vlearn-imgoverview-search">
              <Search size={14} className="vlearn-search-icon" />
              <input
                type="search"
                className="vlearn-search-input"
                data-testid="image-overview-search"
                placeholder="Search by image name, section, chapter, or alt text..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search images on this page"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="vlearn-imgoverview-search-clear"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div
              className="vlearn-imgoverview-source-pills"
              role="group"
              aria-label="Filter by media source"
            >
              <button
                type="button"
                data-testid="source-filter-all"
                className={`vlearn-cat-chip ${sourceFilter === "all" ? "is-active" : ""}`}
                onClick={() => setSourceFilter("all")}
              >
                <span>All Images</span>
                <span className="vlearn-cat-count">{sourceCounts.all}</span>
              </button>
              <button
                type="button"
                data-testid="source-filter-overrides"
                className={`vlearn-cat-chip ${sourceFilter === "overrides" ? "is-active" : ""}`}
                onClick={() => setSourceFilter("overrides")}
              >
                <span>Custom Overrides</span>
                <span className="vlearn-cat-count">{sourceCounts.overrides}</span>
              </button>
              <button
                type="button"
                data-testid="source-filter-builtin"
                className={`vlearn-cat-chip ${sourceFilter === "builtin" ? "is-active" : ""}`}
                onClick={() => setSourceFilter("builtin")}
              >
                <span>Built-In Media</span>
                <span className="vlearn-cat-count">{sourceCounts.builtin}</span>
              </button>
            </div>
          </div>

          {/* Dynamic Image Type Chips (ONLY categories present on the selected page) */}
          {(availableTypes.length > 1 || activeSectionFilter) && (
            <div className="vlearn-imgoverview-type-row">
              {activeSectionFilter && (
                <button
                  type="button"
                  className="vlearn-imgoverview-active-sec-pill"
                  data-testid="clear-section-filter-pill"
                  onClick={() => onClearSectionFilter?.()}
                >
                  <span>Section: {sectionFilterLabel || activeSectionFilter}</span>
                  <X size={12} />
                </button>
              )}

              {availableTypes.length > 1 && (
                <div
                  className="vlearn-imgoverview-type-chips"
                  role="group"
                  aria-label="Filter by image type"
                >
                  <button
                    type="button"
                    data-testid="type-filter-all"
                    className={`vlearn-cat-chip ${typeFilter === "all" ? "is-active" : ""}`}
                    onClick={() => setTypeFilter("all")}
                  >
                    <span>All Types</span>
                    <span className="vlearn-cat-count">{sourceCounts.all}</span>
                  </button>
                  {availableTypes.map(([typeKey, meta]) => (
                    <button
                      key={typeKey}
                      type="button"
                      data-testid={`type-filter-${typeKey}`}
                      className={`vlearn-cat-chip ${typeFilter === typeKey ? "is-active" : ""}`}
                      onClick={() => setTypeFilter(typeKey)}
                    >
                      <span>{meta.label}</span>
                      <span className="vlearn-cat-count">{meta.count}</span>
                    </button>
                  ))}
                </div>
              )}

              {hasAnyActiveFilter && (
                <button
                  type="button"
                  className="vlearn-link-btn"
                  style={{ fontSize: 11.5, marginLeft: "auto" }}
                  onClick={resetAllFilters}
                  data-testid="reset-image-filters-btn"
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Visual Grid OR Collapsible Section Groups */}
        {filteredSlots.length === 0 ? (
          <div className="vlearn-imgoverview-empty" data-testid="image-overview-empty">
            <ImageIcon size={30} style={{ opacity: 0.45 }} />
            <h4>No matching images found</h4>
            <p>
              {sourceFilter === "overrides"
                ? "This page currently uses built-in studio media across its sections. Click any image to upload a custom photo or choose an override."
                : "Try clearing your search term or switching filters to inspect all page images."}
            </p>
            {hasAnyActiveFilter && (
              <button
                type="button"
                className="vlearn-btn vlearn-btn-sm vlearn-btn-primary"
                onClick={resetAllFilters}
              >
                Show All {slots.length} Images
              </button>
            )}
          </div>
        ) : layoutMode === "grouped" ? (
          <div className="vlearn-imgoverview-groups">
            {groupedSlots.map(([groupName, groupSlots]) => {
              const isCollapsed = Boolean(collapsedGroups[groupName]);
              return (
                <section
                  key={groupName}
                  className="vlearn-imgoverview-group"
                  data-testid={`image-group-${groupName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                >
                  <button
                    type="button"
                    className="vlearn-imgoverview-group-head"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({
                        ...prev,
                        [groupName]: !prev[groupName],
                      }))
                    }
                    aria-expanded={!isCollapsed}
                  >
                    <span className="vlearn-imgoverview-group-title">
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                      <strong>{groupName}</strong>
                      <span className="vlearn-secnav-count">{groupSlots.length}</span>
                    </span>
                    <span className="vlearn-imgoverview-group-hint">
                      {isCollapsed ? "Expand" : "Collapse"}
                    </span>
                  </button>
                  {!isCollapsed && (
                    <div className="vlearn-imgoverview-grid">
                      {groupSlots.map(renderSlotCard)}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="vlearn-imgoverview-grid" data-testid="image-overview-grid">
            {filteredSlots.map(renderSlotCard)}
          </div>
        )}
      </div>

      {/* Click-to-Edit Side Panel / Drawer */}
      {selectedSlot && onChangeContent && (
        <LearnMoreImageEditorDrawer
          slot={selectedSlot}
          slotPosition={{
            index: Math.max(0, selectedSlotNavIndex),
            total: Math.max(1, navigationPool.length),
          }}
          content={content}
          bundledContent={bundledContent}
          hasUnsavedChanges={hasUnsavedChanges}
          isSaving={isSaving}
          onClose={() => setActiveSlotId(null)}
          onNavigateSlot={handleNavigateDrawerSlot}
          onSaveDraft={() => onSaveDraft?.()}
          onChangeContent={onChangeContent}
          onUploadFile={onUploadFile}
          onOpenMediaLibrary={onOpenMediaLibrary}
          onApplyUrl={onApplyUrl}
          onJumpToSection={onJumpToSection}
          onUploadProcessedImage={onUploadProcessedImage}
          uploadedAnalysisBySlot={uploadedAnalysisBySlot}
        />
      )}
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
