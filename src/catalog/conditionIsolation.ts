import type { Product, ProductCondition } from "../types/product";
import { createProductSlug } from "./productCatalog";
import { isIphoneUkUsedGeneration, isUkUsedProduct } from "./shopClassification";

export type InventoryConditionLane = "brand-new" | "uk-used";

export const INVENTORY_LANE_TAG_BRAND_NEW = "inventory:brand-new";
export const INVENTORY_LANE_TAG_UK_USED = "inventory:uk-used";
const GRADING_NOTE_PREFIX = "Condition & Grading Note:";

/**
 * Authoritative inventory lane classification shared across Storefront & Admin.
 */
export function getProductConditionLane(
  product: Pick<Product, "slug" | "name" | "model" | "category" | "mainWebsiteSection" | "condition" | "tags">
): InventoryConditionLane {
  return isUkUsedProduct(product) ? "uk-used" : "brand-new";
}

/**
 * Ensures explicit lane tag persistence without touching unrelated tags.
 */
export function withInventoryLaneTag(
  tags: string[] | undefined,
  lane: InventoryConditionLane
): string[] {
  const cleaned = (tags ?? []).filter(
    (t) => t !== INVENTORY_LANE_TAG_BRAND_NEW && t !== INVENTORY_LANE_TAG_UK_USED
  );
  cleaned.push(lane === "uk-used" ? INVENTORY_LANE_TAG_UK_USED : INVENTORY_LANE_TAG_BRAND_NEW);
  return Array.from(new Set(cleaned));
}

export function getConditionGradingNote(specifications?: string[]): string {
  const match = (specifications ?? []).find((line) =>
    line.trim().toLowerCase().startsWith(GRADING_NOTE_PREFIX.toLowerCase())
  );
  return match ? match.trim().slice(GRADING_NOTE_PREFIX.length).trim() : "";
}

export function withConditionGradingNote(
  specifications: string[],
  note: string
): string[] {
  const cleaned = specifications.filter(
    (line) => !line.trim().toLowerCase().startsWith(GRADING_NOTE_PREFIX.toLowerCase())
  );
  const trimmed = note.trim();
  if (trimmed) {
    cleaned.push(`${GRADING_NOTE_PREFIX} ${trimmed}`);
  }
  return cleaned;
}

/**
 * Normalizes a device name to its base family/model key so Admin can pair
 * Brand New and UK Used records of the same device without coupling their IDs or data.
 */
export function normalizeBaseModelKey(
  product: Pick<Product, "name" | "category">
): string {
  const baseName = (product.name || "")
    .toLowerCase()
    .replace(/\((?:uk\s*used|brand\s*new|pre-?owned|refurbished|very\s*good|excellent)\)/gi, " ")
    .replace(/\b(?:uk\s*used|brand\s*new|pre-?owned|factory\s*sealed)\b/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${(product.category || "").toLowerCase()}::${baseName}`;
}

/**
 * Finds an existing independent catalogue record in the opposite condition lane
 * for the same device model (if one exists).
 */
export function findConditionCounterpart(
  product: Pick<Product, "id" | "slug" | "name" | "model" | "category" | "mainWebsiteSection" | "condition" | "tags">,
  allProducts: Product[]
): Product | undefined {
  const currentLane = getProductConditionLane(product);
  const targetLane: InventoryConditionLane = currentLane === "uk-used" ? "brand-new" : "uk-used";
  const baseKey = normalizeBaseModelKey(product);
  if (!baseKey || baseKey.endsWith("::")) return undefined;

  return allProducts.find((candidate) => {
    if (candidate.id === product.id || candidate.archived) return false;
    if (getProductConditionLane(candidate) !== targetLane) return false;
    return normalizeBaseModelKey(candidate) === baseKey;
  });
}

/**
 * Builds a completely isolated new draft product in the opposite condition lane.
 * - Fresh unique ID & slug
 * - Fresh price (0), stock (0), draft visibility (available: false)
 * - Independent gallery & colour-image maps (never shares mutable references with source)
 * - Condition-appropriate defaults for warranty & battery/grading fields
 */
export function buildIsolatedCounterpartDraft(
  source: Product,
  targetLane: InventoryConditionLane,
  allProducts: Product[]
): Product {
  const baseTitle = (source.name || "Device")
    .replace(/\s*\((?:uk\s*used|brand\s*new|pre-?owned)\)\s*/gi, " ")
    .replace(/\s+(?:uk\s*used|brand\s*new)\s*$/gi, "")
    .trim();

  const isUkTarget = targetLane === "uk-used";
  const draftName = isUkTarget ? `${baseTitle} (UK Used)` : baseTitle;
  const rawSlugSeed = isUkTarget ? `${source.slug || baseTitle} uk-used` : `${baseTitle} brand-new`;
  const uniqueSlug = createProductSlug(rawSlugSeed, allProducts);
  const uniqueId = `product-${Date.now()}-${isUkTarget ? "ukused" : "brandnew"}`;

  const condition: ProductCondition = isUkTarget ? "UK Used" : "Brand New";
  const tags = withInventoryLaneTag(
    (source.tags ?? []).filter((t) => !t.startsWith("purchase-action:")),
    targetLane
  );

  // Guard against creating a Brand New listing for a generation strictly classified as UK Used
  const forcedLaneNote =
    !isUkTarget && isIphoneUkUsedGeneration(source)
      ? "Note: iPhone 15 and earlier generations are classified under UK Used on Buy & Sell GH."
      : "";

  const baseSpecs = (source.specifications ?? source.specs ?? []).filter(
    (line) => !line.trim().toLowerCase().startsWith(GRADING_NOTE_PREFIX.toLowerCase())
  );

  const now = new Date().toISOString();
  return {
    ...source,
    id: uniqueId,
    slug: uniqueSlug,
    name: draftName,
    condition,
    price: 0,
    previousPrice: undefined,
    oldPrice: undefined,
    priceOnRequest: false,
    stockQuantity: 0,
    stockStatus: "In Stock",
    available: false, // Saved as unpublished Draft until Admin sets condition-specific price, stock & photos
    archived: false,
    images: [], // Isolated gallery — Admin uploads condition-specific photos independently
    thumbnail: undefined,
    primaryImageIndex: 0,
    colorImages: {}, // Isolated colour-image map
    variants: [], // Independent variants created for this record only
    batteryHealth: isUkTarget ? "90%+ Verified in Accra" : "100% Factory Sealed",
    warranty: isUkTarget
      ? "3-Month Buy & Sell GH Inspection Warranty"
      : "1-Year Apple Limited Warranty",
    warrantyInfo: isUkTarget
      ? "3-Month Buy & Sell GH Inspection Warranty"
      : "1-Year Apple Limited Warranty",
    specifications: forcedLaneNote ? withConditionGradingNote(baseSpecs, forcedLaneNote) : baseSpecs,
    specs: forcedLaneNote ? withConditionGradingNote(baseSpecs, forcedLaneNote) : baseSpecs,
    badges: [condition],
    tags,
    createdAt: now,
    updatedAt: now,
  };
}
