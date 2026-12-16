import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAdminAuth } from "../../admin/AdminAuth";
import { AdminMediaLibrary } from "./AdminMediaLibrary";
import { AdminBuyPageGallery } from "../../components/admin/AdminBuyPageGallery";
import { AdminImagePresentationControls } from "../../components/admin/AdminImagePresentationControls";
import { autoMatchUploadedImageInBrowser } from "../../cms/autoBackgroundMatch";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
} from "../../cms/imagePresentation";
import type { MediaItem } from "../../cms/types";
import { useProductCatalog } from "../../catalog/ProductCatalogContext";
import { getProductRam, withProductRam } from "../../catalog/catalogueDiscovery";
import {
  categories,
  createProductSlug,
  getPrimaryImage,
  isProductImageEligible,
  normalizeProduct,
  productConditions,
  stockStatuses,
} from "../../catalog/productCatalog";
import { getBrandOptions } from "../../catalog/storefrontTaxonomy";
import { getBuyConfigurationError, getProductPurchaseAction, withProductPurchaseAction, type ProductPurchaseAction } from "../../catalog/productPurchaseAction";
import { deleteProductVariant, getProductSectionFallback, uploadProductImage, upsertProductVariants } from "../../catalog/supabaseProductRepository";
import { getPublishedBuyGallerySync } from "../../cms/buyGalleryRepository";
import { resolveColorGallery } from "../../utils/productColorGallery";
import {
  buildIsolatedCounterpartDraft,
  findConditionCounterpart,
  getConditionGradingNote,
  getProductConditionLane,
  withConditionGradingNote,
  withInventoryLaneTag,
  type InventoryConditionLane,
} from "../../catalog/conditionIsolation";
import { getProductFamilyMembership, withProductFamilyMembership } from "../../catalog/productFamilyMembership";
import { isIphoneUkUsedGeneration } from "../../catalog/shopClassification";
import type { MainWebsiteSection, Product, ProductImage, ProductVariant } from "../../types/product";
import { formatGhs } from "../../utils/format";
import {
  hasOwnerUploadedProductImages,
  isUsedProductCondition,
  resolveAdminProductImage,
} from "../../utils/productImages";
import { normalizeColorList, normalizeDisplayColorName, resolveColorOption } from "../../utils/productColors";

const listToText = (items?: string[]) => (items ?? []).join("\n");
const textToList = (value: string) =>
  value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);

interface ProductFormState {
  id: string;
  slug: string;
  name: string;
  category: Product["category"];
  subcategory: string;
  mainWebsiteSection: MainWebsiteSection;
  brand: Product["brand"];
  model: string;
  generation: string;
  condition: Product["condition"];
  inventoryLane: InventoryConditionLane;
  productFamily: string;
  conditionGradingNote: string;
  price: string;
  previousPrice: string;
  priceOnRequest: boolean;
  purchaseAction: ProductPurchaseAction;
  stockQuantity: string;
  stockStatus: Product["stockStatus"];
  storage: string;
  ram: string;
  colors: string;
  defaultColor: string;
  colorImages: Record<string, string>;
  batteryHealth: string;
  warranty: string;
  shortDescription: string;
  description: string;
  specifications: string;
  includedItems: string;
  deliveryInfo: string;
  images: ProductImage[];
  primaryImageIndex: number;
  featured: boolean;
  newArrival: boolean;
  popular: boolean;
  available: boolean;
  archived: boolean;
  homeViewShopFeatured: boolean;
  createdAt?: string;
}

export const productToForm = (product: Product): ProductFormState => ({
  id: product.id,
  slug: product.slug,
  name: product.name,
  category: product.category,
  subcategory: product.subcategory ?? "",
  mainWebsiteSection: product.mainWebsiteSection ?? getProductSectionFallback(product),
  brand: product.brand,
  model: product.model,
  generation: product.generation ?? "",
  condition: product.condition,
  inventoryLane: getProductConditionLane(product),
  productFamily: getProductFamilyMembership(product)?.label ?? "",
  conditionGradingNote: getConditionGradingNote(product.specifications ?? product.specs),
  price: String(product.price),
  previousPrice:
    product.previousPrice || product.oldPrice
      ? String(product.previousPrice ?? product.oldPrice)
      : "",
  priceOnRequest: product.priceOnRequest ?? false,
  purchaseAction: getProductPurchaseAction(product),
  stockQuantity: String(product.stockQuantity),
  stockStatus: product.stockStatus,
  storage: listToText(product.storage),
  ram: getProductRam(product),
  colors: listToText(normalizeColorList(product.colors)),
  defaultColor:
    normalizeDisplayColorName(product.defaultColor) ||
    normalizeColorList(product.colors)[0] ||
    "",
  colorImages: product.colorImages ?? {},
  batteryHealth: product.batteryHealth ?? "",
  warranty: product.warranty ?? product.warrantyInfo ?? "",
  shortDescription: product.shortDescription ?? "",
  description: product.description,
  specifications: listToText(product.specifications ?? product.specs),
  includedItems: listToText(product.includedItems ?? product.box),
  deliveryInfo: product.deliveryInfo ?? product.deliveryNote ?? "",
  images: product.images,
  primaryImageIndex: product.primaryImageIndex ?? 0,
  featured: product.featured ?? product.isFeatured ?? false,
  newArrival: product.newArrival ?? product.isNewArrival ?? false,
  popular: product.popular ?? product.isPopular ?? false,
  available: product.available ?? true,
  archived: product.archived ?? false,
  homeViewShopFeatured: Boolean(
    (product.tags || []).some((t) => t.trim().toLowerCase() === "home-view-shop")
  ),
  createdAt: product.createdAt,
});

