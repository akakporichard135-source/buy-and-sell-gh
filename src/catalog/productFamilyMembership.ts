import type { Product } from "../types/product";

/**
 * Explicit product-family membership stored in the existing products.tags array.
 * This avoids a schema migration while keeping family assignments separate from
 * product IDs, variants, pricing, inventory, and image records.
 */
const FAMILY_ID_PREFIX = "catalog-family-id:";
const FAMILY_LABEL_PREFIX = "catalog-family-label:";

export interface ProductFamilyMembership {
  id: string;
  label: string;
}

export function normalizeProductFamilyId(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getProductFamilyMembership(
  product: Pick<Product, "tags">,
): ProductFamilyMembership | undefined {
  const idTag = product.tags?.find((tag) => tag.startsWith(FAMILY_ID_PREFIX));
  if (!idTag) return undefined;

  const id = idTag.slice(FAMILY_ID_PREFIX.length).trim();
  if (!id) return undefined;

  const labelTag = product.tags?.find((tag) => tag.startsWith(FAMILY_LABEL_PREFIX));
  let label = id.replace(/-/g, " ");
  if (labelTag) {
    try {
      label = decodeURIComponent(labelTag.slice(FAMILY_LABEL_PREFIX.length));
    } catch {
      label = labelTag.slice(FAMILY_LABEL_PREFIX.length).replace(/-/g, " ");
    }
  }

  return { id, label: label.trim() || id };
}

export function withProductFamilyMembership(
  tags: string[] | undefined,
  familyLabel: string,
): string[] {
  const cleaned = (tags ?? []).filter(
    (tag) => !tag.startsWith(FAMILY_ID_PREFIX) && !tag.startsWith(FAMILY_LABEL_PREFIX),
  );
  const label = familyLabel.trim().replace(/\s+/g, " ");
  const id = normalizeProductFamilyId(label);
  if (!label || !id) return cleaned;

  return [
    ...cleaned,
    `${FAMILY_ID_PREFIX}${id}`,
    `${FAMILY_LABEL_PREFIX}${encodeURIComponent(label)}`,
  ];
}
