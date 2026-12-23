import type { Product, SimConfiguration } from "../types/product";
import { getVariantConditionLane, type VariantConditionLane } from "./variantConditionLane";
import { getSimConfigurationFamily } from "./variantHardwareMetadata";

export interface IphoneSimCompatibilityProfile {
  supportsPhysicalSim: boolean;
  supportsEsimOnly: boolean;
  allowedSimConfigurations: SimConfiguration[];
  defaultPhysicalSimKind: "nano-sim-esim" | "dual-physical-sim";
  hardwareSummary: string;
  hardwareNote: string;
}

export interface IphoneSimCatalogAuditRow {
  productId: string;
  slug: string;
  name: string;
  inventoryLane: VariantConditionLane | "mixed";
  published: boolean;
  supportsPhysicalSim: boolean;
  supportsEsimOnly: boolean;
  hardwareSummary: string;
  storageTiers: string[];
  totalVariants: number;
  configuredPhysicalCount: number;
  configuredEsimCount: number;
  unclassifiedVariantCount: number;
  missingPriceVariantCount: number;
  status:
    | "fully-configured"
    | "partially-configured"
    | "needs-sim-classification"
    | "no-variants";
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
 * Returns factual Apple SIM hardware compatibility for a given iPhone model.
 * Never invents hardware configurations that Apple does not manufacture:
 * - iPhone Air: eSIM-only worldwide (no physical SIM tray).
 * - iPhone 11, 12, 13 families & iPhone SE: Physical SIM hardware only (Nano-SIM + eSIM or Dual Physical SIM).
 * - iPhone 14, 15, 16, 16e, 17, 17e, 18, Duo, and newer iPhones: both Physical SIM (UK/EU/Global/HK)
 *   and eSIM-Only (US/eSIM-only markets) variants exist and can be priced independently.
 */
export function getIphoneSimCompatibility(
  product: Pick<Product, "slug" | "name" | "model">
): IphoneSimCompatibilityProfile {
  const haystack = `${product.slug || ""} ${product.name || ""} ${product.model || ""}`
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 1. iPhone Air (17 Air / iPhone Air): eSIM-only worldwide
  if (/\biphone\s*(?:17\s*)?air\b/.test(haystack)) {
    return {
      supportsPhysicalSim: false,
      supportsEsimOnly: true,
      allowedSimConfigurations: ["esim-only"],
      defaultPhysicalSimKind: "nano-sim-esim",
      hardwareSummary: "eSIM Only (Worldwide)",
      hardwareNote:
        "iPhone Air uses eSIM-only hardware worldwide with no physical SIM tray. Only eSIM Only variants can be configured.",
    };
  }

  // 2. Legacy pre-iPhone 14 models (iPhone X/XR/XS, 11, 12, 13, SE): Physical SIM tray hardware only
  if (
    /\biphone\s*(?:x|xr|xs|8|7|11|12|13)\b/.test(haystack) ||
    /\biphone\s*se\b/.test(haystack)
  ) {
    return {
      supportsPhysicalSim: true,
      supportsEsimOnly: false,
      allowedSimConfigurations: ["nano-sim-esim", "dual-physical-sim"],
      defaultPhysicalSimKind: "nano-sim-esim",
      hardwareSummary: "Physical SIM (Nano-SIM + eSIM / Dual Physical)",
      hardwareNote:
        "Apple introduced eSIM-only iPhones starting with the US iPhone 14. iPhone 11–13 hardware always includes a physical SIM tray.",
    };
  }

  // 3. iPhone 14, 15, 16, 16e, 17, 17e, 18, Duo, and newly added Admin iPhone models:
  // Support both Physical SIM (UK/EU/Global Nano-SIM + eSIM or HK/CN Dual Physical) and eSIM Only (US)
  return {
    supportsPhysicalSim: true,
    supportsEsimOnly: true,
    allowedSimConfigurations: [
      "nano-sim-esim",
      "dual-physical-sim",
      "esim-only",
      "other-verified",
    ],
    defaultPhysicalSimKind: "nano-sim-esim",
    hardwareSummary: "Physical SIM & eSIM Only",
    hardwareNote:
      "Supports independent Ghana Cedi pricing and stock for Physical SIM (UK/EU/Global or Dual Physical) and eSIM Only (US) variants per storage tier.",
  };
}

/**
 * Checks whether a canonical SIM configuration value is hardware-valid for a given iPhone model.
 */
export function isSimConfigurationCompatibleWithIphone(
  product: Pick<Product, "slug" | "name" | "model">,
  simConfig: SimConfiguration
): boolean {
  const profile = getIphoneSimCompatibility(product);
  return profile.allowedSimConfigurations.includes(simConfig);
}

/**
 * Audits every non-archived iPhone model in the catalogue to report hardware SIM compatibility,
 * configured Physical SIM vs eSIM variants, legacy unclassified rows, and missing prices.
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

    let configuredPhysicalCount = 0;
    let configuredEsimCount = 0;
    let unclassifiedVariantCount = 0;
    let missingPriceVariantCount = 0;

    for (const variant of variants) {
      if (!Number.isFinite(variant.price) || variant.price <= 0) {
        missingPriceVariantCount += 1;
      }
      const family = getSimConfigurationFamily(variant.simConfiguration);
      if (family === "physical-sim") {
        configuredPhysicalCount += 1;
      } else if (family === "esim") {
        configuredEsimCount += 1;
      } else if (!variant.simConfiguration) {
        unclassifiedVariantCount += 1;
      }
    }

    const storageSet = new Set<string>();
    for (const s of product.storage ?? []) {
      if (s?.trim()) storageSet.add(s.trim());
    }
    for (const v of variants) {
      if (v.storage?.trim()) storageSet.add(v.storage.trim());
    }

    let status: IphoneSimCatalogAuditRow["status"];
    if (variants.length === 0) {
      status = "no-variants";
    } else if (configuredPhysicalCount === 0 && configuredEsimCount === 0) {
      status = "needs-sim-classification";
    } else if (
      unclassifiedVariantCount === 0 &&
      missingPriceVariantCount === 0 &&
      (!compatibility.supportsPhysicalSim || configuredPhysicalCount > 0) &&
      (!compatibility.supportsEsimOnly || configuredEsimCount > 0)
    ) {
      status = "fully-configured";
    } else {
      status = "partially-configured";
    }

    return {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      inventoryLane,
      published: product.available !== false,
      supportsPhysicalSim: compatibility.supportsPhysicalSim,
      supportsEsimOnly: compatibility.supportsEsimOnly,
      hardwareSummary: compatibility.hardwareSummary,
      storageTiers: Array.from(storageSet),
      totalVariants: variants.length,
      configuredPhysicalCount,
      configuredEsimCount,
      unclassifiedVariantCount,
      missingPriceVariantCount,
      status,
    };
  });
}
