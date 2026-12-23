import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Plus, Save, Smartphone } from "lucide-react";
import type { Product, ProductCondition, ProductVariant, SimConfiguration } from "../../types/product";
import { getVariantConditionLane, type VariantConditionLane } from "../../catalog/variantConditionLane";
import { validateVariantHardwareMetadata } from "../../catalog/variantHardwareMetadata";
import { getIphoneSimCompatibility } from "../../catalog/iphoneSimCompatibility";
import { upsertProductVariants } from "../../catalog/supabaseProductRepository";
import { normalizeSpecToken } from "../../utils/variantSelection";
import { formatGhs } from "../../utils/format";

interface AdminIphoneSimPricingMatrixProps {
  product: Product;
  storageTiers: string[];
  conditionLane: VariantConditionLane;
  defaultCondition: ProductCondition;
  backendStatus: string;
  onRefresh: () => Promise<void>;
}

type PhysicalSimKind = "nano-sim-esim" | "dual-physical-sim";

interface CellDraft {
  price: string;
  previousPrice: string;
  stockQuantity: string;
  regionOfSale: string;
  appleModelIdentifier: string;
  available: boolean;
}

const QUICK_STORAGE_PRESETS = ["64GB", "128GB", "256GB", "512GB", "1TB", "2TB"];

function findMatrixVariant(
  variants: ProductVariant[],
  storage: string,
  simConfig: SimConfiguration,
  finishScope: string
): ProductVariant | undefined {
  const targetStorage = normalizeSpecToken(storage);
  const targetFinish = finishScope ? normalizeSpecToken(finishScope) : "";
  return variants.find((variant) => {
    if (normalizeSpecToken(variant.storage) !== targetStorage) return false;
    if (variant.simConfiguration !== simConfig) return false;
    if (targetFinish) {
      return normalizeSpecToken(variant.finish) === targetFinish;
    }
    return !variant.finish?.trim();
  });
}

function buildInitialDraft(variant?: ProductVariant): CellDraft {
  return {
    price: variant ? String(variant.price) : "",
    previousPrice:
      variant && variant.previousPrice !== null && variant.previousPrice !== undefined
        ? String(variant.previousPrice)
        : "",
    stockQuantity: variant ? String(variant.stockQuantity) : "",
    regionOfSale: variant?.regionOfSale ?? "",
    appleModelIdentifier: variant?.appleModelIdentifier ?? "",
    available: variant ? variant.available : true,
  };
}

/**
 * Storage × SIM (Physical SIM vs eSIM) Pricing Matrix for EVERY iPhone product (Brand New & UK Used).
 * Enforces verified Apple hardware compatibility (e.g. eSIM-only on iPhone Air; Physical SIM-only on
 * iPhone 11–13; independent Physical SIM + eSIM on iPhone 14–18, Duo, and newly created models).
 * Maps every cell directly onto an exact `product_variants` row using Migration 033 hardware
 * metadata (`sim_configuration`, `region_of_sale`, `apple_model_identifier`) — never duplicating
 * product models and never inventing or copying prices across SIM types.
 */
