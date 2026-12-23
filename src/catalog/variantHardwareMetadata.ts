import { SIM_CONFIGURATION_VALUES, type SimConfiguration } from "../types/product";

export interface VariantHardwareMetadataInput {
  appleModelIdentifier?: string | null;
  regionOfSale?: string | null;
  simConfiguration?: string | null;
  simConfigurationDescription?: string | null;
}

export interface NormalizedVariantSimMetadata {
  simConfiguration?: SimConfiguration;
  simConfigurationDescription?: string;
}

/**
 * ISO 3166-1 alpha-2 country/region display names referenced in Apple official
 * iPhone hardware & SIM compatibility documentation (Support 118569, 108044, 108898, 123879)
 * and common Ghana retail import markets.
 */
export const APPLE_REGION_LABELS: Readonly<Record<string, string>> = {
  US: "United States",
  PR: "Puerto Rico",
  VI: "U.S. Virgin Islands",
  GU: "Guam",
  CA: "Canada",
  MX: "Mexico",
  JP: "Japan",
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  BH: "Bahrain",
  KW: "Kuwait",
  QA: "Qatar",
  OM: "Oman",
  IQ: "Iraq",
  JO: "Jordan",
  GB: "United Kingdom",
  GH: "Ghana",
  CN: "China mainland",
  HK: "Hong Kong",
  MO: "Macao",
  DE: "Germany",
  FR: "France",
  IE: "Ireland",
  NL: "Netherlands",
  IT: "Italy",
  ES: "Spain",
  CH: "Switzerland",
  BE: "Belgium",
  SE: "Sweden",
  AU: "Australia",
  NZ: "New Zealand",
  SG: "Singapore",
  IN: "India",
  ZA: "South Africa",
  NG: "Nigeria",
  KR: "South Korea",
  TW: "Taiwan",
  AM: "Armenia",
  BY: "Belarus",
  KZ: "Kazakhstan",
  KG: "Kyrgyzstan",
  RU: "Russia",
};

/**
 * Formats an ISO 3166-1 alpha-2 region code for clear display in Admin, Configurator,
 * Cart, Checkout, and Order Details (e.g. "GB" -> "United Kingdom (GB)").
 */
export const formatRegionOfSaleLabel = (regionCode?: string | null): string => {
  const code = (regionCode ?? "").trim().toUpperCase();
  if (!code) return "";
  const name = APPLE_REGION_LABELS[code];
  return name ? `${name} (${code})` : code;
};

/**
 * Normalizes an Apple hardware model identifier (e.g. "a3472" -> "A3472").
 */
export const normalizeAppleModelIdentifier = (value?: string | null): string =>
  (value ?? "").trim().toUpperCase().replace(/\s+/g, "");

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
      ? (raw as SimConfiguration)
      : undefined;
  const simConfigurationDescription =
    simConfiguration === "other-verified"
      ? description?.trim() || legacyAlternative || undefined
      : undefined;

  return { simConfiguration, simConfigurationDescription };
};

/** Returns a user-safe validation error, or null when the Migration 033 metadata format is valid. */
export const validateVariantHardwareMetadata = ({
  appleModelIdentifier,
  regionOfSale,
  simConfiguration,
  simConfigurationDescription,
}: VariantHardwareMetadataInput): string | null => {
  const modelId = appleModelIdentifier?.trim().toUpperCase() ?? "";
  const region = regionOfSale?.trim() ?? "";
  const sim = simConfiguration?.trim() ?? "";
  const description = simConfigurationDescription?.trim() ?? "";

  if (modelId && !/^[A-Z0-9-]{2,20}$/.test(modelId)) {
    return "Enter a valid Apple model identifier, such as A3472 or A2638.";
  }
  if (region && !/^[A-Z]{2}$/.test(region)) {
    return "Enter a two-letter uppercase ISO region code, such as GB, US, AE, HK, or CN.";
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
 * Classifies a canonical SIM hardware code into its technical SIM capability group:
 * - "esim-only": Digital eSIM only (no physical SIM tray)
 * - "nano-sim-esim": Physical nano-SIM tray + digital eSIM
 * - "dual-physical-sim": Dual physical nano-SIM card tray
 * - "other": Other verified SIM hardware (e.g. Single nano-SIM only, or CN Dual nano-SIM + eSIM)
 */
export const getSimConfigurationFamily = (
  value?: string | null
): "nano-sim-esim" | "dual-physical-sim" | "esim-only" | "other" | null => {
  const normalized = normalizeVariantSimMetadata(value).simConfiguration;
  if (!normalized) return null;
  if (normalized === "esim-only") return "esim-only";
  if (normalized === "nano-sim-esim") return "nano-sim-esim";
  if (normalized === "dual-physical-sim") return "dual-physical-sim";
  return "other";
};

/**
 * Customer-facing, Apple-accurate label for a recorded SIM hardware configuration.
 * Distinguishes Nano-SIM + eSIM, Dual Nano-SIM, and eSIM Only without mislabeling
 * nano-SIM + eSIM models as "Physical SIM only".
 */
export const formatSimConfigurationLabel = (
  value?: string | null,
  description?: string | null
): string => {
  const raw = value?.trim() ?? "";
  if (!raw) return "";
  const normalized = normalizeVariantSimMetadata(raw, description);
  if (normalized.simConfiguration === "nano-sim-esim") {
    return "Nano-SIM + eSIM";
  }
  if (normalized.simConfiguration === "dual-physical-sim") {
    return "Dual Nano-SIM (Two Physical SIMs)";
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
  if (normalized.simConfiguration === "nano-sim-esim") return "Nano-SIM + eSIM";
  if (normalized.simConfiguration === "dual-physical-sim") return "Dual Nano-SIM";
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
    return "Physical nano-SIM tray + digital eSIM support";
  }
  if (normalized === "dual-physical-sim") {
    return "Two physical nano-SIM card slots (China mainland / HK / Macao)";
  }
  if (normalized === "esim-only") {
    return "Digital eSIM only (no physical SIM tray)";
  }
  if (normalized === "other-verified") {
    return "Verified hardware configuration recorded for this exact SKU";
  }
  return "Recorded for the selected sellable variant";
};
