import type { Product, ProductVariant, SimConfiguration } from "../types/product";
import { getVariantConditionLane, type VariantConditionLane } from "./variantConditionLane";
import {
  formatRegionOfSaleLabel,
  formatSimConfigurationShortLabel,
  normalizeAppleModelIdentifier,
  validateVariantHardwareMetadata,
} from "./variantHardwareMetadata";

/**
 * Official Apple Support documentation references used as the sole factual basis
 * for every iPhone model identifier, regional availability, and SIM capability below:
 * - https://support.apple.com/en-gb/118569 ("Find out which size SIM card your iPhone or iPad uses", Nov 12, 2026)
 * - https://support.apple.com/en-gb/108044 ("Identify your iPhone model")
 * - https://support.apple.com/en-gb/108898 ("Using Dual SIM with two nano-SIM cards", Oct 25, 2026)
 * - https://support.apple.com/en-gb/109317 ("Using Dual SIM with an eSIM", Nov 03, 2026)
 * - https://support.apple.com/en-gb/123879 ("Using eSIM with your iPhone in China mainland", Sep 09, 2026)
 * - https://support.apple.com/en-gb/111882 ("iPhone SE (2nd generation) - Technical Specifications")
 * - https://www.apple.com.cn/iphone-18-pro/specs/ & https://www.apple.com.cn/iphone-17e/specs/
 *
 * ZERO Apple model identifiers, regional capabilities, or prices are invented here.
 */
export const APPLE_SIM_OFFICIAL_REFERENCE_URL = "https://support.apple.com/en-gb/118569";

export interface AppleIphoneHardwareVariantSpec {
  /** Official Apple A-number from Apple Support 108044 (e.g. "A3472", "A2638") */
  modelIdentifier: string;
  /** Human-readable market group per Apple Support 108044 */
  marketLabel: string;
  /** Explicit ISO 3166-1 alpha-2 regions assigned to this A-number; empty when isRestOfWorld === true */
  regionCodes: readonly string[];
  /** True for Apple's "other countries and regions" global SKU (e.g. UK, Europe, Ghana, etc.) */
  isRestOfWorld?: boolean;
  /** Canonical primary DB sim_configuration value matching Migration 033 CHECK constraints */
  primarySimConfiguration: SimConfiguration;
  /** All Migration 033 sim_configuration values factually valid for this exact A-number */
  allowedSimConfigurations: readonly SimConfiguration[];
  /** Suggested sim_configuration_description when using "other-verified" */
  defaultVerifiedDescription?: string;
  /** Clear official hardware capability summary */
  simCapabilityLabel: string;
  /** Whether this exact hardware model supports Dual eSIM (two active eSIMs) per Apple 109317 */
  supportsDualEsim: boolean;
  /** Concise factual note citing Apple's official hardware behaviour */
  officialNote: string;
  /** Common ISO region codes for quick Admin selection (never written automatically without Admin action) */
  suggestedRegions: readonly string[];
}

export interface AppleIphoneModelRegistryEntry {
  /** Canonical model slug (e.g. "iphone-18-pro-max", "iphone-13-pro") */
  canonicalSlug: string;
  /** Official Apple marketing name */
  marketingName: string;
  /** Year introduced per Apple Support 108044 */
  yearIntroduced: number;
  /** Official Apple hardware A-number entries for this model */
  hardwareVariants: readonly AppleIphoneHardwareVariantSpec[];
  /** Concise model-level Apple SIM summary */
  modelSummary: string;
  /** Detailed model-level official guidance */
  modelNote: string;
}

export interface IphoneHardwareContext {
  appleModelIdentifier?: string | null;
  regionOfSale?: string | null;
}

export interface IphoneSimCompatibilityProfile {
  /** Canonical Apple model entry when matched to verified Apple documentation; null for future/unverified models */
  registryEntry: AppleIphoneModelRegistryEntry | null;
  /** Matched exact Apple hardware SKU when appleModelIdentifier and/or regionOfSale was supplied */
  matchedHardwareSpec: AppleIphoneHardwareVariantSpec | null;
  /** Whether this model is backed by verified official Apple documentation */
  appleVerified: boolean;
  /** True when at least one valid hardware SKU for this model/context is eSIM-only (no SIM tray) */
  supportsEsimOnly: boolean;
  /** True when at least one valid hardware SKU supports physical nano-SIM + eSIM */
  supportsNanoSimAndEsim: boolean;
  /** True when at least one valid hardware SKU supports dual physical nano-SIM cards */
  supportsDualPhysicalSim: boolean;
  /** True when at least one valid hardware SKU is physical nano-SIM only (no eSIM) */
  supportsNanoSimOnly: boolean;
  /** True when this model/context supports Dual eSIM (two active eSIMs) */
  supportsDualEsim: boolean;
  /** Backward-compatible helper: true whenever a physical SIM tray exists (Nano-SIM + eSIM, Dual Nano-SIM, or Nano-SIM only) */
  supportsPhysicalSimTray: boolean;
  /** Allowed canonical Migration 033 sim_configuration values for this model/context */
  allowedSimConfigurations: SimConfiguration[];
  /** Official Apple hardware variants available for this model */
  hardwareVariants: readonly AppleIphoneHardwareVariantSpec[];
  /** Clear compatibility classification mode */
  compatibilityMode:
    | "esim-only-worldwide"
    | "region-dependent"
    | "nano-sim-esim-and-dual-sim"
    | "nano-sim-esim"
    | "nano-sim-only"
    | "unverified-model";
  /** Human-readable compatibility summary badge */
  hardwareSummary: string;
  /** Clear factual note for Admin & QA referencing Apple documentation */
  hardwareNote: string;
}

export interface IphoneVariantValidationResult {
  valid: boolean;
  severity: "ok" | "warning" | "error";
  message: string | null;
  matchedSpec: AppleIphoneHardwareVariantSpec | null;
  suggestedModelIdentifier?: string;
  suggestedSimConfiguration?: SimConfiguration;
  suggestedSimDescription?: string;
  needsHardwareVerification: boolean;
}

export interface IphoneSimCatalogAuditRow {
  productId: string;
  slug: string;
  name: string;
  canonicalAppleModel: string | null;
  appleVerified: boolean;
  inventoryLane: VariantConditionLane | "mixed";
  published: boolean;
  compatibilityMode: IphoneSimCompatibilityProfile["compatibilityMode"];
  supportsEsimOnly: boolean;
  supportsNanoSimAndEsim: boolean;
  supportsDualPhysicalSim: boolean;
  supportsDualEsim: boolean;
  hardwareSummary: string;
  storageTiers: string[];
  totalVariants: number;
  configuredNanoSimEsimCount: number;
  configuredDualPhysicalCount: number;
  configuredEsimOnlyCount: number;
  configuredOtherVerifiedCount: number;
  unclassifiedVariantCount: number;
  missingHardwareIdentityCount: number;
  invalidHardwareVariantCount: number;
  missingPriceVariantCount: number;
  status:
    | "fully-verified"
    | "partially-configured"
    | "needs-sim-classification"
    | "has-invalid-assignment"
    | "no-variants";
}

// =============================================================================
// OFFICIAL APPLE REGION SETS (Apple Support 118569, 108044, 108898, 123879)
// =============================================================================

const US_PR = ["US", "PR"] as const;
const US_ONLY = ["US"] as const;
const US_CA = ["US", "CA"] as const;
const CN_ONLY = ["CN"] as const;
const CN_HK_MO = ["CN", "HK", "MO"] as const;
const CIS_GROUP = ["AM", "BY", "KZ", "KG", "RU"] as const;

/** Apple 118569 / 108044: 11 non-US eSIM-only countries/regions for iPhone 17/17e/18/Duo */
const GEN17_18_ESIM_OTHER_REGIONS = [
  "BH",
  "CA",
  "GU",
  "JP",
  "KW",
  "MX",
  "OM",
  "QA",
  "SA",
  "AE",
  "VI",
] as const;

/** Combined 13 ISO codes (US + PR + 11 regions) for single-SKU eSIM-only models like iPhone 17e A3575 */
const GEN17_18_ESIM_ALL_REGIONS = [
  "US",
  "PR",
  "BH",
  "CA",
  "GU",
  "JP",
  "KW",
  "MX",
  "OM",
  "QA",
  "SA",
  "AE",
  "VI",
] as const;

