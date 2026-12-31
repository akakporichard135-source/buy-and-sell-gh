import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FolderMinus,
  Grid,
  Image as ImageIcon,
  LayoutGrid,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCms } from "../../cms/CmsContext";
import { useProductCatalog } from "../../catalog/ProductCatalogContext";
import { validateImageUploadFile } from "../../cms/imageUploadValidation";
import {
  filterMediaItemsByLane,
  getMediaItemConditionLane,
  type MediaLibraryLaneFilter,
} from "../../cms/mediaLane";
import {
  fetchLiveMediaAssetUsages,
  getMediaAssetUsages,
  type MediaAssetUsage,
} from "../../cms/supabaseCmsRepository";
import type { MediaItem } from "../../cms/types";

interface AdminMediaLibraryProps {
  onSelect?: (item: MediaItem) => void;
  isPicker?: boolean;
  /**
   * Strict inventory lane isolation:
   * - Picker mode defaults to "brand-new" so stale UK Used assets never appear in Brand New pickers.
   * - UK Used editors pass "uk-used" so only UK Used assets appear and new uploads go to uk-used/.
   * - Standalone Media Library defaults to "all" with an explicit lane switcher and per-asset badges.
   */
  conditionLane?: MediaLibraryLaneFilter;
}

type SortMode = "newest" | "name-asc" | "category" | "in-use";
type GridDensity = "comfortable" | "compact";

const CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Assets" },
  { id: "hero", label: "Hero Banners" },
  { id: "storefront", label: "Storefront & Tiles" },
  { id: "product", label: "Product Imagery" },
  { id: "flyer", label: "Service Flyers" },
  { id: "brand", label: "Brand & Logos" },
  { id: "other", label: "Other" },
];

