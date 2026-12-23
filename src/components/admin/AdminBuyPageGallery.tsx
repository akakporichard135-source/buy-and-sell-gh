import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  ImagePlus,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Star,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useProductCatalog } from "../../catalog/ProductCatalogContext";
import { buildProductImageLaneView, getVariantsForConditionLane, type VariantConditionLane } from "../../catalog/variantConditionLane";
import { isStandaloneUkUsedProduct } from "../../catalog/ukUsedMarketplace";
import { uploadProductImage, uploadUkUsedProductImage } from "../../catalog/supabaseProductRepository";
import { validateImageUploadFile } from "../../cms/imageUploadValidation";
import { isVerifiedUkUsedMediaItem } from "../../cms/mediaLane";
import { useCms } from "../../cms/CmsContext";
import {
  buildDefaultBuyGallery,
  clearUkUsedGalleryAssignmentsForDraft,
  discardDraftBuyGallery,
  fetchAllPublishedBuyGalleries,
  getAllPublishedBuyGalleriesSync,
  getConditionBuyGalleryKey,
  getDraftBuyGallerySync,
  getPublishedBuyGallerySync,
  hydrateProductBuyGallery,
  publishBuyGallery,
  saveDraftBuyGallery,
  type BuyGalleryItem,
  type ProductBuyGallery,
} from "../../cms/buyGalleryRepository";
import {
  autoMatchUploadedImageInBrowser,
  type AutoBackgroundMatchPlan,
} from "../../cms/autoBackgroundMatch";
import { resolveEffectiveImageUrl } from "../../cms/imagePresentation";
import { getMediaAssetUsages } from "../../cms/supabaseCmsRepository";
import type { MediaItem } from "../../cms/types";
import type { Product } from "../../types/product";
import { normalizeColorList, normalizeDisplayColorName, resolveColorOption } from "../../utils/productColors";
import { auditProductColorCoverage, resolveColorGallery } from "../../utils/productColorGallery";
import { buildColorVariantId, normalizeColorKey } from "../../utils/variantSelection";
import { SwipeableProductGallery } from "../buy/SwipeableProductGallery";
import { AdminImagePresentationControls } from "./AdminImagePresentationControls";
import { AdminMediaLibrary } from "../../pages/admin/AdminMediaLibrary";
import "../../styles/admin-buy-gallery.css";

export interface AdminBuyPageGalleryProps {
  product: Product;
  onProductUpdated?: (updated: Product) => void;
  onClose?: () => void;
}

function getDedicatedFinishItems(
  gallery: ProductBuyGallery,
  slug: string,
  finishName: string
): BuyGalleryItem[] {
  const cvId = buildColorVariantId(slug, finishName);
  const colorKey = normalizeColorKey(finishName);

  // 1. Stable colorVariantGalleries map
  if (gallery.colorVariantGalleries) {
    if (gallery.colorVariantGalleries[cvId]?.length) {
      return [...gallery.colorVariantGalleries[cvId]].sort((a, b) => a.position - b.position);
    }
    for (const [k, list] of Object.entries(gallery.colorVariantGalleries)) {
      const suffix = k.includes("::") ? k.split("::").pop() : k;
      if (suffix && normalizeColorKey(suffix) === colorKey && list?.length) {
        return [...list].sort((a, b) => a.position - b.position);
      }
    }
  }

  // 2. Legacy finishItems map
  if (gallery.finishItems) {
    for (const [fKey, list] of Object.entries(gallery.finishItems)) {
      if (normalizeColorKey(fKey) === colorKey && list?.length) {
        return [...list].sort((a, b) => a.position - b.position);
      }
    }
  }

  // 3. Colour-tagged items inside universal gallery.items
  const tagged = (gallery.items || []).filter((it) => {
    if (it.colorVariantId) {
      const suffix = it.colorVariantId.includes("::")
        ? it.colorVariantId.split("::").pop()
        : it.colorVariantId;
      if (suffix && normalizeColorKey(suffix) === colorKey) return true;
    }
    if (it.colorFinish && normalizeColorKey(it.colorFinish) === colorKey) return true;
    return false;
  });

  return [...tagged].sort((a, b) => a.position - b.position);
}

function normalizeList(items: BuyGalleryItem[], finishName?: string, slug?: string): BuyGalleryItem[] {
  const cvId = finishName && slug ? buildColorVariantId(slug, finishName) : undefined;
  return items.map((it, idx) => ({
    ...it,
    position: idx,
    isMain: idx === 0,
    ...(finishName ? { colorFinish: finishName, colorVariantId: cvId } : {}),
  }));
}

