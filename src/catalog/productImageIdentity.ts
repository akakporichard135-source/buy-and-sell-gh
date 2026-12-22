import type { ProductImage } from "../types/product";

/** Adds persistent, deterministic identities to legacy gallery entries. */
export function withStableProductImageIds(productId: string, images: ProductImage[]): ProductImage[] {
  const occurrences = new Map<string, number>();
  const usedIds = new Set<string>();

  return images.map((image) => {
    const sourceKey = image.src || "";
    const occurrence = occurrences.get(sourceKey) ?? 0;
    occurrences.set(sourceKey, occurrence + 1);

    const fallbackId = `product-image:${hash(`${productId}:${sourceKey}`)}:${occurrence}`;
    let id = image.id?.trim() || fallbackId;
    let duplicate = 1;
    while (usedIds.has(id)) {
      id = `${image.id?.trim() || fallbackId}:duplicate:${duplicate}`;
      duplicate += 1;
    }
    usedIds.add(id);
    return image.id === id ? image : { ...image, id };
  });
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result = Math.imul(result ^ value.charCodeAt(index), 16777619);
  }
  return (result >>> 0).toString(36);
}