export function AdminMediaLibrary({
  onSelect,
  isPicker = false,
  conditionLane,
}: AdminMediaLibraryProps) {
  const { products, refreshProducts } = useProductCatalog();
  const {
    media,
    homepage,
    homepageDraft,
    homepageLegacyDraft,
    pages,
    departments,
    mainStore,
    macPage,
    ipadPage,
    iphonePage,
    watchPage,
    airpodsPage,
    accessoriesPage,
    shopExperience,
    settings,
    uploadMedia,
    updateMedia,
    removeFromLibrary,
    deletePermanently,
  } = useCms();

  const lockedLane: MediaLibraryLaneFilter | null =
    conditionLane ?? (isPicker ? "brand-new" : null);
  const [selectedLaneTab, setSelectedLaneTab] = useState<MediaLibraryLaneFilter>(
    lockedLane ?? "brand-new"
  );
  const activeLaneFilter: MediaLibraryLaneFilter = lockedLane ?? selectedLaneTab;
  const effectiveUploadLane: "brand-new" | "uk-used" =
    activeLaneFilter === "uk-used" ? "uk-used" : "brand-new";

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [density, setDensity] = useState<GridDensity>(isPicker ? "compact" : "comfortable");
  const [visibleCount, setVisibleCount] = useState<number>(isPicker ? 48 : 60);

  // Upload & drag-drop queue state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    filename: string;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [selectedAsset, setSelectedAsset] = useState<MediaItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Upload options
  const [uploadCategory, setUploadCategory] = useState<MediaItem["category"]>(
    isPicker ? (effectiveUploadLane === "uk-used" ? "product" : "storefront") : "hero"
  );
  const [customTitle, setCustomTitle] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit / Replace asset state
  const [editingAsset, setEditingAsset] = useState<MediaItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [editCategory, setEditCategory] = useState<MediaItem["category"]>("other");
  const [editFit, setEditFit] = useState<"cover" | "contain">("contain");
  const [editPosition, setEditPosition] = useState<"center" | "top" | "bottom">("center");
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [replacementPreview, setReplacementPreview] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const replacementInputRef = useRef<HTMLInputElement>(null);

  // Delete confirmation modal state
  const [deleteConfirm, setDeleteConfirm] = useState<MediaItem | null>(null);
  const [liveDeleteUsages, setLiveDeleteUsages] = useState<MediaAssetUsage[] | null>(null);
  const [selectedUnlinkProductIds, setSelectedUnlinkProductIds] = useState<string[]>([]);
  const [checkingDeleteUsages, setCheckingDeleteUsages] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeletingAction, setIsDeletingAction] = useState<"remove" | "unlink-selected" | "delete" | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Sync upload category to "product" automatically when browsing/uploading in the UK Used lane
  useEffect(() => {
    if (effectiveUploadLane === "uk-used") {
      setUploadCategory("product");
    }
  }, [effectiveUploadLane]);

  // Perform authoritative live usage check whenever the delete modal opens
  useEffect(() => {
    if (!deleteConfirm) {
      setLiveDeleteUsages(null);
      setCheckingDeleteUsages(false);
      return;
    }
    let active = true;
    setCheckingDeleteUsages(true);
    setLiveDeleteUsages(null);
    void fetchLiveMediaAssetUsages(deleteConfirm, products)
      .then((usages) => {
        if (active) setLiveDeleteUsages(usages);
      })
      .catch(() => {
        if (active) setLiveDeleteUsages(null);
      })
      .finally(() => {
        if (active) setCheckingDeleteUsages(false);
      });
    return () => {
      active = false;
    };
  }, [deleteConfirm, products]);

  // Compute usage counts lazily: skip expensive 500+ asset deep scans in picker mode unless sorted by "in-use"
  const usageMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getMediaAssetUsages>>();
    if (isPicker && sortMode !== "in-use") {
      return map;
    }
    const extraSlices = {
      homepageDraft,
      homepageLegacyDraft,
      pages,
      products,
      mainStore,
      macPage,
      ipadPage,
      iphonePage,
      watchPage,
      airpodsPage,
      accessoriesPage,
      shopExperience,
    };
    for (const item of media) {
      map.set(item.id, getMediaAssetUsages(item, homepage, departments, settings, extraSlices));
    }
    return map;
  }, [
    isPicker,
    sortMode,
    media,
    homepage,
    homepageDraft,
    homepageLegacyDraft,
    pages,
    products,
    departments,
    mainStore,
    macPage,
    ipadPage,
    iphonePage,
    watchPage,
    airpodsPage,
    accessoriesPage,
    shopExperience,
    settings,
  ]);

  const laneCounts = useMemo(() => {
    const brandNew = filterMediaItemsByLane(media, "brand-new").length;
    const ukUsed = filterMediaItemsByLane(media, "uk-used").length;
    return { all: media.length, "brand-new": brandNew, "uk-used": ukUsed };
  }, [media]);

  const laneScopedMedia = useMemo(
    () => filterMediaItemsByLane(media, activeLaneFilter),
    [media, activeLaneFilter]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: laneScopedMedia.length };
    for (const item of laneScopedMedia) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [laneScopedMedia]);

  const filteredMedia = useMemo(() => {
    const terms = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const list = laneScopedMedia.filter((item) => {
      const matchesCategory = activeCategory === "all" || item.category === activeCategory;
      if (!matchesCategory) return false;
      if (terms.length === 0) return true;
      return terms.every(
        (t) =>
          item.title.toLowerCase().includes(t) ||
          item.filename.toLowerCase().includes(t) ||
          (item.alt || "").toLowerCase().includes(t) ||
          item.category.toLowerCase().includes(t)
      );
    });

    if (sortMode === "name-asc") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortMode === "category") {
      return [...list].sort(
        (a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title)
      );
    }
    if (sortMode === "in-use") {
      return [...list].sort((a, b) => {
        const aUse = usageMap.get(a.id)?.length || 0;
        const bUse = usageMap.get(b.id)?.length || 0;
        if (bUse !== aUse) return bUse - aUse;
        return a.title.localeCompare(b.title);
      });
    }
    return list;
  }, [laneScopedMedia, activeCategory, searchQuery, sortMode, usageMap]);

  const visibleMedia = useMemo(
    () => filteredMedia.slice(0, visibleCount),
    [filteredMedia, visibleCount]
  );

  const deleteUsages = useMemo(() => {
    if (!deleteConfirm) return [];
    const cached = usageMap.get(deleteConfirm.id) || [];
    const localComputed =
      cached.length > 0
        ? cached
        : getMediaAssetUsages(deleteConfirm, homepage, departments, settings, {
            homepageDraft,
            homepageLegacyDraft,
            pages,
            products,
            mainStore,
            macPage,
            ipadPage,
            iphonePage,
            watchPage,
            airpodsPage,
            accessoriesPage,
            shopExperience,
          });
    if (!liveDeleteUsages) return localComputed;
    const merged = new Map<string, MediaAssetUsage>();
    for (const u of [...liveDeleteUsages, ...localComputed]) {
      merged.set(`${u.type}:${u.location}`, u);
    }
    return Array.from(merged.values());
  }, [
    deleteConfirm,
    liveDeleteUsages,
    usageMap,
    homepage,
    homepageDraft,
    homepageLegacyDraft,
    pages,
    products,
    departments,
    mainStore,
    macPage,
    ipadPage,
    iphonePage,
    watchPage,
    airpodsPage,
    accessoriesPage,
    shopExperience,
    settings,
  ]);

  const deleteProductUsages = useMemo(() => {
    const map = new Map<string, { productId: string; label: string }>();
    for (const usage of deleteUsages) {
      const pid = usage.productId || usage.productSlug;
      if (!pid) continue;
      if (!map.has(pid)) {
        const matched = products.find((p) => p.id === pid || p.slug === pid);
        map.set(pid, {
          productId: matched?.id || pid,
          label: matched?.name || usage.location,
        });
      }
    }
    return Array.from(map.values());
  }, [deleteUsages, products]);

  const deleteNonProductUsages = useMemo(
    () => deleteUsages.filter((u) => !u.productId && !u.productSlug),
    [deleteUsages]
  );

  // Pre-select all referencing products whenever the delete dialog opens or live usages hydrate
  useEffect(() => {
    if (!deleteConfirm) {
      setSelectedUnlinkProductIds([]);
      return;
    }
    setSelectedUnlinkProductIds(deleteProductUsages.map((p) => p.productId));
  }, [deleteConfirm?.id, deleteProductUsages.map((p) => p.productId).join(",")]);

  const selectedAssetUsages = useMemo(() => {
    if (!selectedAsset) return [];
    return (
      usageMap.get(selectedAsset.id) ||
      getMediaAssetUsages(selectedAsset, homepage, departments, settings, {
        homepageDraft,
        homepageLegacyDraft,
        pages,
        products,
        mainStore,
        macPage,
        ipadPage,
        iphonePage,
        watchPage,
        airpodsPage,
        accessoriesPage,
        shopExperience,
      })
    );
  }, [
    selectedAsset,
    usageMap,
    homepage,
    homepageDraft,
    homepageLegacyDraft,
    pages,
    products,
    departments,
    mainStore,
    macPage,
    ipadPage,
    iphonePage,
    watchPage,
    airpodsPage,
    accessoriesPage,
    shopExperience,
    settings,
  ]);

  const handleUploadFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const validFiles: File[] = [];
    const rejected: string[] = [];

    for (const file of files) {
      try {
        await validateImageUploadFile(file, { label: `"${file.name}"` });
        validFiles.push(file);
      } catch (err) {
        rejected.push(err instanceof Error ? err.message : `"${file.name}" is not a valid image`);
      }
    }

    if (rejected.length > 0 && validFiles.length === 0) {
      setUploadError(rejected.join(" "));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploading(true);
    setUploadError(rejected.length > 0 ? `Skipped: ${rejected.join(" ")}` : "");
    const uploadedItems: MediaItem[] = [];

    try {
      for (let i = 0; i < validFiles.length; i += 1) {
        const file = validFiles[i];
        setUploadProgress({ current: i + 1, total: validFiles.length, filename: file.name });
        const titleForFile =
          validFiles.length === 1 && customTitle.trim()
            ? customTitle.trim()
            : file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        const item = await uploadMedia(
          file,
          effectiveUploadLane === "uk-used" ? "product" : uploadCategory,
          titleForFile,
          effectiveUploadLane
        );
        uploadedItems.push(item);
      }

      setCustomTitle("");

      if (uploadedItems.length === 1) {
        setSuccessMessage(
          `Uploaded "${uploadedItems[0].title}" to ${effectiveUploadLane === "uk-used" ? "UK Used" : "Brand New"} Media Library.`
        );
        if (isPicker && onSelect) {
          onSelect(uploadedItems[0]);
        }
      } else if (uploadedItems.length > 1) {
        setSuccessMessage(
          `Uploaded ${uploadedItems.length} images to ${effectiveUploadLane === "uk-used" ? "UK Used" : "Brand New"} Media Library.`
        );
      }
      setTimeout(() => setSuccessMessage(""), 4500);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload image asset.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleOpenEdit = (item: MediaItem) => {
    setEditingAsset(item);
    setEditTitle(item.title);
    setEditAlt(item.alt || "");
    setEditCategory(item.category);
    setEditFit((item.fit as "cover" | "contain") || "contain");
    setEditPosition((item.position as "center" | "top" | "bottom") || "center");
    setReplacementFile(null);
    setReplacementPreview(null);
    setEditError("");
  };

  const handleReplacementFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    try {
      await validateImageUploadFile(file, { label: `"${file.name}"` });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Only JPG, PNG, WebP, and AVIF images under 5MB are supported.");
      if (replacementInputRef.current) replacementInputRef.current.value = "";
      return;
    }
    setEditError("");
    setReplacementFile(file);
    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
    setReplacementPreview(URL.createObjectURL(file));
    if (replacementInputRef.current) replacementInputRef.current.value = "";
  };

  const handleSaveEdit = async () => {
    if (!editingAsset) return;
    setSavingEdit(true);
    setEditError("");
    try {
      const updated = await updateMedia(
        editingAsset.id,
        {
          title: editTitle.trim() || editingAsset.title,
          alt: editAlt.trim(),
          category: editCategory,
          fit: editFit,
          position: editPosition,
        },
        replacementFile || undefined
      );

      setSuccessMessage(`Saved changes for "${updated.title}" to Supabase.`);
      if (selectedAsset?.id === editingAsset.id) {
        setSelectedAsset(updated);
      }
      if (replacementPreview) {
        URL.revokeObjectURL(replacementPreview);
      }
      setEditingAsset(null);
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to update asset.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyUrl = (item: MediaItem) => {
    const fullUrl = item.url.startsWith("http")
      ? item.url
      : `${window.location.origin}${item.url.startsWith("/") ? "" : "/"}${item.url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleRemoveFromLibraryClick = async () => {
    if (!deleteConfirm) return;
    setIsDeleting(true);
    setIsDeletingAction("remove");
    setDeleteError("");
    try {
      await removeFromLibrary(deleteConfirm.id);
      setSuccessMessage(
        `Removed "${deleteConfirm.title}" from Media Library. Public website references remain safe.`
      );
      setDeleteConfirm(null);
      if (selectedAsset?.id === deleteConfirm.id) setSelectedAsset(null);
      setTimeout(() => setSuccessMessage(""), 4500);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to remove asset from library.");
    } finally {
      setIsDeleting(false);
      setIsDeletingAction(null);
    }
  };

  const handleUnlinkSelectedProductsClick = async () => {
    if (!deleteConfirm || selectedUnlinkProductIds.length === 0) return;
    setIsDeleting(true);
    setIsDeletingAction("unlink-selected");
    setDeleteError("");
    try {
      const res = await deletePermanently(deleteConfirm.id, {
        unlinkReferences: true,
        onlyProductIds: selectedUnlinkProductIds,
        includeCms: false,
      });
      await refreshProducts();
      setSuccessMessage(
        res.deletedFromLibrary
          ? `Removed "${deleteConfirm.title}" from ${res.unlinkedProducts} product${res.unlinkedProducts === 1 ? "" : "s"} and permanently deleted the unreferenced asset.`
          : `Removed "${deleteConfirm.title}" from the selected product${selectedUnlinkProductIds.length === 1 ? "" : "s"} and synced the storefront. Unrelated galleries and the shared Storage file remain protected.`
      );
      setDeleteConfirm(null);
      if (res.deletedFromLibrary && selectedAsset?.id === deleteConfirm.id) setSelectedAsset(null);
      setTimeout(() => setSuccessMessage(""), 5500);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to remove selected product image assignments."
      );
    } finally {
      setIsDeleting(false);
      setIsDeletingAction(null);
    }
  };

  const handleDeletePermanentlyClick = async (unlinkAll = false) => {
    if (!deleteConfirm) return;
    setIsDeleting(true);
    setIsDeletingAction("delete");
    setDeleteError("");
    try {
      const res = await deletePermanently(deleteConfirm.id, {
        unlinkReferences: unlinkAll,
        includeCms: unlinkAll,
      });
      if (res.unlinkedProducts > 0 || res.unlinkedGalleries > 0) {
        await refreshProducts();
      }
      const syncParts: string[] = [];
      if (res.unlinkedProducts > 0) {
        syncParts.push(`${res.unlinkedProducts} product${res.unlinkedProducts === 1 ? "" : "s"}`);
      }
      if (res.unlinkedGalleries > 0) {
        syncParts.push(`${res.unlinkedGalleries} buy galler${res.unlinkedGalleries === 1 ? "y" : "ies"}`);
      }
      if (res.unlinkedCmsRecords > 0) {
        syncParts.push(`${res.unlinkedCmsRecords} CMS record${res.unlinkedCmsRecords === 1 ? "" : "s"}`);
      }
      setSuccessMessage(
        syncParts.length > 0
          ? `Deleted "${deleteConfirm.title}" from ${syncParts.join(", ")}, synced the live storefront${res.deletedStorage ? ", and deleted the Storage file" : ""}.`
          : `Permanently deleted "${deleteConfirm.title}" from Supabase${res.deletedStorage ? " and removed managed Storage files" : ""}.`
      );
      setDeleteConfirm(null);
      if (selectedAsset?.id === deleteConfirm.id) setSelectedAsset(null);
      setTimeout(() => setSuccessMessage(""), 5500);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to permanently delete media asset."
      );
    } finally {
      setIsDeleting(false);
      setIsDeletingAction(null);
    }
  };

  const gridClass =
    density === "comfortable"
      ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
      : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5";

  return (
    <div
      className="space-y-5"
      data-testid="admin-media-library"
      data-media-lane={activeLaneFilter}
    >
      {/* Inventory Lane Isolation Banner / Switcher */}
      {isPicker ? (
        <div
          data-testid="admin-media-picker-lane-banner"
          className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            activeLaneFilter === "uk-used"
              ? "bg-amber-50/90 border-amber-200 text-amber-950"
              : "bg-emerald-50/80 border-emerald-200 text-emerald-950"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                activeLaneFilter === "uk-used"
                  ? "bg-amber-600 text-white"
                  : "bg-emerald-600 text-white"
              }`}
            >
              {activeLaneFilter === "uk-used" ? "UK Used Image Library" : "Brand New Image Library"}
            </span>
            <span className="font-medium">
              {activeLaneFilter === "uk-used"
                ? "Showing verified UK Used photos only. Brand New studio images are excluded — upload fresh UK Used photos directly below."
                : "Showing Brand New images only. Legacy and UK Used images are isolated and excluded from this picker."}
            </span>
          </div>
          <span className="text-[11px] font-bold shrink-0">
            {laneScopedMedia.length} {activeLaneFilter === "uk-used" ? "UK Used" : "Brand New"} asset{laneScopedMedia.length === 1 ? "" : "s"}
          </span>
        </div>
      ) : (
        <div
          data-testid="admin-media-lane-switcher"
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter Media Library by Inventory Lane">
            {(
              [
                { id: "brand-new", label: "Brand New Library", tone: "emerald" },
                { id: "uk-used", label: "UK Used Library", tone: "amber" },
                { id: "all", label: "All Media", tone: "slate" },
              ] as const
            ).map((laneTab) => {
              const isActive = activeLaneFilter === laneTab.id;
              return (
                <button
                  key={laneTab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`media-lane-tab-${laneTab.id}`}
                  onClick={() => {
                    setSelectedLaneTab(laneTab.id);
                    setActiveCategory("all");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                    isActive
                      ? laneTab.tone === "amber"
                        ? "bg-amber-600 text-white shadow-xs"
                        : laneTab.tone === "emerald"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70"
                  }`}
                >
                  <span>{laneTab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      isActive ? "bg-white/20 text-white" : "bg-white text-slate-700"
                    }`}
                  >
                    {laneCounts[laneTab.id]}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            Brand New and UK Used image libraries stay strictly separated. Uploads go to{" "}
            <strong className={effectiveUploadLane === "uk-used" ? "text-amber-700" : "text-emerald-700"}>
              {effectiveUploadLane === "uk-used" ? "UK Used (uk-used/)" : "Brand New"}
            </strong>
            .
          </p>
        </div>
      )}

      {/* 1. Standalone Header Card */}
      {!isPicker && (
        <div className="admin-header-card">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                Digital Asset Management
              </span>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-300" />
              <span className="text-xs font-semibold text-slate-500">
                {media.length} Assets &bull; Supabase Managed Storage
              </span>
            </div>
            <h2>Media Library &amp; Asset Studio</h2>
            <p>
              Drag and drop new images, browse large previews, inspect live usages across the site,
              or replace artwork in-place while preserving every existing storage URL.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="admin-btn admin-btn-primary"
            >
              <Upload size={16} />
              <span>Upload Images</span>
            </button>
          </div>
        </div>
      )}

      {/* Status & Validation Feedback */}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            className="text-emerald-600 hover:text-emerald-900"
            aria-label="Dismiss message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {uploadError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError("")}
            className="text-rose-600 hover:text-rose-900"
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 2. Interactive Drag-and-Drop Upload Zone (Both Standalone & Picker Mode) */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed transition-all ${
          isDraggingOver
            ? "border-[#d4af37] bg-amber-50/80 shadow-inner"
            : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
        } ${isPicker ? "p-3.5" : "p-5"}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple={!isPicker}
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={(e) => void handleUploadFiles(e.target.files)}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                isDraggingOver
                  ? "bg-[#d4af37] text-white"
                  : "bg-white border border-slate-200 text-[#b4830c]"
              }`}
            >
              <CloudUpload size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                {isDraggingOver
                  ? "Drop images to upload directly to Supabase Storage"
                  : isPicker
                  ? "Drag & drop an image here to upload and select immediately"
                  : "Drag & drop one or multiple images here, or browse from your computer"}
              </p>
              <p className="text-[11px] text-slate-500">
                Supports JPG, PNG, WebP, and AVIF &bull; Up to 5MB per file
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as MediaItem["category"])}
              aria-label="Upload placement category"
              className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="hero">Hero Banners</option>
              <option value="storefront">Storefront &amp; Tiles</option>
              <option value="product">Product Imagery</option>
              <option value="flyer">Service Flyers</option>
              <option value="brand">Brand &amp; Logos</option>
              <option value="other">Other</option>
            </select>

            {!isPicker && (
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Optional asset title..."
                className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs w-44"
              />
            )}

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-sm disabled:opacity-50"
            >
              {uploading ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
              <span>
                {uploading
                  ? "Uploading..."
                  : isPicker
                  ? "Upload & Select"
                  : "Browse Computer"}
              </span>
            </button>
          </div>
        </div>

        {/* Live Upload Progress Bar */}
        {uploadProgress && (
          <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
              <span className="truncate">
                Uploading {uploadProgress.current} of {uploadProgress.total}:{" "}
                <strong className="text-slate-900">{uploadProgress.filename}</strong>
              </span>
              <span>
                {Math.round((uploadProgress.current / Math.max(1, uploadProgress.total)) * 100)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#d4af37] transition-all duration-300"
                style={{
                  width: `${Math.round(
                    (uploadProgress.current / Math.max(1, uploadProgress.total)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Rich Filter, Search, Sort & Density Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Category Pills with Counts */}
          <div className="overflow-x-auto scrollbar-none pb-1 xl:pb-0">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 min-w-max">
              {CATEGORIES.map((c) => {
                const count = categoryCounts[c.id] || 0;
                const active = activeCategory === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCategory(c.id)}
                    className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                      active
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>{c.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        active ? "bg-amber-100 text-amber-900" : "bg-slate-200/80 text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search + Sort + Grid Density */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full xl:w-auto">
            <div className="relative w-full sm:w-64 sm:flex-none">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, filename, or alt..."
                className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <div className="flex flex-1 sm:flex-none items-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs">
                <ArrowUpDown size={13} className="text-slate-400 shrink-0" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Sort media assets"
                  className="w-full sm:w-auto bg-transparent font-semibold text-slate-700 focus:outline-none text-xs"
                >
                  <option value="newest">Newest First</option>
                  <option value="name-asc">Name (A → Z)</option>
                  <option value="category">Category</option>
                  <option value="in-use">In Use First</option>
                </select>
              </div>

              <div
                className="flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 shrink-0"
                role="group"
                aria-label="Preview size"
              >
                <button
                  type="button"
                  onClick={() => setDensity("comfortable")}
                  className={`min-h-[36px] min-w-[36px] justify-center px-2 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition ${
                    density === "comfortable"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Large previews"
                >
                  <LayoutGrid size={14} />
                  <span className="hidden sm:inline">Large</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDensity("compact")}
                  className={`min-h-[36px] min-w-[36px] justify-center px-2 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 transition ${
                    density === "compact"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title="Compact grid"
                >
                  <Grid size={14} />
                  <span className="hidden sm:inline">Compact</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
          <span>
            Showing <strong className="text-slate-800">{filteredMedia.length}</strong> of{" "}
            <strong className="text-slate-800">{laneScopedMedia.length}</strong>{" "}
            {activeLaneFilter === "uk-used"
              ? "UK Used"
              : activeLaneFilter === "brand-new"
                ? "Brand New"
                : "total"}{" "}
            media assets
          </span>
          {(activeCategory !== "all" || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setActiveCategory("all");
                setSearchQuery("");
              }}
              className="font-bold text-[#9a6f08] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* 4. Spacious Asset Grid (Paginated for instant modal responsiveness) */}
      <div className={gridClass}>
        {visibleMedia.map((item) => {
          const cardUsages = usageMap.get(item.id) || [];
          const isCardInUse = cardUsages.length > 0;
          const previewFit =
            (item.fit as "cover" | "contain" | undefined) ||
            (item.category === "brand" || item.category === "flyer" || item.category === "product"
              ? "contain"
              : "cover");

          return (
            <div
              key={item.id}
              className="group relative rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md hover:border-amber-300/80 transition flex flex-col justify-between"
            >
              {/* Crisp Studio Image Frame */}
              <div
                className={`aspect-[4/3] bg-slate-50 relative overflow-hidden flex items-center justify-center ${
                  previewFit === "contain" ? "p-2.5" : ""
                } cursor-pointer`}
                onClick={() => (isPicker && onSelect ? onSelect(item) : setSelectedAsset(item))}
              >
                {!imgErrors[item.id] ? (
                  <img
                    src={item.url}
                    alt={item.alt || item.title}
                    loading="lazy"
                    onError={() => setImgErrors((prev) => ({ ...prev, [item.id]: true }))}
                    style={{
                      objectFit: previewFit,
                      objectPosition: item.position || "center",
                    }}
                    className="w-full h-full max-h-full max-w-full transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 p-3 text-center">
                    <ImageIcon size={28} className="mb-1 opacity-50" />
                    <span className="text-[0.7rem] font-semibold text-slate-500 truncate max-w-full">
                      Preview unavailable
                    </span>
                  </div>
                )}

                {/* Top Status Badges */}
                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1 pointer-events-none">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-slate-900/80 backdrop-blur-sm text-[10px] font-bold text-white uppercase tracking-wider">
                      {item.category}
                    </span>
                    {(() => {
                      const itemLane = getMediaItemConditionLane(item);
                      return (
                        <span
                          className={`px-2 py-0.5 rounded-full backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider ${
                            itemLane === "uk-used"
                              ? "bg-amber-600/90 text-white"
                              : "bg-emerald-600/90 text-white"
                          }`}
                        >
                          {itemLane === "uk-used" ? "UK Used" : "Brand New"}
                        </span>
                      );
                    })()}
                  </div>
                  {isCardInUse && (
                    <span
                      className="px-2 py-0.5 rounded-full bg-emerald-600/90 backdrop-blur-sm text-[10px] font-bold text-white flex items-center gap-1 shadow-sm"
                      title={`Active in ${cardUsages.length} website location(s)`}
                    >
                      <ShieldCheck size={11} />
                      <span>In Use ({cardUsages.length})</span>
                    </span>
                  )}
                </div>

                {/* Desktop Hover Overlay */}
                <div className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                  {isPicker && onSelect ? (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(item);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#d4af37] text-white hover:bg-white hover:text-slate-900 text-xs font-bold transition shadow flex items-center gap-1.5"
                      >
                        <Check size={14} />
                        <span>Select Image</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAsset(item);
                        }}
                        aria-label="Inspect full preview"
                        className="p-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 transition shadow"
                        title="Inspect full size"
                      >
                        <Eye size={15} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAsset(item);
                        }}
                        aria-label="Inspect asset"
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[#d4af37] hover:text-white transition shadow"
                        title="Inspect details"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(item);
                        }}
                        aria-label="Edit or replace asset"
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[#d4af37] hover:text-white transition shadow"
                        title="Edit / Replace Image"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyUrl(item);
                        }}
                        aria-label="Copy public URL"
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[#d4af37] hover:text-white transition shadow"
                        title="Copy URL"
                      >
                        {copiedId === item.id ? (
                          <Check size={15} className="text-emerald-600" />
                        ) : (
                          <Copy size={15} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Clean Card Footer (Always Accessible on Touch & Desktop) */}
              <div className="p-3 border-t border-slate-100 space-y-2 bg-white">
                <div className="min-w-0">
                  <h4
                    className="text-xs font-bold text-slate-900 truncate"
                    title={item.title}
                  >
                    {item.title}
                  </h4>
                  <p
                    className="text-[11px] text-slate-400 truncate font-mono"
                    title={item.filename}
                  >
                    {item.filename}
                  </p>
                </div>

                <div className="pt-1 flex items-center justify-between gap-2">
                  {isPicker && onSelect ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelect(item)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#d4af37] hover:bg-slate-900 text-white text-xs font-bold transition flex items-center justify-center gap-1"
                      >
                        <Check size={13} />
                        <span>Select</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedAsset(item)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition"
                        title="Preview full image"
                      >
                        <Eye size={13} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="text-xs font-bold text-[#9a6f08] hover:text-slate-900 flex items-center gap-1 transition"
                      >
                        <Edit3 size={12} />
                        <span>Edit / Replace</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedAsset(item)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
                          title="Inspect asset details"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(item)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
                          title="Copy URL"
                        >
                          {copiedId === item.id ? (
                            <Check size={13} className="text-emerald-600" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid={`media-delete-btn-${item.id}`}
                          onClick={() => {
                            setDeleteError("");
                            setDeleteConfirm(item);
                          }}
                          className={`p-1.5 rounded-md transition ${
                            isCardInUse
                              ? "text-amber-500 hover:text-amber-700 hover:bg-amber-50"
                              : "text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                          }`}
                          title={
                            isCardInUse
                              ? `In use in ${cardUsages.length} location(s) — click for safe removal options`
                              : "Delete unused asset"
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredMedia.length > visibleMedia.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            data-testid="admin-media-load-more-btn"
            onClick={() => setVisibleCount((prev) => prev + 48)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-2xs transition"
          >
            Load More ({filteredMedia.length - visibleMedia.length} remaining)
          </button>
        </div>
      )}

      {filteredMedia.length === 0 && (
        <div
          className="admin-card p-12 text-center text-slate-400 space-y-2"
          data-testid="admin-media-empty-state"
        >
          <ImageIcon size={38} className="mx-auto opacity-40" />
          <p className="text-sm font-bold text-slate-600">
            {activeLaneFilter === "uk-used" && !searchQuery && activeCategory === "all"
              ? "No UK Used photos uploaded yet."
              : "No media assets match your filter."}
          </p>
          <p className="text-xs">
            {activeLaneFilter === "uk-used" && !searchQuery && activeCategory === "all"
              ? "The UK Used library starts clean with no legacy or Brand New images. Drop fresh UK Used device photos into the upload zone above."
              : "Drop images into the upload zone above or reset your search/category filters."}
          </p>
        </div>
      )}

      {/* EDIT / REPLACE IMAGE MODAL */}
      {editingAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => {
            if (!savingEdit) {
              if (replacementPreview) URL.revokeObjectURL(replacementPreview);
              setEditingAsset(null);
            }
          }}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Edit3 size={18} className="text-[#d4af37]" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Edit &amp; Replace Media Asset
                </h3>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => {
                  if (replacementPreview) URL.revokeObjectURL(replacementPreview);
                  setEditingAsset(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{editError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Current Image
                </span>
                <div className="aspect-[4/3] bg-slate-50 rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center p-2">
                  <img
                    src={editingAsset.url}
                    alt={editingAsset.alt}
                    style={{
                      objectFit: editFit,
                      objectPosition: editPosition,
                    }}
                    className="w-full h-full max-h-full max-w-full"
                  />
                </div>
                <span className="text-[11px] text-slate-400 truncate block font-mono">
                  {editingAsset.filename}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {replacementPreview ? "New Replacement (Preview)" : "Replacement Image"}
                  </span>
                  {replacementPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        if (replacementPreview) URL.revokeObjectURL(replacementPreview);
                        setReplacementPreview(null);
                        setReplacementFile(null);
                      }}
                      className="text-[11px] text-rose-600 font-bold hover:underline"
                    >
                      Revert
                    </button>
                  )}
                </div>
                <div className="aspect-[4/3] bg-slate-50 rounded-xl overflow-hidden border-2 border-dashed border-slate-200 flex flex-col items-center justify-center p-2 text-center">
                  {replacementPreview ? (
                    <img
                      src={replacementPreview}
                      alt="Replacement preview"
                      style={{
                        objectFit: editFit,
                        objectPosition: editPosition,
                      }}
                      className="w-full h-full max-h-full max-w-full"
                    />
                  ) : (
                    <div className="p-4 space-y-2">
                      <ImageIcon size={28} className="mx-auto text-slate-300" />
                      <p className="text-xs text-slate-500">
                        Select a replacement file without creating duplicates.
                      </p>
                      <input
                        ref={replacementInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        onChange={(e) => void handleReplacementFileChange(e.target.files)}
                      />
                      <button
                        type="button"
                        onClick={() => replacementInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                      >
                        Choose Replacement File
                      </button>
                    </div>
                  )}
                </div>
                {replacementFile && (
                  <span className="text-[11px] text-emerald-600 font-semibold truncate block">
                    ✓ New file: {replacementFile.name} ({(replacementFile.size / 1024).toFixed(0)} KB)
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Image Name / Title *</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
                  placeholder="e.g. iPad Air Promo Tile"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Description / Alt Text *
                </label>
                <input
                  type="text"
                  value={editAlt}
                  onChange={(e) => setEditAlt(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
                  placeholder="Descriptive image summary for accessibility"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as MediaItem["category"])}
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="hero">Hero Carousel Banners</option>
                  <option value="storefront">Storefront / Promo Tiles</option>
                  <option value="flyer">Service Flyers</option>
                  <option value="product">Product Imagery</option>
                  <option value="brand">Brand Logo &amp; Shop Banners</option>
                  <option value="other">General / Other</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Display Fit Mode</label>
                <select
                  value={editFit}
                  onChange={(e) => setEditFit(e.target.value as "cover" | "contain")}
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="contain">Contain (No cropping, full artwork visible)</option>
                  <option value="cover">Cover (Fill container, balanced framing)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">
                Saves permanently to Supabase with AAL2 authorization.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => {
                    if (replacementPreview) URL.revokeObjectURL(replacementPreview);
                    setEditingAsset(null);
                  }}
                  className="admin-btn admin-btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={handleSaveEdit}
                  className="px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-slate-900 text-white text-xs font-bold transition shadow flex items-center gap-1.5 disabled:opacity-50"
                >
                  {savingEdit ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Saving to Supabase...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ASSET INSPECTOR LIGHTBOX MODAL */}
      {selectedAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedAsset(null)}
        >
          <div
            className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <ImageIcon size={18} className="text-[#d4af37] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm truncate">
                    {selectedAsset.title}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {selectedAsset.filename}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5 items-start">
              <div className="min-h-[260px] max-h-[420px] bg-slate-50 rounded-xl overflow-hidden flex items-center justify-center border border-slate-200 p-3">
                <img
                  src={selectedAsset.url}
                  alt={selectedAsset.alt || selectedAsset.title}
                  className="max-h-[390px] w-auto object-contain mx-auto"
                />
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      Category
                    </span>
                    <span className="font-bold text-slate-800 uppercase mt-0.5 block">
                      {selectedAsset.category}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      Live Usage
                    </span>
                    <span className="font-bold text-slate-800 mt-0.5 block">
                      {selectedAssetUsages.length > 0
                        ? `${selectedAssetUsages.length} location${selectedAssetUsages.length === 1 ? "" : "s"}`
                        : "Unused"}
                    </span>
                  </div>
                </div>

                {selectedAssetUsages.length > 0 && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                    <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                      <ShieldCheck size={13} />
                      Referenced on Live Website
                    </span>
                    <ul className="space-y-1 text-[11px] text-emerald-800 max-h-28 overflow-y-auto">
                      {selectedAssetUsages.map((u, i) => (
                        <li key={i} className="truncate">
                          &bull; {u.location}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-1">
                    Permanent Storage URL
                  </span>
                  <span className="font-mono text-[11px] text-slate-700 break-all select-all">
                    {selectedAsset.url}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {isPicker && onSelect && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(selectedAsset);
                        setSelectedAsset(null);
                      }}
                      className="w-full py-2 px-3 rounded-lg bg-[#d4af37] hover:bg-slate-900 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Check size={14} />
                      <span>Use This Image</span>
                    </button>
                  )}
                  {!isPicker && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          handleOpenEdit(selectedAsset);
                          setSelectedAsset(null);
                        }}
                        className="admin-btn admin-btn-secondary text-xs flex-1"
                      >
                        <Edit3 size={14} />
                        <span>Edit / Replace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteConfirm(selectedAsset);
                          setSelectedAsset(null);
                        }}
                        className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(selectedAsset)}
                    className="admin-btn admin-btn-secondary text-xs"
                  >
                    {copiedId === selectedAsset.id ? (
                      <Check size={14} className="text-emerald-600" />
                    ) : (
                      <Copy size={14} />
                    )}
                    <span>{copiedId === selectedAsset.id ? "Copied" : "Copy URL"}</span>
                  </button>
                  <a
                    href={selectedAsset.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-btn admin-btn-primary text-xs"
                  >
                    <ExternalLink size={14} />
                    <span>Open Original</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE / REMOVE CONFIRMATION MODAL */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => {
            if (!isDeleting) {
              setDeleteConfirm(null);
              setDeleteError("");
            }
          }}
        >
          <div
            data-testid="media-delete-confirm-modal"
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    deleteUsages.length > 0
                      ? "bg-amber-50 text-amber-600"
                      : "bg-rose-50 text-rose-600"
                  }`}
                >
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {deleteUsages.length > 0 ? "Manage Active Media Asset" : "Delete Media Asset"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {deleteUsages.length > 0
                      ? "This asset is currently active on your website"
                      : "Choose whether to remove from library or permanently delete"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteConfirm(null);
                  setDeleteError("");
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex gap-3 items-center">
              <div className="w-20 h-20 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                <img
                  src={deleteConfirm.url}
                  alt={deleteConfirm.alt || deleteConfirm.title}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                    {deleteConfirm.category}
                  </span>
                  {deleteUsages.length > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center gap-1">
                      <ShieldCheck size={11} />
                      <span>In Active Use ({deleteUsages.length})</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1">
                      <Check size={11} />
                      <span>Unused / No References</span>
                    </span>
                  )}
                </div>
                <h4 className="text-xs font-bold text-slate-900 truncate" title={deleteConfirm.title}>
                  {deleteConfirm.title}
                </h4>
                <p
                  className="text-[11px] text-slate-400 truncate font-mono"
                  title={deleteConfirm.filename}
                >
                  {deleteConfirm.filename}
                </p>
              </div>
            </div>

            {checkingDeleteUsages && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold flex items-center gap-2">
                <RefreshCw size={14} className="animate-spin text-[#d4af37]" />
                <span>Checking live references across products, galleries, Learn More pages, promotions, and CMS...</span>
              </div>
            )}

            {deleteUsages.length > 0 && (
              <div
                data-testid="media-delete-usages-warning"
                className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-amber-950 font-bold text-xs">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                  <span>
                    Referenced in {deleteUsages.length} live website{" "}
                    {deleteUsages.length === 1 ? "location" : "locations"}:
                  </span>
                </div>
                {deleteProductUsages.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-amber-900">
                      Select products to remove this image from (unchecked products stay protected):
                    </p>
                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {deleteProductUsages.map((entry) => {
                        const checked = selectedUnlinkProductIds.includes(entry.productId);
                        return (
                          <label
                            key={entry.productId}
                            className="flex items-center gap-2 text-xs text-amber-950 bg-white/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isDeleting}
                              onChange={(e) => {
                                setSelectedUnlinkProductIds((prev) =>
                                  e.target.checked
                                    ? Array.from(new Set([...prev, entry.productId]))
                                    : prev.filter((id) => id !== entry.productId)
                                );
                              }}
                              className="rounded border-amber-400 text-amber-600"
                            />
                            <span className="font-semibold truncate">{entry.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                {deleteNonProductUsages.length > 0 && (
                  <ul className="text-xs text-amber-900 space-y-1 pl-1 max-h-24 overflow-y-auto">
                    {deleteNonProductUsages.map((usage, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                        <span className="font-semibold">{usage.location}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-amber-800 pt-1 border-t border-amber-200/60 leading-relaxed">
                  Removing an image synchronizes directly with your live website and clears stale caches so no broken image placeholders remain.
                </p>
              </div>
            )}

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="space-y-3 pt-2">
              {deleteProductUsages.length > 0 && (
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/40 hover:border-amber-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-amber-600" />
                      <span>Remove from Selected Products &amp; Sync Website</span>
                    </span>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Removes this image from {selectedUnlinkProductIds.length} selected product{selectedUnlinkProductIds.length === 1 ? "" : "s"} and refreshes the storefront. Unrelated products and shared Storage files stay protected.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="media-unlink-selected-products-btn"
                    disabled={isDeleting || checkingDeleteUsages || selectedUnlinkProductIds.length === 0}
                    onClick={() => void handleUnlinkSelectedProductsClick()}
                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {isDeletingAction === "unlink-selected" ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>Syncing...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 size={14} />
                        <span>Remove Selected</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/40 hover:border-rose-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Trash2 size={14} className="text-rose-600" />
                    <span>
                      {deleteUsages.length > 0
                        ? "Delete Everywhere & Remove Asset"
                        : "Delete Permanently"}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-bold">
                      {deleteUsages.length > 0 ? "Syncs Website" : "Destructive"}
                    </span>
                  </span>
                  <p className="text-[11px] text-slate-500 leading-normal">
                    {deleteUsages.length > 0
                      ? "Removes this image from all referencing products, galleries, and CMS sections, refreshes the storefront, and deletes the managed Storage file."
                      : "Permanently deletes this record from Supabase and removes managed storage files."}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid={
                    deleteUsages.length > 0
                      ? "media-delete-sync-everywhere-btn"
                      : "media-delete-permanent-confirm-btn"
                  }
                  disabled={isDeleting || checkingDeleteUsages}
                  onClick={() => void handleDeletePermanentlyClick(deleteUsages.length > 0)}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 bg-rose-600 hover:bg-rose-700 text-white shadow-sm disabled:opacity-50"
                >
                  {isDeletingAction === "delete" ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} />
                      <span>{deleteUsages.length > 0 ? "Delete Everywhere" : "Delete Permanently"}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <FolderMinus size={14} className="text-slate-600" />
                    <span>Hide from Library Only</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                      Keep Live
                    </span>
                  </span>
                  <p className="text-[11px] text-slate-500 leading-normal">
                    Hides this entry from the Media Library list without removing it from live website pages.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleRemoveFromLibraryClick}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {isDeletingAction === "remove" ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Hiding...</span>
                    </>
                  ) : (
                    <>
                      <FolderMinus size={14} />
                      <span>Hide Only</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteConfirm(null);
                  setDeleteError("");
                }}
                className="admin-btn admin-btn-secondary text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
