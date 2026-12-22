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
