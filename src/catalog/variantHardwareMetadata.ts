import { SIM_CONFIGURATION_VALUES, type SimConfiguration } from "../types/product";

export interface VariantHardwareMetadataInput {
  regionOfSale?: string | null;
  simConfiguration?: string | null;
  simConfigurationDescription?: string | null;
}

export interface NormalizedVariantSimMetadata {
  simConfiguration?: SimConfiguration;
  simConfigurationDescription?: string;
}

/**
 * Reads the structured representation and the older `verified:<description>`
 * application encoding into one canonical Admin-facing representation.
 */
export const normalizeVariantSimMetadata = (
  value?: string | null,
  description?: string | null
): NormalizedVariantSimMetadata => {
  const raw = value?.trim() ?? "";
  const legacyAlternative = raw.startsWith("verified:") ? raw.slice("verified:".length).trim() : "";
  const simConfiguration = legacyAlternative
    ? "other-verified"
    : SIM_CONFIGURATION_VALUES.includes(raw as SimConfiguration)
      ? raw as SimConfiguration
      : undefined;
  const simConfigurationDescription = simConfiguration === "other-verified"
    ? (description?.trim() || legacyAlternative || undefined)
    : undefined;

  return { simConfiguration, simConfigurationDescription };
};

/** Returns a user-safe validation error, or null when the metadata is valid. */
export const validateVariantHardwareMetadata = ({
  regionOfSale,
  simConfiguration,
  simConfigurationDescription,
}: VariantHardwareMetadataInput): string | null => {
  const region = regionOfSale?.trim() ?? "";
  const sim = simConfiguration?.trim() ?? "";
  const description = simConfigurationDescription?.trim() ?? "";

  if (region && !/^[A-Z]{2}$/.test(region)) {
    return "Enter a two-letter uppercase ISO region code, such as GB or US.";
  }
  if (sim && !SIM_CONFIGURATION_VALUES.includes(sim as SimConfiguration)) {
    return "Choose a recognized SIM hardware configuration.";
  }
  if (sim === "other-verified" && !description) {
    return "Enter the verified alternative SIM hardware description.";
  }
  if (sim !== "other-verified" && description) {
    return "A SIM hardware description is only valid for an alternative verified configuration.";
  }

  return null;
};

/**
 * Classifies a canonical SIM hardware code into its customer-facing family.
 */
export const getSimConfigurationFamily = (
  value?: string | null
): "physical-sim" | "esim" | "other" | null => {
  const normalized = normalizeVariantSimMetadata(value).simConfiguration;
  if (!normalized) return null;
  if (normalized === "esim-only") return "esim";
  if (normalized === "nano-sim-esim" || normalized === "dual-physical-sim") {
    return "physical-sim";
  }
  return "other";
};

/**
 * Customer-facing, clear title for a recorded SIM hardware configuration.
 * Preserves the exact hardware distinction (Physical SIM vs eSIM Only) without inventing compatibility.
 */
export const formatSimConfigurationLabel = (
  value?: string | null,
  description?: string | null
): string => {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  const normalized = normalizeVariantSimMetadata(raw, description);
  if (normalized.simConfiguration === "nano-sim-esim") {
    return "Physical SIM (Nano-SIM + eSIM)";
  }
  if (normalized.simConfiguration === "dual-physical-sim") {
    return "Physical SIM (Dual Physical SIM)";
  }
  if (normalized.simConfiguration === "esim-only") {
    return "eSIM Only";
  }
  if (normalized.simConfiguration === "other-verified") {
    return normalized.simConfigurationDescription
      ? normalized.simConfigurationDescription
      : "Other Verified SIM Hardware";
  }
  return raw;
};

/**
 * Compact badge label for Cart, Checkout, Order Confirmation, and Admin Order Details.
 */
export const formatSimConfigurationShortLabel = (
  value?: string | null,
  description?: string | null
): string => {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  const normalized = normalizeVariantSimMetadata(raw, description);
  if (normalized.simConfiguration === "nano-sim-esim") return "Physical SIM + eSIM";
  if (normalized.simConfiguration === "dual-physical-sim") return "Dual Physical SIM";
  if (normalized.simConfiguration === "esim-only") return "eSIM Only";
  if (normalized.simConfiguration === "other-verified") {
    return normalized.simConfigurationDescription || "Verified SIM";
  }
  return raw;
};

/**
 * Clear, factual subtitle explaining the recorded SIM hardware option on iPhone buy pages.
 */
export const formatSimConfigurationSubtitle = (value?: string | null): string => {
  const normalized = normalizeVariantSimMetadata(value).simConfiguration;
  if (normalized === "nano-sim-esim") {
    return "Physical Nano-SIM tray + digital eSIM support";
  }
  if (normalized === "dual-physical-sim") {
    return "Two physical Nano-SIM card slots";
  }
  if (normalized === "esim-only") {
    return "Digital eSIM activation (no physical SIM tray)";
  }
  if (normalized === "other-verified") {
    return "Verified hardware configuration recorded for this SKU";
  }
  return "Recorded for the selected sellable variant";
};