export function AdminBuyPageGallery({
  product,
  onProductUpdated,
  onClose,
}: AdminBuyPageGalleryProps) {
  const { saveProduct } = useProductCatalog();
  const {
    homepage,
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
  } = useCms();
  const slug = product.slug;
  const availableConditionLanes = (["brand-new", "uk-used"] as const).filter((lane) =>
    getVariantsForConditionLane(product, lane).length > 0
  );
  const initialLane: VariantConditionLane = product.conditionLane && availableConditionLanes.includes(product.conditionLane)
    ? product.conditionLane
    : availableConditionLanes.includes("brand-new") ? "brand-new" : "uk-used";
  const [activeLane, setActiveLane] = useState<VariantConditionLane>(initialLane);
  const laneVariants = useMemo(() => getVariantsForConditionLane(product, activeLane), [product, activeLane]);
  const laneProduct = useMemo(() => buildProductImageLaneView(product, activeLane), [product, activeLane]);
  // Keep the complete parent image array for persistence. The editor preview is
  // lane-filtered, while publish must preserve assignments belonging to the other lane.
  const lanePersistenceProduct = useMemo(() => ({ ...product, conditionLane: activeLane }), [product, activeLane]);
  const hasMixedConditionLanes = availableConditionLanes.length > 1;
  const isUkUsed = activeLane === "uk-used";
  const [targetVariantId, setTargetVariantId] = useState("all");

  // In mixed-condition parent records, only finishes recorded on variants in this lane are offered.
  const getLaneFinishNames = () => {
    const fromVariants = Array.from(new Set(laneVariants.map((variant) => variant.finish?.trim()).filter(Boolean) as string[]));
    if (fromVariants.length > 0) return normalizeColorList(fromVariants);
    return hasMixedConditionLanes || isUkUsed ? [] : normalizeColorList(product.colors);
  };
  const [managedColors, setManagedColors] = useState<string[]>(() => getLaneFinishNames());
  const [newColorInput, setNewColorInput] = useState("");
  const [renamingColor, setRenamingColor] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [savingColors, setSavingColors] = useState(false);

  useEffect(() => {
    setManagedColors(getLaneFinishNames());
  }, [product.id, activeLane, product.colors, product.variants]);

  // Initialize draft or published or default gallery, hydrated with all verified public colour photos
  const [gallery, setGallery] = useState<ProductBuyGallery>(() => {
    const draft = getDraftBuyGallerySync(slug, activeLane);
    if (draft) return hydrateProductBuyGallery(laneProduct, draft);
    const published = getPublishedBuyGallerySync(slug, undefined, activeLane);
    if (published) return hydrateProductBuyGallery(laneProduct, published);
    return hydrateProductBuyGallery(laneProduct, buildDefaultBuyGallery(laneProduct, undefined, activeLane));
  });

  const [activeFinish, setActiveFinish] = useState<string>("all");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoMatchNotice, setAutoMatchNotice] = useState<AutoBackgroundMatchPlan | null>(null);

  // Modals state
  const [itemToDelete, setItemToDelete] = useState<BuyGalleryItem | null>(null);
  const [itemToEdit, setItemToEdit] = useState<BuyGalleryItem | null>(null);
  const [itemToReplace, setItemToReplace] = useState<BuyGalleryItem | null>(null);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [mediaPickerMode, setMediaPickerMode] = useState<"add" | "replace">("add");
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showClearUkUsedReview, setShowClearUkUsedReview] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewColor, setPreviewColor] = useState<string>("");
  const [previewIndex, setPreviewIndex] = useState(0);

  // Sync when product changes
  useEffect(() => {
    let active = true;
    const draft = getDraftBuyGallerySync(slug, activeLane);
    if (draft) {
      setGallery(hydrateProductBuyGallery(laneProduct, draft));
    } else {
      setGallery(hydrateProductBuyGallery(laneProduct, getPublishedBuyGallerySync(slug, undefined, activeLane) || buildDefaultBuyGallery(laneProduct, undefined, activeLane)));
    }
    setManagedColors(getLaneFinishNames());
    setActiveFinish("all");
    setTargetVariantId("all");
    void fetchAllPublishedBuyGalleries(true)
      .then((published) => {
        if (!active) return;
        const conditionKey = getConditionBuyGalleryKey(slug, activeLane);
        setGallery((current) =>
          current.hasDraft
            ? current
            : hydrateProductBuyGallery(laneProduct, published[conditionKey] || (
                activeLane === "brand-new" ? published[slug] : undefined
              ) || buildDefaultBuyGallery(laneProduct, undefined, activeLane))
        );
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(error instanceof Error ? error.message : "Could not load the published gallery.");
      });
    return () => { active = false; };
  }, [slug, product.id, activeLane, laneProduct]);

  // Derived finish list (from managedColors so live additions/reorders appear immediately)
  const colorFinishes = useMemo(() => {
    return managedColors.filter(Boolean);
  }, [managedColors]);

  const colorCoverage = useMemo(
    () => auditProductColorCoverage({ ...laneProduct, colors: colorFinishes }, gallery),
    [laneProduct, colorFinishes, gallery]
  );

  const persistColorsChange = async (nextColors: string[], successNote: string) => {
    if (hasMixedConditionLanes) {
      setErrorMessage("This model has variants in both condition lanes. Edit each variant finish in Product Manager so the other lane is not changed.");
      return;
    }
    try {
      setSavingColors(true);
      setErrorMessage(null);
      const cleaned = normalizeColorList(nextColors);
      const normalizedDefault = normalizeDisplayColorName(product.defaultColor);
      const updatedProd = await saveProduct({
        ...product,
        colors: cleaned,
        defaultColor:
          normalizedDefault && cleaned.includes(normalizedDefault)
            ? normalizedDefault
            : cleaned[0] || normalizedDefault,
      });
      setManagedColors(cleaned);
      onProductUpdated?.(updatedProd);
      setStatusMessage(successNote);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Could not save colour finishes.");
    } finally {
      setSavingColors(false);
    }
  };

  const handleAddColorFinish = async () => {
    const trimmed = normalizeDisplayColorName(newColorInput);
    if (!trimmed) return;
    if (managedColors.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMessage(`"${trimmed}" is already in this product's colour finishes.`);
      return;
    }
    const next = [...managedColors, trimmed];
    setNewColorInput("");
    await persistColorsChange(next, `Added colour finish "${trimmed}". Select it below to upload dedicated photos.`);
    setActiveFinish(trimmed);
  };

  const handleReorderColorFinish = async (colorName: string, direction: -1 | 1) => {
    const idx = managedColors.indexOf(colorName);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= managedColors.length) return;
    const next = [...managedColors];
    [next[idx], next[target]] = [next[target], next[idx]];
    await persistColorsChange(next, `Reordered colour finishes.`);
  };

  const handleRenameColorFinish = async (oldName: string) => {
    const trimmed = normalizeDisplayColorName(renameDraft);
    if (!trimmed || trimmed === oldName) {
      setRenamingColor(null);
      return;
    }
    const next = managedColors.map((c) => (c === oldName ? trimmed : c));
    // Re-key dedicated gallery entries cleanly so existing colour photos are preserved!
    const oldCvId = buildColorVariantId(slug, oldName);
    const newCvId = buildColorVariantId(slug, trimmed);
    setGallery((prev) => {
      const existing = getDedicatedFinishItems(prev, slug, oldName);
      if (existing.length === 0) return prev;
      const retagged = normalizeList(existing, trimmed, slug);
      const nextCvMap = { ...(prev.colorVariantGalleries || {}) };
      const nextFinishMap = { ...(prev.finishItems || {}) };
      delete nextCvMap[oldCvId];
      delete nextFinishMap[oldName];
      nextCvMap[newCvId] = retagged;
      nextFinishMap[trimmed] = retagged;
      return {
        ...prev,
        colorVariantGalleries: nextCvMap,
        finishItems: nextFinishMap,
        hasDraft: true,
        updatedAt: new Date().toISOString(),
      };
    });
    setRenamingColor(null);
    if (activeFinish === oldName) setActiveFinish(trimmed);
    await persistColorsChange(next, `Renamed colour "${oldName}" to "${trimmed}" and preserved its gallery.`);
  };

  const handleRemoveColorFinish = async (colorName: string) => {
    if (!window.confirm(`Remove "${colorName}" from ${product.name}'s colour options? (Existing images remain safe in Media Library.)`)) {
      return;
    }
    const next = managedColors.filter((c) => c !== colorName);
    if (activeFinish === colorName) setActiveFinish("all");
    await persistColorsChange(next, `Removed colour option "${colorName}".`);
  };

  // Photo counts per finish for at-a-glance owner readiness
  const finishCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const fName of colorFinishes) {
      counts[fName] = getDedicatedFinishItems(gallery, slug, fName).length;
    }
    return counts;
  }, [gallery, slug, colorFinishes]);

  const activeColorVariantId =
    activeFinish !== "all" ? buildColorVariantId(slug, activeFinish) : undefined;

  const isStandaloneUkUsed = isUkUsed && (product.variants || []).length === 0 && isStandaloneUkUsedProduct(product);

  const getTargetVariantIds = (): string[] => {
    let candidates = laneVariants;
    if (activeFinish !== "all") {
      const exactFinishMatches = candidates.filter(
        (variant) => normalizeColorKey(variant.finish || "") === normalizeColorKey(activeFinish)
      );
      if (exactFinishMatches.length > 0) {
        candidates = exactFinishMatches;
      } else {
        // Storage-tiered variants with no explicit finish (e.g. UK Used & standard iPhone variants)
        // apply across all colour tabs instead of blocking uploads.
        const sharedFinishMatches = candidates.filter((variant) => !(variant.finish || "").trim());
        candidates = sharedFinishMatches.length > 0 ? sharedFinishMatches : candidates;
      }
    }
    if (targetVariantId !== "all") candidates = candidates.filter((variant) => variant.id === targetVariantId);
    return candidates.map((variant) => variant.id);
  };
  const canAssignGalleryImages = getTargetVariantIds().length > 0 || isStandaloneUkUsed;

  // Items for active finish or universal gallery
  const displayItems = useMemo(() => {
    if (activeFinish === "all") {
      return [...gallery.items].sort((a, b) => a.position - b.position);
    }
    return getDedicatedFinishItems(gallery, slug, activeFinish);
  }, [gallery, slug, activeFinish]);

  const ukUsedAssignmentReview = useMemo(() => {
    if (!isUkUsed) return [] as Array<{ key: string; src: string; alt: string; locations: string[] }>;
    const entries = new Map<string, { key: string; src: string; alt: string; locations: string[] }>();
    const add = (item: { id?: string; src: string; alt?: string }, location: string) => {
      const sourceKey = item.src.trim().split("?")[0] || item.id || location;
      const current = entries.get(sourceKey) ?? { key: sourceKey, src: item.src, alt: item.alt || "UK Used image assignment", locations: [] };
      if (!current.locations.includes(location)) current.locations.push(location);
      entries.set(sourceKey, current);
    };
    product.images.filter((image) => image.conditionLane === "uk-used").forEach((image) => add(image, "Explicit UK Used product image assignment"));
    gallery.items.forEach((item) => add(item, "Universal Buy gallery"));
    Object.entries(gallery.finishItems || {}).forEach(([finish, items]) => items.forEach((item) => add(item, `${finish} finish gallery`)));
    Object.entries(gallery.colorVariantGalleries || {}).forEach(([variant, items]) => items.forEach((item) => add(item, `Colour variant ${variant}`)));
    return Array.from(entries.values());
  }, [isUkUsed, product.images, gallery]);

  const stageUkUsedAssignmentClear = () => {
    if (!isUkUsed) return;
    try {
      setGallery((current) => clearUkUsedGalleryAssignmentsForDraft({ ...current, conditionLane: "uk-used" }));
      setActiveFinish("all");
      setStatusMessage("UK Used image assignments are staged for review. Save Draft or Publish Gallery to apply the assignment changes; Storage files remain untouched.");
      setShowClearUkUsedReview(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "UK Used assignments could not be staged.");
    }
  };

  // Preview modal gallery resolved with the exact same storefront engine!
  const previewResolved = useMemo(() => {
    const selectedPreviewFinish =
      previewColor || (activeFinish !== "all" ? activeFinish : colorFinishes[0] || "");
    return resolveColorGallery({
      product: laneProduct,
      slug,
      selectedColor: selectedPreviewFinish || undefined,
      publishedGallery: gallery,
    });
  }, [laneProduct, slug, previewColor, activeFinish, colorFinishes, gallery]);

  // Clear messages after a delay
  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => setStatusMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [statusMessage]);

  const liveBuyUrl = useMemo(() => {
    if (product.category === "iPhones") return `/shop/buy-iphone/${slug}`;
    if (product.category === "MacBooks") return `/shop/buy-mac/${slug}`;
    if (product.category === "iPads") return `/shop/buy-ipad/${slug}`;
    if (product.category === "Apple Watches") return `/shop/buy-watch/${slug}`;
    if (product.category === "AirPods") return `/shop/buy-airpods/${slug}`;
    return `/shop/buy-accessory/${slug}`;
  }, [product.category, slug]);

  // Unified mutator: writes to universal items OR the active colour variant map
  const applyListMutation = (
    updater: (currentList: BuyGalleryItem[]) => BuyGalleryItem[]
  ) => {
    setGallery((prev) => {
      if (activeFinish === "all") {
        const sorted = [...prev.items].sort((a, b) => a.position - b.position);
        const nextItems = normalizeList(updater(sorted));
        return {
          ...prev,
          productId: prev.productId || product.id,
          items: nextItems,
          hasDraft: true,
          updatedAt: new Date().toISOString(),
        };
      }

      const cvId = buildColorVariantId(slug, activeFinish);
      const currentForFinish = getDedicatedFinishItems(prev, slug, activeFinish);
      const nextForFinish = normalizeList(updater(currentForFinish), activeFinish, slug);

      const nextCvMap = { ...(prev.colorVariantGalleries || {}) };
      const nextFinishMap = { ...(prev.finishItems || {}) };

      if (nextForFinish.length > 0) {
        nextCvMap[cvId] = nextForFinish;
        nextFinishMap[activeFinish] = nextForFinish;
      } else {
        delete nextCvMap[cvId];
        delete nextFinishMap[activeFinish];
      }

      // Remove stale finish-tagged duplicates from universal items if emptied
      const colorKey = normalizeColorKey(activeFinish);
      const cleanedUniversal = prev.items.filter((it) => {
        if (it.colorFinish && normalizeColorKey(it.colorFinish) === colorKey) return false;
        if (it.colorVariantId && it.colorVariantId === cvId) return false;
        return true;
      });

      return {
        ...prev,
        productId: prev.productId || product.id,
        items: cleanedUniversal,
        colorVariantGalleries: Object.keys(nextCvMap).length > 0 ? nextCvMap : undefined,
        finishItems: Object.keys(nextFinishMap).length > 0 ? nextFinishMap : undefined,
        hasDraft: true,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  // --------------------------------------------------------------------------
  // ACTIONS: Save Draft & Publish
  // --------------------------------------------------------------------------
  const handleSaveDraft = async () => {
    try {
      setSaving(true);
      setErrorMessage(null);
      const saved = await saveDraftBuyGallery(slug, gallery, lanePersistenceProduct);
      setGallery(saved);
      setStatusMessage("Gallery draft saved successfully. Ready to publish when you're done.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save draft.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublishLive = async () => {
    try {
      setPublishing(true);
      setErrorMessage(null);
      const pub = await publishBuyGallery(slug, gallery, lanePersistenceProduct, (updatedProd) => {
        if (onProductUpdated) onProductUpdated(updatedProd);
      });
      setGallery(pub);
      setStatusMessage("Gallery published live! Colour galleries are instantly active on buyandsellgh.com.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to publish gallery.");
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscardDraft = async () => {
    if (!window.confirm("Discard draft changes and revert to the live published gallery?")) return;
    try {
      await discardDraftBuyGallery(slug, activeLane);
      const published = getPublishedBuyGallerySync(slug, undefined, activeLane);
      setGallery(hydrateProductBuyGallery(laneProduct, published || buildDefaultBuyGallery(laneProduct, undefined, activeLane)));
      setStatusMessage("Draft reverted to published state.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to discard draft.");
    }
  };

  // Precompute safety/usage warnings for the image currently queued for deletion
  const deleteUsageWarnings = useMemo(() => {
    if (!itemToDelete) return [];
    const warnings: string[] = [];
    const targetUrl = (itemToDelete.src || "").trim().toLowerCase();
    const isMainItem =
      displayItems[0]?.id === itemToDelete.id || Boolean(itemToDelete.isMain);

    if (isMainItem) {
      warnings.push(
        activeFinish === "all"
          ? "Primary hero image (#1) — used as the default Buy Page hero and catalogue thumbnail."
          : `Primary ${activeFinish} image (#1) — used as the main finish photo and Cart/Checkout thumbnail when customers select ${activeFinish}.`
      );
    }
    if (displayItems.length <= 1) {
      warnings.push(
        activeFinish === "all"
          ? "Last remaining image in the universal gallery."
          : `Only dedicated photo for ${activeFinish} — removing it will show a representative fallback image until you upload a replacement.`
      );
    }

    // Check cross-product usage across published Buy Page galleries
    const allPublished = getAllPublishedBuyGalleriesSync();
    const otherLocations: string[] = [];
    for (const [otherSlug, otherGal] of Object.entries(allPublished)) {
      if (otherSlug === slug) continue;
      const inOther =
        (otherGal.items || []).some((it) => (it.src || "").trim().toLowerCase() === targetUrl) ||
        Object.values(otherGal.colorVariantGalleries || {}).some((list) =>
          list.some((it) => (it.src || "").trim().toLowerCase() === targetUrl)
        );
      if (inOther) {
        otherLocations.push(otherGal.productName || otherSlug);
      }
    }
    if (otherLocations.length > 0) {
      warnings.push(
        `Also referenced by ${otherLocations.length} other product ${
          otherLocations.length === 1 ? "gallery" : "galleries"
        }: ${otherLocations.slice(0, 3).join(", ")}. (Media file stays safe for those products.)`
      );
    }

    // Check Homepage / Storefront / Learn More usages
    const cmsUsages = getMediaAssetUsages(
      {
        id: itemToDelete.id,
        title: itemToDelete.title || itemToDelete.alt || "Gallery image",
        filename: itemToDelete.src.split("/").pop()?.split("?")[0] || "",
        url: itemToDelete.src,
        mimeType: "image/jpeg",
        category: "product",
        alt: itemToDelete.alt || "",
        createdAt: "",
        updatedAt: "",
      },
      homepage,
      departments,
      settings,
      {
        mainStore,
        macPage,
        ipadPage,
        iphonePage,
        watchPage,
        airpodsPage,
        accessoriesPage,
        shopExperience,
      }
    ).filter((u) => u.type !== "product-gallery");

    for (const u of cmsUsages.slice(0, 3)) {
      warnings.push(`Shared with ${u.location} (removing here does not delete the underlying Media Library file).`);
    }

    return warnings;
  }, [
    itemToDelete,
    displayItems,
    activeFinish,
    slug,
    homepage,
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

  // --------------------------------------------------------------------------
  // ACTIONS: Reorder, Set Main, Delete
  // --------------------------------------------------------------------------
  const handleSetMain = (item: BuyGalleryItem) => {
    applyListMutation((list) => {
      const target = list.find((it) => it.id === item.id);
      const others = list.filter((it) => it.id !== item.id);
      return target ? [target, ...others] : list;
    });
    setStatusMessage(
      `Set "${item.title || item.alt || "Image"}" as the Main ${
        activeFinish === "all" ? "Buy Page" : activeFinish
      } image.`
    );
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    applyListMutation((list) => {
      const items = [...list];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= items.length) return items;
      const temp = items[index];
      items[index] = items[targetIndex];
      items[targetIndex] = temp;
      return items;
    });
  };

  const handleConfirmDelete = () => {
    if (!itemToDelete) return;
    applyListMutation((list) => list.filter((it) => it.id !== itemToDelete.id));
    setStatusMessage("Image removed from gallery draft.");
    setItemToDelete(null);
  };

  const handleRestorePreviousImage = (item: BuyGalleryItem) => {
    if (!item.previousSrc) return;
    const prevSrc = item.previousSrc;
    const prevPres = item.previousImagePresentation;
    applyListMutation((list) =>
      list.map((it) =>
        it.id === item.id
          ? {
              ...it,
              src: prevSrc,
              imagePresentation: prevPres,
              previousSrc: it.src,
              previousImagePresentation: it.imagePresentation,
              uploadedAt: new Date().toISOString(),
            }
          : it
      )
    );
    setAutoMatchNotice(null);
    setStatusMessage(`Restored previous image for "${item.title || item.alt || "Gallery Photo"}".`);
  };

  // --------------------------------------------------------------------------
  // ACTIONS: File Upload (supports single or multi-file per colour!) & Media Library
  // --------------------------------------------------------------------------
  const handleFileUpload = async (files: FileList | null, replaceTarget?: BuyGalleryItem) => {
    if (!files || files.length === 0) return;
    const fileList = replaceTarget ? [files[0]] : Array.from(files);

    for (const f of fileList) {
      try {
        await validateImageUploadFile(f, { label: `"${f.name}"` });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Please select JPG, PNG, WebP, or AVIF image files under 5MB.");
        return;
      }
    }

    const destinationLabel = `${product.name}${activeFinish !== "all" ? ` (${activeFinish})` : ""} ${isUkUsed ? "UK Used" : "Brand New"} Buy Page Stage`;
    const assignmentVariantIds = getTargetVariantIds();
    if (assignmentVariantIds.length === 0 && !isStandaloneUkUsed) {
      setErrorMessage("Add or select a recorded variant in this condition lane before assigning an image.");
      return;
    }

    try {
      setUploading(true);
      setErrorMessage(null);
      setAutoMatchNotice(null);
      setUploadProgress(15);

      if (replaceTarget) {
        const file = fileList[0];
        const onProgress = (progress: number) => setUploadProgress(progress);
        const uploaded = isUkUsed
          ? await uploadUkUsedProductImage(file, slug, onProgress)
          : await uploadProductImage(file, slug, onProgress);
        let matchedPresentation = replaceTarget.imagePresentation;
        try {
          const autoMatch = await autoMatchUploadedImageInBrowser({
            file,
            imageUrl: uploaded.src,
            sectionBackground: "#f5f5f7",
            destinationLabel,
            previousPresentation: replaceTarget.imagePresentation,
          });
          matchedPresentation = autoMatch.nextPresentation;
          setAutoMatchNotice(autoMatch.plan);
        } catch {
          // Non-blocking: upload remains intact even if canvas analysis is unavailable
        }
        applyListMutation((list) =>
          list.map((it) =>
            it.id === replaceTarget.id
              ? {
                  ...it,
                  previousSrc: it.src,
                  previousImagePresentation: it.imagePresentation,
                  src: uploaded.src,
                  imagePresentation: matchedPresentation,
                  conditionLane: activeLane,
                  variantIds: assignmentVariantIds.length > 0 ? assignmentVariantIds : undefined,
                  uploadedAt: new Date().toISOString(),
                }
              : it
          )
        );
        setStatusMessage("Image replaced with automatic background matching. Previous image can be restored anytime.");
        setItemToReplace(null);
      } else {
        const uploadedItems: BuyGalleryItem[] = [];
        let notablePlan: AutoBackgroundMatchPlan | null = null;
        for (let i = 0; i < fileList.length; i += 1) {
          const f = fileList[i];
          const onProgress = (progress: number) => {
            const overall = Math.round(((i + progress / 100) / fileList.length) * 100);
            setUploadProgress(overall);
          };
          const uploaded = isUkUsed
            ? await uploadUkUsedProductImage(f, slug, onProgress)
            : await uploadProductImage(f, slug, onProgress);
          let matchedPresentation = undefined;
          try {
            const autoMatch = await autoMatchUploadedImageInBrowser({
              file: f,
              imageUrl: uploaded.src,
              sectionBackground: "#f5f5f7",
              destinationLabel,
            });
            matchedPresentation = autoMatch.nextPresentation;
            if (!notablePlan || autoMatch.plan.mismatchDetected) {
              notablePlan = autoMatch.plan;
            }
          } catch {
            // Non-blocking
          }
          uploadedItems.push({
            id: `${slug}-${activeFinish !== "all" ? normalizeColorKey(activeFinish) : "custom"}-${Date.now()}-${i}`,
            src: uploaded.src,
            alt:
              uploaded.alt ||
              `${product.name}${activeFinish !== "all" ? ` in ${activeFinish}` : ""} view ${displayItems.length + i + 1}`,
            title:
              activeFinish !== "all"
                ? `${activeFinish} — Photo ${displayItems.length + i + 1}`
                : `Gallery Photo ${displayItems.length + i + 1}`,
            position: displayItems.length + i,
            isMain: displayItems.length === 0 && i === 0,
            colorFinish: activeFinish !== "all" ? activeFinish : undefined,
            colorVariantId: activeColorVariantId,
            conditionLane: activeLane,
            variantIds: assignmentVariantIds.length > 0 ? assignmentVariantIds : undefined,
            imagePresentation: matchedPresentation,
            uploadedAt: new Date().toISOString(),
          });
        }

        if (notablePlan) {
          setAutoMatchNotice(notablePlan);
        }
        applyListMutation((list) => [...list, ...uploadedItems]);
        setStatusMessage(
          `Added ${uploadedItems.length} ${uploadedItems.length === 1 ? "image" : "images"} to ${
            activeFinish !== "all" ? `${activeFinish} colour gallery` : "gallery draft"
          }.`
        );
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleMediaSelect = async (item: MediaItem) => {
    const isUkAsset = isVerifiedUkUsedMediaItem(item);
    if ((isUkUsed && !isUkAsset) || (!isUkUsed && isUkAsset)) {
      setErrorMessage("The selected Media Library asset does not match the chosen condition lane. Use a condition-specific upload or a matching asset.");
      return;
    }
    const assignmentVariantIds = getTargetVariantIds();
    if (assignmentVariantIds.length === 0 && !isStandaloneUkUsed) {
      setErrorMessage("Add or select a recorded variant in this condition lane before assigning an image.");
      return;
    }
    const destinationLabel = `${product.name}${activeFinish !== "all" ? ` (${activeFinish})` : ""} ${isUkUsed ? "UK Used" : "Brand New"} Buy Page Stage`;
    let matchedPresentation = undefined;
    try {
      const autoMatch = await autoMatchUploadedImageInBrowser({
        imageUrl: item.url,
        sectionBackground: "#f5f5f7",
        destinationLabel,
        previousPresentation: mediaPickerMode === "replace" ? itemToReplace?.imagePresentation : undefined,
      });
      matchedPresentation = autoMatch.nextPresentation;
      setAutoMatchNotice(autoMatch.plan);
    } catch {
      // Non-blocking
    }

    if (mediaPickerMode === "replace" && itemToReplace) {
      applyListMutation((list) =>
        list.map((it) =>
          it.id === itemToReplace.id
            ? {
                ...it,
                previousSrc: it.src,
                previousImagePresentation: it.imagePresentation,
                src: item.url,
                alt: item.alt || it.alt,
                title: item.title || it.title,
                imagePresentation: matchedPresentation ?? it.imagePresentation,
                conditionLane: activeLane,
                variantIds: assignmentVariantIds.length > 0 ? assignmentVariantIds : undefined,
                uploadedAt: new Date().toISOString(),
              }
            : it
        )
      );
      setStatusMessage("Replaced image with Media Library asset. Previous image can be restored anytime.");
      setItemToReplace(null);
    } else {
      const newItem: BuyGalleryItem = {
        id: `${slug}-media-${item.id || Date.now()}`,
        src: item.url,
        alt: item.alt || `${product.name}${activeFinish !== "all" ? ` in ${activeFinish}` : ""} view`,
        title:
          item.title ||
          (activeFinish !== "all"
            ? `${activeFinish} — Photo ${displayItems.length + 1}`
            : `Gallery Photo ${displayItems.length + 1}`),
        position: displayItems.length,
        isMain: displayItems.length === 0,
        colorFinish: activeFinish !== "all" ? activeFinish : undefined,
        colorVariantId: activeColorVariantId,
        conditionLane: activeLane,
        variantIds: assignmentVariantIds.length > 0 ? assignmentVariantIds : undefined,
        imagePresentation: matchedPresentation,
        uploadedAt: new Date().toISOString(),
      };

      applyListMutation((list) => [...list, newItem]);
      setStatusMessage(
        `Added image from Media Library${activeFinish !== "all" ? ` to ${activeFinish}` : ""}.`
      );
    }

    setShowMediaPicker(false);
  };

  const handleSaveItemEdit = () => {
    if (!itemToEdit) return;
    const targetFinish = itemToEdit.colorFinish || undefined;
    const targetCvId = targetFinish ? buildColorVariantId(slug, targetFinish) : undefined;
    const updatedItem: BuyGalleryItem = {
      ...itemToEdit,
      conditionLane: activeLane,
      colorFinish: targetFinish,
      colorVariantId: targetCvId,
    };

    // If colour assignment changed, move item cleanly between universal & target colour map
    const currentFinishScope = activeFinish === "all" ? undefined : activeFinish;
    if (
      (targetFinish || "").toLowerCase() !== (currentFinishScope || "").toLowerCase()
    ) {
      setGallery((prev) => {
        const nextCvMap = { ...(prev.colorVariantGalleries || {}) };
        const nextFinishMap = { ...(prev.finishItems || {}) };
        let nextUniversal = [...prev.items];

        // Remove from current scope
        if (currentFinishScope) {
          const oldCvId = buildColorVariantId(slug, currentFinishScope);
          const remaining = getDedicatedFinishItems(prev, slug, currentFinishScope).filter(
            (it) => it.id !== updatedItem.id
          );
          if (remaining.length > 0) {
            nextCvMap[oldCvId] = normalizeList(remaining, currentFinishScope, slug);
            nextFinishMap[currentFinishScope] = nextCvMap[oldCvId];
          } else {
            delete nextCvMap[oldCvId];
            delete nextFinishMap[currentFinishScope];
          }
        } else {
          nextUniversal = normalizeList(nextUniversal.filter((it) => it.id !== updatedItem.id));
        }

        // Insert into new scope
        if (targetFinish && targetCvId) {
          const existingTarget = getDedicatedFinishItems(prev, slug, targetFinish).filter(
            (it) => it.id !== updatedItem.id
          );
          const merged = normalizeList([...existingTarget, updatedItem], targetFinish, slug);
          nextCvMap[targetCvId] = merged;
          nextFinishMap[targetFinish] = merged;
        } else {
          nextUniversal = normalizeList([...nextUniversal, updatedItem]);
        }

        return {
          ...prev,
          productId: prev.productId || product.id,
          items: nextUniversal,
          colorVariantGalleries: Object.keys(nextCvMap).length > 0 ? nextCvMap : undefined,
          finishItems: Object.keys(nextFinishMap).length > 0 ? nextFinishMap : undefined,
          hasDraft: true,
          updatedAt: new Date().toISOString(),
        };
      });
    } else {
      applyListMutation((list) => list.map((it) => (it.id === updatedItem.id ? updatedItem : it)));
    }

    setItemToEdit(null);
    setStatusMessage("Image details updated.");
  };

  const handleConditionLaneChange = (nextLane: VariantConditionLane) => {
    if (nextLane === activeLane) return;
    if (gallery.hasDraft && !window.confirm("This gallery has unsaved changes. Save its draft before switching, or continue and discard those unsaved changes?")) return;
    setActiveLane(nextLane);
  };

  return (
    <div className="buy-gallery-manager" data-testid="buy-page-image-gallery">
      {/* 1. Header Toolbar */}
      <div className="buy-gallery-header">
        <div className="buy-gallery-title-group">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">Buy Page Image Gallery</h2>
            {availableConditionLanes.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                Image condition
                <select
                  data-testid="admin-gallery-condition-lane"
                  value={activeLane}
                  onChange={(event) => handleConditionLaneChange(event.target.value as VariantConditionLane)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1"
                >
                  {availableConditionLanes.map((lane) => (
                    <option key={lane} value={lane}>{lane === "uk-used" ? "UK Used" : "Brand New"}</option>
                  ))}
                </select>
              </label>
            )}
            {gallery.hasDraft ? (
              <span className="buy-gallery-status-badge is-draft">
                <AlertCircle size={12} />
                Draft Changes
              </span>
            ) : gallery.isPublished ? (
              <span className="buy-gallery-status-badge is-live">
                <Check size={12} />
                Published Live
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">
            Manage colour-specific and universal product galleries for {product.name}. Selecting a colour pill assigns uploaded photos exclusively to that colour variant.
          </p>
        </div>

        <div className="buy-gallery-actions">
          <a
            href={liveBuyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5"
            title="Preview on live public storefront"
          >
            <span>Live Buy Page</span>
            <ExternalLink size={13} />
          </a>

          <button
            type="button"
            onClick={() => {
              setPreviewColor(activeFinish !== "all" ? activeFinish : colorFinishes[0] || "");
              setPreviewIndex(0);
              setShowPreviewModal(true);
            }}
            className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5"
          >
            <Eye size={14} />
            <span>Preview Gallery</span>
          </button>

          {isUkUsed && (
            <button
              type="button"
              data-testid="review-clear-uk-used-image-assignments"
              onClick={() => setShowClearUkUsedReview(true)}
              disabled={ukUsedAssignmentReview.length === 0}
              className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5"
            >
              <Trash2 size={13} />
              <span>Review / clear UK Used assignments ({ukUsedAssignmentReview.length})</span>
            </button>
          )}

          {gallery.hasDraft && (
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5 text-slate-600"
            >
              <RotateCcw size={13} />
              <span>Discard Draft</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={saving || publishing}
            className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1.5 font-bold"
          >
            <Save size={14} />
            <span>{saving ? "Saving Draft..." : "Save Draft"}</span>
          </button>

          <button
            type="button"
            onClick={handlePublishLive}
            disabled={saving || publishing || uploading}
            className="admin-btn admin-btn-primary admin-btn-sm inline-flex items-center gap-1.5 font-bold shadow-sm"
          >
            <Send size={14} />
            <span>{publishing ? "Publishing Live..." : "Publish Gallery"}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
              title="Close Gallery Editor"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Notifications */}
      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {autoMatchNotice && (
        <div
          data-testid="buy-gallery-auto-match-notice"
          className={`p-3 rounded-xl text-xs flex items-start justify-between gap-3 border ${
            autoMatchNotice.mismatchDetected
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-sky-50 border-sky-200 text-sky-900"
          }`}
        >
          <div className="space-y-0.5">
            <p className="font-bold">Auto Background Match: {autoMatchNotice.summary}</p>
            <p className="opacity-90">
              {autoMatchNotice.detail}
              {autoMatchNotice.mismatchDetected
                ? " Click the Edit Details icon on the image card to preview a non-destructive transparent cutout."
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAutoMatchNotice(null)}
            className="p-1 rounded hover:bg-black/5 shrink-0"
            title="Dismiss notice"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 2. Color Finish Management & Missing Photo Readiness Bar */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Colour Variants &amp; Galleries
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                isUkUsed
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              {isUkUsed
                ? `UK Used Inventory (Isolated from Brand New · ${slug})`
                : `Brand New Inventory (Isolated from UK Used · ${slug})`}
            </span>
            {colorCoverage.totalColors > 0 && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  colorCoverage.hasAllDedicatedPhotos
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {colorCoverage.hasAllDedicatedPhotos
                  ? `All ${colorCoverage.totalColors} colours have photos`
                  : `${colorCoverage.coveredColors.length}/${colorCoverage.totalColors} colours covered · ${colorCoverage.missingColors.length} missing photos`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newColorInput}
              onChange={(e) => setNewColorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddColorFinish();
                }
              }}
              placeholder={hasMixedConditionLanes ? "Edit variant finish in Product Manager" : "Add colour (e.g. Sky Blue)"}
              disabled={hasMixedConditionLanes}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 min-w-[210px] sm:w-56 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              disabled={savingColors || hasMixedConditionLanes || !newColorInput.trim()}
              onClick={() => void handleAddColorFinish()}
              className="admin-btn admin-btn-secondary admin-btn-sm inline-flex items-center gap-1 text-xs"
            >
              <Plus size={13} />
              <span>Add Colour</span>
            </button>
          </div>
        </div>

        {colorCoverage.missingColors.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] text-amber-900">
            <strong>Missing colour photos flagged:</strong> {colorCoverage.missingColors.join(", ")}. Click each colour pill below to upload real photos (never CSS filters).
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
          <label htmlFor="buy-gallery-target-variant" className="font-semibold text-slate-700">Assign photos to</label>
          <select
            id="buy-gallery-target-variant"
            data-testid="admin-gallery-target-variant"
            value={targetVariantId}
            onChange={(event) => setTargetVariantId(event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1"
          >
            <option value="all">All recorded {isUkUsed ? "UK Used" : "Brand New"} variants in this finish</option>
            {laneVariants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.title || variant.id}{variant.storage ? ` · ${variant.storage}` : ""}{variant.finish ? ` · ${variant.finish}` : ""} · {variant.condition}
              </option>
            ))}
          </select>
          {laneVariants.length === 0 && !isStandaloneUkUsed && <span className="text-rose-700">No matching condition variants; add a classified variant before assigning photos.</span>}
          {isStandaloneUkUsed && <span className="text-amber-800">Standalone UK Used listing (no variants required).</span>}
        </div>

        <div className="buy-gallery-finish-bar">
          <button
            type="button"
            onClick={() => setActiveFinish("all")}
            className={`buy-gallery-finish-pill ${activeFinish === "all" ? "is-active" : ""}`}
          >
            <span>Universal Gallery ({gallery.items.length})</span>
          </button>
          {colorFinishes.map((fName) => {
            const opt = resolveColorOption(fName);
            const isAct = activeFinish.toLowerCase() === fName.toLowerCase();
            const count = finishCounts[fName] ?? 0;
            const hasAnyDedicated = colorCoverage.coveredColors.includes(fName);
            return (
              <button
                key={fName}
                type="button"
                data-testid={`admin-finish-pill-${normalizeColorKey(fName)}`}
                onClick={() => setActiveFinish(fName)}
                className={`buy-gallery-finish-pill ${isAct ? "is-active" : ""}`}
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/50 shadow-xs inline-block shrink-0"
                  style={{ backgroundColor: opt.hex }}
                />
                <span className="shrink-0">{opt.name}</span>
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                    count > 0 || hasAnyDedicated
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {count > 0 ? count : hasAnyDedicated ? "Studio" : "Needs Photo"}
                </span>
              </button>
            );
          })}
        </div>

        {activeFinish !== "all" && (
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <div>
              Editing dedicated gallery for <strong>{activeFinish}</strong>{" "}
              <code className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-500 border border-slate-200">
                {activeColorVariantId}
              </code>
              . Customers selecting <strong>{activeFinish}</strong> see ONLY this colour&apos;s verified photos.
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {renamingColor === activeFinish ? (
                <>
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-800 w-48 sm:w-56"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRenameColorFinish(activeFinish)}
                    className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingColor(null)}
                    className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={savingColors || managedColors.indexOf(activeFinish) <= 0}
                    onClick={() => void handleReorderColorFinish(activeFinish, -1)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    title="Move colour left"
                  >
                    ◀ Move
                  </button>
                  <button
                    type="button"
                    disabled={savingColors || managedColors.indexOf(activeFinish) >= managedColors.length - 1}
                    onClick={() => void handleReorderColorFinish(activeFinish, 1)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    title="Move colour right"
                  >
                    Move ▶
                  </button>
                  <button
                    type="button"
                    disabled={savingColors}
                    onClick={() => {
                      setRenamingColor(activeFinish);
                      setRenameDraft(activeFinish);
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    disabled={savingColors}
                    onClick={() => void handleRemoveColorFinish(activeFinish)}
                    className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Remove Colour
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Image Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">
            {activeFinish === "all"
              ? `Universal Gallery Images (${displayItems.length} photos)`
              : `${activeFinish} Gallery Images (${displayItems.length} photos)`}
          </span>
          <span className="text-[11px] text-slate-400">
            Image #1 serves as the primary hero and cart thumbnail for this {activeFinish === "all" ? "product" : "colour"}.
          </span>
        </div>

        <div className="buy-gallery-grid">
          {displayItems.map((item, index) => {
            const isMain = index === 0 || item.isMain;
            return (
              <div
                key={item.id}
                data-testid={`buy-gallery-card-${index}`}
                className={`buy-gallery-card ${isMain ? "is-main" : ""}`}
              >
                <div className="buy-gallery-img-container">
                  <span className="buy-gallery-pos-tag">#{index + 1}</span>
                  {isMain && (
                    <span className="buy-gallery-main-tag">
                      <Star size={11} fill="#ffffff" />
                      Main
                    </span>
                  )}
                  <img
                    src={resolveEffectiveImageUrl(item.src, item.imagePresentation)}
                    alt={item.alt || "Product gallery view"}
                    loading="lazy"
                  />
                </div>

                <div className="buy-gallery-card-body">
                  <h4 className="buy-gallery-card-title">{item.title || `Gallery Image #${index + 1}`}</h4>
                  <p className="buy-gallery-card-alt" title={item.alt}>
                    {item.alt || "No alt text assigned."}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {item.colorFinish && (
                      <span className="text-[10px] text-indigo-700 font-semibold bg-indigo-50 px-2 py-0.5 rounded">
                        Finish: {normalizeDisplayColorName(item.colorFinish)}
                      </span>
                    )}
                    {item.imagePresentation?.processedImageUrl && (
                      <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
                        Cutout Active
                      </span>
                    )}
                  </div>

                  <div className="buy-gallery-card-actions">
                    <div className="flex items-center gap-1">
                      {/* Set as Main */}
                      {!isMain && (
                        <button
                          type="button"
                          onClick={() => handleSetMain(item)}
                          className="buy-gallery-icon-btn"
                          title="Set as Main Primary Image"
                        >
                          <Star size={13} />
                        </button>
                      )}

                      {/* Move Left */}
                      {index > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMove(index, -1)}
                          className="buy-gallery-icon-btn"
                          title="Move Left / Earlier"
                        >
                          <ArrowLeft size={13} />
                        </button>
                      )}

                      {/* Move Right */}
                      {index < displayItems.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleMove(index, 1)}
                          className="buy-gallery-icon-btn"
                          title="Move Right / Later"
                        >
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {/* Restore Previous Image (non-destructive rollback) */}
                      {item.previousSrc && (
                        <button
                          type="button"
                          data-testid="buy-gallery-restore-prev"
                          onClick={() => handleRestorePreviousImage(item)}
                          className="buy-gallery-icon-btn"
                          title="Restore Previous Image"
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}

                      {/* Replace */}
                      <button
                        type="button"
                        onClick={() => setItemToReplace(item)}
                        className="buy-gallery-icon-btn"
                        title="Replace Image with new photo"
                      >
                        <RefreshCw size={13} />
                      </button>

                      {/* Edit Details */}
                      <button
                        type="button"
                        onClick={() => setItemToEdit(item)}
                        className="buy-gallery-icon-btn"
                        title="Edit Alt Text & Caption"
                      >
                        <Edit3 size={13} />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => setItemToDelete(item)}
                        className="buy-gallery-icon-btn is-danger"
                        title="Delete Image from Gallery"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add / Upload Dropzone Card */}
          <div className="buy-gallery-upload-card">
            <div className="buy-gallery-upload-icon">
              {uploading ? (
                <RefreshCw size={22} className="animate-spin text-[#d4af37]" />
              ) : (
                <ImagePlus size={22} />
              )}
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-800 block">
                {uploading
                  ? `Uploading (${uploadProgress}%)...`
                  : isUkUsed
                  ? activeFinish !== "all"
                    ? `Add ${activeFinish} UK Used Photos`
                    : "Add UK Used Product Photo"
                  : activeFinish !== "all"
                    ? `Add ${activeFinish} Photos`
                    : "Add Gallery Image"}
              </span>
              <span className="text-[11px] text-slate-400 block">
                Select 1 or multiple angles (JPG, PNG, WebP)
              </span>
            </div>

            <div className="flex flex-col gap-2 w-full max-w-[180px] pt-1">
              <label className="admin-btn admin-btn-primary admin-btn-sm text-xs cursor-pointer text-center">
                <span>Upload File(s)</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={uploading || !canAssignGalleryImages}
                  onChange={(e) => {
                    void handleFileUpload(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setMediaPickerMode("add");
                  setShowMediaPicker(true);
                }}
                className="admin-btn admin-btn-secondary admin-btn-sm text-xs"
              >
                Media Library
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 1: Delete Confirmation                                           */}
      {/* ---------------------------------------------------------------------- */}
      {showClearUkUsedReview && isUkUsed && (
        <div className="buy-gallery-modal-overlay" role="presentation" onClick={() => setShowClearUkUsedReview(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-uk-used-assignments-title"
            data-testid="clear-uk-used-assignments-preview"
            className="buy-gallery-modal-card max-w-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 id="clear-uk-used-assignments-title" className="text-base font-bold text-slate-900">Review UK Used image assignments</h3>
                <p className="mt-1 text-xs text-slate-600">{ukUsedAssignmentReview.length} unique image assignment{ukUsedAssignmentReview.length === 1 ? "" : "s"} are recorded for {product.name} in the UK Used lane.</p>
              </div>
              <button type="button" aria-label="Close UK Used assignment review" onClick={() => setShowClearUkUsedReview(false)} className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={17} /></button>
            </div>
            {ukUsedAssignmentReview.length > 0 ? (
              <div className="my-4 grid max-h-[55vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">
                {ukUsedAssignmentReview.map((entry) => (
                  <article key={entry.key} className="flex gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                    <img src={entry.src} alt={entry.alt} className="h-20 w-20 shrink-0 rounded object-cover bg-slate-50" />
                    <div className="min-w-0 text-xs">
                      <p className="break-all font-medium text-slate-800">{entry.src.split("?")[0].split("/").pop()}</p>
                      <ul className="mt-1 list-disc pl-4 text-slate-600">{entry.locations.map((location) => <li key={location}>{location}</li>)}</ul>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="my-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No UK Used image assignments were found for this product.</p>}
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Confirming stages an empty UK Used gallery draft. It does not delete Storage files, change product or variant records, or touch Brand New assignments. Save Draft or Publish Gallery is still required to persist this staged assignment change.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowClearUkUsedReview(false)} className="admin-btn admin-btn-secondary admin-btn-sm">Cancel</button>
              {ukUsedAssignmentReview.length > 0 && <button type="button" data-testid="confirm-stage-clear-uk-used-assignments" onClick={stageUkUsedAssignmentClear} className="admin-btn admin-btn-danger admin-btn-sm">Stage UK Used clear in draft</button>}
            </div>
          </section>
        </div>
      )}

      {itemToDelete && (
        <div className="buy-gallery-modal-overlay" onClick={() => setItemToDelete(null)}>
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-rose-600">
              <Trash2 size={24} />
              <h3 className="font-bold text-base text-slate-900">Delete Gallery Image?</h3>
            </div>
            <div className="w-full h-36 bg-slate-50 border border-slate-200 rounded-xl p-2 flex items-center justify-center">
              <img
                src={itemToDelete.src}
                alt={itemToDelete.alt}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove this image from{" "}
              <strong>
                {activeFinish === "all"
                  ? `${product.name} Universal Gallery`
                  : `${product.name} (${activeFinish})`}
              </strong>
              ? It will be removed from your draft immediately and updated on the live storefront when
              you click <strong>Publish Gallery</strong>. The underlying asset remains safe in your
              Media Library.
            </p>
            {deleteUsageWarnings.length > 0 && (
              <div
                data-testid="buy-gallery-delete-usage-warnings"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>Usage &amp; Safety Check</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-900/90">
                  {deleteUsageWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="admin-btn admin-btn-secondary admin-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="admin-btn admin-btn-danger admin-btn-sm"
              >
                Delete Image
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 2: Replace Image                                                 */}
      {/* ---------------------------------------------------------------------- */}
      {itemToReplace && (
        <div className="buy-gallery-modal-overlay" onClick={() => setItemToReplace(null)}>
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <RefreshCw size={18} className="text-[#d4af37]" />
                Replace Gallery Image
              </h3>
              <button
                type="button"
                onClick={() => setItemToReplace(null)}
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center gap-4 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="w-20 h-20 bg-white border border-slate-200 rounded-lg p-1 flex items-center justify-center shrink-0">
                <img
                  src={itemToReplace.src}
                  alt={itemToReplace.alt}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="text-xs space-y-1 min-w-0">
                <span className="font-bold text-slate-800 block truncate">
                  Current: {itemToReplace.title || "Photo"}
                </span>
                <span className="text-slate-500 block truncate">Position: #{itemToReplace.position + 1}</span>
                <span className="text-[11px] text-slate-400">
                  The replacement image will occupy this exact same position in the gallery.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <label className="p-4 rounded-xl border-2 border-dashed border-slate-200 hover:border-[#d4af37] bg-white flex flex-col items-center justify-center gap-2 cursor-pointer text-center">
                <ImagePlus size={24} className="text-[#d4af37]" />
                <span className="text-xs font-bold text-slate-800">Upload New Photo</span>
                <span className="text-[10px] text-slate-400">JPG, PNG, WebP</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={uploading}
                  onChange={(e) => {
                    void handleFileUpload(e.target.files, itemToReplace);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setMediaPickerMode("replace");
                  setShowMediaPicker(true);
                }}
                className="p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white flex flex-col items-center justify-center gap-2 text-center"
              >
                <ImageIcon size={24} className="text-indigo-600" />
                <span className="text-xs font-bold text-slate-800">Choose from Media Library</span>
                <span className="text-[10px] text-slate-400">Pick existing asset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 3: Edit Details                                                  */}
      {/* ---------------------------------------------------------------------- */}
      {itemToEdit && (
        <div className="buy-gallery-modal-overlay" onClick={() => setItemToEdit(null)}>
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Edit3 size={18} className="text-[#d4af37]" />
                Edit Image Details
              </h3>
              <button
                type="button"
                onClick={() => setItemToEdit(null)}
                className="p-1 text-slate-400 hover:text-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="w-full h-32 bg-slate-50 border border-slate-200 rounded-xl p-2 flex items-center justify-center">
              <img
                src={itemToEdit.src}
                alt={itemToEdit.alt}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Image Title / Caption</label>
                <input
                  type="text"
                  value={itemToEdit.title || ""}
                  onChange={(e) => setItemToEdit({ ...itemToEdit, title: e.target.value })}
                  placeholder="e.g. Contoured Profile on White"
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Accessibility Alt Text</label>
                <input
                  type="text"
                  value={itemToEdit.alt || ""}
                  onChange={(e) => setItemToEdit({ ...itemToEdit, alt: e.target.value })}
                  placeholder="e.g. Apple Watch Series 12 Jet Black profile"
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </div>

              {colorFinishes.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Colour Variant Assignment</label>
                  <select
                    value={itemToEdit.colorFinish || ""}
                    onChange={(e) =>
                      setItemToEdit({ ...itemToEdit, colorFinish: e.target.value || undefined })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Universal / Fallback for Unassigned Colours</option>
                    {colorFinishes.map((fName) => (
                      <option key={fName} value={fName}>
                        {fName} Only ({buildColorVariantId(slug, fName)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <AdminImagePresentationControls
                slotId={`buy-gallery-${slug}-${itemToEdit.id}`}
                imageUrl={itemToEdit.src}
                value={itemToEdit.imagePresentation}
                preset="product"
                defaultFit="contain"
                sectionBackground="#f5f5f7"
                label="Product Image Scale, Framing & Background"
                onChange={(nextPres) =>
                  setItemToEdit({ ...itemToEdit, imagePresentation: nextPres })
                }
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setItemToEdit(null)}
                className="admin-btn admin-btn-secondary admin-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveItemEdit}
                className="admin-btn admin-btn-primary admin-btn-sm"
              >
                Save Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 4: Desktop & Mobile Interactive Preview (with Live Colour Switcher) */}
      {/* ---------------------------------------------------------------------- */}
      {showPreviewModal && (
        <div className="buy-gallery-modal-overlay" onClick={() => setShowPreviewModal(false)}>
          <div className="buy-gallery-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="buy-gallery-modal-header">
              <div className="flex items-center gap-3">
                <Eye size={18} className="text-[#d4af37]" />
                <h3 className="font-bold text-base text-slate-900">
                  Buy Page Gallery Preview — {product.name}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={`px-3 py-1 text-xs font-bold rounded-md flex items-center gap-1.5 transition-colors ${
                      previewViewport === "desktop"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <Monitor size={14} />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={`px-3 py-1 text-xs font-bold rounded-md flex items-center gap-1.5 transition-colors ${
                      previewViewport === "mobile"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <Smartphone size={14} />
                    <span>Mobile</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-800"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {colorFinishes.length > 0 && (
              <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                  Test Colour Switching:
                </span>
                {colorFinishes.map((fName) => {
                  const opt = resolveColorOption(fName);
                  const isAct = (previewColor || colorFinishes[0]).toLowerCase() === fName.toLowerCase();
                  return (
                    <button
                      key={`preview-${fName}`}
                      type="button"
                      onClick={() => {
                        setPreviewColor(fName);
                        setPreviewIndex(0);
                      }}
                      className={`buy-gallery-finish-pill ${isAct ? "is-active" : ""}`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 inline-block shrink-0"
                        style={{ backgroundColor: opt.hex }}
                      />
                      <span className="shrink-0">{opt.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="buy-gallery-modal-body bg-slate-100">
              <div
                className={
                  previewViewport === "desktop"
                    ? "buy-gallery-preview-stage-desktop"
                    : "buy-gallery-preview-stage-mobile"
                }
              >
                <SwipeableProductGallery
                  images={previewResolved.images.map((it) => ({
                    src: it.src,
                    alt: it.alt,
                    imagePresentation: it.imagePresentation,
                  }))}
                  activeIndex={previewIndex}
                  onSelectIndex={setPreviewIndex}
                  productName={product.name}
                  showThumbnails={false}
                  showDots={true}
                  activeColorKey={previewResolved.colorVariantId}
                  activeColorLabel={previewColor || colorFinishes[0] || undefined}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 5: Media Library Picker                                          */}
      {/* ---------------------------------------------------------------------- */}
      {showMediaPicker && (
        <div className="buy-gallery-modal-overlay" onClick={() => setShowMediaPicker(false)}>
          <div
            className="w-[96vw] max-w-[1440px] h-[88vh] bg-white rounded-2xl shadow-2xl p-6 flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <ImageIcon size={18} className="text-[#d4af37]" />
                Select {isUkUsed ? "UK Used" : "Brand New"} Photo from Media Library
              </h3>
              <button
                type="button"
                onClick={() => setShowMediaPicker(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              <AdminMediaLibrary
                isPicker
                conditionLane={activeLane}
                onSelect={(asset: MediaItem) => {
                  void handleMediaSelect(asset);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