export function AdminProductManager() {
  const { session } = useAdminAuth();
  const {
    products,
    saveProduct,
    archiveProduct,
    deleteProduct,
    markSold,
    markOutOfStock,
    resetToSeedCatalog,
    createDraftProduct,
    backendStatus,
    loading,
    error,
    refreshProducts,
  } = useProductCatalog();

  const [searchParams, setSearchParams] = useSearchParams();
  const [statusTab, setStatusTab] = useState<"all" | "published" | "drafts" | "archived">(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "published" || tabParam === "drafts" || tabParam === "archived") return tabParam;
    if (searchParams.get("view") === "maintenance") return "drafts";
    return "all";
  });
  const [query, setQuery] = useState(searchParams.get("search") ?? "");
  const [brand, setBrand] = useState("All");
  const [section, setSection] = useState("All");
  const [category, setCategory] = useState("All");
  const [conditionLaneFilter, setConditionLaneFilter] = useState<"all" | InventoryConditionLane>(() => {
    const laneParam = searchParams.get("lane");
    if (laneParam === "brand-new" || laneParam === "uk-used") return laneParam;
    return "all";
  });
  const [condition, setCondition] = useState("All");
  const [stock, setStock] = useState(searchParams.get("stock") ?? "All");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;

  const handleSelectStatusTab = (tab: "all" | "published" | "drafts" | "archived") => {
    setStatusTab(tab);
    setCurrentPage(1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === "all") next.delete("tab");
      else next.set("tab", tab);
      next.delete("view");
      return next;
    });
  };

  // Auto-open Add Product drawer if triggered from quick actions (?action=new)
  useEffect(() => {
    if (searchParams.get("action") === "new") {
      startAdd();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("action");
        return next;
      });
    }
  }, [searchParams]);

  useEffect(() => {
    setCurrentPage(1);
  }, [query, brand, section, category, condition, conditionLaneFilter, stock, statusTab]);

  const [editing, setEditing] = useState<ProductFormState | null>(null);
  const [editorTab, setEditorTab] = useState<"details" | "buy-gallery">("details");
  const [pendingEditorTarget, setPendingEditorTarget] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishingLive, setPublishingLive] = useState(false);
  const [publishedSuccessInfo, setPublishedSuccessInfo] = useState<{ name: string; slug: string } | null>(null);

  // Confirmation dialog modal state
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    actionLabel: string;
    isDanger: boolean;
    onConfirm: () => Promise<void>;
  }>({
    open: false,
    title: "",
    description: "",
    actionLabel: "",
    isDanger: false,
    onConfirm: async () => {},
  });

  const editorRef = useRef<HTMLDivElement>(null);
  const productNameRef = useRef<HTMLInputElement>(null);
  const brandOptions = useMemo(
    () => getBrandOptions(products, editing?.brand),
    [editing?.brand, products]
  );

  // Authoritative catalogue metrics (storefront vs safely preserved archive)
  const storeCounts = useMemo(() => {
    const published = products.filter(
      (p) => !p.archived && p.available !== false
    );
    const drafts = products.filter(
      (p) => !p.archived && p.available === false
    );
    const archived = products.filter(
      (p) => Boolean(p.archived)
    );
    const all = products.filter(
      (p) => !p.archived
    );
    const brandNewTotal = all.filter((p) => getProductConditionLane(p) === "brand-new").length;
    const ukUsedTotal = all.filter((p) => getProductConditionLane(p) === "uk-used").length;

    const inStock = published.filter(
      (p) => p.stockStatus === "In Stock" && p.stockQuantity > 0
    ).length;
    const lowStock = published.filter(
      (p) => p.stockStatus === "Low Stock" || (p.stockQuantity > 0 && p.stockQuantity <= 3)
    ).length;
    const outOfStock = published.filter(
      (p) => ["Out of Stock", "Sold"].includes(p.stockStatus) || p.stockQuantity <= 0
    ).length;

    let missingImages = 0;
    products.forEach((p) => {
      if (!isProductImageEligible(p)) {
        missingImages++;
      }
    });

    return {
      allTotal: all.length,
      brandNewTotal,
      ukUsedTotal,
      publishedTotal: published.length,
      draftsTotal: drafts.length,
      archivedTotal: archived.length,
      inStock,
      lowStock,
      outOfStock,
      missingImages,
      total: products.length,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return products.filter((product) => {
      const isArchived = Boolean(product.archived);
      const isAvailable = product.available !== false;

      if (statusTab === "published" && (isArchived || !isAvailable)) return false;
      if (statusTab === "drafts" && (isArchived || isAvailable)) return false;
      if (statusTab === "archived" && !isArchived) return false;
      if (statusTab === "all" && isArchived) return false;

      const searchable = [
        product.name,
        product.slug,
        product.model,
        product.brand,
        product.mainWebsiteSection ?? "",
        product.category,
        product.subcategory ?? "",
        product.condition,
        product.stockStatus,
        ...(product.tags ?? []),
        ...(product.variants?.flatMap((v) => [v.title, v.sku || "", v.storage || ""]) ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return (
        terms.every((term) => searchable.includes(term)) &&
        (brand === "All" || product.brand === brand) &&
        (section === "All" || (product.mainWebsiteSection ?? getProductSectionFallback(product)) === section) &&
        (category === "All" || product.category === category) &&
        (conditionLaneFilter === "all" || getProductConditionLane(product) === conditionLaneFilter) &&
        (condition === "All" || product.condition === condition) &&
        (stock === "All" || product.stockStatus === stock)
      );
    });
  }, [brand, section, category, condition, conditionLaneFilter, statusTab, products, query, stock]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  useLayoutEffect(() => {
    if (!pendingEditorTarget) return;
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setPendingEditorTarget(null);
  }, [pendingEditorTarget]);

  // Focus product name and lock body scroll when drawer opens; handle Escape key
  useEffect(() => {
    if (!editing) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditing(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      productNameRef.current?.focus();
    }, 60);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [editing?.id]);

  const startAdd = (presetLane: InventoryConditionLane = "brand-new") => {
    setMessage("");
    setActionError("");
    setPublishedSuccessInfo(null);
    setEditorTab("details");
    const empty = createDraftProduct();
    const isUk = presetLane === "uk-used";
    const draft = productToForm({
      ...empty,
      condition: isUk ? "UK Used" : "Brand New",
      batteryHealth: isUk ? "90%+ Verified in Accra" : "100% Factory Sealed",
      warranty: isUk
        ? "3-Month Buy & Sell GH Inspection Warranty"
        : "1-Year Apple Limited Warranty",
      tags: withInventoryLaneTag(empty.tags, presetLane),
      available: true,
    });
    draft.inventoryLane = presetLane;
    draft.purchaseAction = "buy";
    setEditing(draft);
    setPendingEditorTarget(draft.id);
  };

  const startCreateCounterpart = (sourceProduct: Product, targetLane: InventoryConditionLane) => {
    setMessage("");
    setActionError("");
    setPublishedSuccessInfo(null);
    setEditorTab("details");
    const draftProduct = buildIsolatedCounterpartDraft(sourceProduct, targetLane, products);
    const formState = productToForm(draftProduct);
    formState.inventoryLane = targetLane;
    setEditing(formState);
    setMessage(
      `Created isolated ${targetLane === "uk-used" ? "UK Used" : "Brand New"} draft listing (${draftProduct.slug}). Set its independent price, stock, and gallery below — the original ${
        targetLane === "uk-used" ? "Brand New" : "UK Used"
      } listing remains untouched.`
    );
    setPendingEditorTarget(draftProduct.id);
  };

  const startEdit = (product: Product) => {
    setMessage("");
    setActionError("");
    setPublishedSuccessInfo(null);
    setEditorTab("details");
    setEditing(productToForm(product));
    setPendingEditorTarget(product.id);
  };

  const startBuyGallery = (product: Product) => {
    setMessage("");
    setActionError("");
    setPublishedSuccessInfo(null);
    setEditorTab("buy-gallery");
    setEditing(productToForm(product));
    setPendingEditorTarget(product.id);
  };

  const runAction = async (action: () => Promise<void>, success: string) => {
    setActionError("");
    try {
      await action();
      setMessage(success);
    } catch (actionFailure) {
      setActionError(
        actionFailure instanceof Error
          ? actionFailure.message
          : "Action failed. Check Supabase permissions and try again."
      );
    }
  };

  const handleSaveDraft = async () => {
    if (!editing || savingDraft || publishingLive) return;
    setActionError("");
    setMessage("");
    setPublishedSuccessInfo(null);

    const trimmedName = editing.name.trim();
    if (!trimmedName) {
      setActionError("Enter the device name before saving draft.");
      return;
    }
    const trimmedBrand = editing.brand.trim();
    if (!trimmedBrand) {
      setActionError("Enter the product brand before saving draft.");
      return;
    }

    setSavingDraft(true);
    try {
      const draftForm: ProductFormState = {
        ...editing,
        name: trimmedName,
        brand: trimmedBrand,
        model: editing.model.trim(),
        available: false,
        archived: false,
      };
      const normalized = formToProduct(draftForm, products);
      normalized.available = false;
      normalized.archived = false;

      const saved = await saveProduct(normalized);
      setEditing(productToForm(saved));
      setMessage(`"${saved.name}" saved as draft. You can access and publish it anytime under the Drafts tab.`);
      setStatusTab("drafts");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishLive = async () => {
    if (!editing || savingDraft || publishingLive) return;
    setActionError("");
    setMessage("");
    setPublishedSuccessInfo(null);

    const trimmedName = editing.name.trim();
    if (!trimmedName) {
      setActionError("Enter the device name before publishing live.");
      return;
    }
    const trimmedBrand = editing.brand.trim();
    if (!trimmedBrand) {
      setActionError("Enter the product brand before publishing live.");
      return;
    }

    const publishForm: ProductFormState = {
      ...editing,
      name: trimmedName,
      brand: trimmedBrand,
      model: editing.model.trim(),
      available: true,
      archived: false,
    };
    const normalized = formToProduct(publishForm, products);
    normalized.available = true;
    normalized.archived = false;

    // Validate pricing & inventory
    if (editing.purchaseAction === "buy") {
      const variants = normalized.variants ?? [];
      const activeVariants = variants.filter((v) => v.available !== false);
      const totalVarStock = activeVariants.reduce((s, v) => s + (v.stockQuantity ?? 0), 0);
      const effectiveStock = normalized.stockQuantity > 0 ? normalized.stockQuantity : totalVarStock;
      const activePriced = activeVariants.filter((v) => v.price > 0);
      const minVarPrice = activePriced.length > 0 ? Math.min(...activePriced.map((v) => v.price)) : 0;
      const effectivePrice = normalized.price > 0 ? normalized.price : minVarPrice;

      if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
        setActionError("Direct checkout (Buy action) requires a confirmed price greater than GH₵0. If pricing is unconfirmed, select 'Contact for Price' or 'WhatsApp Enquiry' or click 'Save Draft'.");
        return;
      }
      if (effectiveStock <= 0) {
        setActionError("Direct checkout (Buy action) requires available stock (quantity > 0). If out of stock, adjust inventory, change purchase action, or click 'Save Draft'.");
        return;
      }
      const purchaseError = getBuyConfigurationError(normalized);
      if (purchaseError) {
        setActionError(purchaseError);
        return;
      }
    } else if (!normalized.priceOnRequest && (!Number.isFinite(normalized.price) || normalized.price <= 0)) {
      setActionError("Enter a confirmed Ghana Cedi price greater than GH₵0, or turn on 'Contact for Price' before publishing.");
      return;
    }

    // Image validation
    if (isUsedProductCondition(normalized.condition)) {
      if (!hasOwnerUploadedProductImages(normalized)) {
        setActionError("Used devices require genuine photographs of the actual unit uploaded before they can be published live to the storefront. Click 'Save Draft' to save your work while uploading photos.");
        return;
      }
    } else {
      if (!isProductImageEligible(normalized)) {
        setActionError("This product requires an approved, clean product image before it can be published live to the storefront. Attach an image or click 'Save Draft' to save your work.");
        return;
      }
    }

    if (normalized.stockQuantity > 0 && normalized.stockStatus === "Out of Stock") {
      normalized.stockStatus = "In Stock";
    }

    setPublishingLive(true);
    try {
      const saved = await saveProduct(normalized);
      setEditing(productToForm(saved));
      setPublishedSuccessInfo({ name: saved.name, slug: saved.slug });
      setMessage(`"${saved.name}" has been published live to Buy & Sell GH!`);
      setStatusTab("published");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to publish product live.");
    } finally {
      setPublishingLive(false);
    }
  };

  const handleQuickPublish = async (product: Product) => {
    setActionError("");
    setMessage("");
    setPublishedSuccessInfo(null);

    const trimmedName = product.name.trim();
    if (!trimmedName) {
      startEdit(product);
      setActionError("Product is missing a name. Enter a name to publish.");
      return;
    }
    const action = getProductPurchaseAction(product);
    if (action === "buy" && (product.price <= 0 || product.stockQuantity <= 0)) {
      startEdit(product);
      setActionError("Publishing with 'Buy' action requires a price > 0 and stock > 0. Please update pricing and stock to publish live.");
      return;
    }
    if (isUsedProductCondition(product.condition) && !hasOwnerUploadedProductImages(product)) {
      startEdit(product);
      setActionError("Used devices require genuine photographs uploaded before publishing live.");
      return;
    }
    if (!isUsedProductCondition(product.condition) && !isProductImageEligible(product)) {
      startEdit(product);
      setActionError("Product requires an approved product image before publishing live.");
      return;
    }

    try {
      const updated: Product = {
        ...product,
        name: trimmedName,
        model: product.model ? product.model.trim() : "",
        available: true,
        archived: false,
        stockStatus: product.stockQuantity > 0 ? (product.stockStatus === "Out of Stock" ? "In Stock" : product.stockStatus) : product.stockStatus,
      };
      const saved = await saveProduct(updated);
      setPublishedSuccessInfo({ name: saved.name, slug: saved.slug });
      setMessage(`"${saved.name}" has been published live to Buy & Sell GH!`);
      setStatusTab("published");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not publish product.");
    }
  };

  const promptConfirm = (
    title: string,
    description: string,
    actionLabel: string,
    isDanger: boolean,
    action: () => Promise<void>,
    successMessage: string
  ) => {
    setConfirmModal({
      open: true,
      title,
      description,
      actionLabel,
      isDanger,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, open: false }));
        await runAction(action, successMessage);
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Card */}
      <div className="admin-header-card">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
              Storefront &amp; Catalogue Management
            </span>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-300" />
            <span className="text-xs font-semibold text-slate-500">
              {getBackendLabel(backendStatus)}
            </span>
          </div>
          <h2>Product Management</h2>
          <p>
            Create, publish, and manage all device listings, pricing, stock levels, and product photography across Buy &amp; Sell GH.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            className="admin-btn admin-btn-primary"
            type="button"
            data-testid="admin-add-brand-new-btn"
            onClick={() => startAdd("brand-new")}
          >
            <Plus size={16} />
            <span>Add Brand New</span>
          </button>
          <button
            className="admin-btn admin-btn-secondary border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
            type="button"
            data-testid="admin-add-uk-used-btn"
            onClick={() => startAdd("uk-used")}
          >
            <Plus size={16} />
            <span>Add UK Used</span>
          </button>
        </div>
      </div>

      {publishedSuccessInfo && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-semibold flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <div>
              <span className="block text-sm font-bold text-emerald-900">
                "{publishedSuccessInfo.name}" is now Live on Buy &amp; Sell GH!
              </span>
              <span className="text-xs text-emerald-700">
                Customers can now discover, browse, and purchase this product on the public storefront.
              </span>
            </div>
          </div>
          <a
            href={`/product/${publishedSuccessInfo.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-btn admin-btn-primary admin-btn-sm shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white border-none flex items-center gap-1.5"
          >
            <span>View Live Listing</span>
            <ExternalLink size={13} />
          </a>
        </div>
      )}

      {message && !publishedSuccessInfo && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{message}</span>
        </div>
      )}

      {(actionError || error) && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{actionError || error}</span>
        </div>
      )}

      {/* 2. Status & Independent Condition Lane Filter Bars */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/80 w-fit">
        <button
          type="button"
          onClick={() => handleSelectStatusTab("all")}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            statusTab === "all"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
          }`}
        >
          <Package size={14} className={statusTab === "all" ? "text-[#d4af37]" : "text-slate-400"} />
          <span>All Products</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
            statusTab === "all" ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-700"
          }`}>
            {storeCounts.allTotal}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatusTab("published")}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            statusTab === "published"
              ? "bg-emerald-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
          }`}
        >
          <Globe size={14} className={statusTab === "published" ? "text-white" : "text-emerald-600"} />
          <span>Published Live</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
            statusTab === "published" ? "bg-white text-emerald-800" : "bg-emerald-100 text-emerald-800"
          }`}>
            {storeCounts.publishedTotal}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatusTab("drafts")}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            statusTab === "drafts"
              ? "bg-amber-500 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
          }`}
        >
          <FileText size={14} className={statusTab === "drafts" ? "text-white" : "text-amber-600"} />
          <span>Drafts</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
            statusTab === "drafts" ? "bg-white text-amber-900" : "bg-amber-100 text-amber-800"
          }`}>
            {storeCounts.draftsTotal}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatusTab("archived")}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 ${
            statusTab === "archived"
              ? "bg-slate-800 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
          }`}
        >
          <Archive size={14} className={statusTab === "archived" ? "text-white" : "text-slate-400"} />
          <span>Archived</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
            statusTab === "archived" ? "bg-white text-slate-900" : "bg-slate-200 text-slate-700"
          }`}>
            {storeCounts.archivedTotal}
          </span>
        </button>
      </div>

        {/* Dedicated Brand New vs UK Used Inventory Lane Switcher */}
        <div
          className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-xs w-fit"
          role="tablist"
          aria-label="Filter inventory by Brand New or UK Used"
          data-testid="admin-condition-lane-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={conditionLaneFilter === "all"}
            data-testid="admin-lane-tab-all"
            onClick={() => setConditionLaneFilter("all")}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              conditionLaneFilter === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <span>All Inventory</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              conditionLaneFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
            }`}>
              {storeCounts.allTotal}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={conditionLaneFilter === "brand-new"}
            data-testid="admin-lane-tab-brand-new"
            onClick={() => setConditionLaneFilter("brand-new")}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              conditionLaneFilter === "brand-new"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100/70"
            }`}
          >
            <span>Brand New</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              conditionLaneFilter === "brand-new" ? "bg-white text-emerald-800" : "bg-emerald-100 text-emerald-800"
            }`}>
              {storeCounts.brandNewTotal}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={conditionLaneFilter === "uk-used"}
            data-testid="admin-lane-tab-uk-used"
            onClick={() => setConditionLaneFilter("uk-used")}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              conditionLaneFilter === "uk-used"
                ? "bg-amber-600 text-white shadow-xs"
                : "text-amber-900 bg-amber-50/70 hover:bg-amber-100/80"
            }`}
          >
            <span>UK Used</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              conditionLaneFilter === "uk-used" ? "bg-white text-amber-900" : "bg-amber-100 text-amber-900"
            }`}>
              {storeCounts.ukUsedTotal}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Filter & Search Toolbar */}
      <div className="admin-toolbar">
        <div className="admin-search-input">
          <Search size={16} className="text-slate-400 shrink-0" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              statusTab === "drafts"
                ? "Search draft products by name, model, generation..."
                : statusTab === "archived"
                ? "Search archived products..."
                : "Search products by name, model, generation..."
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="admin-select"
            title="Filter by Main Website Section"
          >
            <option value="All">All Sections</option>
            <option value="iPhone">iPhone</option>
            <option value="Mac">Mac</option>
            <option value="iPad">iPad</option>
            <option value="Watch">Watch</option>
            <option value="AirPods">AirPods</option>
            <option value="Accessories">Accessories</option>
            <option value="Others">Others</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="admin-select"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className="admin-select"
          >
            <option value="All">All Conditions</option>
            {productConditions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="admin-select"
          >
            <option value="All">All Stock</option>
            {stockStatuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {backendStatus !== "supabase" && (
            <button
              className="admin-btn admin-btn-secondary admin-btn-sm"
              type="button"
              onClick={() => resetToSeedCatalog()}
            >
              <RotateCcw size={14} />
              <span>Reset Local</span>
            </button>
          )}
        </div>

        {/* Quick Filter Pill Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 w-full">
          <button
            type="button"
            onClick={() => setStock("All")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              stock === "All"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All Stock ({statusTab === "published" ? storeCounts.publishedTotal : filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setStock("In Stock")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              stock === "In Stock"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            In Stock ({storeCounts.inStock})
          </button>
          <button
            type="button"
            onClick={() => setStock("Low Stock")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              stock === "Low Stock"
                ? "bg-amber-600 text-white shadow-sm"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            Low Stock ({storeCounts.lowStock})
          </button>
          <button
            type="button"
            onClick={() => setStock("Out of Stock")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              stock === "Out of Stock"
                ? "bg-rose-700 text-white shadow-sm"
                : "bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            Out of Stock ({storeCounts.outOfStock})
          </button>
          <button
            type="button"
            onClick={() => setConditionLaneFilter(conditionLaneFilter === "brand-new" ? "all" : "brand-new")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              conditionLaneFilter === "brand-new"
                ? "bg-emerald-700 text-white shadow-sm"
                : "bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
            }`}
          >
            Brand New Only ({storeCounts.brandNewTotal})
          </button>
          <button
            type="button"
            onClick={() => setConditionLaneFilter(conditionLaneFilter === "uk-used" ? "all" : "uk-used")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
              conditionLaneFilter === "uk-used"
                ? "bg-amber-700 text-white shadow-sm"
                : "bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            UK Used Only ({storeCounts.ukUsedTotal})
          </button>
          <Link
            to="/admin/storefront?dept=shop-experience"
            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[#d8a72d]/20 hover:bg-[#d8a72d]/30 text-amber-950 transition inline-flex items-center gap-1"
          >
            <ImageIcon size={13} />
            <span>Shop &amp; UK Used Photo CMS →</span>
          </Link>
        </div>
      </div>

      {/* 3. Products Data Table */}
      <div className="admin-table-shell hidden md:block">
        <div className="admin-table-scroll">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Condition</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Visibility</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400 font-medium">
                    Loading product catalog...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400 font-medium">
                    No products match the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => {
                  const isEligible = isProductImageEligible(product);
                  const image = getPrimaryImage(product);
                  const isArchived = Boolean(product.archived);

                  return (
                    <tr
                      key={product.id}
                      className={`hover:bg-slate-50/70 ${isArchived ? "opacity-60" : ""}`}
                    >
                      <td>
                        <div className="flex items-center gap-3">
                          {image?.src ? (
                            <img
                              src={image.src}
                              alt={image.alt || product.name}
                              className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 shrink-0 p-1"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-amber-50 border border-amber-200 grid place-items-center text-[0.62rem] text-amber-800 font-bold shrink-0 text-center leading-tight p-1">
                              {product.condition.includes("Brand New") ? "Studio Asset" : "Photo Needed"}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">
                              {product.name}
                            </span>
                            <span className="text-xs text-slate-400 block">
                              {product.brand} &bull; {product.model}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col gap-0.5 items-start">
                          <span className="admin-badge admin-badge-slate">{product.category}</span>
                          <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                            Section: {product.mainWebsiteSection ?? getProductSectionFallback(product)}
                          </span>
                        </div>
                      </td>
                      <td>
                        {(() => {
                          const lane = getProductConditionLane(product);
                          const counterpart = findConditionCounterpart(product, products);
                          return (
                            <div className="flex flex-col gap-1 items-start">
                              <span
                                className={`admin-badge text-[0.7rem] font-bold ${
                                  lane === "brand-new"
                                    ? "admin-badge-emerald"
                                    : "admin-badge-amber"
                                }`}
                              >
                                {lane === "brand-new" ? "Brand New" : "UK Used"}
                                {lane === "uk-used" && product.condition !== "UK Used" ? ` · ${product.condition}` : ""}
                              </span>
                              {lane === "uk-used" && product.batteryHealth && (
                                <span className="text-[10px] text-amber-800 font-medium">
                                  Battery: {product.batteryHealth}
                                </span>
                              )}
                              {counterpart && (
                                <button
                                  type="button"
                                  onClick={() => startEdit(counterpart)}
                                  className="text-[10px] font-semibold text-slate-500 hover:text-slate-900 underline"
                                >
                                  ↔ Edit {lane === "brand-new" ? "UK Used" : "Brand New"}
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="font-bold text-slate-900">
                        {product.priceOnRequest || product.price <= 0
                          ? "Contact for Price"
                          : formatGhs(product.price)}
                      </td>
                      <td>
                        <span
                          className={`admin-badge text-[0.7rem] ${
                            product.stockStatus === "In Stock"
                              ? "admin-badge-emerald"
                              : product.stockStatus === "Low Stock"
                              ? "admin-badge-amber"
                              : "admin-badge-rose"
                          }`}
                        >
                          {product.stockStatus} ({product.stockQuantity})
                        </span>
                      </td>
                      <td>
                        {isArchived ? (
                          <span className="admin-badge admin-badge-rose text-[0.7rem]">Archived</span>
                        ) : product.available === false ? (
                          <div className="space-y-1">
                            <span className="admin-badge admin-badge-amber text-[0.7rem] font-bold flex items-center gap-1.5 w-fit">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Draft / Unpublished
                            </span>
                            {product.createdAt && (
                              <span className="text-[10px] text-slate-400 block font-normal">
                                {new Date(product.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                              </span>
                            )}
                          </div>
                        ) : !isEligible ? (
                          <span className="admin-badge admin-badge-amber text-[0.7rem] font-semibold flex items-center gap-1 w-fit">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Missing Image
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="admin-badge admin-badge-emerald text-[0.7rem] font-bold flex items-center gap-1.5 w-fit">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Published Live
                            </span>
                            {(() => {
                              const action = getProductPurchaseAction(product);
                              return (
                                <span className={`admin-badge text-[0.65rem] font-bold block w-fit ${
                                  action === "buy"
                                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                                    : action === "enquire"
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : "bg-slate-100 text-slate-700 border border-slate-200"
                                }`}>
                                  Action: {action === "buy" ? "Buy" : action === "enquire" ? "WhatsApp" : "Pricing"}
                                </span>
                              );
                            })()}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          {product.available === false && !isArchived && (
                            <button
                              type="button"
                              onClick={() => void handleQuickPublish(product)}
                              className="admin-btn admin-btn-sm bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                              title="Publish Live to Storefront"
                            >
                              <Globe size={13} />
                              <span>Publish</span>
                            </button>
                          )}
                          {product.available !== false && !isArchived && (
                            <a
                              href={`/product/${product.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition"
                              title="View Live Listing on buyandsellgh.com"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(product)}
                            className="admin-btn admin-btn-secondary admin-btn-sm"
                          >
                            <Edit3 size={13} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startBuyGallery(product)}
                            className="admin-btn admin-btn-secondary admin-btn-sm"
                            title="Open Buy Page Image Gallery"
                          >
                            <ImageIcon size={13} className="text-[#d4af37]" />
                            <span>Gallery</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              promptConfirm(
                                isArchived ? "Restore Product" : "Archive Product",
                                `Are you sure you want to ${
                                  isArchived ? "restore" : "archive"
                                } "${product.name}"? ${
                                  isArchived
                                    ? "It will become visible in the catalog."
                                    : "It will be hidden from customer storefront views."
                                }`,
                                isArchived ? "Restore" : "Archive",
                                false,
                                () => archiveProduct(product.id),
                                `${product.name} ${isArchived ? "restored" : "archived"}.`
                              )
                            }
                            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
                            title="Toggle Archive"
                          >
                            <Archive size={14} />
                          </button>
                          {session?.role === "owner" && (
                            <button
                              type="button"
                              onClick={() =>
                                promptConfirm(
                                  "Delete Product Permanently",
                                  `Are you sure you want to permanently delete "${product.name}"? This action cannot be undone.`,
                                  "Delete Permanently",
                                  true,
                                  () => deleteProduct(product.id),
                                  `${product.name} deleted.`
                                )
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                              title="Delete Product"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Responsive Mobile Product Cards (md:hidden) */}
      <div className="md:hidden flex flex-col gap-3">
        {loading ? (
          <div className="admin-card p-6 text-center text-slate-400 font-medium text-xs">
            Loading product catalog...
          </div>
        ) : filtered.length === 0 ? (
          <div className="admin-card p-6 text-center text-slate-400 font-medium text-xs">
            No products match the selected filters.
          </div>
        ) : (
          paginatedProducts.map((product) => {
            const isEligible = isProductImageEligible(product);
            const image = getPrimaryImage(product);
            const isArchived = Boolean(product.archived);

            return (
              <div
                key={product.id}
                className={`admin-card p-3.5 flex flex-col gap-3 ${isArchived ? "opacity-60" : ""}`}
              >
                <div className="flex items-center gap-3">
                  {image?.src ? (
                    <img
                      src={image.src}
                      alt={image.alt || product.name}
                      className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 shrink-0 p-1"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-amber-50 border border-amber-200 grid place-items-center text-[0.62rem] text-amber-800 font-bold shrink-0 text-center leading-tight p-1">
                      {product.condition.includes("Brand New") ? "Studio Asset" : "Photo Needed"}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-slate-900 block truncate text-sm">
                      {product.name}
                    </span>
                    <span className="text-xs text-slate-500 block">
                      {product.brand} &bull; {product.model}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="admin-badge admin-badge-slate text-[0.68rem]">{product.category}</span>
                  <span className="text-[10px] text-slate-500 font-medium whitespace-nowrap">({product.mainWebsiteSection ?? getProductSectionFallback(product)})</span>
                  <span
                    className={`admin-badge text-[0.68rem] font-bold ${
                      getProductConditionLane(product) === "brand-new"
                        ? "admin-badge-emerald"
                        : "admin-badge-amber"
                    }`}
                  >
                    {getProductConditionLane(product) === "brand-new" ? "Brand New" : "UK Used"}
                    {getProductConditionLane(product) === "uk-used" && product.condition !== "UK Used"
                      ? ` · ${product.condition}`
                      : ""}
                  </span>
                  <span
                    className={`admin-badge text-[0.68rem] ${
                      product.stockStatus === "In Stock"
                        ? "admin-badge-emerald"
                        : product.stockStatus === "Low Stock"
                        ? "admin-badge-amber"
                        : "admin-badge-rose"
                    }`}
                  >
                    {product.stockStatus} ({product.stockQuantity})
                  </span>
                  {isArchived ? (
                    <span className="admin-badge admin-badge-rose text-[0.68rem]">Archived</span>
                  ) : product.available === false ? (
                    <span className="admin-badge admin-badge-amber text-[0.68rem] font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      Draft / Unpublished
                    </span>
                  ) : !isEligible ? (
                    <span className="admin-badge admin-badge-amber text-[0.68rem] font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Missing Image
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="admin-badge admin-badge-emerald text-[0.68rem] font-bold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Published Live
                      </span>
                      {(() => {
                        const action = getProductPurchaseAction(product);
                        return (
                          <span className={`admin-badge text-[0.65rem] font-bold ${
                            action === "buy"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : action === "enquire"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}>
                            {action === "buy" ? "Buy" : action === "enquire" ? "WhatsApp" : "Pricing"}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="font-extrabold text-slate-900 text-sm">
                    {product.priceOnRequest || product.price <= 0
                      ? "Contact for Price"
                      : formatGhs(product.price)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {product.available === false && !isArchived && (
                      <button
                        type="button"
                        onClick={() => void handleQuickPublish(product)}
                        className="admin-btn admin-btn-sm bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                        title="Publish Live to Storefront"
                      >
                        <Globe size={13} />
                        <span>Publish</span>
                      </button>
                    )}
                    {product.available !== false && !isArchived && (
                      <a
                        href={`/product/${product.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition"
                        title="View Live Listing on buyandsellgh.com"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => startEdit(product)}
                      className="admin-btn admin-btn-secondary admin-btn-sm"
                    >
                      <Edit3 size={13} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startBuyGallery(product)}
                      className="admin-btn admin-btn-secondary admin-btn-sm"
                      title="Open Buy Page Image Gallery"
                    >
                      <ImageIcon size={13} className="text-[#d4af37]" />
                      <span>Gallery</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        promptConfirm(
                          isArchived ? "Restore Product" : "Archive Product",
                          `Are you sure you want to ${isArchived ? "restore" : "archive"} "${product.name}"?`,
                          isArchived ? "Restore" : "Archive",
                          false,
                          () => archiveProduct(product.id),
                          `${product.name} ${isArchived ? "restored" : "archived"}.`
                        )
                      }
                      className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
                      title="Toggle Archive"
                    >
                      <Archive size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 4. Pagination Controls Bar */}
      {filtered.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">
            Showing <span className="font-bold text-slate-800">{(currentPage - 1) * pageSize + 1}</span> to{" "}
            <span className="font-bold text-slate-800">{Math.min(currentPage * pageSize, filtered.length)}</span> of{" "}
            <span className="font-bold text-slate-800">{filtered.length}</span> products
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="admin-btn admin-btn-secondary admin-btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Previous page"
            >
              <ChevronLeft size={15} />
              <span className="hidden sm:inline">Prev</span>
            </button>

            <div className="flex items-center gap-1 px-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                if (
                  page === 1 ||
                  page === totalPages ||
                  (page >= currentPage - 1 && page <= currentPage + 1)
                ) {
                  return (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`w-7 h-7 rounded-lg text-xs font-bold transition-all ${
                        currentPage === page
                          ? "bg-slate-900 text-white shadow-sm"
                          : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {page}
                    </button>
                  );
                }
                if (page === currentPage - 2 || page === currentPage + 2) {
                  return (
                    <span key={page} className="text-xs text-slate-400 px-0.5">
                      ...
                    </span>
                  );
                }
                return null;
              })}
            </div>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="admin-btn admin-btn-secondary admin-btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Next page"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* 5. Catalogue Status Summary Footer */}
      <div className="pt-2 flex flex-wrap items-center justify-between text-xs text-slate-500 px-1 gap-2">
        <div className="flex items-center gap-3">
          <span>Active Catalogue: <strong className="text-slate-800">{storeCounts.publishedTotal}</strong> published live</span>
          <span className="text-slate-300">•</span>
          <span>Drafts: <strong className="text-amber-700">{storeCounts.draftsTotal}</strong> unpublished</span>
          <span className="text-slate-300">•</span>
          <span>Archived: <strong className="text-slate-600">{storeCounts.archivedTotal}</strong></span>
        </div>
        <div className="text-[11px] text-slate-400">
          Total Products in Supabase: <strong className="text-slate-700">{storeCounts.total}</strong>
        </div>
      </div>

      {/* 6. Product Editor Drawer Modal */}
      {editing && (
        <div
          className="admin-drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-product-editor-title"
        >
          <div
            className="admin-drawer-backdrop"
            onClick={() => setEditing(null)}
            aria-hidden="true"
          />
          <div className="admin-drawer-panel" ref={editorRef} tabIndex={-1}>
            <div className="admin-drawer-header">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[0.68rem] font-bold uppercase tracking-wider text-[#d4af37]">
                    Product Editor
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-semibold">
                    {editing.category || "Listing"}
                  </span>
                  {editing.condition && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                      {editing.condition}
                    </span>
                  )}
                </div>
                <h2 id="admin-product-editor-title" className="text-lg font-bold text-slate-900 truncate">
                  {editing.name || "New Device Listing"}
                </h2>
              </div>
              <button
                className="admin-btn admin-btn-secondary admin-btn-sm"
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close product editor"
              >
                <X size={16} />
                <span>Cancel</span>
              </button>
            </div>

            {/* Condition Isolation & Brand New / UK Used Counterpart Bar */}
            {(() => {
              const currentDraftProduct = formToProduct(editing, products);
              const isUkLane = editing.inventoryLane === "uk-used";
              const counterpart = findConditionCounterpart(currentDraftProduct, products);
              const oppositeLane: InventoryConditionLane = isUkLane ? "brand-new" : "uk-used";
              return (
                <div
                  data-testid="admin-condition-isolation-bar"
                  className={`px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
                    isUkLane
                      ? "bg-amber-50/90 border-amber-200 text-amber-950"
                      : "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                        isUkLane
                          ? "bg-amber-600 text-white"
                          : "bg-emerald-600 text-white"
                      }`}
                    >
                      {isUkLane ? "UK Used Inventory" : "Brand New Inventory"}
                    </span>
                    <span className="text-[11px] font-medium">
                      Isolated record (<code className="font-mono text-[10px] bg-white/80 px-1 py-0.5 rounded border border-black/10">{editing.slug || "new-draft"}</code>) — edits to price, stock, description, configurations, and galleries never affect {isUkLane ? "Brand New" : "UK Used"} inventory.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {counterpart ? (
                      <button
                        type="button"
                        data-testid="admin-switch-counterpart-btn"
                        onClick={() => {
                          setEditing(productToForm(counterpart));
                          setMessage(
                            `Switched to independent ${
                              oppositeLane === "uk-used" ? "UK Used" : "Brand New"
                            } record (${counterpart.slug}).`
                          );
                        }}
                        className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-[11px] font-bold shadow-2xs transition"
                      >
                        Switch to {oppositeLane === "uk-used" ? "UK Used" : "Brand New"} Listing →
                      </button>
                    ) : (
                      products.some((p) => p.id === editing.id) && (
                        <button
                          type="button"
                          data-testid="admin-create-counterpart-btn"
                          onClick={() => startCreateCounterpart(currentDraftProduct, oppositeLane)}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-[11px] font-bold shadow-2xs transition"
                        >
                          + Create Separate {oppositeLane === "uk-used" ? "UK Used" : "Brand New"} Listing
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Tabs Selector */}
            <div className="flex border-b border-slate-200 bg-slate-50/80 px-6 pt-1 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditorTab("details")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                  editorTab === "details"
                    ? "border-black text-black bg-white rounded-t-lg shadow-xs"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Package size={14} />
                <span>Product Details &amp; Pricing</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorTab("buy-gallery")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                  editorTab === "buy-gallery"
                    ? "border-[#d4af37] text-slate-900 bg-white rounded-t-lg shadow-xs"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ImageIcon size={14} className="text-[#d4af37]" />
                <span>Buy Page Image Gallery</span>
              </button>
            </div>

            <div className="admin-drawer-body">
              {editorTab === "buy-gallery" ? (
                <AdminBuyPageGallery
                  product={formToProduct(editing, products)}
                  onProductUpdated={(updatedProd) => {
                    setEditing(productToForm(updatedProd));
                    void refreshProducts();
                  }}
                  onClose={() => setEditing(null)}
                />
              ) : (
                <ProductForm
                  form={editing}
                  setForm={setEditing}
                  onSaveDraft={handleSaveDraft}
                  onPublishLive={handlePublishLive}
                  products={products}
                  brandOptions={brandOptions}
                  backendStatus={backendStatus}
                  savingDraft={savingDraft}
                  publishingLive={publishingLive}
                  actionError={actionError}
                  message={message}
                  setActionError={setActionError}
                  setMessage={setMessage}
                  productNameRef={productNameRef}
                  onCancel={() => setEditing(null)}
                  onOpenBuyGallery={() => setEditorTab("buy-gallery")}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog Modal */}
      {confirmModal.open && (
        <div className="admin-modal-overlay" onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}>
          <div className="admin-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3 className="text-base font-bold text-slate-900">{confirmModal.title}</h3>
              <button
                type="button"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}
              >
                <X size={18} />
              </button>
            </div>
            <div className="admin-modal-body">
              <p className="text-sm text-slate-600">{confirmModal.description}</p>
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-btn-sm"
                onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`admin-btn admin-btn-sm ${
                  confirmModal.isDanger ? "admin-btn-danger" : "admin-btn-primary"
                }`}
                onClick={() => void confirmModal.onConfirm()}
              >
                {confirmModal.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProductForm({
  form,
  setForm,
  onSaveDraft,
  onPublishLive,
  products,
  brandOptions,
  backendStatus,
  savingDraft,
  publishingLive,
  actionError,
  message,
  setActionError,
  setMessage,
  productNameRef,
  onCancel,
  onOpenBuyGallery,
}: {
  form: ProductFormState;
  setForm: (form: ProductFormState) => void;
  onSaveDraft: () => Promise<void>;
  onPublishLive: () => Promise<void>;
  products: Product[];
  brandOptions: string[];
  backendStatus: string;
  savingDraft: boolean;
  publishingLive: boolean;
  actionError: string;
  message: string;
  setActionError: (message: string) => void;
  setMessage: (message: string) => void;
  productNameRef: React.RefObject<HTMLInputElement | null>;
  onCancel: () => void;
  onOpenBuyGallery?: () => void;
}) {
  const { refreshProducts } = useProductCatalog();
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [showMediaLibraryPicker, setShowMediaLibraryPicker] = useState(false);
  const [pickingColorFinish, setPickingColorFinish] = useState<string | null>(null);
  const [newVariantStorage, setNewVariantStorage] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");
  const [newVariantQuantity, setNewVariantQuantity] = useState("");
  const [newVariantChip, setNewVariantChip] = useState("");
  const [newVariantMemory, setNewVariantMemory] = useState("");
  const [newVariantScreenSize, setNewVariantScreenSize] = useState("");
  const [newVariantConnectivity, setNewVariantConnectivity] = useState("");
  const [newVariantFinish, setNewVariantFinish] = useState("");
  const [newVariantSku, setNewVariantSku] = useState("");
  const [addingVariant, setAddingVariant] = useState(false);
  const [variantError, setVariantError] = useState("");
  const existingProduct = products.find((p) => p.id === form.id);
  const existingVariants = existingProduct?.variants ?? [];
  const familyOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const product of products) {
      if (product.condition !== "Brand New" || getProductConditionLane(product) !== "brand-new") continue;
      if ((product.mainWebsiteSection ?? getProductSectionFallback(product)) !== form.mainWebsiteSection) continue;
      const membership = getProductFamilyMembership(product);
      if (membership) options.set(membership.id, membership.label);
    }
    return Array.from(options.values()).sort((a, b) => a.localeCompare(b));
  }, [products, form.mainWebsiteSection]);
  const canChooseProductFamily =
    form.condition === "Brand New" &&
    form.inventoryLane === "brand-new" &&
    ["iPhone", "Mac", "iPad", "Watch"].includes(form.mainWebsiteSection) &&
    !isIphoneUkUsedGeneration({
      slug: form.slug,
      name: form.name,
      model: form.model,
      category: form.category,
      mainWebsiteSection: form.mainWebsiteSection,
    });

  const addStorageVariant = async () => {
    const storage = newVariantStorage.trim();
    const chip = newVariantChip.trim() || undefined;
    const memory = newVariantMemory.trim() || undefined;
    const screenSize = newVariantScreenSize.trim() || undefined;
    const connectivity = newVariantConnectivity.trim() || undefined;
    const finish = newVariantFinish.trim() || undefined;
    const sku = newVariantSku.trim() || undefined;
    const price = Number(newVariantPrice);
    const quantity = Number(newVariantQuantity);
    if (!existingProduct) return setVariantError("Save this product before adding variants.");
    if (!storage && !chip && !memory && !screenSize && !connectivity && !finish) {
      return setVariantError("Select a storage tier or specify at least one configuration option.");
    }
    const specKey = [storage, chip, memory, screenSize, connectivity, finish]
      .map((s) => (s || "").toLowerCase())
      .join("|");
    if (
      existingVariants.some(
        (variant) =>
          [variant.storage, variant.chip, variant.memory, variant.screenSize, variant.connectivity, variant.finish]
            .map((s) => (s || "").toLowerCase())
            .join("|") === specKey
      )
    ) {
      return setVariantError("A variant with this exact specification already exists.");
    }
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(quantity) || quantity < 0) return setVariantError("Enter a confirmed price and a whole-number stock quantity.");
    setAddingVariant(true);
    setVariantError("");
    try {
      const labelParts = [screenSize, chip, memory, storage, connectivity, finish].filter(Boolean);
      await upsertProductVariants([{
        id: crypto.randomUUID(),
        productId: existingProduct.id,
        title: `${existingProduct.name} ${labelParts.join(" ")}`.trim(),
        sku,
        storage: storage || undefined,
        chip,
        memory,
        screenSize,
        connectivity,
        finish,
        condition: form.condition,
        price,
        previousPrice: null,
        isSale: false,
        stockStatus: quantity > 0 ? "In Stock" : "Out of Stock",
        stockQuantity: quantity,
        available: quantity > 0,
        position: existingVariants.length + 1,
      }]);
      await refreshProducts();
      setNewVariantStorage("");
      setNewVariantPrice("");
      setNewVariantQuantity("");
      setNewVariantChip("");
      setNewVariantMemory("");
      setNewVariantScreenSize("");
      setNewVariantConnectivity("");
      setNewVariantFinish("");
      setNewVariantSku("");
    } catch (error) {
      setVariantError(error instanceof Error ? error.message : "Variant could not be saved.");
    } finally {
      setAddingVariant(false);
    }
  };

  const handleMediaPickerSelect = (item: MediaItem) => {
    if (pickingColorFinish) {
      update("colorImages", {
        ...form.colorImages,
        [pickingColorFinish]: item.url,
      });
      setPickingColorFinish(null);
      setShowMediaLibraryPicker(false);
      return;
    }
    const nextImages = [
      ...form.images,
      { src: item.url, alt: item.alt || item.title || `${form.name || "Product"} image` },
    ];
    update("images", nextImages);
    setShowMediaLibraryPicker(false);
  };

  const update = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) => {
    setActionError("");
    setMessage("");
    setForm({ ...form, [key]: value });
  };

  const updateImage = (index: number, field: keyof ProductImage, value: string) =>
    update(
      "images",
      form.images.map((image, itemIndex) =>
        itemIndex === index ? { ...image, [field]: value } : image
      )
    );

  const removeImage = (index: number) => {
    const images = form.images.filter((_, itemIndex) => itemIndex !== index);
    const primaryImageIndex =
      index < form.primaryImageIndex
        ? form.primaryImageIndex - 1
        : index === form.primaryImageIndex
        ? Math.min(index, Math.max(0, images.length - 1))
        : form.primaryImageIndex;
    setForm({ ...form, images, primaryImageIndex });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= form.images.length) return;
    const next = [...form.images];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    const primaryImageIndex =
      form.primaryImageIndex === index
        ? nextIndex
        : form.primaryImageIndex === nextIndex
        ? index
        : form.primaryImageIndex;
    setForm({ ...form, images: next, primaryImageIndex });
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (backendStatus !== "supabase") {
      setActionError("Connect Supabase Storage before uploading production product images.");
      return;
    }
    const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
    const fileArray = Array.from(files);
    for (const file of fileArray) {
      if (file.size > MAX_SIZE_BYTES) {
        setActionError(`"${file.name}" exceeds the 5MB size limit. Please upload images under 5MB.`);
        return;
      }
      if (!file.type.match(/^image\/(jpeg|png|webp|avif)$/)) {
        setActionError(`"${file.name}" is not a supported format. Please upload JPG, PNG, WebP, or AVIF.`);
        return;
      }
    }
    setUploading(true);
    setUploadProgress(0);
    setActionError("");
    try {
      const nextImages = [...form.images];
      let latestMatchSummary = "";
      for (const file of fileArray) {
        if (nextImages.some((image) => image.alt === file.name.replace(/\.[^.]+$/, ""))) continue;
        const image = await uploadProductImage(file, form.id, setUploadProgress);
        let matchedPresentation = image.imagePresentation;
        try {
          const autoMatch = await autoMatchUploadedImageInBrowser({
            file,
            imageUrl: image.src,
            sectionBackground: "#f5f5f7",
            destinationLabel: `${form.name || "Product"} gallery`,
          });
          matchedPresentation = autoMatch.nextPresentation;
          latestMatchSummary = autoMatch.plan.summary;
        } catch {
          // Non-blocking fallback
        }
        nextImages.push({
          ...image,
          alt: `${form.name || "Product"} image`,
          imagePresentation: matchedPresentation,
        });
      }
      update("images", nextImages);
      if (latestMatchSummary) {
        setMessage(`Uploaded image(s). Auto Background Match: ${latestMatchSummary}`);
      }
    } catch (uploadFailure) {
      setActionError(
        uploadFailure instanceof Error ? uploadFailure.message : "Image upload failed."
      );
    } finally {
      setUploading(false);
      window.setTimeout(() => setUploadProgress(0), 900);
    }
  };

  return (
    <form
      className="space-y-6 pb-20"
      onSubmit={(e) => {
        e.preventDefault();
        if (form.available) {
          void onPublishLive();
        } else {
          void onSaveDraft();
        }
      }}
    >
      {/* Publication Status Selector Card */}
      <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Globe size={14} className="text-[#d4af37]" />
            <span>Storefront Publication Status</span>
          </label>
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
            form.available ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-amber-100 text-amber-800 border border-amber-200"
          }`}>
            {form.available ? "Published Live" : "Draft (Unpublished)"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <button
            type="button"
            onClick={() => update("available", true)}
            className={`p-3 rounded-xl border text-left transition flex items-start gap-3 ${
              form.available
                ? "border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20"
                : "border-slate-200 bg-slate-50/50 hover:bg-slate-50 text-slate-600"
            }`}
          >
            <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
              form.available ? "border-emerald-600 bg-emerald-600" : "border-slate-400 bg-white"
            }`}>
              {form.available && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <span>Published Live</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              </span>
              <span className="text-[11px] text-slate-500 leading-relaxed block mt-0.5">
                Product is visible to customers on buyandsellgh.com immediately. Customers can discover and purchase it.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => update("available", false)}
            className={`p-3 rounded-xl border text-left transition flex items-start gap-3 ${
              !form.available
                ? "border-amber-500 bg-amber-50/60 ring-2 ring-amber-500/20"
                : "border-slate-200 bg-slate-50/50 hover:bg-slate-50 text-slate-600"
            }`}
          >
            <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
              !form.available ? "border-amber-600 bg-amber-600" : "border-slate-400 bg-white"
            }`}>
              {!form.available && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <span>Draft / Unpublished</span>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              </span>
              <span className="text-[11px] text-slate-500 leading-relaxed block mt-0.5">
                Saved privately in Admin under the Drafts tab. Not visible on customer-facing storefront.
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Independent Brand New vs UK Used Condition & Grading Card */}
      <div
        data-testid="admin-condition-grading-card"
        className={`p-4 rounded-xl border shadow-xs space-y-3.5 ${
          form.inventoryLane === "uk-used"
            ? "border-amber-200 bg-amber-50/40"
            : "border-emerald-200 bg-emerald-50/35"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
            <ShieldCheck size={14} className={form.inventoryLane === "uk-used" ? "text-amber-600" : "text-emerald-600"} />
            <span>Condition Lane &amp; {form.inventoryLane === "uk-used" ? "UK Used Grading" : "Brand New Specification"}</span>
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
              form.inventoryLane === "uk-used"
                ? "bg-amber-600 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            {form.inventoryLane === "uk-used" ? "UK Used (Isolated)" : "Brand New (Isolated)"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <button
            type="button"
            data-testid="admin-form-lane-brand-new"
            onClick={() =>
              setForm({
                ...form,
                inventoryLane: "brand-new",
                condition: form.condition === "UK Used" || form.condition === "Very Good" || form.condition === "Excellent"
                  ? "Brand New"
                  : form.condition,
                warranty: form.warranty || "1-Year Apple Limited Warranty",
              })
            }
            className={`p-3 rounded-xl border text-left transition ${
              form.inventoryLane === "brand-new"
                ? "border-emerald-600 bg-white ring-2 ring-emerald-500/20"
                : "border-slate-200 bg-white/70 hover:bg-white text-slate-600"
            }`}
          >
            <div className="font-bold text-slate-900">Brand New Inventory</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Factory sealed stock, independent Brand New pricing, stock, warranty &amp; studio colour galleries.
            </div>
          </button>

          <button
            type="button"
            data-testid="admin-form-lane-uk-used"
            onClick={() =>
              setForm({
                ...form,
                inventoryLane: "uk-used",
                condition: form.condition === "Brand New" || form.condition === "To Confirm" ? "UK Used" : form.condition,
                batteryHealth: form.batteryHealth || "90%+ Verified in Accra",
                warranty: form.warranty || "3-Month Buy & Sell GH Inspection Warranty",
              })
            }
            className={`p-3 rounded-xl border text-left transition ${
              form.inventoryLane === "uk-used"
                ? "border-amber-600 bg-white ring-2 ring-amber-500/20"
                : "border-slate-200 bg-white/70 hover:bg-white text-slate-600"
            }`}
          >
            <div className="font-bold text-slate-900">UK Used Inventory</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Inspected pre-owned stock with separate price, stock, cosmetic grade, battery health &amp; UK Used gallery.
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {form.inventoryLane === "uk-used" ? "UK Used Grade *" : "Brand New Status *"}
            </label>
            <select
              data-testid="admin-form-condition-select"
              value={form.condition}
              onChange={(e) => {
                const nextCond = e.target.value as Product["condition"];
                const nextLane: InventoryConditionLane =
                  nextCond === "UK Used" || nextCond === "Very Good" || nextCond === "Excellent"
                    ? "uk-used"
                    : form.inventoryLane;
                setForm({ ...form, condition: nextCond, inventoryLane: nextLane });
              }}
              className="w-full p-2 rounded-lg border border-slate-200 bg-white"
            >
              {productConditions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {form.inventoryLane === "uk-used" ? "Battery Health & Inspection" : "Warranty Coverage"}
            </label>
            <input
              data-testid="admin-form-battery-or-warranty"
              value={form.inventoryLane === "uk-used" ? form.batteryHealth : form.warranty}
              onChange={(e) =>
                update(form.inventoryLane === "uk-used" ? "batteryHealth" : "warranty", e.target.value)
              }
              className="w-full p-2 rounded-lg border border-slate-200 bg-white"
              placeholder={
                form.inventoryLane === "uk-used"
                  ? "e.g. 92% · Original battery verified"
                  : "e.g. 1-Year Apple Limited Warranty"
              }
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {form.inventoryLane === "uk-used" ? "Cosmetic & Grading Note" : "Seal / Box Note"}
            </label>
            <input
              data-testid="admin-form-grading-note"
              value={form.conditionGradingNote}
              onChange={(e) => update("conditionGradingNote", e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-200 bg-white"
              placeholder={
                form.inventoryLane === "uk-used"
                  ? "e.g. Clean Grade A screen & frame, Face ID verified"
                  : "e.g. Factory sealed retail box, unactivated"
              }
            />
          </div>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5">
          <AlertCircle size={16} className="shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}
      {message && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}
      {/* 1. Basic Info */}
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <span>1. General Device Information</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Product Name *</label>
            <input
              ref={productNameRef}
              required
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              onBlur={() =>
                update(
                  "slug",
                  createProductSlug(
                    form.name,
                    products.filter((p) => p.id !== form.id),
                    form.id
                  )
                )
              }
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="e.g. iPhone 16 Pro Max"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Brand *</label>
            <input
              required
              list="admin-brand-opts"
              value={form.brand}
              onChange={(e) => update("brand", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="Apple, Google, Samsung..."
            />
            <datalist id="admin-brand-opts">
              {brandOptions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-2 p-3.5 rounded-xl border border-amber-200 bg-amber-50/70">
            <label className="block font-bold text-slate-800 mb-1.5 flex flex-wrap items-center justify-between gap-1">
              <span className="text-sm text-slate-900 font-bold">Main Website Section *</span>
              <span className="text-[11px] font-normal text-slate-500">
                Determines where this product appears on the public storefront
              </span>
            </label>
            <div className="admin-section-selector" role="radiogroup" aria-label="Main Website Section">
              {(["iPhone", "Mac", "iPad", "Watch", "AirPods", "Accessories", "Others"] as MainWebsiteSection[]).map((sec) => {
                const isSelected = form.mainWebsiteSection === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      let nextCategory = form.category;
                      if (sec === "Others") {
                        nextCategory = "Others";
                      } else if (sec === "iPhone" && form.category !== "iPhones") {
                        nextCategory = "iPhones";
                      } else if (sec === "Mac" && form.category !== "MacBooks") {
                        nextCategory = "MacBooks";
                      } else if (sec === "iPad" && form.category !== "iPads") {
                        nextCategory = "iPads";
                      } else if (sec === "Watch" && form.category !== "Apple Watches") {
                        nextCategory = "Apple Watches";
                      } else if (sec === "AirPods" && form.category !== "AirPods") {
                        nextCategory = "AirPods";
                      } else if (sec === "Accessories" && form.category !== "Accessories") {
                        nextCategory = "Accessories";
                      }
                      setForm({
                        ...form,
                        mainWebsiteSection: sec,
                        category: nextCategory,
                      });
                    }}
                    className={`admin-section-btn ${isSelected ? "is-selected" : ""}`}
                  >
                    {sec}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-600">
              {form.mainWebsiteSection === "Others"
                ? "✨ This product will appear in the unified Others marketplace grid (/others). Any brand, console, speaker, or accessory is welcomed."
                : `This product is routed to the ${form.mainWebsiteSection} storefront section.`}
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Category *</label>
            <select
              value={form.category}
              onChange={(e) => {
                const newCat = e.target.value as Product["category"];
                let newSection = form.mainWebsiteSection;
                if (newCat === "Others") newSection = "Others";
                else if (newCat === "iPhones") newSection = "iPhone";
                else if (newCat === "MacBooks") newSection = "Mac";
                else if (newCat === "iPads") newSection = "iPad";
                else if (newCat === "Apple Watches") newSection = "Watch";
                else if (newCat === "AirPods") newSection = "AirPods";
                else if (newCat === "Accessories") newSection = "Accessories";

                setForm({
                  ...form,
                  category: newCat,
                  mainWebsiteSection: newSection,
                  subcategory: ["Phones & Tablets", "Electronics"].includes(newCat)
                    ? ""
                    : form.subcategory,
                });
              }}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {form.mainWebsiteSection === "Others" || form.category === "Others" ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Subcategory / Tag (Optional)</label>
              <input
                value={form.subcategory}
                onChange={(event) => update("subcategory", event.target.value)}
                placeholder="e.g. Video Game Consoles, Audio, Smart Tech, Power Banks..."
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </div>
          ) : form.category === "Phones & Tablets" ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Marketplace category</label>
              <select
                value={form.subcategory}
                required
                onChange={(event) => update("subcategory", event.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              >
                <option value="">Choose a category</option>
                <option value="Mobile Phones">Mobile Phones</option>
                <option value="Accessories for Phones &amp; Tablets">Accessories for Phones &amp; Tablets</option>
                <option value="Smart Watches">Smart Watches</option>
                <option value="Tablets">Tablets</option>
                {form.subcategory &&
                  !["Mobile Phones", "Accessories for Phones & Tablets", "Smart Watches", "Tablets"].includes(form.subcategory) && (
                    <option value={form.subcategory}>{form.subcategory}</option>
                  )}
              </select>
            </div>
          ) : form.category === "Electronics" ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Marketplace category</label>
              <select
                value={form.subcategory}
                required
                onChange={(event) => update("subcategory", event.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              >
                <option value="">Choose a category</option>
                <option value="Laptops & Computers">Laptops &amp; Computers</option>
                <option value="TV & Video Equipment">TV &amp; Video Equipment</option>
                <option value="Video Game Consoles">Video Game Consoles</option>
                <option value="Audio &amp; Music Equipment">Audio &amp; Music Equipment</option>
                {form.subcategory &&
                  !["Laptops & Computers", "TV & Video Equipment", "Video Game Consoles", "Audio & Music Equipment"].includes(form.subcategory) && (
                    <option value={form.subcategory}>{form.subcategory}</option>
                  )}
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Subcategory / family</label>
              <input
                value={form.subcategory}
                onChange={(event) => update("subcategory", event.target.value)}
                placeholder="Product family"
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </div>
          )}

          {canChooseProductFamily && (
            <div className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <label htmlFor="admin-catalogue-family" className="mb-1.5 block font-bold text-slate-800">
                Brand-new catalogue family
              </label>
              <input
                id="admin-catalogue-family"
                list="admin-catalogue-family-options"
                value={form.productFamily}
                onChange={(event) => update("productFamily", event.target.value)}
                placeholder="Create or choose a family, e.g. MacBook Air or iPhone 18 Pro Series"
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5"
                autoComplete="off"
              />
              <datalist id="admin-catalogue-family-options">
                {familyOptions.map((family) => <option key={family} value={family} />)}
              </datalist>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                Use the same family name on each model record that belongs together. Type a new name to create a family, or leave it empty to use the default catalogue grouping. Existing product records, variants, and image galleries remain separate.
              </p>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Model *</label>
            <input
              required
              value={form.model}
              onChange={(e) => update("model", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="e.g. A3106"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Physical Condition *</label>
            <select
              value={form.condition}
              onChange={(e) => update("condition", e.target.value as Product["condition"])}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
            >
              {productConditions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Generation / Year</label>
            <input
              value={form.generation}
              onChange={(e) => update("generation", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="e.g. 2024 / M4 Series"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">URL Slug (Auto-Generated)</label>
            <input
              readOnly
              value={form.slug}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 font-mono"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Full Description *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="Detailed customer overview, specifications, and device highlight points..."
            />
          </div>
        </div>
      </div>

      {/* 2. Pricing & Inventory */}
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <span>2. Pricing &amp; Stock Availability</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Base Price (GH₵) *
              <span className="block text-[11px] font-normal text-slate-500">
                Used when no variant is selected; configured variants keep their own prices
              </span>
            </label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={(e) => update("price", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="e.g. 18500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Previous / Strikethrough Price (GH₵)
              <span className="block text-[11px] font-normal text-slate-500">
                Leave empty if device is not discounted
              </span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.previousPrice}
              onChange={(e) => update("previousPrice", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="Leave empty if not on sale"
            />
          </div>

          {existingProduct && (
            <div className="md:col-span-2 p-3 rounded-lg bg-amber-50/60 border border-amber-200/80">
              <div className="flex items-center mb-2">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Tag size={13} className="text-amber-600" />
                  <span>Variant Prices &amp; Stock ({existingVariants.length})</span>
                </span>
              </div>
              <div className="space-y-2">
                {existingVariants.map((variant) => (
                  <VariantPricingEditor
                    key={variant.id}
                    variant={variant}
                  />
                ))}
              </div>
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                  <select aria-label="Storage for new variant" value={newVariantStorage} onChange={(event) => setNewVariantStorage(event.target.value)} className="rounded border border-slate-200 bg-white p-2 text-xs">
                    <option value="">Storage (optional)</option>
                    {textToList(form.storage).map((storage) => <option key={storage} value={storage}>{storage}</option>)}
                  </select>
                  <input aria-label="New variant price in Ghana cedis" type="number" min="0.01" step="0.01" value={newVariantPrice} onChange={(event) => setNewVariantPrice(event.target.value)} placeholder="Price (GH₵)" className="rounded border border-slate-200 bg-white p-2 text-xs" />
                  <input aria-label="New variant stock quantity" type="number" min="0" step="1" value={newVariantQuantity} onChange={(event) => setNewVariantQuantity(event.target.value)} placeholder="Stock quantity" className="rounded border border-slate-200 bg-white p-2 text-xs" />
                  <button type="button" disabled={addingVariant} onClick={() => void addStorageVariant()} className="admin-btn admin-btn-secondary admin-btn-sm">{addingVariant ? "Saving..." : "Add variant"}</button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <input aria-label="New variant chip" value={newVariantChip} onChange={(e) => setNewVariantChip(e.target.value)} placeholder="Chip (e.g. M4)" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                  <input aria-label="New variant memory" value={newVariantMemory} onChange={(e) => setNewVariantMemory(e.target.value)} placeholder="RAM (e.g. 16GB)" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                  <input aria-label="New variant screen or case size" value={newVariantScreenSize} onChange={(e) => setNewVariantScreenSize(e.target.value)} placeholder="Size (13-inch / 46mm)" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                  <input aria-label="New variant connectivity" value={newVariantConnectivity} onChange={(e) => setNewVariantConnectivity(e.target.value)} placeholder="Wi-Fi / GPS+Cell" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                  <input aria-label="New variant finish" value={newVariantFinish} onChange={(e) => setNewVariantFinish(e.target.value)} placeholder="Finish / Colour" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                  <input aria-label="New variant SKU" value={newVariantSku} onChange={(e) => setNewVariantSku(e.target.value)} placeholder="SKU (optional)" className="rounded border border-slate-200 bg-white p-1.5 text-[11px]" />
                </div>
              </div>
              {variantError && <p role="alert" className="mt-2 text-xs text-red-700">{variantError}</p>}
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Stock Quantity *</label>
            <input
              required
              type="number"
              min="0"
              value={form.stockQuantity}
              onChange={(e) => update("stockQuantity", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Stock Status *</label>
            <select
              value={form.stockStatus}
              onChange={(e) => update("stockStatus", e.target.value as Product["stockStatus"])}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
            >
              {stockStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex flex-wrap gap-4 pt-1">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>Customer purchase action</span>
              <select
                aria-label="Customer purchase action"
                value={form.purchaseAction}
                onChange={(event) => {
                  const purchaseAction = event.target.value as ProductPurchaseAction;
                  setActionError("");
                  setMessage("");
                  setForm({
                    ...form,
                    purchaseAction,
                    priceOnRequest:
                      purchaseAction === "buy"
                        ? false
                        : purchaseAction === "enquire"
                        ? true
                        : form.priceOnRequest,
                  });
                }}
                className="rounded border border-slate-200 bg-white p-2"
              >
                <option value="buy">Buy</option>
                <option value="view-pricing">View Pricing</option>
                <option value="enquire">Enquire on WhatsApp</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.priceOnRequest}
                onChange={(e) => {
                  setActionError("");
                  setMessage("");
                  setForm({
                    ...form,
                    priceOnRequest: e.target.checked,
                    purchaseAction:
                      e.target.checked && form.purchaseAction === "buy"
                        ? "view-pricing"
                        : form.purchaseAction,
                  });
                }}
                className="rounded"
              />
              <span>Contact for Price (Disables direct checkout)</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.available}
                onChange={(e) => update("available", e.target.checked)}
                className="rounded"
              />
              <span>Published on Storefront</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.archived}
                onChange={(e) => update("archived", e.target.checked)}
                className="rounded"
              />
              <span>Archived</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 bg-amber-50/70 border border-amber-200 rounded-lg px-2.5 py-1">
              <input
                type="checkbox"
                data-testid="admin-home-view-shop-checkbox"
                checked={form.homeViewShopFeatured}
                onChange={(e) => update("homeViewShopFeatured", e.target.checked)}
                className="rounded"
              />
              <span>Feature in Apple Home View Shop (/shop/buy-home-view)</span>
            </label>
          </div>
        </div>
      </div>

      {/* 3. Specifications & Storage */}
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <span>3. Storage, Colors &amp; Hardware Specs</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Storage Tiers (One per line)</label>
            <textarea
              rows={3}
              value={form.storage}
              onChange={(e) => update("storage", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="128GB&#10;256GB&#10;512GB&#10;1TB"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">RAM, where applicable</label>
            <input
              value={form.ram}
              onChange={(e) => update("ram", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="8GB, 16GB, 32GB..."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-bold text-slate-700">Color Finishes (One per line)</label>
              {form.slug && (
                <a
                  href={
                    form.mainWebsiteSection === "Others" || form.category === "Others"
                      ? `/product/${form.slug}`
                      : form.category === "iPhones"
                      ? `/shop/buy-iphone/${form.slug}`
                      : form.category === "MacBooks"
                      ? `/shop/buy-mac/${form.slug}`
                      : form.category === "iPads"
                      ? `/shop/buy-ipad/${form.slug}`
                      : form.category === "Apple Watches"
                      ? `/shop/buy-watch/${form.slug}`
                      : form.category === "AirPods"
                      ? `/shop/buy-airpods/${form.slug}`
                      : `/shop/buy-accessory/${form.slug}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                >
                  <span>{form.mainWebsiteSection === "Others" || form.category === "Others" ? "Preview Product Page" : "Preview Buy Page"}</span>
                  <span>↗</span>
                </a>
              )}
            </div>
            <textarea
              rows={3}
              value={form.colors}
              onChange={(e) => update("colors", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
              placeholder="Natural Titanium&#10;Black Titanium&#10;White Titanium"
            />
            {/* Live circular swatches preview */}
            {form.colors.trim() && (
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Live Swatch Preview</span>
                <div className="flex flex-wrap gap-2 items-center">
                  {textToList(form.colors).map((cName) => {
                    const option = resolveColorOption(cName);
                    return (
                      <div
                        key={cName}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-xs text-slate-700 shadow-xs max-w-full"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full inline-block shrink-0 border border-white shadow-xs"
                          style={{
                            backgroundColor: option.hex,
                            boxShadow: option.border ? "0 0 0 1px rgba(0,0,0,0.2)" : "0 0 0 1px rgba(0,0,0,0.1)",
                          }}
                        />
                        <span className="font-medium break-words">{option.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">{option.hex}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Quick Apple finish presets */}
            <div className="pt-1">
              <span className="text-[11px] font-medium text-slate-400 block mb-1">Quick Finish Presets:</span>
              <div className="flex flex-wrap gap-1">
                {["Natural Titanium", "Desert Titanium", "Black Titanium", "White Titanium", "Space Black", "Silver", "Midnight", "Starlight", "Space Gray", "Ultramarine", "Teal", "Blue", "Purple"].map((preset) => {
                  const isPresent = textToList(form.colors).some((c) => c.toLowerCase() === preset.toLowerCase());
                  if (isPresent) return null;
                  return (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => {
                        const current = form.colors.trim();
                        update("colors", current ? `${current}\n${preset}` : preset);
                      }}
                      className="px-2 py-0.5 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-md transition-colors"
                    >
                      + {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dedicated Finish Images & Default Selection Controls */}
            {textToList(form.colors).length > 0 && (
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block">
                    Dedicated Finish Images &amp; Default Selection
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Displayed above swatches &amp; syncs with main gallery
                  </span>
                </div>
                <div className="space-y-2">
                  {(() => {
                    const publishedBuyGallery = form.slug ? getPublishedBuyGallerySync(form.slug) : null;
                    const previewProd = formToProduct(form, products);
                    return textToList(form.colors).map((cName) => {
                      const option = resolveColorOption(cName);
                      const isDefault =
                        (form.defaultColor || textToList(form.colors)[0] || "").toLowerCase() ===
                        cName.toLowerCase();
                      const customImg = form.colorImages[cName] || "";
                      const resolvedColorGal = resolveColorGallery({
                        product: previewProd,
                        slug: form.slug || undefined,
                        selectedColor: cName,
                        publishedGallery: publishedBuyGallery,
                      });
                      const isGovernedByBuyGallery =
                        resolvedColorGal.source === "published_color_variant";
                      const previewSrc = customImg || resolvedColorGal.mainImage?.src || "";

                      return (
                        <div
                          key={cName}
                          className="p-2.5 rounded-lg border border-slate-100 bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-[160px]">
                            <span
                              className="w-4 h-4 rounded-full border border-white shadow-xs shrink-0"
                              style={{
                                backgroundColor: option.hex,
                                boxShadow: option.border
                                  ? "0 0 0 1px rgba(0,0,0,0.2)"
                                  : "0 0 0 1px rgba(0,0,0,0.1)",
                              }}
                            />
                            <span className="font-semibold text-slate-900 break-words">{option.name}</span>
                            {isDefault ? (
                              <span className="px-1.5 py-0.5 text-[10px] bg-[#d4af37]/15 text-[#916b08] font-bold rounded">
                                Default
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => update("defaultColor", cName)}
                                className="text-[10px] text-slate-400 hover:text-slate-700 underline"
                                title="Set this finish as the initial selection on product buy page"
                              >
                                Make Default
                              </button>
                            )}
                            {isGovernedByBuyGallery && (
                              <span
                                className="px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-900 font-semibold rounded"
                                title="This finish uses multi-angle photos published in Buy Page Image Gallery Manager (highest priority)."
                              >
                                Buy Gallery ({resolvedColorGal.images.length})
                              </span>
                            )}
                          </div>

                          {/* Image Preview & Selection */}
                          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            {previewSrc ? (
                              <div className="flex items-center gap-2">
                                <div className="w-10 h-10 rounded border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
                                  <img
                                    src={previewSrc}
                                    alt={`${cName} preview`}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                                {customImg ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = { ...form.colorImages };
                                      delete next[cName];
                                      update("colorImages", next);
                                    }}
                                    className="text-[11px] text-rose-500 hover:text-rose-700 font-medium"
                                  >
                                    Revert
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-500">
                                    {isGovernedByBuyGallery
                                      ? "Published Buy Gallery"
                                      : resolvedColorGal.hasDedicatedColorImages
                                      ? `Verified Baseline (${resolvedColorGal.images.length})`
                                      : "Fallback Photo"}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-amber-600 italic">
                                No colour photo yet
                              </span>
                            )}

                            {/* Quick assign from gallery photos */}
                            {form.images.length > 0 && (
                              <select
                                value={customImg}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const next = { ...form.colorImages };
                                  if (!val) {
                                    delete next[cName];
                                  } else {
                                    next[cName] = val;
                                  }
                                  update("colorImages", next);
                                }}
                                className="text-[11px] py-1 px-2 border border-slate-200 rounded bg-white text-slate-700 max-w-[150px]"
                              >
                                <option value="">Choose Gallery Photo</option>
                                {form.images.map((img, i) => (
                                  <option key={i} value={img.src}>
                                    Gallery #{i + 1} ({img.alt?.slice(0, 16) || "Photo"})
                                  </option>
                                ))}
                              </select>
                            )}

                            {/* Media library button */}
                            <button
                              type="button"
                              onClick={() => {
                                setPickingColorFinish(cName);
                                setShowMediaLibraryPicker(true);
                              }}
                              className="px-2 py-1 text-[11px] bg-white border border-slate-200 hover:bg-slate-100 rounded text-slate-700 font-medium"
                            >
                              Media Library
                            </button>

                            {isGovernedByBuyGallery && onOpenBuyGallery && (
                              <button
                                type="button"
                                onClick={onOpenBuyGallery}
                                className="px-2 py-1 text-[11px] bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded text-amber-900 font-semibold"
                              >
                                Edit Gallery
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Battery Health %</label>
            <input
              value={form.batteryHealth}
              onChange={(e) => update("batteryHealth", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="100% or 92% (for used devices)"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Warranty Term</label>
            <input
              value={form.warranty}
              onChange={(e) => update("warranty", e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-200 bg-white"
              placeholder="1 Year Apple Official Warranty or 6 Months Shop Warranty"
            />
          </div>
        </div>
      </div>

      {/* 4. Product Images */}
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">4. Product Media &amp; Photos</h3>
          <span className="text-xs text-slate-500">{form.images.length} custom images loaded</span>
        </div>

        {onOpenBuyGallery && (
          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-center justify-between gap-3 shadow-xs">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-slate-900 block flex items-center gap-1.5">
                <ImageIcon size={14} className="text-[#d4af37]" />
                Buy Page Image Gallery Manager
              </span>
              <p className="text-[11px] text-slate-600">
                Full-featured editor to upload, replace, reorder, delete, set main image, and preview desktop &amp; mobile galleries.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBuyGallery}
              className="admin-btn admin-btn-primary admin-btn-sm text-xs shrink-0 flex items-center gap-1"
            >
              <span>Manage Buy Gallery</span>
              <ArrowRight size={13} />
            </button>
          </div>
        )}

        {/* If no custom images exist, show the active storefront baseline presentation */}
        {form.images.length === 0 ? (
          <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
            <div className="w-24 h-24 rounded-lg bg-white border border-slate-100 flex items-center justify-center p-2 shrink-0">
              <img
                src={resolveAdminProductImage(formToProduct(form, products))?.src}
                alt={form.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900">Active Storefront Baseline</span>
                <span className="text-[0.65rem] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                  Clean Pure White (#FFFFFF)
                </span>
              </div>
              <p className="text-slate-500">
                Customers currently see this verified high-resolution presentation render on buyandsellgh.com. Uploading custom photos below will take precedence over this baseline.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {form.images.map((img, idx) => {
              const previewFrameStyle = resolveImageFrameStyle(img.imagePresentation, { isMobile: false });
              const previewImgStyle = resolveImagePresentationStyle(img.imagePresentation, {
                isMobile: false,
                defaultFit: "contain",
                sectionBackground: "#fbfbfd",
              });
              const resolvedSrc = resolveEffectiveImageUrl(img.src, img.imagePresentation);
              return (
                <div
                  key={idx}
                  className={`p-3 rounded-xl bg-white border relative space-y-2.5 ${
                    form.primaryImageIndex === idx ? "border-[#d4af37] ring-2 ring-[#d4af37]/20" : "border-slate-200"
                  }`}
                >
                  <div
                    className="w-full h-36 rounded-lg overflow-hidden border border-slate-100 flex items-center justify-center p-2"
                    style={{ background: "#fbfbfd", ...previewFrameStyle }}
                  >
                    <img
                      src={resolvedSrc}
                      alt={img.alt || "Product image"}
                      className="max-w-full max-h-full object-contain"
                      style={previewImgStyle}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[0.7rem]">
                    <button
                      type="button"
                      onClick={() => update("primaryImageIndex", idx)}
                      className={`font-semibold ${
                        form.primaryImageIndex === idx ? "text-[#d4af37]" : "text-slate-400 hover:text-slate-700"
                      }`}
                    >
                      {form.primaryImageIndex === idx ? "Primary" : "Set Primary"}
                    </button>
                    <div className="flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                          title="Move Left"
                        >
                          <ArrowLeft size={12} />
                        </button>
                      )}
                      {idx < form.images.length - 1 && (
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                          title="Move Right"
                        >
                          <ArrowRight size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        className="text-rose-500 hover:text-rose-700 font-semibold ml-1"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <AdminImagePresentationControls
                    slotId={`product-mgr-${form.id || form.slug || "new"}-img-${idx}`}
                    imageUrl={img.src}
                    value={img.imagePresentation}
                    preset="product"
                    defaultFit="contain"
                    sectionBackground="#fbfbfd"
                    label="Image Scale, Framing & Background"
                    onUploadProcessedImage={async (file) => {
                      const uploaded = await uploadProductImage(file, form.id || form.slug || "product");
                      return uploaded.src;
                    }}
                    onChange={(nextPres) => {
                      update(
                        "images",
                        form.images.map((item, i) =>
                          i === idx ? { ...item, imagePresentation: nextPres } : item
                        )
                      );
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Upload & Media Library Triggers */}
        <div className="pt-2 flex flex-wrap items-center gap-2">
          <label className="admin-btn admin-btn-secondary text-xs cursor-pointer inline-flex items-center gap-2">
            <ImagePlus size={15} />
            <span>{uploading ? `Uploading (${uploadProgress}%)...` : "Upload Photos to Supabase"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              disabled={backendStatus !== "supabase" || uploading}
              onChange={(e) => void handleFileUpload(e.target.files)}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowMediaLibraryPicker(true)}
            className="admin-btn admin-btn-secondary text-xs inline-flex items-center gap-2"
          >
            <ImageIcon size={15} />
            <span>Choose from Media Library</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5">
          <AlertCircle size={16} className="shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}
      {message && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {/* 5. Sticky Action Bar */}
      <div className="p-4 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 sticky bottom-0 shadow-lg z-20 mt-8">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${form.available ? "bg-emerald-500" : "bg-amber-500"}`} />
            <span className="text-xs text-slate-800 font-bold block truncate">
              {form.available ? "Ready to Publish Live" : "Draft Listing (Unpublished)"}
            </span>
          </div>
          <span className="text-[0.68rem] text-slate-500">
            {form.priceOnRequest
              ? "Enquiry-only mode (Contact for Price)"
              : `Price: ${formatGhs(Number(form.price) || 0)}`} &bull; {form.stockQuantity || 0} units ({form.stockStatus})
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 justify-end">
          <button
            className="admin-btn admin-btn-secondary admin-btn-sm"
            type="button"
            onClick={onCancel}
            disabled={savingDraft || publishingLive}
          >
            Cancel
          </button>
          <button
            className="admin-btn admin-btn-secondary admin-btn-sm border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1.5"
            type="button"
            onClick={() => void onSaveDraft()}
            disabled={savingDraft || publishingLive || uploading}
          >
            <FileText size={14} className="text-amber-600" />
            <span>{savingDraft ? "Saving Draft..." : "Save Draft"}</span>
          </button>
          <button
            className="admin-btn admin-btn-primary admin-btn-sm bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5"
            type="button"
            onClick={() => void onPublishLive()}
            disabled={savingDraft || publishingLive || uploading}
          >
            <Globe size={14} />
            <span>{publishingLive ? "Publishing Live..." : "Publish Live"}</span>
          </button>
        </div>
      </div>

      {/* Media Library Picker Modal */}
      {showMediaLibraryPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowMediaLibraryPicker(false)}
        >
          <div
            className="w-[96vw] max-w-[1440px] h-[88vh] bg-white rounded-2xl shadow-2xl p-6 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <ImageIcon size={18} className="text-[#d4af37]" />
                <h3 className="font-bold text-slate-900 text-sm">Select Product Image from Media Library</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMediaLibraryPicker(false)}
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pt-4 pr-1">
              <AdminMediaLibrary isPicker onSelect={handleMediaPickerSelect} />
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

function getBackendLabel(status: string) {
  if (status === "supabase") return "Supabase PostgreSQL";
  if (status === "error") return "Supabase Error";
  if (status === "local-catalog") return "Local Dev Catalogue";
  return "Seed Fallback";
}

function VariantPricingEditor({ variant }: { variant: ProductVariant }) {
  const { updateVariantPriceAndStock, refreshProducts, backendStatus } = useProductCatalog();
  const [price, setPrice] = useState(String(variant.price));
  const [previousPrice, setPreviousPrice] = useState(variant.previousPrice == null ? "" : String(variant.previousPrice));
  const [quantity, setQuantity] = useState(String(variant.stockQuantity));
  const [stockStatus, setStockStatus] = useState(variant.stockStatus);
  const [available, setAvailable] = useState(variant.available);
  const [sku, setSku] = useState(variant.sku ?? "");
  const [chip, setChip] = useState(variant.chip ?? "");
  const [memory, setMemory] = useState(variant.memory ?? "");
  const [screenSize, setScreenSize] = useState(variant.screenSize ?? "");
  const [connectivity, setConnectivity] = useState(variant.connectivity ?? "");
  const [finish, setFinish] = useState(variant.finish ?? "");
  const [showSpecs, setShowSpecs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPrice(String(variant.price));
    setPreviousPrice(variant.previousPrice == null ? "" : String(variant.previousPrice));
    setQuantity(String(variant.stockQuantity));
    setStockStatus(variant.stockStatus);
    setAvailable(variant.available);
    setSku(variant.sku ?? "");
    setChip(variant.chip ?? "");
    setMemory(variant.memory ?? "");
    setScreenSize(variant.screenSize ?? "");
    setConnectivity(variant.connectivity ?? "");
    setFinish(variant.finish ?? "");
  }, [variant]);

  const save = async () => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setMessage("Supabase is required to save production variant changes.");
      return;
    }
    const nextPrice = Number(price);
    const nextPrevious = previousPrice.trim() === "" ? null : Number(previousPrice);
    const nextQuantity = Number(quantity);
    if (!Number.isFinite(nextPrice) || nextPrice < 0 ||
        (nextPrevious !== null && (!Number.isFinite(nextPrevious) || nextPrevious < 0)) ||
        !Number.isInteger(nextQuantity) || nextQuantity < 0) {
      setMessage("Enter valid non-negative prices and a whole-number quantity.");
      return;
    }
    const specsChanged =
      (sku.trim() || "") !== (variant.sku || "") ||
      (chip.trim() || "") !== (variant.chip || "") ||
      (memory.trim() || "") !== (variant.memory || "") ||
      (screenSize.trim() || "") !== (variant.screenSize || "") ||
      (connectivity.trim() || "") !== (variant.connectivity || "") ||
      (finish.trim() || "") !== (variant.finish || "");

    const fields = {
      price: nextPrice,
      previousPrice: nextPrevious,
      isSale: nextPrevious !== null && nextPrevious > nextPrice,
      stockStatus,
      stockQuantity: nextQuantity,
      available,
    };
    setSaving(true);
    setMessage("");
    try {
      if (specsChanged) {
        await upsertProductVariants([
          {
            ...variant,
            ...fields,
            sku: sku.trim() || undefined,
            chip: chip.trim() || undefined,
            memory: memory.trim() || undefined,
            screenSize: screenSize.trim() || undefined,
            connectivity: connectivity.trim() || undefined,
            finish: finish.trim() || undefined,
          },
        ]);
        await refreshProducts();
      } else {
        await updateVariantPriceAndStock(variant.id, fields);
      }
      setMessage("Saved");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Variant could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setMessage("Supabase is required to delete production variants.");
      return;
    }
    if (typeof window !== "undefined" && !window.confirm(`Delete variant "${variant.title}"?`)) {
      return;
    }
    setDeleting(true);
    setMessage("");
    try {
      await deleteProductVariant(variant.id);
      await refreshProducts();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Variant could not be deleted.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="rounded border border-amber-100 bg-white p-3 text-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="font-semibold text-slate-800">
          {variant.title}
          {variant.sku ? <span className="ml-2 text-[10px] font-normal text-slate-400">SKU: {variant.sku}</span> : null}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSpecs((prev) => !prev)}
            className="text-[11px] font-medium text-amber-800 hover:underline"
          >
            {showSpecs ? "Hide specs" : "Specs & SKU"}
          </button>
          <button
            type="button"
            onClick={() => void remove()}
            disabled={deleting}
            aria-label={`Delete ${variant.title} variant`}
            className="text-[11px] text-rose-500 hover:text-rose-700 inline-flex items-center gap-1"
          >
            <Trash2 size={12} /> {deleting ? "..." : "Remove"}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <label className="font-medium text-slate-600">Price (GH₵)
          <input aria-label={`${variant.title} price`} type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} className="mt-1 w-full rounded border border-slate-200 p-2" />
        </label>
        <label className="font-medium text-slate-600">Previous (GH₵)
          <input aria-label={`${variant.title} previous price`} type="number" min="0" step="0.01" value={previousPrice} onChange={(event) => setPreviousPrice(event.target.value)} className="mt-1 w-full rounded border border-slate-200 p-2" />
        </label>
        <label className="font-medium text-slate-600">Quantity
          <input aria-label={`${variant.title} quantity`} type="number" min="0" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="mt-1 w-full rounded border border-slate-200 p-2" />
        </label>
        <label className="font-medium text-slate-600">Stock status
          <select aria-label={`${variant.title} stock status`} value={stockStatus} onChange={(event) => setStockStatus(event.target.value as Product["stockStatus"])} className="mt-1 w-full rounded border border-slate-200 p-2">
            {stockStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 font-medium text-slate-600">
          <input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)} /> Available
        </label>
        <button type="button" onClick={save} disabled={saving} aria-label={`Save ${variant.title} variant`} className="admin-btn admin-btn-secondary self-end justify-center">
          <Save size={14} /> {saving ? "Saving..." : "Save variant"}
        </button>
      </div>
      {showSpecs && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <label className="font-medium text-slate-600">SKU
            <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
          <label className="font-medium text-slate-600">Chip
            <input value={chip} onChange={(e) => setChip(e.target.value)} placeholder="e.g. M4 Pro" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
          <label className="font-medium text-slate-600">Memory (RAM)
            <input value={memory} onChange={(e) => setMemory(e.target.value)} placeholder="e.g. 16GB" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
          <label className="font-medium text-slate-600">Screen / Case Size
            <input value={screenSize} onChange={(e) => setScreenSize(e.target.value)} placeholder="e.g. 14-inch" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
          <label className="font-medium text-slate-600">Connectivity
            <input value={connectivity} onChange={(e) => setConnectivity(e.target.value)} placeholder="Wi-Fi / Cellular" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
          <label className="font-medium text-slate-600">Finish / Colour
            <input value={finish} onChange={(e) => setFinish(e.target.value)} placeholder="e.g. Space Black" className="mt-1 w-full rounded border border-slate-200 p-1.5 text-[11px]" />
          </label>
        </div>
      )}
      {message && <p role="status" className="mt-2 text-slate-700">{message}</p>}
    </div>
  );
}

export function formToProduct(form: ProductFormState, products: Product[]): Product {
  const existing = products.find((product) => product.id === form.id);
  const storage = textToList(form.storage);
  const colors = normalizeColorList(textToList(form.colors));
  const normalizedColorImages: Record<string, string> = {};
  for (const [k, url] of Object.entries(form.colorImages || {})) {
    const cleanKey = normalizeDisplayColorName(k) || k.trim();
    if (cleanKey && url) normalizedColorImages[cleanKey] = url;
  }
  const quantity = Math.max(0, Number(form.stockQuantity) || 0);
  const stockStatus =
    form.stockStatus === "Sold" ? "Sold" : quantity === 0 ? "Out of Stock" : form.stockStatus;
  const specifications = withConditionGradingNote(
    withProductRam(textToList(form.specifications), form.ram),
    form.conditionGradingNote
  );
  const includedItems = textToList(form.includedItems);
  const validImages = form.images.filter((image) => image.src.trim());
  const selectedPrimaryImage = form.images[form.primaryImageIndex];
  const primaryImageIndex = Math.max(
    0,
    selectedPrimaryImage ? validImages.indexOf(selectedPrimaryImage) : 0
  );

  const generatedTokens = textToList(`${form.name},${form.model},${form.category},${form.storage},${colors.join(",")}`);
  const existingTags = (existing?.tags ?? []).filter(
    (tag) => !tag.startsWith("purchase-action:") && tag.trim().toLowerCase() !== "home-view-shop"
  );
  const combinedTags = withInventoryLaneTag(
    Array.from(
      new Set([
        ...existingTags,
        ...generatedTokens,
        ...(form.homeViewShopFeatured ? ["home-view-shop"] : []),
      ])
    ),
    form.inventoryLane
  );
  const tags = withProductPurchaseAction(combinedTags, form.purchaseAction);
  const canAssignFamily =
    form.condition === "Brand New" &&
    form.inventoryLane === "brand-new" &&
    ["iPhone", "Mac", "iPad", "Watch"].includes(form.mainWebsiteSection) &&
    !isIphoneUkUsedGeneration({
      slug: form.slug,
      name: form.name,
      model: form.model,
      category: form.category,
      mainWebsiteSection: form.mainWebsiteSection,
    });
  const familyTags = withProductFamilyMembership(tags, canAssignFamily ? form.productFamily : "");

  return normalizeProduct({
    ...(existing ?? {}),
    id: form.id,
    slug: form.slug,
    name: form.name,
    brand: form.brand.trim(),
    category: form.category,
    subcategory: form.subcategory,
    mainWebsiteSection: form.mainWebsiteSection,
    model: form.model,
    generation: form.generation,
    price: Number(form.price) || 0,
    previousPrice: form.previousPrice ? Number(form.previousPrice) : undefined,
    priceOnRequest: form.purchaseAction === "buy" ? false : form.priceOnRequest,
    condition: form.condition,
    storage,
    colors,
    defaultColor: normalizeDisplayColorName(form.defaultColor) || colors[0] || "",
    colorImages: normalizedColorImages,
    batteryHealth: form.batteryHealth,
    warranty: form.warranty,
    warrantyInfo: form.warranty,
    shortDescription: form.shortDescription,
    description: form.description,
    specifications,
    specs: specifications,
    includedItems,
    box: includedItems,
    deliveryInfo: form.deliveryInfo,
    deliveryNote: form.deliveryInfo,
    images: validImages,
    primaryImageIndex,
    stockQuantity: quantity,
    stockStatus,
    imageTone: existing?.imageTone ?? "from-white via-zinc-100 to-yellow-100",
    badges: [
      form.newArrival ? "New Arrival" : "",
      form.condition,
      stockStatus === "Sold" ? "Sold" : "",
    ].filter(Boolean),
    featured: form.featured,
    newArrival: form.newArrival,
    popular: form.popular,
    available: form.available && stockStatus !== "Sold",
    archived: form.archived,
    tags: familyTags,
    createdAt: form.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as Product, false);
}
