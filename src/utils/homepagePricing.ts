import type { Product } from "../types/product";
import { resolveStorefrontCardPrice } from "./productPricing";

/**
 * HOMEPAGE-ONLY presentation policy.
 *
 * The homepage never displays product prices (exact, "From GH₵", starting-price,
 * previous/strikethrough or variant prices). Every other route (Store, category
 * pages, search, UK Used, product pages, configurators, cart, checkout, Admin)
 * keeps using `resolveStorefrontCardPrice` / `getCardPriceDisplay` unchanged.
 *
 * This module is imported ONLY by `HomePage.tsx` and `HomepageSectionRenderer.tsx`.
 * It does not alter pricing calculations, catalogue data, or shared components.
 */
export const HOMEPAGE_SHOW_PRODUCT_PRICES = false;

export interface HomepageAvailabilityLabel {
  /** "Out of Stock" | "Sold" | "Pre-order" — omitted for enquiry-only products. */
  badge?: string;
  /** Price-free status text, e.g. "Contact for Price" or "Pre-order · Contact for Price". */
  text: string;
  isOutOfStock: boolean;
}

/**
 * Returns a price-free availability label for a homepage product card, or `null`
 * when the product is purchasable (in which case the homepage shows nothing).
 *
 * Guarantee: the returned `text` never contains a currency amount.
 */
export function resolveHomepageAvailabilityLabel(
  product: Product,
  options: { isPreOrder?: boolean } = {}
): HomepageAvailabilityLabel | null {
  const price = resolveStorefrontCardPrice(product, options);
  if (price.isAvailable) return null;
  return {
    badge: price.availabilityBadge,
    text: price.priceText,
    isOutOfStock: price.isOutOfStock,
  };
}