export function AdminIphoneSimPricingMatrix({
  product,
  storageTiers,
  conditionLane,
  defaultCondition,
  backendStatus,
  onRefresh,
}: AdminIphoneSimPricingMatrixProps) {
  const compatibility = useMemo(() => getIphoneSimCompatibility(product), [product]);

  const laneVariants = useMemo(
    () =>
      (product.variants ?? []).filter(
        (variant) => getVariantConditionLane(variant.condition) === conditionLane
      ),
    [product.variants, conditionLane]
  );

  const unclassifiedVariants = useMemo(
    () => laneVariants.filter((variant) => !variant.simConfiguration),
    [laneVariants]
  );

  const hasDualPhysicalExisting = useMemo(
    () => laneVariants.some((variant) => variant.simConfiguration === "dual-physical-sim"),
    [laneVariants]
  );

  const [physicalSimKind, setPhysicalSimKind] = useState<PhysicalSimKind>(
    hasDualPhysicalExisting ? "dual-physical-sim" : compatibility.defaultPhysicalSimKind
  );
  const [finishScope, setFinishScope] = useState<string>("");
  const [customStorageInput, setCustomStorageInput] = useState("");
  const [extraStorages, setExtraStorages] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [classifyingVariantId, setClassifyingVariantId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const availableFinishScopes = useMemo(() => {
    const finishes = new Set<string>();
    for (const v of laneVariants) {
      if (v.finish?.trim()) finishes.add(v.finish.trim());
    }
    return Array.from(finishes);
  }, [laneVariants]);

  const orderedStorages = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const add = (raw?: string | null) => {
      const clean = (raw || "").trim();
      if (!clean) return;
      const key = normalizeSpecToken(clean);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    storageTiers.forEach(add);
    laneVariants.forEach((v) => add(v.storage));
    extraStorages.forEach(add);
    return out;
  }, [storageTiers, laneVariants, extraStorages]);

  const activeSimColumns = useMemo(() => {
    const cols: Array<{
      simConfig: SimConfiguration;
      testSuffix: "physical" | "esim";
      columnHeader: string;
      regionPlaceholder: string;
    }> = [];
    if (compatibility.supportsPhysicalSim) {
      cols.push({
        simConfig: physicalSimKind,
        testSuffix: "physical",
        columnHeader:
          physicalSimKind === "dual-physical-sim"
            ? "Physical SIM (Dual Physical SIM)"
            : "Physical SIM (Nano-SIM + eSIM)",
        regionPlaceholder: physicalSimKind === "dual-physical-sim" ? "Region (HK/CN)" : "Region (GB/EU)",
      });
    }
    if (compatibility.supportsEsimOnly) {
      cols.push({
        simConfig: "esim-only",
        testSuffix: "esim",
        columnHeader: "eSIM Only",
        regionPlaceholder: "Region (US)",
      });
    }
    return cols;
  }, [compatibility.supportsPhysicalSim, compatibility.supportsEsimOnly, physicalSimKind]);

  const getCellKey = (storage: string, simConfig: SimConfiguration) =>
    `${normalizeSpecToken(storage)}::${simConfig}::${normalizeSpecToken(finishScope)}`;

  const getCellDraft = (
    storage: string,
    simConfig: SimConfiguration,
    existing?: ProductVariant
  ): CellDraft => {
    const key = getCellKey(storage, simConfig);
    return drafts[key] ?? buildInitialDraft(existing);
  };

  const updateCellDraft = (
    storage: string,
    simConfig: SimConfiguration,
    existing: ProductVariant | undefined,
    patch: Partial<CellDraft>
  ) => {
    const key = getCellKey(storage, simConfig);
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? buildInitialDraft(existing)),
        ...patch,
      },
    }));
  };

  const handleAddStorageRow = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    if (!orderedStorages.some((s) => normalizeSpecToken(s) === normalizeSpecToken(clean))) {
      setExtraStorages((prev) => [...prev, clean]);
    }
    setCustomStorageInput("");
  };

  const handleAssignLegacyVariantSim = async (
    variant: ProductVariant,
    targetSim: SimConfiguration
  ) => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setErrorMsg("Supabase is required to update production variant SIM classification.");
      return;
    }
    if (!compatibility.allowedSimConfigurations.includes(targetSim)) {
      setErrorMsg(`${product.name} hardware does not support ${targetSim}.`);
      return;
    }
    const existingCollision = laneVariants.find(
      (candidate) =>
        candidate.id !== variant.id &&
        normalizeSpecToken(candidate.storage) === normalizeSpecToken(variant.storage) &&
        normalizeSpecToken(candidate.finish) === normalizeSpecToken(variant.finish) &&
        candidate.simConfiguration === targetSim
    );
    if (existingCollision) {
      setErrorMsg(
        `A ${variant.storage || "Standard"} variant is already assigned to ${targetSim === "esim-only" ? "eSIM Only" : "Physical SIM"}. Edit or remove the duplicate row first.`
      );
      return;
    }

    setClassifyingVariantId(variant.id);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await upsertProductVariants([
        {
          ...variant,
          simConfiguration: targetSim,
          simConfigurationDescription: undefined,
        },
      ]);
      await onRefresh();
      setStatusMsg(
        `Assigned existing ${variant.storage || variant.title} variant (${variant.price > 0 ? formatGhs(variant.price) : "Unpriced"}) to ${
          targetSim === "esim-only" ? "eSIM Only" : "Physical SIM"
        } without duplicating or changing its price.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not classify existing variant SIM type."
      );
    } finally {
      setClassifyingVariantId(null);
    }
  };

  const handleSaveCell = async (
    storage: string,
    simConfig: SimConfiguration,
    existing?: ProductVariant
  ) => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setErrorMsg("Supabase is required to save production variant pricing.");
      return;
    }

    if (!compatibility.allowedSimConfigurations.includes(simConfig)) {
      setErrorMsg(`${product.name} does not support ${simConfig} hardware.`);
      return;
    }

    const cellKey = getCellKey(storage, simConfig);
    const draft = getCellDraft(storage, simConfig, existing);

    const parsedPrice = draft.price.trim() === "" ? 0 : Number(draft.price);
    const parsedPrev =
      draft.previousPrice.trim() === "" ? null : Number(draft.previousPrice);
    const parsedQty =
      draft.stockQuantity.trim() === "" ? 0 : Number(draft.stockQuantity);
    const region = draft.regionOfSale.trim().toUpperCase() || undefined;
    const modelId = draft.appleModelIdentifier.trim().toUpperCase() || undefined;

    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      (parsedPrev !== null && (!Number.isFinite(parsedPrev) || parsedPrev < 0)) ||
      !Number.isInteger(parsedQty) ||
      parsedQty < 0
    ) {
      setErrorMsg(
        `Invalid price or stock for ${storage} (${simConfig === "esim-only" ? "eSIM" : "Physical SIM"}). Enter non-negative GH₵ prices and whole-number stock.`
      );
      return;
    }

    const metadataErr = validateVariantHardwareMetadata({
      regionOfSale: region,
      simConfiguration: simConfig,
    });
    if (metadataErr) {
      setErrorMsg(metadataErr);
      return;
    }

    const effectiveAvailable = draft.available && parsedPrice > 0 && parsedQty > 0;
    const effectiveStockStatus: Product["stockStatus"] =
      parsedPrice > 0 && parsedQty > 0
        ? parsedQty <= 2
          ? "Low Stock"
          : "In Stock"
        : "Out of Stock";

    const simTitleLabel =
      simConfig === "esim-only"
        ? "eSIM Only"
        : simConfig === "dual-physical-sim"
          ? "Dual Physical SIM"
          : "Physical SIM + eSIM";
    const titleParts = [
      product.name,
      storage,
      finishScope || undefined,
      simTitleLabel,
      region ? `(${region})` : undefined,
    ].filter(Boolean);

    setSavingCellKey(cellKey);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const payload: ProductVariant = {
        ...(existing ?? {
          id: crypto.randomUUID(),
          productId: product.id,
          position: (product.variants?.length ?? 0) + 1,
        }),
        productId: product.id,
        title: existing?.title || titleParts.join(" "),
        storage,
        finish: finishScope || existing?.finish || undefined,
        condition: existing?.condition ?? defaultCondition,
        simConfiguration: simConfig,
        simConfigurationDescription: undefined,
        regionOfSale: region,
        appleModelIdentifier: modelId,
        price: parsedPrice,
        previousPrice: parsedPrev,
        isSale: parsedPrev !== null && parsedPrev > parsedPrice,
        stockQuantity: parsedQty,
        stockStatus: effectiveStockStatus,
        available: effectiveAvailable,
      };
      await upsertProductVariants([payload]);
      await onRefresh();
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
      setStatusMsg(
        `Saved ${storage} · ${simTitleLabel} (${parsedPrice > 0 ? formatGhs(parsedPrice) : "Unpriced"}, Stock: ${parsedQty}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save SIM pricing variant."
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  return (
    <div
      data-testid="admin-iphone-sim-pricing-matrix"
      data-sim-compatibility={
        compatibility.supportsPhysicalSim && compatibility.supportsEsimOnly
          ? "both"
          : compatibility.supportsEsimOnly
            ? "esim-only"
            : "physical-only"
      }
      className="md:col-span-2 rounded-xl border border-amber-200 bg-white p-4 space-y-3 shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <Smartphone size={14} className="text-[#d4af37]" />
              <span>
                iPhone Physical SIM vs eSIM Storage Pricing Matrix (
                {conditionLane === "uk-used" ? "UK Used" : "Brand New"})
              </span>
            </h4>
            <span
              data-testid="sim-matrix-hardware-badge"
              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200"
            >
              {compatibility.hardwareSummary}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 flex items-start gap-1.5">
            <Info size={13} className="text-amber-600 shrink-0 mt-0.5" />
            <span>{compatibility.hardwareNote}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {compatibility.supportsPhysicalSim && (
            <label className="flex items-center gap-1.5 font-semibold text-slate-700">
              <span>Physical SIM type:</span>
              <select
                aria-label="Physical SIM hardware type"
                data-testid="sim-matrix-physical-kind"
                value={physicalSimKind}
                onChange={(e) => setPhysicalSimKind(e.target.value as PhysicalSimKind)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold"
              >
                <option value="nano-sim-esim">Physical SIM (Nano-SIM + eSIM)</option>
                <option value="dual-physical-sim">Physical SIM (Dual Physical SIM)</option>
              </select>
            </label>
          )}

          {availableFinishScopes.length > 0 && (
            <label className="flex items-center gap-1.5 font-semibold text-slate-700">
              <span>Finish scope:</span>
              <select
                aria-label="SIM matrix finish scope"
                value={finishScope}
                onChange={(e) => setFinishScope(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold"
              >
                <option value="">All Finishes (Shared)</option>
                {availableFinishScopes.map((fin) => (
                  <option key={fin} value={fin}>
                    {fin}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Unclassified legacy variants helper (lets Admin assign existing rows in place without duplicating or copying prices) */}
      {unclassifiedVariants.length > 0 && (
        <div
          data-testid="sim-matrix-unclassified-banner"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
            <span>
              {unclassifiedVariants.length} existing {conditionLane === "uk-used" ? "UK Used" : "Brand New"} storage variant
              {unclassifiedVariants.length === 1 ? "" : "s"} need SIM classification
            </span>
          </div>
          <p className="text-[11px] text-amber-900">
            Assign each existing variant to its real SIM hardware type below (updates the existing row in place without copying prices to the other SIM column):
          </p>
          <div className="space-y-1.5">
            {unclassifiedVariants.map((variant) => {
              const busy = classifyingVariantId === variant.id;
              return (
                <div
                  key={variant.id}
                  data-testid={`sim-unclassified-row-${variant.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-2.5 py-2 text-[11px]"
                >
                  <div className="font-semibold text-slate-800">
                    <span>{variant.storage || variant.title}</span>
                    {variant.finish ? <span className="text-slate-500"> · {variant.finish}</span> : null}
                    <span className="text-slate-500">
                      {" "}
                      · {variant.price > 0 ? formatGhs(variant.price) : "Missing Price"} · Stock {variant.stockQuantity}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {compatibility.supportsPhysicalSim && (
                      <button
                        type="button"
                        disabled={busy}
                        data-testid={`assign-sim-physical-${variant.id}`}
                        onClick={() => void handleAssignLegacyVariantSim(variant, physicalSimKind)}
                        className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-[#b4830c] text-white font-bold text-[10px] transition disabled:opacity-50"
                      >
                        {busy ? "Saving..." : "Assign as Physical SIM"}
                      </button>
                    )}
                    {compatibility.supportsEsimOnly && (
                      <button
                        type="button"
                        disabled={busy}
                        data-testid={`assign-sim-esim-${variant.id}`}
                        onClick={() => void handleAssignLegacyVariantSim(variant, "esim-only")}
                        className="px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-bold text-[10px] transition disabled:opacity-50"
                      >
                        {busy ? "Saving..." : "Assign as eSIM Only"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Storage Tier Quick Row */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-semibold text-slate-500 mr-1">Storage rows:</span>
        {QUICK_STORAGE_PRESETS.filter(
          (preset) => !orderedStorages.some((s) => normalizeSpecToken(s) === normalizeSpecToken(preset))
        ).map((preset) => (
          <button
            key={preset}
            type="button"
            data-testid={`sim-matrix-add-${preset.toLowerCase()}`}
            onClick={() => handleAddStorageRow(preset)}
            className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-slate-700 font-semibold transition"
          >
            + {preset}
          </button>
        ))}
        <div className="flex items-center gap-1 ml-auto">
          <input
            type="text"
            value={customStorageInput}
            onChange={(e) => setCustomStorageInput(e.target.value)}
            placeholder="Custom storage (e.g. 64GB)"
            className="w-40 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px]"
          />
          <button
            type="button"
            onClick={() => handleAddStorageRow(customStorageInput)}
            className="px-2 py-1 rounded-md bg-slate-900 text-white font-bold inline-flex items-center gap-1"
          >
            <Plus size={11} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {orderedStorages.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          Click a storage preset above (e.g. <strong>+ 128GB</strong>, <strong>+ 256GB</strong>, <strong>+ 512GB</strong>) or add Storage Tiers below to configure SIM pricing.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-600 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-2.5 font-extrabold w-24">Storage</th>
                {activeSimColumns.map((col) => (
                  <th key={col.simConfig} className="py-2 px-2.5 font-extrabold">
                    {col.columnHeader}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orderedStorages.map((storage) => {
                return (
                  <tr
                    key={storage}
                    data-testid={`sim-matrix-row-${normalizeSpecToken(storage)}`}
                    className="align-top"
                  >
                    <td className="py-3 px-2.5 font-extrabold text-slate-900 text-xs whitespace-nowrap">
                      <div>{storage}</div>
                      <div className="text-[10px] font-medium text-slate-400 mt-0.5">
                        {conditionLane === "uk-used" ? "UK Used" : "Brand New"}
                      </div>
                    </td>

                    {activeSimColumns.map(({ simConfig, testSuffix, regionPlaceholder }) => {
                      const existing = findMatrixVariant(
                        laneVariants,
                        storage,
                        simConfig,
                        finishScope
                      );
                      const cellKey = getCellKey(storage, simConfig);
                      const draft = getCellDraft(storage, simConfig, existing);
                      const isSaving = savingCellKey === cellKey;
                      const isLive = Boolean(
                        existing && existing.available && existing.stockQuantity > 0 && existing.price > 0
                      );
                      const isMissingPrice = Boolean(existing && existing.price <= 0);
                      const isOutOfStock = Boolean(existing && existing.price > 0 && existing.stockQuantity <= 0);

                      const badgeLabel = isLive
                        ? `Live · ${formatGhs(existing!.price)} (Qty ${existing!.stockQuantity})`
                        : isMissingPrice
                          ? "Missing Price (Unavailable)"
                          : isOutOfStock
                            ? `Out of Stock · ${formatGhs(existing!.price)}`
                            : existing
                              ? "Hidden / Inactive"
                              : "Not Configured (Unavailable)";

                      const badgeTone = isLive
                        ? "bg-emerald-100 text-emerald-800"
                        : isMissingPrice
                          ? "bg-amber-100 text-amber-900"
                          : isOutOfStock
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-200/80 text-slate-600";

                      return (
                        <td
                          key={simConfig}
                          className="py-2.5 px-2.5 min-w-[260px]"
                          data-testid={`sim-matrix-cell-${normalizeSpecToken(storage)}-${testSuffix}`}
                        >
                          <div
                            className={`rounded-lg border p-2.5 space-y-2 ${
                              isLive
                                ? "border-emerald-200 bg-emerald-50/25"
                                : isMissingPrice
                                  ? "border-amber-200 bg-amber-50/25"
                                  : "border-slate-200 bg-slate-50/50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badgeTone}`}>
                                {badgeLabel}
                              </span>
                              <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draft.available}
                                  onChange={(e) =>
                                    updateCellDraft(storage, simConfig, existing, {
                                      available: e.target.checked,
                                    })
                                  }
                                />
                                <span>Active</span>
                              </label>
                            </div>

                            <div className="grid grid-cols-3 gap-1.5">
                              <input
                                aria-label={`${storage} ${testSuffix} price GH₵`}
                                type="number"
                                min="0"
                                step="1"
                                placeholder="Price GH₵"
                                value={draft.price}
                                onChange={(e) =>
                                  updateCellDraft(storage, simConfig, existing, {
                                    price: e.target.value,
                                  })
                                }
                                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                              />
                              <input
                                aria-label={`${storage} ${testSuffix} previous price`}
                                type="number"
                                min="0"
                                step="1"
                                placeholder="Prev GH₵"
                                value={draft.previousPrice}
                                onChange={(e) =>
                                  updateCellDraft(storage, simConfig, existing, {
                                    previousPrice: e.target.value,
                                  })
                                }
                                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                              />
                              <input
                                aria-label={`${storage} ${testSuffix} stock quantity`}
                                type="number"
                                min="0"
                                step="1"
                                placeholder="Stock"
                                value={draft.stockQuantity}
                                onChange={(e) =>
                                  updateCellDraft(storage, simConfig, existing, {
                                    stockQuantity: e.target.value,
                                  })
                                }
                                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                              />
                            </div>

                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 items-center">
                              <input
                                aria-label={`${storage} ${testSuffix} region`}
                                type="text"
                                maxLength={2}
                                placeholder={regionPlaceholder}
                                value={draft.regionOfSale}
                                onChange={(e) =>
                                  updateCellDraft(storage, simConfig, existing, {
                                    regionOfSale: e.target.value.toUpperCase(),
                                  })
                                }
                                className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase"
                              />
                              <input
                                aria-label={`${storage} ${testSuffix} model ID`}
                                type="text"
                                placeholder="Model (optional)"
                                value={draft.appleModelIdentifier}
                                onChange={(e) =>
                                  updateCellDraft(storage, simConfig, existing, {
                                    appleModelIdentifier: e.target.value.toUpperCase(),
                                  })
                                }
                                className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase"
                              />
                              <button
                                type="button"
                                disabled={isSaving}
                                data-testid={`sim-matrix-save-${normalizeSpecToken(storage)}-${testSuffix}`}
                                onClick={() => void handleSaveCell(storage, simConfig, existing)}
                                className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 hover:bg-[#b4830c] text-white font-bold text-[10px] inline-flex items-center justify-center gap-1 transition disabled:opacity-50"
                              >
                                <Save size={11} className="shrink-0" />
                                <span>{isSaving ? "..." : existing ? "Update" : "Save"}</span>
                              </button>
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {statusMsg && (
        <p role="status" className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 size={13} />
          <span>{statusMsg}</span>
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-[11px] font-semibold text-rose-700">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
