import { useMemo, useState } from "react";
import { CheckCircle2, Plus, Save, Smartphone } from "lucide-react";
import type { Product, ProductCondition, ProductVariant, SimConfiguration } from "../../types/product";
import { getVariantConditionLane, type VariantConditionLane } from "../../catalog/variantConditionLane";
import { validateVariantHardwareMetadata } from "../../catalog/variantHardwareMetadata";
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

const QUICK_STORAGE_PRESETS = ["128GB", "256GB", "512GB", "1TB", "2TB"];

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
 * Storage × SIM (Physical SIM vs eSIM) Pricing Matrix for iPhone products.
 * Maps every cell directly onto an exact `product_variants` row using Migration 033 hardware
 * metadata (`sim_configuration`, `region_of_sale`, `apple_model_identifier`) — never duplicating
 * product models and never inventing prices or stock.
 */
export function AdminIphoneSimPricingMatrix({
  product,
  storageTiers,
  conditionLane,
  defaultCondition,
  backendStatus,
  onRefresh,
}: AdminIphoneSimPricingMatrixProps) {
  const laneVariants = useMemo(
    () =>
      (product.variants ?? []).filter(
        (variant) => getVariantConditionLane(variant.condition) === conditionLane
      ),
    [product.variants, conditionLane]
  );

  const hasDualPhysicalExisting = useMemo(
    () => laneVariants.some((variant) => variant.simConfiguration === "dual-physical-sim"),
    [laneVariants]
  );

  const [physicalSimKind, setPhysicalSimKind] = useState<PhysicalSimKind>(
    hasDualPhysicalExisting ? "dual-physical-sim" : "nano-sim-esim"
  );
  const [finishScope, setFinishScope] = useState<string>("");
  const [customStorageInput, setCustomStorageInput] = useState("");
  const [extraStorages, setExtraStorages] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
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

  const handleSaveCell = async (
    storage: string,
    simConfig: SimConfiguration,
    existing?: ProductVariant
  ) => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setErrorMsg("Supabase is required to save production variant pricing.");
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
      className="md:col-span-2 rounded-xl border border-amber-200 bg-white p-4 space-y-3 shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="space-y-0.5">
          <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <Smartphone size={14} className="text-[#d4af37]" />
            <span>
              iPhone Physical SIM vs eSIM Storage Pricing Matrix (
              {conditionLane === "uk-used" ? "UK Used" : "Brand New"})
            </span>
          </h4>
          <p className="text-[11px] text-slate-600">
            Configure independent Ghana Cedi prices and stock for Physical SIM and eSIM per storage capacity on this single model. Unconfigured cells remain unavailable to customers (no guessed or automatic pricing).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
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
          Click a storage preset above (e.g. <strong>+ 128GB</strong>, <strong>+ 256GB</strong>, <strong>+ 512GB</strong>) or add Storage Tiers below to configure Physical SIM and eSIM prices.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-600 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-2.5 font-extrabold w-24">Storage</th>
                <th className="py-2 px-2.5 font-extrabold">
                  {physicalSimKind === "dual-physical-sim"
                    ? "Physical SIM (Dual Physical SIM)"
                    : "Physical SIM (Nano-SIM + eSIM)"}
                </th>
                <th className="py-2 px-2.5 font-extrabold">eSIM Only</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orderedStorages.map((storage) => {
                const physicalVar = findMatrixVariant(
                  laneVariants,
                  storage,
                  physicalSimKind,
                  finishScope
                );
                const esimVar = findMatrixVariant(
                  laneVariants,
                  storage,
                  "esim-only",
                  finishScope
                );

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

                    {(
                      [
                        { simConfig: physicalSimKind, existing: physicalVar, testSuffix: "physical" },
                        { simConfig: "esim-only" as SimConfiguration, existing: esimVar, testSuffix: "esim" },
                      ] as const
                    ).map(({ simConfig, existing, testSuffix }) => {
                      const cellKey = getCellKey(storage, simConfig);
                      const draft = getCellDraft(storage, simConfig, existing);
                      const isSaving = savingCellKey === cellKey;
                      const isLive = Boolean(
                        existing && existing.available && existing.stockQuantity > 0 && existing.price > 0
                      );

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
                                : "border-slate-200 bg-slate-50/50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  isLive
                                    ? "bg-emerald-100 text-emerald-800"
                                    : existing
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-200/80 text-slate-600"
                                }`}
                              >
                                {isLive
                                  ? `Live · ${formatGhs(existing!.price)} (Qty ${existing!.stockQuantity})`
                                  : existing
                                    ? "Saved (Unavailable)"
                                    : "Not Configured"}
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
                                placeholder="Region (GB/US)"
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
                                placeholder="Model (A3106)"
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