/** iPhone Air A3260 covers the same eSIM-only set EXCEPT Japan (which has dedicated A3516) */
const AIR_A3260_REGIONS = [
  "US",
  "PR",
  "BH",
  "CA",
  "GU",
  "KW",
  "MX",
  "OM",
  "QA",
  "SA",
  "AE",
  "VI",
] as const;

/** iPhone 16 / 16 Plus / 16 Pro / 16 Pro Max non-US North America / Gulf / Japan nano-SIM + eSIM SKU */
const GEN16_REGIONAL_NANO_SIM = [
  "BH",
  "CA",
  "IQ",
  "GU",
  "JP",
  "JO",
  "KW",
  "MX",
  "OM",
  "QA",
  "SA",
  "AE",
  "VI",
] as const;

/** iPhone 16e A3408 excludes Japan (Japan uses global A3409 per Apple 108044) */
const GEN16E_A3408_REGIONS = [
  "BH",
  "CA",
  "IQ",
  "GU",
  "JO",
  "KW",
  "MX",
  "OM",
  "QA",
  "SA",
  "AE",
  "VI",
] as const;

const GEN14_15_REGIONAL_NANO_SIM = ["CA", "GU", "JP", "MX", "SA", "VI"] as const;
const GEN13_REGIONAL_NANO_SIM = ["CA", "JP", "MX", "SA"] as const;
const GEN12_REGIONAL_NANO_SIM = ["CA", "JP"] as const;
const SE3_NA_SA_REGIONS = ["US", "CA", "PR", "VI", "GU", "MX", "SA"] as const;

const ROW_SUGGESTED_WITH_HK = ["GB", "GH", "DE", "FR", "HK", "MO"] as const;
const ROW_SUGGESTED_NO_HK = ["GB", "GH", "DE", "FR", "AE"] as const;

// =============================================================================
// OFFICIAL APPLE IPHONE HARDWARE REGISTRY (Apple Support 108044 + 118569 + 108898 + 123879)
// =============================================================================

