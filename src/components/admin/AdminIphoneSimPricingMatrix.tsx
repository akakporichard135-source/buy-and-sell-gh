import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Info,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import type { Product, ProductCondition, ProductVariant, SimConfiguration } from "../../types/product";
import { getVariantConditionLane, type VariantConditionLane } from "../../catalog/variantConditionLane";
import {
  formatRegionOfSaleLabel,
  formatSimConfigurationShortLabel,
  normalizeAppleModelIdentifier,
} from "../../catalog/variantHardwareMetadata";
import {
  APPLE_SIM_OFFICIAL_REFERENCE_URL,
  getIphoneSimCompatibility,
  resolveHardwareSpecForRegion,
  validateIphoneVariantHardwareCompatibility,
  type AppleIphoneHardwareVariantSpec,
} from "../../catalog/iphoneSimCompatibility";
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

interface HardwareColumnSpec {
  /** Stable unique key for this regional hardware column */
  key: string;
  simConfiguration: SimConfiguration;
  simConfigurationDescription?: string;
  appleModelIdentifier: string;
  regionOfSale: string;
  columnHeader: string;
  marketSublabel: string;
  testSuffix: string;
  /** True when created automatically from legacy variants missing model ID or region */
  isLegacyIncomplete?: boolean;
  /** True when user explicitly added an extra regional hardware column */
  removable?: boolean;
  /** Official Apple spec backing this column when verified */
  appleSpec?: AppleIphoneHardwareVariantSpec;
}

interface CellDraft {
  price: string;
  previousPrice: string;
  stockQuantity: string;
  regionOfSale: string;
  appleModelIdentifier: string;
  simConfigurationDescription: string;
  available: boolean;
}

interface VariantFixDraft {
  presetKey: string;
  appleModelIdentifier: string;
  regionOfSale: string;
  simConfiguration: SimConfiguration | "";
  simConfigurationDescription: string;
}

const QUICK_STORAGE_PRESETS = ["64GB", "128GB", "256GB", "512GB", "1TB", "2TB"];

function buildColumnKey(
  simConfiguration: SimConfiguration,
  appleModelIdentifier?: string | null,
  regionOfSale?: string | null
): string {
  const modelId = normalizeAppleModelIdentifier(appleModelIdentifier);
  const region = (regionOfSale ?? "").trim().toUpperCase();
  return `${simConfiguration}::${modelId}::${region}`;
}

function findExactMatrixVariant(
  variants: ProductVariant[],
  storage: string,
  col: HardwareColumnSpec,
  finishScope: string
): ProductVariant | undefined {
  const targetStorage = normalizeSpecToken(storage);
  const targetFinish = finishScope ? normalizeSpecToken(finishScope) : "";
  const targetModelId = normalizeAppleModelIdentifier(col.appleModelIdentifier);
  const targetRegion = (col.regionOfSale ?? "").trim().toUpperCase();

  return variants.find((variant) => {
    if (normalizeSpecToken(variant.storage) !== targetStorage) return false;
    if (variant.simConfiguration !== col.simConfiguration) return false;
    if (normalizeAppleModelIdentifier(variant.appleModelIdentifier) !== targetModelId) return false;
    if ((variant.regionOfSale ?? "").trim().toUpperCase() !== targetRegion) return false;
    if (targetFinish) {
      return normalizeSpecToken(variant.finish) === targetFinish;
    }
    return !variant.finish?.trim();
  });
}

function buildInitialDraft(
  col: HardwareColumnSpec,
  variant?: ProductVariant
): CellDraft {
  return {
    price: variant ? String(variant.price) : "",
    previousPrice:
      variant && variant.previousPrice !== null && variant.previousPrice !== undefined
        ? String(variant.previousPrice)
        : "",
    stockQuantity: variant ? String(variant.stockQuantity) : "",
    regionOfSale: (variant?.regionOfSale ?? col.regionOfSale ?? "").toUpperCase(),
    appleModelIdentifier: normalizeAppleModelIdentifier(
      variant?.appleModelIdentifier ?? col.appleModelIdentifier
    ),
    simConfigurationDescription:
      variant?.simConfigurationDescription ?? col.simConfigurationDescription ?? "",
    available: variant ? variant.available : true,
  };
}