export const APPLE_IPHONE_HARDWARE_REGISTRY: readonly AppleIphoneModelRegistryEntry[] = [
  // ---- 2026: iPhone Duo ----
  {
    canonicalSlug: "iphone-duo",
    marketingName: "iPhone Duo",
    yearIntroduced: 2026,
    modelSummary: "eSIM Only (Worldwide)",
    modelNote:
      "Per Apple Support 118569 & 108044, iPhone Duo has no physical SIM tray in any country or region. Every regional model (A3447, A3719, A3720, A3721) is eSIM Only with Dual eSIM support.",
    hardwareVariants: [
      {
        modelIdentifier: "A3447",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3719",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["AE", "CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3720",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only worldwide.",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3721",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (China mainland eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Supports China mainland eSIM (Apple Support 123879).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2026: iPhone 18 Pro Max ----
  {
    canonicalSlug: "iphone-18-pro-max",
    marketingName: "iPhone 18 Pro Max",
    yearIntroduced: 2026,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/Global) · Dual Nano-SIM + eSIM (CN)",
    modelNote:
      "Per Apple Support 118569 & 108044, models from US/PR (A3473) and CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI (A3716) are eSIM Only; UK/Europe/HK/Macao/Global (A3717) supports Nano-SIM + eSIM (Dual eSIM); China mainland (A3718) supports Dual Nano-SIM and eSIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3473",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3716",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray in CA, MX, JP, AE, SA, BH, KW, QA, OM, GU, and VI.",
        suggestedRegions: ["AE", "CA", "JP", "SA", "QA", "KW"],
      },
      {
        modelIdentifier: "A3717",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3718",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim", "nano-sim-esim", "other-verified"],
        defaultVerifiedDescription: "Dual Nano-SIM + eSIM (China mainland)",
        simCapabilityLabel: "Dual Nano-SIM + eSIM (China mainland)",
        supportsDualEsim: true,
        officialNote:
          "Per Apple CN specs & Support 108898/123879, China mainland A3718 supports two nano-SIM cards, one nano-SIM + eSIM, or Dual eSIM.",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2026: iPhone 18 Pro ----
  {
    canonicalSlug: "iphone-18-pro",
    marketingName: "iPhone 18 Pro",
    yearIntroduced: 2026,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/Global) · Dual Nano-SIM + eSIM (CN)",
    modelNote:
      "Per Apple Support 118569 & 108044, models from US/PR (A3472) and CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI (A3713) are eSIM Only; UK/Europe/HK/Macao/Global (A3714) supports Nano-SIM + eSIM (Dual eSIM); China mainland (A3715) supports Dual Nano-SIM and eSIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3472",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3713",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray in CA, MX, JP, AE, SA, BH, KW, QA, OM, GU, and VI.",
        suggestedRegions: ["AE", "CA", "JP", "SA", "QA", "KW"],
      },
      {
        modelIdentifier: "A3714",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3715",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim", "nano-sim-esim", "other-verified"],
        defaultVerifiedDescription: "Dual Nano-SIM + eSIM (China mainland)",
        simCapabilityLabel: "Dual Nano-SIM + eSIM (China mainland)",
        supportsDualEsim: true,
        officialNote:
          "Per Apple CN specs & Support 108898/123879, China mainland A3715 supports two nano-SIM cards, one nano-SIM + eSIM, or Dual eSIM.",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2026: iPhone 17e ----
  {
    canonicalSlug: "iphone-17e",
    marketingName: "iPhone 17e",
    yearIntroduced: 2026,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/CN/Global)",
    modelNote:
      "Per Apple Support 118569, 108044 & 123879, iPhone 17e A3575 (US/PR/CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI) is eSIM Only; A3634 (UK/EU/HK/MO/Global) and A3635 (China mainland) support Nano-SIM + eSIM (no Dual physical nano-SIM model exists).",
    hardwareVariants: [
      {
        modelIdentifier: "A3575",
        marketLabel: "United States, Puerto Rico, Canada, Mexico, Japan, UAE, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_ALL_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "AE", "CA", "JP", "SA"],
      },
      {
        modelIdentifier: "A3634",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3635",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (China mainland eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM plus China mainland eSIM / Dual eSIM (no dual physical nano-SIM tray).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2025: iPhone Air ----
  {
    canonicalSlug: "iphone-air",
    marketingName: "iPhone Air",
    yearIntroduced: 2025,
    modelSummary: "eSIM Only (Worldwide)",
    modelNote:
      "Per Apple Support 118569 & 108044, iPhone Air has no physical SIM tray in any country or region. Every regional model (A3260, A3516, A3517, A3518) is eSIM Only with Dual eSIM support.",
    hardwareVariants: [
      {
        modelIdentifier: "A3260",
        marketLabel: "United States, Puerto Rico, Canada, Mexico, UAE, Gulf, Guam & USVI",
        regionCodes: AIR_A3260_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "AE", "CA", "SA", "MX"],
      },
      {
        modelIdentifier: "A3516",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only (Japan hardware).",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A3517",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only worldwide.",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3518",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (China mainland eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Supports China mainland eSIM (Apple Support 123879).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2025: iPhone 17 Pro Max ----
  {
    canonicalSlug: "iphone-17-pro-max",
    marketingName: "iPhone 17 Pro Max",
    yearIntroduced: 2025,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/Global) · Dual Nano-SIM (CN only)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3257) and CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI (A3525) are eSIM Only; UK/Europe/HK/Macao/Global (A3526) supports Nano-SIM + eSIM; China mainland (A3527) is Dual Nano-SIM (no eSIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A3257",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3525",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray in CA, MX, JP, AE, SA, BH, KW, QA, OM, GU, and VI.",
        suggestedRegions: ["AE", "CA", "JP", "SA"],
      },
      {
        modelIdentifier: "A3526",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3527",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (China mainland only; eSIM not supported).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2025: iPhone 17 Pro ----
  {
    canonicalSlug: "iphone-17-pro",
    marketingName: "iPhone 17 Pro",
    yearIntroduced: 2025,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/Global) · Dual Nano-SIM (CN only)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3256) and CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI (A3522) are eSIM Only; UK/Europe/HK/Macao/Global (A3523) supports Nano-SIM + eSIM; China mainland (A3524) is Dual Nano-SIM (no eSIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A3256",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3522",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray in CA, MX, JP, AE, SA, BH, KW, QA, OM, GU, and VI.",
        suggestedRegions: ["AE", "CA", "JP", "SA"],
      },
      {
        modelIdentifier: "A3523",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3524",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (China mainland only; eSIM not supported).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2025: iPhone 17 ----
  {
    canonicalSlug: "iphone-17",
    marketingName: "iPhone 17",
    yearIntroduced: 2025,
    modelSummary: "Regional: eSIM Only (US/CA/JP/AE/Gulf) · Nano-SIM + eSIM (UK/EU/HK/Global) · Dual Nano-SIM (CN only)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3258) and CA/MX/JP/AE/SA/BH/KW/QA/OM/GU/VI (A3519) are eSIM Only; UK/Europe/HK/Macao/Global (A3520) supports Nano-SIM + eSIM; China mainland (A3521) is Dual Nano-SIM (no eSIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A3258",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3519",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Guam & USVI",
        regionCodes: GEN17_18_ESIM_OTHER_REGIONS,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray in CA, MX, JP, AE, SA, BH, KW, QA, OM, GU, and VI.",
        suggestedRegions: ["AE", "CA", "JP", "SA"],
      },
      {
        modelIdentifier: "A3520",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A3521",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (China mainland only; eSIM not supported).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2025: iPhone 16e ----
  {
    canonicalSlug: "iphone-16e",
    marketingName: "iPhone 16e",
    yearIntroduced: 2025,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/AE/HK/Global) · Dual Nano-SIM (CN only)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3212) is eSIM Only; Canada/Gulf/Mexico (A3408) and UK/EU/Japan/HK/Macao/Global (A3409) support Nano-SIM + eSIM; China mainland (A3410) is Dual Nano-SIM (no eSIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A3212",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3408",
        marketLabel: "Canada, Mexico, UAE, Saudi Arabia, Gulf, Iraq, Jordan, Guam & USVI",
        regionCodes: GEN16E_A3408_REGIONS,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "AE", "SA", "MX"],
      },
      {
        modelIdentifier: "A3409",
        marketLabel: "UK, Europe, Japan, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ["GB", "GH", "DE", "JP", "HK", "MO"],
      },
      {
        modelIdentifier: "A3410",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (China mainland only; eSIM not supported).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2024: iPhone 16 Pro Max ----
  {
    canonicalSlug: "iphone-16-pro-max",
    marketingName: "iPhone 16 Pro Max",
    yearIntroduced: 2024,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/AE/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3084) is eSIM Only; Canada/Japan/UAE/Gulf (A3295) and UK/Europe/Global (A3296) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3297) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3084",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3295",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Iraq, Jordan, Guam & USVI",
        regionCodes: GEN16_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "AE", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3296",
        marketLabel: "UK, Europe, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["GB", "GH", "DE", "FR", "NG"],
      },
      {
        modelIdentifier: "A3297",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2024: iPhone 16 Pro ----
  {
    canonicalSlug: "iphone-16-pro",
    marketingName: "iPhone 16 Pro",
    yearIntroduced: 2024,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/AE/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3083) is eSIM Only; Canada/Japan/UAE/Gulf (A3292) and UK/Europe/Global (A3293) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3294) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3083",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3292",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Iraq, Jordan, Guam & USVI",
        regionCodes: GEN16_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "AE", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3293",
        marketLabel: "UK, Europe, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["GB", "GH", "DE", "FR", "NG"],
      },
      {
        modelIdentifier: "A3294",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2024: iPhone 16 Plus ----
  {
    canonicalSlug: "iphone-16-plus",
    marketingName: "iPhone 16 Plus",
    yearIntroduced: 2024,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/AE/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3082) is eSIM Only; Canada/Japan/UAE/Gulf (A3289) and UK/Europe/Global (A3290) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3291) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3082",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3289",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Iraq, Jordan, Guam & USVI",
        regionCodes: GEN16_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "AE", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3290",
        marketLabel: "UK, Europe, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["GB", "GH", "DE", "FR"],
      },
      {
        modelIdentifier: "A3291",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2024: iPhone 16 ----
  {
    canonicalSlug: "iphone-16",
    marketingName: "iPhone 16",
    yearIntroduced: 2024,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/AE/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A3081) is eSIM Only; Canada/Japan/UAE/Gulf (A3286) and UK/Europe/Global (A3287) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3288) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A3081",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3286",
        marketLabel: "Canada, Mexico, Japan, UAE, Saudi Arabia, Gulf, Iraq, Jordan, Guam & USVI",
        regionCodes: GEN16_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "AE", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3287",
        marketLabel: "UK, Europe, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["GB", "GH", "DE", "FR"],
      },
      {
        modelIdentifier: "A3288",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2023: iPhone 15 Pro Max ----
  {
    canonicalSlug: "iphone-15-pro-max",
    marketingName: "iPhone 15 Pro Max",
    yearIntroduced: 2023,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2849) is eSIM Only; Canada/Japan/Mexico/Saudi Arabia (A3105) and UK/Europe/UAE/Global (A3106) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3108) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2849",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3105",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3106",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A3108",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2023: iPhone 15 Pro ----
  {
    canonicalSlug: "iphone-15-pro",
    marketingName: "iPhone 15 Pro",
    yearIntroduced: 2023,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2848) is eSIM Only; Canada/Japan/Mexico/Saudi Arabia (A3101) and UK/Europe/UAE/Global (A3102) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3104) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2848",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3101",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3102",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A3104",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2023: iPhone 15 Plus ----
  {
    canonicalSlug: "iphone-15-plus",
    marketingName: "iPhone 15 Plus",
    yearIntroduced: 2023,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2847) is eSIM Only; Canada/Japan/Mexico/Saudi Arabia (A3093) and UK/Europe/UAE/Global (A3094) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3096) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2847",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3093",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3094",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A3096",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2023: iPhone 15 ----
  {
    canonicalSlug: "iphone-15",
    marketingName: "iPhone 15",
    yearIntroduced: 2023,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2846) is eSIM Only; Canada/Japan/Mexico/Saudi Arabia (A3089) and UK/Europe/UAE/Global (A3090) support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A3092) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2846",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A3089",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A3090",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A3092",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2022: iPhone 14 Pro Max ----
  {
    canonicalSlug: "iphone-14-pro-max",
    marketingName: "iPhone 14 Pro Max",
    yearIntroduced: 2022,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2651) is eSIM Only; A2893/A2894/A2895 support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A2896) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2651",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A2893",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2894",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2895",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2896",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2022: iPhone 14 Pro ----
  {
    canonicalSlug: "iphone-14-pro",
    marketingName: "iPhone 14 Pro",
    yearIntroduced: 2022,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2650) is eSIM Only; A2889/A2890/A2891 support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A2892) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2650",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A2889",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2890",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2891",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2892",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2022: iPhone 14 Plus ----
  {
    canonicalSlug: "iphone-14-plus",
    marketingName: "iPhone 14 Plus",
    yearIntroduced: 2022,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2632) is eSIM Only; A2885/A2886/A2887 support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A2888) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2632",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A2885",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2886",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2887",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2888",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2022: iPhone 14 ----
  {
    canonicalSlug: "iphone-14",
    marketingName: "iPhone 14",
    yearIntroduced: 2022,
    modelSummary: "Regional: eSIM Only (US/PR) · Nano-SIM + eSIM (UK/EU/CA/JP/Global) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, US/PR (A2649) is eSIM Only; A2881/A2882/A2883 support Nano-SIM + eSIM; China mainland, Hong Kong & Macao (A2884) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A2649",
        marketLabel: "United States & Puerto Rico",
        regionCodes: US_PR,
        primarySimConfiguration: "esim-only",
        allowedSimConfigurations: ["esim-only"],
        simCapabilityLabel: "eSIM Only (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "No physical SIM tray. Digital eSIM only.",
        suggestedRegions: ["US", "PR"],
      },
      {
        modelIdentifier: "A2881",
        marketLabel: "Canada, Guam, Japan, Mexico, Saudi Arabia & USVI",
        regionCodes: GEN14_15_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2882",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2883",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2884",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2022: iPhone SE (3rd generation) ----
  {
    canonicalSlug: "iphone-se-3rd-generation",
    marketingName: "iPhone SE (3rd generation)",
    yearIntroduced: 2022,
    modelSummary: "Nano-SIM + eSIM (Dual eSIM; Single Nano-SIM in China mainland)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone SE (3rd gen) supports Nano-SIM + eSIM and Dual eSIM outside China mainland (A2595, A2782, A2783, A2784). China mainland A2785 is Single Nano-SIM only (no eSIM or Dual physical SIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A2595",
        marketLabel: "United States, Canada, Puerto Rico, USVI, Guam, Mexico & Saudi Arabia",
        regionCodes: SE3_NA_SA_REGIONS,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["US", "CA", "SA", "MX"],
      },
      {
        modelIdentifier: "A2782",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A2783",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A2784",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2785",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Single Nano-SIM only (China mainland, no eSIM)",
        simCapabilityLabel: "Single Nano-SIM Only (China mainland)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card (no eSIM or dual physical SIM).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2021: iPhone 13 Pro Max ----
  {
    canonicalSlug: "iphone-13-pro-max",
    marketingName: "iPhone 13 Pro Max",
    yearIntroduced: 2021,
    modelSummary: "Nano-SIM + eSIM (Dual eSIM) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 109317, iPhone 13 Pro Max supports Nano-SIM + eSIM and Dual eSIM on US (A2484), CA/JP/MX/SA (A2641), UK/EU/Global (A2643), and CIS (A2645). China mainland, Hong Kong & Macao (A2644) uses Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2484",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2641",
        marketLabel: "Canada, Japan, Mexico & Saudi Arabia",
        regionCodes: GEN13_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2643",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2645",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2644",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2021: iPhone 13 Pro ----
  {
    canonicalSlug: "iphone-13-pro",
    marketingName: "iPhone 13 Pro",
    yearIntroduced: 2021,
    modelSummary: "Nano-SIM + eSIM (Dual eSIM) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 109317, iPhone 13 Pro supports Nano-SIM + eSIM and Dual eSIM on US (A2483), CA/JP/MX/SA (A2636), UK/EU/Global (A2638), and CIS (A2640). China mainland, Hong Kong & Macao (A2639) uses Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2483",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2636",
        marketLabel: "Canada, Japan, Mexico & Saudi Arabia",
        regionCodes: GEN13_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2638",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2640",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2639",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2021: iPhone 13 ----
  {
    canonicalSlug: "iphone-13",
    marketingName: "iPhone 13",
    yearIntroduced: 2021,
    modelSummary: "Nano-SIM + eSIM (Dual eSIM) · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 109317, iPhone 13 supports Nano-SIM + eSIM and Dual eSIM on US (A2482), CA/JP/MX/SA (A2631), UK/EU/Global (A2633), and CIS (A2635). China mainland, Hong Kong & Macao (A2634) uses Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2482",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2631",
        marketLabel: "Canada, Japan, Mexico & Saudi Arabia",
        regionCodes: GEN13_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2633",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2635",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2634",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2021: iPhone 13 mini ----
  {
    canonicalSlug: "iphone-13-mini",
    marketingName: "iPhone 13 mini",
    yearIntroduced: 2021,
    modelSummary: "Nano-SIM + eSIM (Dual eSIM; Single Nano-SIM in China mainland)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 13 mini supports Nano-SIM + eSIM and Dual eSIM (including Hong Kong & Macao via A2628). China mainland (A2629) is Single Nano-SIM only. Neither eSIM-only nor Dual physical nano-SIM hardware exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2481",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2626",
        marketLabel: "Canada, Japan, Mexico & Saudi Arabia",
        regionCodes: GEN13_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["CA", "JP", "SA", "MX"],
      },
      {
        modelIdentifier: "A2628",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A2630",
        marketLabel: "Armenia, Belarus, Kazakhstan, Kyrgyzstan & Russia",
        regionCodes: CIS_GROUP,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM (Dual eSIM)",
        supportsDualEsim: true,
        officialNote: "Physical nano-SIM tray plus eSIM and Dual eSIM support.",
        suggestedRegions: ["KZ", "AM"],
      },
      {
        modelIdentifier: "A2629",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Single Nano-SIM only (China mainland, no eSIM)",
        simCapabilityLabel: "Single Nano-SIM Only (China mainland)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card (no eSIM or dual physical SIM).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2020: iPhone 12 Pro Max ----
  {
    canonicalSlug: "iphone-12-pro-max",
    marketingName: "iPhone 12 Pro Max",
    yearIntroduced: 2020,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 12 Pro Max supports Nano-SIM + eSIM on US (A2342), CA/JP (A2410), and UK/EU/Global (A2411); China mainland, Hong Kong & Macao (A2412) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2342",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2410",
        marketLabel: "Canada & Japan",
        regionCodes: GEN12_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["CA", "JP"],
      },
      {
        modelIdentifier: "A2411",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2412",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2020: iPhone 12 Pro ----
  {
    canonicalSlug: "iphone-12-pro",
    marketingName: "iPhone 12 Pro",
    yearIntroduced: 2020,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 12 Pro supports Nano-SIM + eSIM on US (A2341), CA/JP (A2406), and UK/EU/Global (A2407); China mainland, Hong Kong & Macao (A2408) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2341",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2406",
        marketLabel: "Canada & Japan",
        regionCodes: GEN12_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["CA", "JP"],
      },
      {
        modelIdentifier: "A2407",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2408",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2020: iPhone 12 ----
  {
    canonicalSlug: "iphone-12",
    marketingName: "iPhone 12",
    yearIntroduced: 2020,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 12 supports Nano-SIM + eSIM on US (A2172), CA/JP (A2402), and UK/EU/Global (A2403); China mainland, Hong Kong & Macao (A2404) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2172",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2402",
        marketLabel: "Canada & Japan",
        regionCodes: GEN12_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["CA", "JP"],
      },
      {
        modelIdentifier: "A2403",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2404",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2020: iPhone 12 mini ----
  {
    canonicalSlug: "iphone-12-mini",
    marketingName: "iPhone 12 mini",
    yearIntroduced: 2020,
    modelSummary: "Nano-SIM + eSIM (Single Nano-SIM in China mainland)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 12 mini supports Nano-SIM + eSIM (including Hong Kong & Macao via A2399). China mainland (A2400) is Single Nano-SIM only. Neither eSIM-only nor Dual physical nano-SIM hardware exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2176",
        marketLabel: "United States",
        regionCodes: US_ONLY,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US"],
      },
      {
        modelIdentifier: "A2398",
        marketLabel: "Canada & Japan",
        regionCodes: GEN12_REGIONAL_NANO_SIM,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["CA", "JP"],
      },
      {
        modelIdentifier: "A2399",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support (including Hong Kong & Macao).",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A2400",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Single Nano-SIM only (China mainland, no eSIM)",
        simCapabilityLabel: "Single Nano-SIM Only (China mainland)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card (no eSIM or dual physical SIM).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2020: iPhone SE (2nd generation) ----
  {
    canonicalSlug: "iphone-se-2nd-generation",
    marketingName: "iPhone SE (2nd generation)",
    yearIntroduced: 2020,
    modelSummary: "Nano-SIM + eSIM (Single Nano-SIM in China mainland)",
    modelNote:
      "Per Apple Support 111882, 108044 & 108898, iPhone SE (2nd gen) supports Nano-SIM + eSIM on US/Canada (A2275) and UK/EU/HK/MO/Global (A2296). China mainland (A2298) is Single Nano-SIM only.",
    hardwareVariants: [
      {
        modelIdentifier: "A2275",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2296",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A2298",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Single Nano-SIM only (China mainland, no eSIM)",
        simCapabilityLabel: "Single Nano-SIM Only (China mainland)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card (no eSIM or dual physical SIM).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2019: iPhone 11 Pro Max ----
  {
    canonicalSlug: "iphone-11-pro-max",
    marketingName: "iPhone 11 Pro Max",
    yearIntroduced: 2019,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 11 Pro Max supports Nano-SIM + eSIM on US/Canada (A2161) and UK/EU/Global (A2218); China mainland, Hong Kong & Macao (A2220) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2161",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2218",
        marketLabel: "UK, Europe, Japan, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2220",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2019: iPhone 11 Pro ----
  {
    canonicalSlug: "iphone-11-pro",
    marketingName: "iPhone 11 Pro",
    yearIntroduced: 2019,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 11 Pro supports Nano-SIM + eSIM on US/Canada (A2160) and UK/EU/Global (A2215); China mainland, Hong Kong & Macao (A2217) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2160",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2215",
        marketLabel: "UK, Europe, Japan, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2217",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2019: iPhone 11 ----
  {
    canonicalSlug: "iphone-11",
    marketingName: "iPhone 11",
    yearIntroduced: 2019,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone 11 supports Nano-SIM + eSIM on US/Canada (A2111) and UK/EU/Global (A2221); China mainland, Hong Kong & Macao (A2223) is Dual Nano-SIM. No eSIM-only model exists.",
    hardwareVariants: [
      {
        modelIdentifier: "A2111",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2221",
        marketLabel: "UK, Europe, Japan, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2223",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2018: iPhone XS Max ----
  {
    canonicalSlug: "iphone-xs-max",
    marketingName: "iPhone XS Max",
    yearIntroduced: 2018,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone XS Max supports Nano-SIM + eSIM outside CN/HK/MO (A1921, A2101, A2102, A2103); China mainland, Hong Kong & Macao (A2104) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A1921",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2102",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A2101",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2103",
        marketLabel: "Other Verified Non-CN Regions (A2103)",
        regionCodes: [],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["GB"],
      },
      {
        modelIdentifier: "A2104",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2018: iPhone XS ----
  {
    canonicalSlug: "iphone-xs",
    marketingName: "iPhone XS",
    yearIntroduced: 2018,
    modelSummary: "Nano-SIM + eSIM (Single Nano-SIM in China mainland)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone XS supports Nano-SIM + eSIM outside China mainland (including Hong Kong & Macao). China mainland (A2100) is Single Nano-SIM only (no Dual physical SIM).",
    hardwareVariants: [
      {
        modelIdentifier: "A1920",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2098",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A2097",
        marketLabel: "UK, Europe, Hong Kong, Macao, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_WITH_HK,
      },
      {
        modelIdentifier: "A2099",
        marketLabel: "Other Verified Non-CN Regions (A2099)",
        regionCodes: [],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["GB"],
      },
      {
        modelIdentifier: "A2100",
        marketLabel: "China mainland",
        regionCodes: CN_ONLY,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Single Nano-SIM only (China mainland, no eSIM)",
        simCapabilityLabel: "Single Nano-SIM Only (China mainland)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card (no eSIM or dual physical SIM).",
        suggestedRegions: ["CN"],
      },
    ],
  },

  // ---- 2018: iPhone XR ----
  {
    canonicalSlug: "iphone-xr",
    marketingName: "iPhone XR",
    yearIntroduced: 2018,
    modelSummary: "Nano-SIM + eSIM · Dual Nano-SIM (CN/HK/MO)",
    modelNote:
      "Per Apple Support 118569, 108044 & 108898, iPhone XR supports Nano-SIM + eSIM outside CN/HK/MO (A1984, A2105, A2106, A2107); China mainland, Hong Kong & Macao (A2108) is Dual Nano-SIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A1984",
        marketLabel: "United States & Canada",
        regionCodes: US_CA,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["US", "CA"],
      },
      {
        modelIdentifier: "A2106",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A2105",
        marketLabel: "UK, Europe, UAE, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ROW_SUGGESTED_NO_HK,
      },
      {
        modelIdentifier: "A2107",
        marketLabel: "Other Verified Non-CN Regions (A2107)",
        regionCodes: [],
        primarySimConfiguration: "nano-sim-esim",
        allowedSimConfigurations: ["nano-sim-esim"],
        simCapabilityLabel: "Nano-SIM + eSIM",
        supportsDualEsim: false,
        officialNote: "Physical nano-SIM tray plus eSIM support.",
        suggestedRegions: ["GB"],
      },
      {
        modelIdentifier: "A2108",
        marketLabel: "China mainland, Hong Kong & Macao",
        regionCodes: CN_HK_MO,
        primarySimConfiguration: "dual-physical-sim",
        allowedSimConfigurations: ["dual-physical-sim"],
        simCapabilityLabel: "Dual Nano-SIM (Two Physical SIMs)",
        supportsDualEsim: false,
        officialNote: "Dual physical nano-SIM tray (eSIM not supported).",
        suggestedRegions: ["HK", "CN", "MO"],
      },
    ],
  },

  // ---- 2017: iPhone X ----
  {
    canonicalSlug: "iphone-x",
    marketingName: "iPhone X",
    yearIntroduced: 2017,
    modelSummary: "Nano-SIM Card Only (No eSIM)",
    modelNote:
      "Per Apple Support 118569 & 108044, iPhone X uses a single physical nano-SIM card only and does not support eSIM.",
    hardwareVariants: [
      {
        modelIdentifier: "A1865",
        marketLabel: "United States, China mainland & Global CDMA/GSM",
        regionCodes: ["US", "CN", "HK", "AU", "NZ"],
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Nano-SIM card only (no eSIM)",
        simCapabilityLabel: "Nano-SIM Card Only (No eSIM)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card only (no eSIM support).",
        suggestedRegions: ["US", "HK", "CN"],
      },
      {
        modelIdentifier: "A1902",
        marketLabel: "Japan",
        regionCodes: ["JP"],
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Nano-SIM card only (no eSIM)",
        simCapabilityLabel: "Nano-SIM Card Only (No eSIM)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card only (no eSIM support).",
        suggestedRegions: ["JP"],
      },
      {
        modelIdentifier: "A1901",
        marketLabel: "UK, Europe, Canada, Ghana & Other Regions",
        regionCodes: [],
        isRestOfWorld: true,
        primarySimConfiguration: "other-verified",
        allowedSimConfigurations: ["other-verified"],
        defaultVerifiedDescription: "Nano-SIM card only (no eSIM)",
        simCapabilityLabel: "Nano-SIM Card Only (No eSIM)",
        supportsDualEsim: false,
        officialNote: "Single physical nano-SIM card only (no eSIM support).",
        suggestedRegions: ["GB", "CA", "DE", "GH"],
      },
    ],
  },
];

// Build fast lookup maps
const REGISTRY_BY_SLUG = new Map<string, AppleIphoneModelRegistryEntry>(
  APPLE_IPHONE_HARDWARE_REGISTRY.map((entry) => [entry.canonicalSlug, entry])
);

const HARDWARE_BY_MODEL_ID = new Map<
  string,
  { entry: AppleIphoneModelRegistryEntry; spec: AppleIphoneHardwareVariantSpec }
>();
for (const entry of APPLE_IPHONE_HARDWARE_REGISTRY) {
  for (const spec of entry.hardwareVariants) {
    HARDWARE_BY_MODEL_ID.set(spec.modelIdentifier.toUpperCase(), { entry, spec });
  }
}

const IPHONE_ACCESSORY_RE =
  /\b(case|charger|cable|adapter|magsafe|protector|wallet|strap|band|sleeve|dock|stand|battery\s*pack)\b/i;

/**
 * Identifies any iPhone handset product in the catalogue (including Brand New, UK Used,
 * and future Admin-created iPhone models) while strictly excluding iPhone accessories
 * such as MagSafe cases, cables, or chargers.
 */
export function isIphoneCatalogProduct(
  product: Pick<Product, "category" | "mainWebsiteSection" | "slug" | "name">
): boolean {
  const slug = (product.slug || "").trim().toLowerCase();
  const name = (product.name || "").trim().toLowerCase();
  if (product.category === "Accessories" || IPHONE_ACCESSORY_RE.test(`${slug} ${name}`)) {
    return false;
  }
  if (product.category === "iPhones") {
    return true;
  }
  return (
    (product.mainWebsiteSection === "iPhone" || slug.startsWith("iphone") || name.startsWith("iphone")) &&
    /\biphone\b/i.test(`${slug.replace(/-/g, " ")} ${name}`)
  );
}

/**
 * Looks up an exact official Apple model identifier (e.g. "A3472", "A2638") across the Apple registry.
 */
export function resolveIphoneHardwareByModelIdentifier(
  modelIdentifier?: string | null
): { entry: AppleIphoneModelRegistryEntry; spec: AppleIphoneHardwareVariantSpec } | null {
  const normalized = normalizeAppleModelIdentifier(modelIdentifier);
  if (!normalized) return null;
  return HARDWARE_BY_MODEL_ID.get(normalized) ?? null;
}

/**
 * Matches a catalogue product strictly to its exact canonical Apple iPhone registry entry.
 * Orders specific sub-models (Pro Max > Pro > Plus > mini > e) before base models so
 * "iPhone 13 Pro" never collides with "iPhone 13" and "iPhone 16e" never collides with "iPhone 16".
 */
export function resolveIphoneRegistryEntry(
  product: Pick<Product, "slug" | "name" | "model">,
  modelIdentifier?: string | null
): AppleIphoneModelRegistryEntry | null {
  // 1. Exact Apple model identifier takes priority when supplied and unique
  const byModelId = resolveIphoneHardwareByModelIdentifier(modelIdentifier);

  // 2. Exact slug match
  const rawSlug = (product.slug || "").trim().toLowerCase();
  const exactSlug = REGISTRY_BY_SLUG.get(rawSlug);
  if (exactSlug) return exactSlug;

  // 3. Normalized text matcher (most specific sub-models first!)
  const haystack = `${product.slug || ""} ${product.name || ""} ${product.model || ""}`
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const matchers: Array<[RegExp, string]> = [
    [/\biphone\s*duo\b/, "iphone-duo"],
    [/\biphone\s*(?:17\s*)?air\b/, "iphone-air"],
    [/\biphone\s*18\s*pro\s*max\b/, "iphone-18-pro-max"],
    [/\biphone\s*18\s*pro\b/, "iphone-18-pro"],
    [/\biphone\s*17\s*pro\s*max\b/, "iphone-17-pro-max"],
    [/\biphone\s*17\s*pro\b/, "iphone-17-pro"],
    [/\biphone\s*17\s*e\b/, "iphone-17e"],
    [/\biphone\s*17\b/, "iphone-17"],
    [/\biphone\s*16\s*pro\s*max\b/, "iphone-16-pro-max"],
    [/\biphone\s*16\s*pro\b/, "iphone-16-pro"],
    [/\biphone\s*16\s*plus\b/, "iphone-16-plus"],
    [/\biphone\s*16\s*e\b/, "iphone-16e"],
    [/\biphone\s*16\b/, "iphone-16"],
    [/\biphone\s*15\s*pro\s*max\b/, "iphone-15-pro-max"],
    [/\biphone\s*15\s*pro\b/, "iphone-15-pro"],
    [/\biphone\s*15\s*plus\b/, "iphone-15-plus"],
    [/\biphone\s*15\b/, "iphone-15"],
    [/\biphone\s*14\s*pro\s*max\b/, "iphone-14-pro-max"],
    [/\biphone\s*14\s*pro\b/, "iphone-14-pro"],
    [/\biphone\s*14\s*plus\b/, "iphone-14-plus"],
    [/\biphone\s*14\b/, "iphone-14"],
    [/\biphone\s*se\s*(?:3rd|3|2022)\b/, "iphone-se-3rd-generation"],
    [/\biphone\s*se\s*(?:2nd|2|2020)\b/, "iphone-se-2nd-generation"],
    [/\biphone\s*13\s*pro\s*max\b/, "iphone-13-pro-max"],
    [/\biphone\s*13\s*pro\b/, "iphone-13-pro"],
    [/\biphone\s*13\s*mini\b/, "iphone-13-mini"],
    [/\biphone\s*13\b/, "iphone-13"],
    [/\biphone\s*12\s*pro\s*max\b/, "iphone-12-pro-max"],
    [/\biphone\s*12\s*pro\b/, "iphone-12-pro"],
    [/\biphone\s*12\s*mini\b/, "iphone-12-mini"],
    [/\biphone\s*12\b/, "iphone-12"],
    [/\biphone\s*11\s*pro\s*max\b/, "iphone-11-pro-max"],
    [/\biphone\s*11\s*pro\b/, "iphone-11-pro"],
    [/\biphone\s*11\b/, "iphone-11"],
    [/\biphone\s*xs\s*max\b/, "iphone-xs-max"],
    [/\biphone\s*xs\b/, "iphone-xs"],
    [/\biphone\s*xr\b/, "iphone-xr"],
    [/\biphone\s*x\b/, "iphone-x"],
  ];

  for (const [pattern, slug] of matchers) {
    if (pattern.test(haystack)) {
      return REGISTRY_BY_SLUG.get(slug) ?? null;
    }
  }

  return byModelId?.entry ?? null;
}

/**
 * Checks whether an ISO alpha-2 region code belongs to a specific Apple hardware SKU
 * within its model entry (handling explicit region lists and Rest-of-World exclusion cleanly).
 */
export function doesRegionMatchHardwareSpec(
  entry: AppleIphoneModelRegistryEntry,
  spec: AppleIphoneHardwareVariantSpec,
  regionCode: string
): boolean {
  const code = regionCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return false;
  if (spec.regionCodes.includes(code)) return true;
  if (spec.isRestOfWorld) {
    // A Rest-of-World SKU covers every region NOT explicitly assigned to a sibling SKU
    const claimedBySibling = entry.hardwareVariants.some(
      (other) => other.modelIdentifier !== spec.modelIdentifier && other.regionCodes.includes(code)
    );
    return !claimedBySibling;
  }
  // Secondary non-ROW SKUs with empty explicit list (e.g. XS A2099) allow non-claimed regions
  if (spec.regionCodes.length === 0) {
    const claimedBySibling = entry.hardwareVariants.some(
      (other) => other.modelIdentifier !== spec.modelIdentifier && other.regionCodes.includes(code)
    );
    return !claimedBySibling;
  }
  return false;
}

/**
 * Resolves the exact Apple hardware SKU for a given registry entry + region code.
 */
export function resolveHardwareSpecForRegion(
  entry: AppleIphoneModelRegistryEntry,
  regionCode?: string | null
): AppleIphoneHardwareVariantSpec | null {
  const code = (regionCode ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const explicit = entry.hardwareVariants.find((spec) => spec.regionCodes.includes(code));
  if (explicit) return explicit;
  return entry.hardwareVariants.find((spec) => spec.isRestOfWorld) ?? null;
}

/**
 * Resolves official Apple SIM hardware compatibility for an iPhone product, optionally
 * narrowed to an exact Apple Model Identifier (`Axxxx`) and/or Region of Sale (`US`, `GB`, `AE`, `HK`, `CN`, etc.).
 * Never classifies by marketing name alone when hardware identity or region is supplied,
 * and never invents Apple model identifiers or unsupported hardware configurations.
 */
export function getIphoneSimCompatibility(
  product: Pick<Product, "slug" | "name" | "model">,
  context?: IphoneHardwareContext
): IphoneSimCompatibilityProfile {
  const modelId = normalizeAppleModelIdentifier(context?.appleModelIdentifier);
  const regionCode = (context?.regionOfSale ?? "").trim().toUpperCase();
  const entry = resolveIphoneRegistryEntry(product, modelId);

  if (!entry) {
    // Future / unlisted iPhone model: do NOT invent A-numbers or regional rules
    return {
      registryEntry: null,
      matchedHardwareSpec: null,
      appleVerified: false,
      supportsEsimOnly: true,
      supportsNanoSimAndEsim: true,
      supportsDualPhysicalSim: true,
      supportsNanoSimOnly: false,
      supportsDualEsim: false,
      supportsPhysicalSimTray: true,
      allowedSimConfigurations: [
        "nano-sim-esim",
        "esim-only",
        "dual-physical-sim",
        "other-verified",
      ],
      hardwareVariants: [],
      compatibilityMode: "unverified-model",
      hardwareSummary: "Unverified Model — Confirm Apple Model ID & Region",
      hardwareNote:
        "This iPhone model is not yet in the verified Apple Support 118569/108044 table. Verify the exact Apple model identifier (Axxxx) and country of purchase before assigning SIM compatibility.",
    };
  }

  let matchedSpec: AppleIphoneHardwareVariantSpec | null = null;
  if (modelId) {
    const exactInEntry = entry.hardwareVariants.find(
      (spec) => spec.modelIdentifier.toUpperCase() === modelId
    );
    if (exactInEntry) {
      matchedSpec = exactInEntry;
    }
  }
  if (!matchedSpec && /^[A-Z]{2}$/.test(regionCode)) {
    matchedSpec = resolveHardwareSpecForRegion(entry, regionCode);
  }

  const activeSpecs = matchedSpec ? [matchedSpec] : entry.hardwareVariants;
  const allowedSet = new Set<SimConfiguration>();
  for (const spec of activeSpecs) {
    for (const sim of spec.allowedSimConfigurations) {
      allowedSet.add(sim);
    }
  }
  const allowedSimConfigurations = Array.from(allowedSet);
  const supportsEsimOnly = allowedSimConfigurations.includes("esim-only");
  const supportsNanoSimAndEsim = allowedSimConfigurations.includes("nano-sim-esim");
  const supportsDualPhysicalSim = allowedSimConfigurations.includes("dual-physical-sim");
  const supportsNanoSimOnly = activeSpecs.some(
    (spec) =>
      spec.primarySimConfiguration === "other-verified" &&
      /nano-sim/i.test(spec.defaultVerifiedDescription ?? spec.simCapabilityLabel)
  );
  const supportsDualEsim = activeSpecs.some((spec) => spec.supportsDualEsim);
  const supportsPhysicalSimTray =
    supportsNanoSimAndEsim || supportsDualPhysicalSim || supportsNanoSimOnly;

  let compatibilityMode: IphoneSimCompatibilityProfile["compatibilityMode"];
  if (supportsEsimOnly && !supportsPhysicalSimTray) {
    compatibilityMode = "esim-only-worldwide";
  } else if (supportsEsimOnly && supportsPhysicalSimTray) {
    compatibilityMode = "region-dependent";
  } else if (supportsNanoSimAndEsim && supportsDualPhysicalSim) {
    compatibilityMode = "nano-sim-esim-and-dual-sim";
  } else if (supportsNanoSimAndEsim) {
    compatibilityMode = "nano-sim-esim";
  } else {
    compatibilityMode = "nano-sim-only";
  }

  const hardwareSummary = matchedSpec
    ? `${matchedSpec.modelIdentifier} (${regionCode ? formatRegionOfSaleLabel(regionCode) : matchedSpec.marketLabel}) · ${matchedSpec.simCapabilityLabel}`
    : entry.modelSummary;
  const hardwareNote = matchedSpec
    ? `${entry.marketingName} ${matchedSpec.modelIdentifier} (${matchedSpec.marketLabel}): ${matchedSpec.officialNote}`
    : entry.modelNote;

  return {
    registryEntry: entry,
    matchedHardwareSpec: matchedSpec,
    appleVerified: true,
    supportsEsimOnly,
    supportsNanoSimAndEsim,
    supportsDualPhysicalSim,
    supportsNanoSimOnly,
    supportsDualEsim,
    supportsPhysicalSimTray,
    allowedSimConfigurations,
    hardwareVariants: entry.hardwareVariants,
    compatibilityMode,
    hardwareSummary,
    hardwareNote,
  };
}

/**
 * Validates an iPhone variant's `(appleModelIdentifier, regionOfSale, simConfiguration, simConfigurationDescription)`
 * against BOTH Migration 033 constraints AND Apple's official Support 118569 / 108044 / 108898 / 123879 specs.
 */
export function validateIphoneVariantHardwareCompatibility(
  product: Pick<Product, "category" | "mainWebsiteSection" | "slug" | "name" | "model">,
  input: {
    appleModelIdentifier?: string | null;
    regionOfSale?: string | null;
    simConfiguration?: string | null;
    simConfigurationDescription?: string | null;
  }
): IphoneVariantValidationResult {
  const modelId = normalizeAppleModelIdentifier(input.appleModelIdentifier);
  const region = (input.regionOfSale ?? "").trim().toUpperCase();
  const sim = (input.simConfiguration ?? "").trim() as SimConfiguration | "";
  const simDesc = (input.simConfigurationDescription ?? "").trim();

  // 1. Always enforce Migration 033 structural format rules first
  const baseFormatErr = validateVariantHardwareMetadata({
    appleModelIdentifier: modelId || undefined,
    regionOfSale: region || undefined,
    simConfiguration: sim || undefined,
    simConfigurationDescription: simDesc || undefined,
  });
  if (baseFormatErr) {
    return {
      valid: false,
      severity: "error",
      message: baseFormatErr,
      matchedSpec: null,
      needsHardwareVerification: true,
    };
  }

  // Non-iPhone products pass after format checks
  if (!isIphoneCatalogProduct(product)) {
    return {
      valid: true,
      severity: "ok",
      message: null,
      matchedSpec: null,
      needsHardwareVerification: false,
    };
  }

  const entry = resolveIphoneRegistryEntry(product);
  if (!entry) {
    return {
      valid: true,
      severity: "warning",
      message:
        "Model not yet listed in verified Apple 118569/108044 data. Double-check the Apple model number and region against Apple documentation before publishing.",
      matchedSpec: null,
      needsHardwareVerification: !modelId || !region || !sim,
    };
  }

  // 2. Verify Apple Model Identifier (if supplied) belongs to THIS exact iPhone model
  let specFromModelId: AppleIphoneHardwareVariantSpec | null = null;
  if (modelId) {
    specFromModelId =
      entry.hardwareVariants.find((s) => s.modelIdentifier.toUpperCase() === modelId) ?? null;
    if (!specFromModelId) {
      const otherOwner = resolveIphoneHardwareByModelIdentifier(modelId);
      const validIds = entry.hardwareVariants.map((s) => s.modelIdentifier).join(", ");
      const wrongModelHint = otherOwner
        ? ` (${modelId} belongs to ${otherOwner.entry.marketingName} — ${otherOwner.spec.marketLabel})`
        : "";
      return {
        valid: false,
        severity: "error",
        message: `${modelId} is not a valid Apple model identifier for ${entry.marketingName}${wrongModelHint}. Official Apple model numbers for ${entry.marketingName}: ${validIds}.`,
        matchedSpec: null,
        needsHardwareVerification: true,
      };
    }
  }

  // 3. Verify Region of Sale (if supplied) resolves & matches Apple Model Identifier
  const specFromRegion = region ? resolveHardwareSpecForRegion(entry, region) : null;
  if (specFromModelId && region && !doesRegionMatchHardwareSpec(entry, specFromModelId, region)) {
    const regionLabel = formatRegionOfSaleLabel(region);
    const expectedNote = specFromRegion
      ? ` For ${regionLabel}, Apple's official ${entry.marketingName} model is ${specFromRegion.modelIdentifier} (${specFromRegion.simCapabilityLabel}).`
      : "";
    return {
      valid: false,
      severity: "error",
      message: `Apple model ${specFromModelId.modelIdentifier} (${specFromModelId.marketLabel}) does not match region ${regionLabel}.${expectedNote}`,
      matchedSpec: specFromRegion,
      suggestedModelIdentifier: specFromRegion?.modelIdentifier,
      suggestedSimConfiguration: specFromRegion?.primarySimConfiguration,
      suggestedSimDescription: specFromRegion?.defaultVerifiedDescription,
      needsHardwareVerification: true,
    };
  }

  const resolvedSpec = specFromModelId ?? specFromRegion;

  // 4. Verify SIM Configuration against exact resolved hardware spec (when known) or full model spec union
  if (sim) {
    if (resolvedSpec) {
      if (!resolvedSpec.allowedSimConfigurations.includes(sim)) {
        const scopeLabel = region
          ? `${entry.marketingName} ${resolvedSpec.modelIdentifier} (${formatRegionOfSaleLabel(region)})`
          : `${entry.marketingName} ${resolvedSpec.modelIdentifier} (${resolvedSpec.marketLabel})`;
        return {
          valid: false,
          severity: "error",
          message: `${scopeLabel} does not support ${formatSimConfigurationShortLabel(sim, simDesc)}. Per Apple Support 118569/108044, this hardware is ${resolvedSpec.simCapabilityLabel}.`,
          matchedSpec: resolvedSpec,
          suggestedModelIdentifier: resolvedSpec.modelIdentifier,
          suggestedSimConfiguration: resolvedSpec.primarySimConfiguration,
          suggestedSimDescription: resolvedSpec.defaultVerifiedDescription,
          needsHardwareVerification: true,
        };
      }
    } else {
      const modelProfile = getIphoneSimCompatibility(product);
      if (!modelProfile.allowedSimConfigurations.includes(sim)) {
        return {
          valid: false,
          severity: "error",
          message: `${entry.marketingName} does not have any official Apple hardware supporting ${formatSimConfigurationShortLabel(sim, simDesc)}. Supported hardware: ${entry.modelSummary}.`,
          matchedSpec: null,
          suggestedSimConfiguration: entry.hardwareVariants[0]?.primarySimConfiguration,
          needsHardwareVerification: true,
        };
      }
    }
  }

  // 5. Determine whether verification is complete or still missing Model ID / Region / SIM
  const missingParts: string[] = [];
  if (!sim) missingParts.push("SIM configuration");
  if (!modelId) missingParts.push("Apple model identifier");
  if (!region) missingParts.push("region of sale");

  if (missingParts.length > 0) {
    const modelSuggestion = resolvedSpec?.modelIdentifier;
    const simSuggestion = resolvedSpec?.primarySimConfiguration;
    const regionHint =
      specFromModelId && !region
        ? ` Valid markets for ${specFromModelId.modelIdentifier}: ${specFromModelId.marketLabel}.`
        : specFromRegion && !modelId
          ? ` Official Apple model for ${formatRegionOfSaleLabel(region)}: ${specFromRegion.modelIdentifier} (${specFromRegion.simCapabilityLabel}).`
          : "";
    return {
      valid: true,
      severity: "warning",
      message: `Incomplete hardware identity — record ${missingParts.join(", ")}.${regionHint}`,
      matchedSpec: resolvedSpec,
      suggestedModelIdentifier: modelSuggestion,
      suggestedSimConfiguration: simSuggestion,
      suggestedSimDescription: resolvedSpec?.defaultVerifiedDescription,
      needsHardwareVerification: true,
    };
  }

  return {
    valid: true,
    severity: "ok",
    message: null,
    matchedSpec: resolvedSpec,
    suggestedModelIdentifier: resolvedSpec?.modelIdentifier,
    suggestedSimConfiguration: resolvedSpec?.primarySimConfiguration,
    suggestedSimDescription: resolvedSpec?.defaultVerifiedDescription,
    needsHardwareVerification: false,
  };
}

/**
 * Checks whether a canonical SIM configuration value is hardware-valid for a given iPhone model
 * (optionally constrained by exact Apple Model Identifier and/or Region of Sale).
 */
export function isSimConfigurationCompatibleWithIphone(
  product: Pick<Product, "slug" | "name" | "model">,
  simConfig: SimConfiguration,
  context?: IphoneHardwareContext
): boolean {
  const profile = getIphoneSimCompatibility(product, context);
  return profile.allowedSimConfigurations.includes(simConfig);
}

/**
 * Verifies whether a stored variant's SIM/region/model-id metadata is hardware-valid
 * for an iPhone product. Storefront configurators use this to hide any unsupported SIM choice.
 */
export function isVariantSimSupportedForIphone(
  product: Pick<Product, "category" | "mainWebsiteSection" | "slug" | "name" | "model">,
  variant: Pick<
    ProductVariant,
    "appleModelIdentifier" | "regionOfSale" | "simConfiguration" | "simConfigurationDescription"
  >
): boolean {
  if (!isIphoneCatalogProduct(product)) return true;
  if (!variant.simConfiguration) return true;
  const result = validateIphoneVariantHardwareCompatibility(product, {
    appleModelIdentifier: variant.appleModelIdentifier,
    regionOfSale: variant.regionOfSale,
    simConfiguration: variant.simConfiguration,
    simConfigurationDescription: variant.simConfigurationDescription,
  });
  return result.valid;
}

/**
 * Audits every non-archived iPhone model in the catalogue against official Apple Support
 * 118569 / 108044 / 108898 / 123879 hardware rules, reporting configured SIM types,
 * unclassified legacy rows, missing model/region identity, invalid assignments, and missing prices.
 */
export function auditIphoneCatalogSimStatus(products: Product[]): IphoneSimCatalogAuditRow[] {
  const iphones = products.filter(
    (product) => product && product.archived !== true && isIphoneCatalogProduct(product)
  );

  return iphones.map((product) => {
    const compatibility = getIphoneSimCompatibility(product);
    const variants = product.variants ?? [];
    const hasBrandNew = variants.some((v) => getVariantConditionLane(v.condition) === "brand-new");
    const hasUkUsed = variants.some((v) => getVariantConditionLane(v.condition) === "uk-used");
    const inventoryLane: VariantConditionLane | "mixed" =
      hasBrandNew && hasUkUsed
        ? "mixed"
        : hasUkUsed
          ? "uk-used"
          : hasBrandNew
            ? "brand-new"
            : getVariantConditionLane(product.condition) ?? "brand-new";

    let configuredNanoSimEsimCount = 0;
    let configuredDualPhysicalCount = 0;
    let configuredEsimOnlyCount = 0;
    let configuredOtherVerifiedCount = 0;
    let unclassifiedVariantCount = 0;
    let missingHardwareIdentityCount = 0;
    let invalidHardwareVariantCount = 0;
    let missingPriceVariantCount = 0;

    for (const variant of variants) {
      if (!Number.isFinite(variant.price) || variant.price <= 0) {
        missingPriceVariantCount += 1;
      }
      if (!variant.simConfiguration) {
        unclassifiedVariantCount += 1;
      } else {
        if (variant.simConfiguration === "nano-sim-esim") configuredNanoSimEsimCount += 1;
        else if (variant.simConfiguration === "dual-physical-sim") configuredDualPhysicalCount += 1;
        else if (variant.simConfiguration === "esim-only") configuredEsimOnlyCount += 1;
        else if (variant.simConfiguration === "other-verified") configuredOtherVerifiedCount += 1;

        if (!variant.appleModelIdentifier?.trim() || !variant.regionOfSale?.trim()) {
          missingHardwareIdentityCount += 1;
        }
      }

      const check = validateIphoneVariantHardwareCompatibility(product, {
        appleModelIdentifier: variant.appleModelIdentifier,
        regionOfSale: variant.regionOfSale,
        simConfiguration: variant.simConfiguration,
        simConfigurationDescription: variant.simConfigurationDescription,
      });
      if (!check.valid) {
        invalidHardwareVariantCount += 1;
      }
    }

    const storageSet = new Set<string>();
    for (const s of product.storage ?? []) {
      if (s?.trim()) storageSet.add(s.trim());
    }
    for (const v of variants) {
      if (v.storage?.trim()) storageSet.add(v.storage.trim());
    }

    const classifiedTotal =
      configuredNanoSimEsimCount +
      configuredDualPhysicalCount +
      configuredEsimOnlyCount +
      configuredOtherVerifiedCount;

    let status: IphoneSimCatalogAuditRow["status"];
    if (variants.length === 0) {
      status = "no-variants";
    } else if (invalidHardwareVariantCount > 0) {
      status = "has-invalid-assignment";
    } else if (classifiedTotal === 0) {
      status = "needs-sim-classification";
    } else if (
      unclassifiedVariantCount === 0 &&
      missingHardwareIdentityCount === 0 &&
      missingPriceVariantCount === 0
    ) {
      status = "fully-verified";
    } else {
      status = "partially-configured";
    }

    return {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      canonicalAppleModel: compatibility.registryEntry?.marketingName ?? null,
      appleVerified: compatibility.appleVerified,
      inventoryLane,
      published: product.available !== false,
      compatibilityMode: compatibility.compatibilityMode,
      supportsEsimOnly: compatibility.supportsEsimOnly,
      supportsNanoSimAndEsim: compatibility.supportsNanoSimAndEsim,
      supportsDualPhysicalSim: compatibility.supportsDualPhysicalSim,
      supportsDualEsim: compatibility.supportsDualEsim,
      hardwareSummary: compatibility.hardwareSummary,
      storageTiers: Array.from(storageSet),
      totalVariants: variants.length,
      configuredNanoSimEsimCount,
      configuredDualPhysicalCount,
      configuredEsimOnlyCount,
      configuredOtherVerifiedCount,
      unclassifiedVariantCount,
      missingHardwareIdentityCount,
      invalidHardwareVariantCount,
      missingPriceVariantCount,
      status,
    };
  });
}