/**
 * Apple-Verified Regional Hardware & Storage × SIM Pricing Matrix for EVERY iPhone model.
 *
 * Uses official Apple Support 118569, 108044, 108898, 109317 & 123879 specifications:
 * - Verifies every variant by exact Apple model identifier (Axxxx) + ISO region of sale + SIM hardware.
 * - Supports eSIM Only, Nano-SIM + eSIM, Dual Nano-SIM, and verified regional builds simultaneously.
 * - Keeps independent storage-specific GH₵ pricing, stock, and availability per exact hardware configuration.
 * - Never copies prices, stock, or availability across SIM types or regions, and never invents Apple A-numbers.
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

  // Classify every variant in this lane against official Apple compatibility rules
  const variantAuditMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof validateIphoneVariantHardwareCompatibility>>();
    for (const variant of laneVariants) {
      map.set(
        variant.id,
        validateIphoneVariantHardwareCompatibility(product, {
          appleModelIdentifier: variant.appleModelIdentifier,
          regionOfSale: variant.regionOfSale,
          simConfiguration: variant.simConfiguration,
          simConfigurationDescription: variant.simConfigurationDescription,
        })
      );
    }
    return map;
  }, [laneVariants, product]);

  const variantsNeedingAttention = useMemo(
    () =>
      laneVariants.filter((variant) => {
        const audit = variantAuditMap.get(variant.id);
        return (
          !variant.simConfiguration ||
          !audit?.valid ||
          Boolean(audit?.needsHardwareVerification)
        );
      }),
    [laneVariants, variantAuditMap]
  );

  const invalidVariantCount = useMemo(
    () =>
      laneVariants.filter((variant) => {
        const audit = variantAuditMap.get(variant.id);
        return Boolean(audit && !audit.valid);
      }).length,
    [laneVariants, variantAuditMap]
  );

  const [finishScope, setFinishScope] = useState<string>("");
  const [customStorageInput, setCustomStorageInput] = useState("");
  const [extraStorages, setExtraStorages] = useState<string[]>([]);
  const [customColumns, setCustomColumns] = useState<HardwareColumnSpec[]>([]);
  const [addPresetModelId, setAddPresetModelId] = useState<string>("");
  const [addPresetRegion, setAddPresetRegion] = useState<string>("");
  const [addPresetSim, setAddPresetSim] = useState<SimConfiguration | "">("");
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [fixDrafts, setFixDrafts] = useState<Record<string, VariantFixDraft>>({});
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

  // Build exact hardware configuration columns from:
  // 1) Existing classified variants (preserving every distinct regional/SIM variant without overwriting)
  // 2) Model's primary official Apple hardware configurations (only genuinely supported hardware)
  // 3) Any extra regional hardware columns added by Admin in this session
  const activeHardwareColumns = useMemo<HardwareColumnSpec[]>(() => {
    const cols: HardwareColumnSpec[] = [];
    const seenKeys = new Set<string>();

    const pushCol = (col: HardwareColumnSpec) => {
      if (seenKeys.has(col.key)) return;
      seenKeys.add(col.key);
      cols.push(col);
    };

    // 1. Existing classified variants in this lane
    for (const v of laneVariants) {
      if (!v.simConfiguration) continue;
      const modelId = normalizeAppleModelIdentifier(v.appleModelIdentifier);
      const region = (v.regionOfSale ?? "").trim().toUpperCase();
      const key = buildColumnKey(v.simConfiguration, modelId, region);
      const matchedSpec =
        compatibility.hardwareVariants.find(
          (spec) => spec.modelIdentifier.toUpperCase() === modelId
        ) ??
        (compatibility.registryEntry && region
          ? resolveHardwareSpecForRegion(compatibility.registryEntry, region) ?? undefined
          : undefined);
      const simLabel = formatSimConfigurationShortLabel(
        v.simConfiguration,
        v.simConfigurationDescription
      );
      const regionLabel = region ? formatRegionOfSaleLabel(region) : "Region unverified";
      pushCol({
        key,
        simConfiguration: v.simConfiguration,
        simConfigurationDescription: v.simConfigurationDescription,
        appleModelIdentifier: modelId,
        regionOfSale: region,
        columnHeader: simLabel,
        marketSublabel: [modelId || "Model ID unverified", regionLabel].join(" · "),
        testSuffix: normalizeSpecToken(`${v.simConfiguration}-${modelId || "any"}-${region || "any"}`),
        isLegacyIncomplete: !modelId || !region,
        appleSpec: matchedSpec,
      });
    }

    // 2. Primary verified Apple hardware columns (only if no column for that SIM config exists yet)
    if (compatibility.appleVerified && compatibility.hardwareVariants.length > 0) {
      const hasSimInCols = (sim: SimConfiguration) =>
        cols.some((c) => c.simConfiguration === sim);

      // Prefer Rest-of-World (UK/EU/Global) Nano-SIM + eSIM when supported
      const rowNanoSpec = compatibility.hardwareVariants.find(
        (s) => s.primarySimConfiguration === "nano-sim-esim" && s.isRestOfWorld
      ) ?? compatibility.hardwareVariants.find((s) => s.primarySimConfiguration === "nano-sim-esim");
      if (rowNanoSpec && !hasSimInCols("nano-sim-esim")) {
        const defaultRegion = rowNanoSpec.suggestedRegions[0] ?? "GB";
        pushCol({
          key: buildColumnKey("nano-sim-esim", rowNanoSpec.modelIdentifier, defaultRegion),
          simConfiguration: "nano-sim-esim",
          appleModelIdentifier: rowNanoSpec.modelIdentifier,
          regionOfSale: defaultRegion,
          columnHeader: "Nano-SIM + eSIM",
          marketSublabel: `${rowNanoSpec.modelIdentifier} · ${formatRegionOfSaleLabel(defaultRegion)}`,
          testSuffix: `nanosimesim-${rowNanoSpec.modelIdentifier.toLowerCase()}-${defaultRegion.toLowerCase()}`,
          appleSpec: rowNanoSpec,
        });
      }

      // Prefer US/PR eSIM-only column when supported (iPhone 14–18, Air, Duo)
      const esimSpec =
        compatibility.hardwareVariants.find(
          (s) => s.primarySimConfiguration === "esim-only" && s.regionCodes.includes("US")
        ) ??
        compatibility.hardwareVariants.find((s) => s.primarySimConfiguration === "esim-only");
      if (esimSpec && !hasSimInCols("esim-only")) {
        const defaultRegion = esimSpec.suggestedRegions[0] ?? "US";
        pushCol({
          key: buildColumnKey("esim-only", esimSpec.modelIdentifier, defaultRegion),
          simConfiguration: "esim-only",
          appleModelIdentifier: esimSpec.modelIdentifier,
          regionOfSale: defaultRegion,
          columnHeader: "eSIM Only",
          marketSublabel: `${esimSpec.modelIdentifier} · ${formatRegionOfSaleLabel(defaultRegion)}`,
          testSuffix: `esimonly-${esimSpec.modelIdentifier.toLowerCase()}-${defaultRegion.toLowerCase()}`,
          appleSpec: esimSpec,
        });
      }

      // If iPhone Air / Duo (eSIM-only worldwide), also offer UK/Global eSIM-only column if only 1 column exists
      if (compatibility.compatibilityMode === "esim-only-worldwide") {
        const rowEsimSpec = compatibility.hardwareVariants.find((s) => s.isRestOfWorld);
        if (rowEsimSpec) {
          const defaultRegion = rowEsimSpec.suggestedRegions[0] ?? "GB";
          pushCol({
            key: buildColumnKey("esim-only", rowEsimSpec.modelIdentifier, defaultRegion),
            simConfiguration: "esim-only",
            appleModelIdentifier: rowEsimSpec.modelIdentifier,
            regionOfSale: defaultRegion,
            columnHeader: "eSIM Only",
            marketSublabel: `${rowEsimSpec.modelIdentifier} · ${formatRegionOfSaleLabel(defaultRegion)}`,
            testSuffix: `esimonly-${rowEsimSpec.modelIdentifier.toLowerCase()}-${defaultRegion.toLowerCase()}`,
            appleSpec: rowEsimSpec,
          });
        }
      }

      // If Nano-SIM only (e.g. iPhone X), add its primary verified column
      if (compatibility.compatibilityMode === "nano-sim-only" && cols.length === 0) {
        const nanoOnlySpec =
          compatibility.hardwareVariants.find((s) => s.isRestOfWorld) ??
          compatibility.hardwareVariants[0];
        if (nanoOnlySpec) {
          const defaultRegion = nanoOnlySpec.suggestedRegions[0] ?? "GB";
          pushCol({
            key: buildColumnKey(
              nanoOnlySpec.primarySimConfiguration,
              nanoOnlySpec.modelIdentifier,
              defaultRegion
            ),
            simConfiguration: nanoOnlySpec.primarySimConfiguration,
            simConfigurationDescription: nanoOnlySpec.defaultVerifiedDescription,
            appleModelIdentifier: nanoOnlySpec.modelIdentifier,
            regionOfSale: defaultRegion,
            columnHeader: nanoOnlySpec.simCapabilityLabel,
            marketSublabel: `${nanoOnlySpec.modelIdentifier} · ${formatRegionOfSaleLabel(defaultRegion)}`,
            testSuffix: `nanoonly-${nanoOnlySpec.modelIdentifier.toLowerCase()}-${defaultRegion.toLowerCase()}`,
            appleSpec: nanoOnlySpec,
          });
        }
      }
    } else if (cols.length === 0) {
      // Unverified/future iPhone model: do NOT invent A-numbers; provide clean unpinned starter columns
      pushCol({
        key: buildColumnKey("nano-sim-esim", "", ""),
        simConfiguration: "nano-sim-esim",
        appleModelIdentifier: "",
        regionOfSale: "",
        columnHeader: "Nano-SIM + eSIM",
        marketSublabel: "Enter verified Apple Model ID & Region",
        testSuffix: "nanosimesim-unverified",
      });
      pushCol({
        key: buildColumnKey("esim-only", "", ""),
        simConfiguration: "esim-only",
        appleModelIdentifier: "",
        regionOfSale: "",
        columnHeader: "eSIM Only",
        marketSublabel: "Enter verified Apple Model ID & Region",
        testSuffix: "esimonly-unverified",
      });
    }

    // 3. Extra Admin-added regional hardware columns + any column that currently has unsaved cell drafts
    for (const custom of customColumns) {
      pushCol(custom);
    }

    return cols;
  }, [laneVariants, compatibility, customColumns]);

  const getCellKey = (storage: string, col: HardwareColumnSpec) =>
    `${normalizeSpecToken(storage)}::${col.key}::${normalizeSpecToken(finishScope)}`;

  const getCellDraft = (
    storage: string,
    col: HardwareColumnSpec,
    existing?: ProductVariant
  ): CellDraft => {
    const key = getCellKey(storage, col);
    return drafts[key] ?? buildInitialDraft(col, existing);
  };

  const updateCellDraft = (
    storage: string,
    col: HardwareColumnSpec,
    existing: ProductVariant | undefined,
    patch: Partial<CellDraft>
  ) => {
    const key = getCellKey(storage, col);
    // Pin any starter column the Admin begins editing so saving a sibling regional column never hides their draft
    if (!col.isLegacyIncomplete) {
      setCustomColumns((prev) => (prev.some((c) => c.key === col.key) ? prev : [...prev, col]));
    }
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? buildInitialDraft(col, existing)),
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

  const handleAddRegionalColumn = (
    spec: AppleIphoneHardwareVariantSpec,
    regionOverride?: string,
    simOverride?: SimConfiguration
  ) => {
    const region = (regionOverride || spec.suggestedRegions[0] || "").trim().toUpperCase();
    const simConfig = simOverride && spec.allowedSimConfigurations.includes(simOverride)
      ? simOverride
      : spec.primarySimConfiguration;

    const check = validateIphoneVariantHardwareCompatibility(product, {
      appleModelIdentifier: spec.modelIdentifier,
      regionOfSale: region,
      simConfiguration: simConfig,
      simConfigurationDescription:
        simConfig === "other-verified" ? spec.defaultVerifiedDescription : undefined,
    });
    if (!check.valid) {
      setErrorMsg(check.message || "Selected regional hardware configuration is invalid.");
      return;
    }

    const key = buildColumnKey(simConfig, spec.modelIdentifier, region);
    if (activeHardwareColumns.some((c) => c.key === key)) {
      setStatusMsg(
        `Column for ${spec.modelIdentifier} (${formatRegionOfSaleLabel(region)} · ${formatSimConfigurationShortLabel(simConfig, spec.defaultVerifiedDescription)}) is already open in the matrix.`
      );
      return;
    }

    setErrorMsg("");
    setCustomColumns((prev) => [
      ...prev,
      {
        key,
        simConfiguration: simConfig,
        simConfigurationDescription:
          simConfig === "other-verified" ? spec.defaultVerifiedDescription : undefined,
        appleModelIdentifier: spec.modelIdentifier,
        regionOfSale: region,
        columnHeader: formatSimConfigurationShortLabel(simConfig, spec.defaultVerifiedDescription),
        marketSublabel: `${spec.modelIdentifier} · ${formatRegionOfSaleLabel(region)}`,
        testSuffix: normalizeSpecToken(`${simConfig}-${spec.modelIdentifier}-${region}`),
        removable: true,
        appleSpec: spec,
      },
    ]);
    setStatusMsg(
      `Added regional hardware column ${spec.modelIdentifier} · ${formatRegionOfSaleLabel(region)} (${formatSimConfigurationShortLabel(simConfig, spec.defaultVerifiedDescription)}). Enter its independent price & stock to save.`
    );
  };

  const getFixDraft = (variant: ProductVariant): VariantFixDraft => {
    if (fixDrafts[variant.id]) return fixDrafts[variant.id];
    const currentModelId = normalizeAppleModelIdentifier(variant.appleModelIdentifier);
    const currentRegion = (variant.regionOfSale ?? "").trim().toUpperCase();
    const currentSim = variant.simConfiguration ?? "";
    const matchedSpec =
      compatibility.hardwareVariants.find(
        (s) => s.modelIdentifier.toUpperCase() === currentModelId
      ) ??
      (compatibility.registryEntry && currentRegion
        ? resolveHardwareSpecForRegion(compatibility.registryEntry, currentRegion)
        : null);
    return {
      presetKey: matchedSpec ? matchedSpec.modelIdentifier : "",
      appleModelIdentifier: currentModelId,
      regionOfSale: currentRegion,
      simConfiguration: currentSim,
      simConfigurationDescription: variant.simConfigurationDescription ?? "",
    };
  };

  const updateFixDraft = (variant: ProductVariant, patch: Partial<VariantFixDraft>) => {
    setFixDrafts((prev) => ({
      ...prev,
      [variant.id]: {
        ...(prev[variant.id] ?? getFixDraft(variant)),
        ...patch,
      },
    }));
  };

  const handleSelectFixPreset = (variant: ProductVariant, modelId: string) => {
    const spec = compatibility.hardwareVariants.find((s) => s.modelIdentifier === modelId);
    if (!spec) {
      updateFixDraft(variant, { presetKey: "" });
      return;
    }
    const existingRegion = (fixDrafts[variant.id]?.regionOfSale || variant.regionOfSale || "")
      .trim()
      .toUpperCase();
    const regionValidForSpec =
      existingRegion &&
      (spec.regionCodes.includes(existingRegion) ||
        (spec.isRestOfWorld &&
          !compatibility.hardwareVariants.some(
            (o) => o.modelIdentifier !== spec.modelIdentifier && o.regionCodes.includes(existingRegion)
          )));
    const nextRegion = regionValidForSpec ? existingRegion : spec.suggestedRegions[0] ?? "";

    updateFixDraft(variant, {
      presetKey: spec.modelIdentifier,
      appleModelIdentifier: spec.modelIdentifier,
      regionOfSale: nextRegion,
      simConfiguration: spec.primarySimConfiguration,
      simConfigurationDescription:
        spec.primarySimConfiguration === "other-verified"
          ? spec.defaultVerifiedDescription ?? ""
          : "",
    });
  };

  const handleApplyVerifiedVariantHardware = async (variant: ProductVariant) => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setErrorMsg("Supabase is required to update production variant hardware classification.");
      return;
    }

    const draft = getFixDraft(variant);
    const targetModelId = normalizeAppleModelIdentifier(draft.appleModelIdentifier);
    const targetRegion = draft.regionOfSale.trim().toUpperCase();
    const targetSim = draft.simConfiguration;
    const targetSimDesc =
      targetSim === "other-verified" ? draft.simConfigurationDescription.trim() : "";

    if (!targetSim) {
      setErrorMsg(`Choose a verified SIM configuration for ${variant.storage || variant.title}.`);
      return;
    }

    const validation = validateIphoneVariantHardwareCompatibility(product, {
      appleModelIdentifier: targetModelId || undefined,
      regionOfSale: targetRegion || undefined,
      simConfiguration: targetSim,
      simConfigurationDescription: targetSimDesc || undefined,
    });
    if (!validation.valid) {
      setErrorMsg(validation.message || "Selected hardware configuration is not valid for this iPhone.");
      return;
    }

    const existingCollision = laneVariants.find(
      (candidate) =>
        candidate.id !== variant.id &&
        normalizeSpecToken(candidate.storage) === normalizeSpecToken(variant.storage) &&
        normalizeSpecToken(candidate.finish) === normalizeSpecToken(variant.finish) &&
        candidate.simConfiguration === targetSim &&
        normalizeAppleModelIdentifier(candidate.appleModelIdentifier) === targetModelId &&
        (candidate.regionOfSale ?? "").trim().toUpperCase() === targetRegion
    );
    if (existingCollision) {
      setErrorMsg(
        `A ${variant.storage || "Standard"} variant already exists for ${targetModelId || "this model"} ${targetRegion ? `(${targetRegion}) ` : ""}· ${formatSimConfigurationShortLabel(targetSim, targetSimDesc)}. Edit or remove the duplicate row first.`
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
          appleModelIdentifier: targetModelId || undefined,
          regionOfSale: targetRegion || undefined,
          simConfiguration: targetSim,
          simConfigurationDescription: targetSimDesc || undefined,
        },
      ]);
      await onRefresh();
      setFixDrafts((prev) => {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      });
      setStatusMsg(
        `Verified ${variant.storage || variant.title} in place as ${[
          targetModelId,
          targetRegion ? formatRegionOfSaleLabel(targetRegion) : "",
          formatSimConfigurationShortLabel(targetSim, targetSimDesc),
        ]
          .filter(Boolean)
          .join(" · ")} without changing or copying its price (${variant.price > 0 ? formatGhs(variant.price) : "Unpriced"}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update variant hardware classification."
      );
    } finally {
      setClassifyingVariantId(null);
    }
  };

  const handleSaveCell = async (
    storage: string,
    col: HardwareColumnSpec,
    existing?: ProductVariant
  ) => {
    if (import.meta.env.PROD && backendStatus !== "supabase") {
      setErrorMsg("Supabase is required to save production variant pricing.");
      return;
    }

    const cellKey = getCellKey(storage, col);
    const draft = getCellDraft(storage, col, existing);

    const parsedPrice = draft.price.trim() === "" ? 0 : Number(draft.price);
    const parsedPrev =
      draft.previousPrice.trim() === "" ? null : Number(draft.previousPrice);
    const parsedQty =
      draft.stockQuantity.trim() === "" ? 0 : Number(draft.stockQuantity);
    const region = draft.regionOfSale.trim().toUpperCase() || undefined;
    const modelId = normalizeAppleModelIdentifier(draft.appleModelIdentifier) || undefined;
    const simDesc =
      col.simConfiguration === "other-verified"
        ? draft.simConfigurationDescription.trim() || col.simConfigurationDescription || undefined
        : undefined;

    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      (parsedPrev !== null && (!Number.isFinite(parsedPrev) || parsedPrev < 0)) ||
      !Number.isInteger(parsedQty) ||
      parsedQty < 0
    ) {
      setErrorMsg(
        `Invalid price or stock for ${storage} (${col.columnHeader}). Enter non-negative GH₵ prices and whole-number stock.`
      );
      return;
    }

    // Enforce official Apple model-ID + region + SIM hardware compatibility (and Migration 033 checks)
    const appleValidation = validateIphoneVariantHardwareCompatibility(product, {
      appleModelIdentifier: modelId,
      regionOfSale: region,
      simConfiguration: col.simConfiguration,
      simConfigurationDescription: simDesc,
    });
    if (!appleValidation.valid) {
      setErrorMsg(
        appleValidation.message ||
          `${product.name} does not support this Apple model/region/SIM combination.`
      );
      return;
    }

    const effectiveAvailable = draft.available && parsedPrice > 0 && parsedQty > 0;
    const effectiveStockStatus: Product["stockStatus"] =
      parsedPrice > 0 && parsedQty > 0
        ? parsedQty <= 2
          ? "Low Stock"
          : "In Stock"
        : "Out of Stock";

    const simTitleLabel = formatSimConfigurationShortLabel(col.simConfiguration, simDesc);
    const titleParts = [
      product.name,
      storage,
      finishScope || undefined,
      simTitleLabel,
      modelId || undefined,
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
        simConfiguration: col.simConfiguration,
        simConfigurationDescription: simDesc,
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
        `Saved ${storage} · ${simTitleLabel}${modelId ? ` · ${modelId}` : ""}${region ? ` (${region})` : ""} — ${parsedPrice > 0 ? formatGhs(parsedPrice) : "Unpriced"}, Stock: ${parsedQty}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save SIM pricing variant."
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  const selectedAddPresetSpec = useMemo(
    () => compatibility.hardwareVariants.find((s) => s.modelIdentifier === addPresetModelId) ?? null,
    [compatibility.hardwareVariants, addPresetModelId]
  );

  return (
    <div
      data-testid="admin-iphone-sim-pricing-matrix"
      data-sim-compatibility={compatibility.compatibilityMode}
      data-apple-verified={compatibility.appleVerified ? "true" : "false"}
      className="md:col-span-2 rounded-xl border border-amber-200 bg-white p-4 space-y-3.5 shadow-2xs"
    >
      {/* 1. Header & Official Apple Compatibility Summary */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <Smartphone size={14} className="text-[#d4af37]" />
              <span>
                iPhone Regional Hardware &amp; SIM Storage Pricing Matrix (
                {conditionLane === "uk-used" ? "UK Used" : "Brand New"})
              </span>
            </h4>
            <span
              data-testid="sim-matrix-hardware-badge"
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                compatibility.appleVerified
                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                  : "bg-amber-50 text-amber-900 border-amber-200"
              }`}
            >
              {compatibility.hardwareSummary}
            </span>
            {compatibility.supportsDualEsim && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Dual eSIM Supported
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 flex items-start gap-1.5 leading-relaxed">
            <Info size={13} className="text-amber-600 shrink-0 mt-0.5" />
            <span>
              {compatibility.hardwareNote}{" "}
              <a
                href={APPLE_SIM_OFFICIAL_REFERENCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold text-amber-800 hover:underline"
              >
                <span>Apple Support 118569</span>
                <ExternalLink size={10} />
              </a>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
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

      {/* 2. Official Apple Regional Hardware Models Strip + Add Regional Column Control */}
      {compatibility.appleVerified && compatibility.hardwareVariants.length > 0 && (
        <div
          data-testid="sim-matrix-apple-reference-strip"
          className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800">
              <Globe size={13} className="text-[#b4830c]" />
              <span>
                Official Apple Hardware Models for {compatibility.registryEntry?.marketingName} (Support 108044 / 118569)
              </span>
            </div>
            <span className="text-[10px] font-medium text-slate-500">
              Add a separate regional column whenever stock or GH₵ pricing differs by region
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {compatibility.hardwareVariants.map((spec) => {
              const primaryLabel = formatSimConfigurationShortLabel(
                spec.primarySimConfiguration,
                spec.defaultVerifiedDescription
              );
              const badgeClass =
                spec.primarySimConfiguration === "esim-only"
                  ? "bg-amber-100 text-amber-950 border-amber-200"
                  : spec.primarySimConfiguration === "dual-physical-sim"
                    ? "bg-indigo-50 text-indigo-900 border-indigo-200"
                    : "bg-emerald-50 text-emerald-900 border-emerald-200";
              return (
                <div
                  key={spec.modelIdentifier}
                  data-testid={`apple-ref-spec-${spec.modelIdentifier.toLowerCase()}`}
                  className="rounded-lg border border-slate-200 bg-white p-2.5 flex flex-col justify-between gap-1.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-black text-slate-900 tracking-tight">
                        {spec.modelIdentifier}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${badgeClass}`}>
                        {primaryLabel}
                      </span>
                    </div>
                    <p className="text-[10px] font-semibold text-slate-700 leading-snug">
                      {spec.marketLabel}
                    </p>
                    <p className="text-[10px] text-slate-500 leading-snug">
                      {spec.simCapabilityLabel}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100">
                    {spec.suggestedRegions.slice(0, 3).map((reg) => {
                      const alreadyOpen = activeHardwareColumns.some(
                        (c) =>
                          c.key ===
                          buildColumnKey(spec.primarySimConfiguration, spec.modelIdentifier, reg)
                      );
                      return (
                        <button
                          key={`${spec.modelIdentifier}-${reg}`}
                          type="button"
                          disabled={alreadyOpen}
                          data-testid={`add-regional-col-${spec.modelIdentifier.toLowerCase()}-${reg.toLowerCase()}`}
                          onClick={() => handleAddRegionalColumn(spec, reg)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition ${
                            alreadyOpen
                              ? "bg-slate-100 text-slate-400 cursor-default"
                              : "bg-slate-900 hover:bg-[#b4830c] text-white"
                          }`}
                          title={
                            alreadyOpen
                              ? `Column for ${spec.modelIdentifier} (${reg}) is already shown`
                              : `Add separate pricing column for ${spec.modelIdentifier} · ${formatRegionOfSaleLabel(reg)}`
                          }
                        >
                          {alreadyOpen ? `✓ ${reg}` : `+ ${reg}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Custom region builder for any exact ISO country within an Apple model ID */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="font-semibold text-slate-600">Add another regional SKU:</span>
            <select
              aria-label="Select Apple hardware model identifier"
              data-testid="sim-matrix-add-model-select"
              value={addPresetModelId}
              onChange={(e) => {
                const nextId = e.target.value;
                setAddPresetModelId(nextId);
                const found = compatibility.hardwareVariants.find((s) => s.modelIdentifier === nextId);
                setAddPresetRegion(found?.suggestedRegions[0] ?? "");
                setAddPresetSim(found?.primarySimConfiguration ?? "");
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
            >
              <option value="">Choose Apple Model ID...</option>
              {compatibility.hardwareVariants.map((spec) => (
                <option key={spec.modelIdentifier} value={spec.modelIdentifier}>
                  {spec.modelIdentifier} — {spec.simCapabilityLabel} ({spec.marketLabel})
                </option>
              ))}
            </select>
            {selectedAddPresetSpec && (
              <>
                <input
                  type="text"
                  maxLength={2}
                  aria-label="ISO region code for new regional column"
                  data-testid="sim-matrix-add-region-input"
                  value={addPresetRegion}
                  onChange={(e) => setAddPresetRegion(e.target.value.toUpperCase())}
                  placeholder="ISO (e.g. AE)"
                  className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] uppercase font-bold"
                />
                {selectedAddPresetSpec.allowedSimConfigurations.length > 1 && (
                  <select
                    aria-label="SIM configuration for new regional column"
                    value={addPresetSim}
                    onChange={(e) => setAddPresetSim(e.target.value as SimConfiguration)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                  >
                    {selectedAddPresetSpec.allowedSimConfigurations.map((simOpt) => (
                      <option key={simOpt} value={simOpt}>
                        {formatSimConfigurationShortLabel(
                          simOpt,
                          selectedAddPresetSpec.defaultVerifiedDescription
                        )}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  data-testid="sim-matrix-add-regional-col-btn"
                  onClick={() => {
                    handleAddRegionalColumn(
                      selectedAddPresetSpec,
                      addPresetRegion,
                      (addPresetSim || undefined) as SimConfiguration | undefined
                    );
                    setAddPresetModelId("");
                    setAddPresetRegion("");
                    setAddPresetSim("");
                  }}
                  className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-[#b4830c] text-white font-bold inline-flex items-center gap-1"
                >
                  <Plus size={11} />
                  <span>Add Column</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Unclassified / Needs Hardware Verification / Invalid Variants Panel */}
      {variantsNeedingAttention.length > 0 && (
        <div
          data-testid="sim-matrix-unclassified-banner"
          className={`rounded-xl border p-3 space-y-2 ${
            invalidVariantCount > 0
              ? "border-rose-300 bg-rose-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              {invalidVariantCount > 0 ? (
                <ShieldAlert size={14} className="text-rose-600 shrink-0" />
              ) : (
                <AlertTriangle size={14} className="text-amber-600 shrink-0" />
              )}
              <span>
                {variantsNeedingAttention.length} existing{" "}
                {conditionLane === "uk-used" ? "UK Used" : "Brand New"} variant
                {variantsNeedingAttention.length === 1 ? "" : "s"} need verified Apple hardware &amp; SIM assignment
              </span>
            </div>
            {invalidVariantCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold">
                {invalidVariantCount} invalid assignment{invalidVariantCount === 1 ? "" : "s"} detected
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-700">
            Select each variant&apos;s exact Apple model identifier (from Settings → General → About → Model Number) and country/region of purchase. Updates the existing row in place without duplicating or copying its price.
          </p>

          <div className="space-y-2">
            {variantsNeedingAttention.map((variant) => {
              const audit = variantAuditMap.get(variant.id);
              const draft = getFixDraft(variant);
              const liveDraftCheck = validateIphoneVariantHardwareCompatibility(product, {
                appleModelIdentifier: draft.appleModelIdentifier || undefined,
                regionOfSale: draft.regionOfSale || undefined,
                simConfiguration: draft.simConfiguration || undefined,
                simConfigurationDescription:
                  draft.simConfiguration === "other-verified"
                    ? draft.simConfigurationDescription
                    : undefined,
              });
              const busy = classifyingVariantId === variant.id;
              const isInvalidStored = Boolean(audit && !audit.valid);

              return (
                <div
                  key={variant.id}
                  data-testid={`sim-unclassified-row-${variant.id}`}
                  className={`rounded-lg border bg-white p-2.5 space-y-2 text-[11px] ${
                    isInvalidStored ? "border-rose-300" : "border-amber-200/80"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-1.5">
                      <span>{variant.storage || variant.title}</span>
                      {variant.finish ? (
                        <span className="text-slate-500">· {variant.finish}</span>
                      ) : null}
                      <span className="text-slate-500">
                        · {variant.price > 0 ? formatGhs(variant.price) : "Missing Price"} · Stock{" "}
                        {variant.stockQuantity}
                      </span>
                      {variant.simConfiguration ? (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isInvalidStored
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          Current:{" "}
                          {formatSimConfigurationShortLabel(
                            variant.simConfiguration,
                            variant.simConfigurationDescription
                          )}
                          {variant.appleModelIdentifier ? ` · ${variant.appleModelIdentifier}` : ""}
                          {variant.regionOfSale ? ` (${variant.regionOfSale})` : ""}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                          Unclassified SIM
                        </span>
                      )}
                    </div>
                  </div>

                  {isInvalidStored && audit?.message && (
                    <p className="text-[10px] font-semibold text-rose-700">{audit.message}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {compatibility.appleVerified && compatibility.hardwareVariants.length > 0 && (
                      <select
                        aria-label={`Apple hardware model preset for ${variant.storage || variant.title}`}
                        data-testid={`fix-preset-${variant.id}`}
                        value={draft.presetKey}
                        onChange={(e) => handleSelectFixPreset(variant, e.target.value)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold max-w-[290px]"
                      >
                        <option value="">Choose Official Apple Model ID...</option>
                        {compatibility.hardwareVariants.map((spec) => (
                          <option key={spec.modelIdentifier} value={spec.modelIdentifier}>
                            {spec.modelIdentifier} · {spec.simCapabilityLabel} ({spec.marketLabel})
                          </option>
                        ))}
                      </select>
                    )}

                    <input
                      type="text"
                      aria-label={`Apple model ID for ${variant.storage || variant.title}`}
                      data-testid={`fix-model-id-${variant.id}`}
                      value={draft.appleModelIdentifier}
                      onChange={(e) =>
                        updateFixDraft(variant, {
                          appleModelIdentifier: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="Model (e.g. A3717)"
                      className="w-28 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase font-bold"
                    />

                    <input
                      type="text"
                      maxLength={2}
                      aria-label={`Region code for ${variant.storage || variant.title}`}
                      data-testid={`fix-region-${variant.id}`}
                      value={draft.regionOfSale}
                      onChange={(e) => {
                        const nextReg = e.target.value.toUpperCase();
                        const resolvedSpec =
                          compatibility.registryEntry && /^[A-Z]{2}$/.test(nextReg)
                            ? resolveHardwareSpecForRegion(compatibility.registryEntry, nextReg)
                            : null;
                        updateFixDraft(variant, {
                          regionOfSale: nextReg,
                          ...(resolvedSpec
                            ? {
                                presetKey: resolvedSpec.modelIdentifier,
                                appleModelIdentifier:
                                  draft.appleModelIdentifier || resolvedSpec.modelIdentifier,
                                simConfiguration:
                                  draft.simConfiguration || resolvedSpec.primarySimConfiguration,
                              }
                            : {}),
                        });
                      }}
                      placeholder="ISO (GB/US/AE)"
                      className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase font-bold"
                    />

                    <select
                      aria-label={`SIM configuration for ${variant.storage || variant.title}`}
                      data-testid={`fix-sim-${variant.id}`}
                      value={draft.simConfiguration}
                      onChange={(e) =>
                        updateFixDraft(variant, {
                          simConfiguration: e.target.value as SimConfiguration | "",
                        })
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold"
                    >
                      <option value="">SIM configuration...</option>
                      {compatibility.allowedSimConfigurations.map((simOpt) => (
                        <option key={simOpt} value={simOpt}>
                          {formatSimConfigurationShortLabel(simOpt)}
                        </option>
                      ))}
                    </select>

                    {draft.simConfiguration === "other-verified" && (
                      <input
                        type="text"
                        aria-label={`Verified SIM details for ${variant.storage || variant.title}`}
                        value={draft.simConfigurationDescription}
                        onChange={(e) =>
                          updateFixDraft(variant, {
                            simConfigurationDescription: e.target.value,
                          })
                        }
                        placeholder="Verified SIM description"
                        className="w-44 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px]"
                      />
                    )}

                    <button
                      type="button"
                      disabled={busy || !draft.simConfiguration || !liveDraftCheck.valid}
                      data-testid={`apply-verified-hardware-${variant.id}`}
                      onClick={() => void handleApplyVerifiedVariantHardware(variant)}
                      className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-[#b4830c] text-white font-bold text-[10px] transition disabled:opacity-45"
                    >
                      {busy ? "Saving..." : "Apply Verified Hardware"}
                    </button>
                  </div>

                  {!liveDraftCheck.valid && liveDraftCheck.message && (
                    <p className="text-[10px] font-semibold text-rose-700">
                      {liveDraftCheck.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Add Storage Tier Quick Row */}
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

      {/* 5. Storage × Exact Regional Hardware Configuration Pricing Table */}
      {orderedStorages.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          Click a storage preset above (e.g. <strong>+ 128GB</strong>, <strong>+ 256GB</strong>, <strong>+ 512GB</strong>) or add Storage Tiers below to configure regional SIM pricing.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-700 text-[10px]">
                <th className="py-2 px-2.5 font-extrabold uppercase tracking-wider w-24">
                  Storage
                </th>
                {activeHardwareColumns.map((col) => (
                  <th
                    key={col.key}
                    data-testid={`sim-matrix-col-header-${col.testSuffix}`}
                    className="py-2 px-2.5 font-extrabold"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="uppercase tracking-wider text-slate-900">
                          {col.columnHeader}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500 normal-case mt-0.5">
                          {col.marketSublabel}
                        </div>
                      </div>
                      {col.removable && (
                        <button
                          type="button"
                          aria-label={`Remove ${col.marketSublabel} column`}
                          onClick={() =>
                            setCustomColumns((prev) => prev.filter((c) => c.key !== col.key))
                          }
                          className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orderedStorages.map((storage) => (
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

                  {activeHardwareColumns.map((col) => {
                    const existing = findExactMatrixVariant(
                      laneVariants,
                      storage,
                      col,
                      finishScope
                    );
                    const cellKey = getCellKey(storage, col);
                    const draft = getCellDraft(storage, col, existing);
                    const isSaving = savingCellKey === cellKey;
                    const liveCellValidation = validateIphoneVariantHardwareCompatibility(product, {
                      appleModelIdentifier: draft.appleModelIdentifier || undefined,
                      regionOfSale: draft.regionOfSale || undefined,
                      simConfiguration: col.simConfiguration,
                      simConfigurationDescription:
                        col.simConfiguration === "other-verified"
                          ? draft.simConfigurationDescription || col.simConfigurationDescription
                          : undefined,
                    });

                    const isLive = Boolean(
                      existing &&
                        existing.available &&
                        existing.stockQuantity > 0 &&
                        existing.price > 0 &&
                        liveCellValidation.valid
                    );
                    const isMissingPrice = Boolean(existing && existing.price <= 0);
                    const isOutOfStock = Boolean(
                      existing && existing.price > 0 && existing.stockQuantity <= 0
                    );

                    const badgeLabel = !liveCellValidation.valid
                      ? "Invalid Hardware Combo"
                      : isLive
                        ? `Live · ${formatGhs(existing!.price)} (Qty ${existing!.stockQuantity})`
                        : isMissingPrice
                          ? "Missing Price (Unavailable)"
                          : isOutOfStock
                            ? `Out of Stock · ${formatGhs(existing!.price)}`
                            : existing
                              ? "Hidden / Inactive"
                              : "Not Configured (Unavailable)";

                    const badgeTone = !liveCellValidation.valid
                      ? "bg-rose-100 text-rose-800"
                      : isLive
                        ? "bg-emerald-100 text-emerald-800"
                        : isMissingPrice
                          ? "bg-amber-100 text-amber-900"
                          : isOutOfStock
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-200/80 text-slate-600";

                    return (
                      <td
                        key={col.key}
                        className="py-2.5 px-2.5 min-w-[290px]"
                        data-testid={`sim-matrix-cell-${normalizeSpecToken(storage)}-${col.testSuffix}`}
                      >
                        <div
                          className={`rounded-lg border p-2.5 space-y-2 ${
                            !liveCellValidation.valid
                              ? "border-rose-300 bg-rose-50/35"
                              : isLive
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
                                  updateCellDraft(storage, col, existing, {
                                    available: e.target.checked,
                                  })
                                }
                              />
                              <span>Active</span>
                            </label>
                          </div>

                          <div className="grid grid-cols-[minmax(88px,1.25fr)_minmax(76px,1fr)_minmax(58px,0.75fr)] gap-1.5">
                            <input
                              aria-label={`${storage} ${col.testSuffix} price GH₵`}
                              type="number"
                              min="0"
                              step="1"
                              placeholder="Price GH₵"
                              value={draft.price}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  price: e.target.value,
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                            />
                            <input
                              aria-label={`${storage} ${col.testSuffix} previous price`}
                              type="number"
                              min="0"
                              step="1"
                              placeholder="Prev GH₵"
                              value={draft.previousPrice}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  previousPrice: e.target.value,
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                            />
                            <input
                              aria-label={`${storage} ${col.testSuffix} stock quantity`}
                              type="number"
                              min="0"
                              step="1"
                              placeholder="Stock"
                              value={draft.stockQuantity}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  stockQuantity: e.target.value,
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                            />
                          </div>

                          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5 items-center">
                            <input
                              aria-label={`${storage} ${col.testSuffix} region`}
                              type="text"
                              maxLength={2}
                              placeholder="Region (ISO)"
                              value={draft.regionOfSale}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  regionOfSale: e.target.value.toUpperCase(),
                                })
                              }
                              className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase font-semibold"
                            />
                            <input
                              aria-label={`${storage} ${col.testSuffix} model ID`}
                              type="text"
                              placeholder="Model (Axxxx)"
                              value={draft.appleModelIdentifier}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  appleModelIdentifier: e.target.value.toUpperCase(),
                                })
                              }
                              className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] uppercase font-semibold"
                            />
                            <button
                              type="button"
                              disabled={isSaving || !liveCellValidation.valid}
                              data-testid={`sim-matrix-save-${normalizeSpecToken(storage)}-${col.testSuffix}`}
                              onClick={() => void handleSaveCell(storage, col, existing)}
                              className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 hover:bg-[#b4830c] text-white font-bold text-[10px] inline-flex items-center justify-center gap-1 transition disabled:opacity-45"
                            >
                              <Save size={11} className="shrink-0" />
                              <span>{isSaving ? "..." : existing ? "Update" : "Save"}</span>
                            </button>
                          </div>

                          {col.simConfiguration === "other-verified" && (
                            <input
                              aria-label={`${storage} ${col.testSuffix} verified SIM details`}
                              type="text"
                              placeholder="Verified SIM description"
                              value={draft.simConfigurationDescription}
                              onChange={(e) =>
                                updateCellDraft(storage, col, existing, {
                                  simConfigurationDescription: e.target.value,
                                })
                              }
                              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[10px]"
                            />
                          )}

                          {/* Live Apple verification line per cell */}
                          {!liveCellValidation.valid && liveCellValidation.message ? (
                            <p className="text-[10px] font-semibold text-rose-700 leading-snug">
                              {liveCellValidation.message}
                            </p>
                          ) : liveCellValidation.matchedSpec &&
                            draft.appleModelIdentifier &&
                            draft.regionOfSale ? (
                            <p className="text-[10px] font-medium text-emerald-700 flex items-center gap-1">
                              <ShieldCheck size={11} className="shrink-0" />
                              <span>
                                Verified: {liveCellValidation.matchedSpec.modelIdentifier} ·{" "}
                                {formatRegionOfSaleLabel(draft.regionOfSale)}
                              </span>
                            </p>
                          ) : liveCellValidation.severity === "warning" &&
                            liveCellValidation.message ? (
                            <p className="text-[10px] font-medium text-amber-800 leading-snug">
                              {liveCellValidation.message}
                            </p>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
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
