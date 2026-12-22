import type { CartItem, Product } from "../types/product";
import type { CartPromotionResult, PromotionCampaign } from "../types/promotion";
import { cartItemKey, getItemEffectivePrice } from "../context/cartOperations";

/**
 * Check if a campaign is currently active based on status, isEnabled, and date windows.
 */
export function isPromotionCurrentlyActive(promo: PromotionCampaign, now = new Date()): boolean {
  if (!promo.isEnabled || promo.status !== "active") return false;

  const nowMs = now.getTime();
  if (promo.startDate) {
    const startMs = new Date(promo.startDate).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (promo.endDate) {
    const endMs = new Date(promo.endDate).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }

  if (typeof promo.totalRedemptionLimit === "number" && promo.totalRedemptionLimit > 0) {
    if (promo.currentRedemptions >= promo.totalRedemptionLimit) return false;
  }

  return true;
}

const round2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const isItemExcludedByPromotion = (item: CartItem, promo: PromotionCampaign): boolean => {
  if (promo.excludedProductIds && promo.excludedProductIds.length > 0) {
    if (
      promo.excludedProductIds.includes(item.product.id) ||
      promo.excludedProductIds.includes(item.product.slug)
    ) {
      return true;
    }
  }
  if (promo.excludedCategories && promo.excludedCategories.length > 0) {
    const itemCat = (item.product.category || "").trim().toLowerCase();
    if (promo.excludedCategories.some((c) => c.trim().toLowerCase() === itemCat)) {
      return true;
    }
  }
  return false;
};

/**
 * Checks whether a specific product / variant satisfies the campaign's eligibility rules.
 */
export function isItemEligibleForPromotion(
  item: CartItem,
  promo: PromotionCampaign
): boolean {
  // Free gifts themselves are not eligible for further discounts
  if ((item as any).isFreeGift) return false;

  // 1 & 2. Check Product and Category Exclusions
  if (isItemExcludedByPromotion(item, promo)) {
    return false;
  }

  // 3. Check Verified Price (Products with missing/unverified prices <= 0 receive NO discounts)
  const unitPrice = getItemEffectivePrice(item);
  if (typeof unitPrice !== "number" || Number.isNaN(unitPrice) || unitPrice <= 0) {
    return false;
  }

  // 4. Check Minimum Qualifying Product Price (individual item threshold e.g. > GH₵2,000)
  if (typeof promo.minQualifyingItemPrice === "number" && promo.minQualifyingItemPrice > 0) {
    if (unitPrice < promo.minQualifyingItemPrice) {
      return false;
    }
  }

  // 5. Check Product ID / Slug
  if (promo.eligibleProductIds && promo.eligibleProductIds.length > 0) {
    const matchesId = promo.eligibleProductIds.includes(item.product.id);
    const matchesSlug = promo.eligibleProductIds.includes(item.product.slug);
    if (!matchesId && !matchesSlug) return false;
  }

  // 6. Check Category if specified and not 'all'
  if (promo.eligibleCategory && promo.eligibleCategory.trim().toLowerCase() !== "all") {
    const cat = (item.product.category || "").trim().toLowerCase();
    if (cat !== promo.eligibleCategory.trim().toLowerCase()) {
      return false;
    }
  }

  // 7. Check Variant ID if configured
  if (promo.eligibleVariantIds && promo.eligibleVariantIds.length > 0) {
    if (!item.variantId || !promo.eligibleVariantIds.includes(item.variantId)) {
      return false;
    }
  }

  // 8. Check Storage Option if configured (case-insensitive to match server V2 SQL)
  if (promo.eligibleStorageOptions && promo.eligibleStorageOptions.length > 0) {
    const storageToken = (item.storage || "").trim().toLowerCase();
    if (
      !storageToken ||
      !promo.eligibleStorageOptions.some((s) => s.trim().toLowerCase() === storageToken)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Resolves the applicable percentage discount for a specific item, accounting for:
 * 1. Product-specific overrides
 * 2. Variant ID / storage overrides (exact variantId takes precedence over generic storage)
 * 3. Category overrides (case-insensitive)
 * 4. Price range tiers (e.g. GH₵2,000-4,000 = 10%, GH₵4,001+ = 15%)
 * 5. Global campaign percentage fallback
 */
export function resolveItemDiscountPercentage(
  item: CartItem,
  promo: PromotionCampaign
): number {
  const unitPrice = getItemEffectivePrice(item);

  // 1. Product-specific percentage assignment
  if (promo.productDiscounts) {
    const specific = promo.productDiscounts[item.product.id] ?? promo.productDiscounts[item.product.slug];
    if (typeof specific === "number") return Math.min(100, Math.max(0, specific));
  }

  // 2. Variant ID / Storage assignment (exact variantId takes precedence over storage)
  if (promo.variantDiscounts) {
    if (item.variantId && typeof promo.variantDiscounts[item.variantId] === "number") {
      return Math.min(100, Math.max(0, promo.variantDiscounts[item.variantId]));
    }
    const trimmedStorage = (item.storage || "").trim();
    if (trimmedStorage && typeof promo.variantDiscounts[trimmedStorage] === "number") {
      return Math.min(100, Math.max(0, promo.variantDiscounts[trimmedStorage]));
    }
  }

  // 3. Category assignment (case-insensitive key match)
  if (promo.categoryDiscounts && item.product.category) {
    const targetCat = item.product.category.trim().toLowerCase();
    for (const [catKey, pct] of Object.entries(promo.categoryDiscounts)) {
      if (catKey.trim().toLowerCase() === targetCat && typeof pct === "number") {
        return Math.min(100, Math.max(0, pct));
      }
    }
  }

  // 4. Discount by Price Range Tiers
  if (
    promo.discountCalculationMode === "price_tiers" ||
    (promo.discountTiers && promo.discountTiers.length > 0)
  ) {
    const sortedTiers = [...(promo.discountTiers || [])].sort((a, b) => b.minPrice - a.minPrice);
    for (const tier of sortedTiers) {
      if (unitPrice >= tier.minPrice) {
        if (tier.maxPrice === null || tier.maxPrice === undefined || unitPrice <= tier.maxPrice) {
          return Math.min(100, Math.max(0, tier.percent));
        }
      }
    }
    // If tiers are configured and item didn't match any tier, 0%
    return 0;
  }

  // 5. Fallback to standard discountPercent
  return Math.min(100, Math.max(0, promo.discountPercent || 0));
}

/**
 * Evaluate all active campaigns against a list of cart items.
 * Aligned with authoritative server-side V2 checkout promotion rules:
 * - Campaign-wide maxDiscountAmount enforced across all eligible lines in one redemption
 * - Bundle discounts calculated strictly against qualifying bundle subtotal & allocated per line
 * - Bidirectional allowStacking between item-level discounts and bundles
 * - Single highest-priority qualifying free gift campaign per order
 */
export function evaluateCartPromotions(
  items: CartItem[],
  campaigns: PromotionCampaign[],
  now = new Date()
): CartPromotionResult {
  const activeCampaigns = campaigns
    .filter((c) => isPromotionCurrentlyActive(c, now))
    .sort((a, b) => {
      const priorityDiff = (b.priority ?? 0) - (a.priority ?? 0);
      if (priorityDiff !== 0) return priorityDiff;
      const createdDiff =
        (a.createdAt ? new Date(a.createdAt).getTime() : 0) -
        (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      if (!Number.isNaN(createdDiff) && createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });

  const standardItems = items.filter((item) => !(item as any).isFreeGift);
  const subtotalBeforeDiscount = round2(
    standardItems.reduce(
      (sum, item) => sum + round2(getItemEffectivePrice(item) * item.quantity),
      0
    )
  );

  const appliedItemCampaignMap = new Map<string, PromotionCampaign>();
  const appliedCampaignMap = new Map<string, PromotionCampaign>();
  const itemDiscounts: Record<string, number> = {};
  const promoDiscountTotals: Record<string, number> = {};
  const freeGifts: CartPromotionResult["freeGifts"] = [];
  const itemSavingsExplanations: string[] = [];
  const savingsExplanation: string[] = [];

  // 1. Evaluate Item-Level Price Discounts (with campaign-wide maxDiscountAmount cap)
  for (const item of standardItems) {
    const key = cartItemKey(item);
    const unitPrice = getItemEffectivePrice(item);
    const itemTotal = round2(unitPrice * item.quantity);
    if (itemTotal <= 0) continue;

    const matchingCampaigns = activeCampaigns.filter((promo) => {
      if (promo.minOrderSubtotal > 0 && subtotalBeforeDiscount < promo.minOrderSubtotal) {
        return false;
      }
      return (
        ["percentage_discount", "fixed_discount", "promotional_price"].includes(
          promo.promotionType
        ) && isItemEligibleForPromotion(item, promo)
      );
    });

    if (matchingCampaigns.length === 0) continue;

    let bestDiscount = 0;
    let selectedCampaign: PromotionCampaign | null = null;
    let appliedPercent: number | null = null;

    for (const promo of matchingCampaigns) {
      let candidateDiscount = 0;
      let effectivePercentForExplanation: number | null = null;

      if (promo.promotionType === "percentage_discount") {
        const pct = resolveItemDiscountPercentage(item, promo);
        if (pct > 0) {
          effectivePercentForExplanation = pct;
          candidateDiscount = round2(round2(unitPrice * (pct / 100)) * item.quantity);
        }
      } else if (promo.promotionType === "fixed_discount") {
        let baseAmount = Math.max(0, promo.discountAmount || 0);
        if (promo.productDiscounts) {
          const specific =
            promo.productDiscounts[item.product.id] ?? promo.productDiscounts[item.product.slug];
          if (typeof specific === "number") baseAmount = Math.max(0, specific);
        }
        candidateDiscount = round2(Math.min(baseAmount, unitPrice) * item.quantity);
      } else if (
        promo.promotionType === "promotional_price" &&
        typeof promo.promotionalPrice === "number" &&
        promo.promotionalPrice >= 0
      ) {
        const diff = Math.max(0, unitPrice - promo.promotionalPrice);
        candidateDiscount = round2(diff * item.quantity);
      }

      candidateDiscount = round2(Math.min(Math.max(0, candidateDiscount), itemTotal));

      // Enforce campaign-wide maxDiscountAmount across all lines receiving this promotion
      if (typeof promo.maxDiscountAmount === "number" && promo.maxDiscountAmount > 0) {
        const usedSoFar = promoDiscountTotals[promo.id] ?? 0;
        const capRemaining = round2(Math.max(0, promo.maxDiscountAmount - usedSoFar));
        candidateDiscount = Math.min(candidateDiscount, capRemaining);
      }

      if (candidateDiscount > bestDiscount) {
        bestDiscount = candidateDiscount;
        selectedCampaign = promo;
        appliedPercent = effectivePercentForExplanation;
      }
    }

    if (bestDiscount > 0 && selectedCampaign) {
      itemDiscounts[key] = round2((itemDiscounts[key] ?? 0) + bestDiscount);
      promoDiscountTotals[selectedCampaign.id] = round2(
        (promoDiscountTotals[selectedCampaign.id] ?? 0) + bestDiscount
      );
      appliedItemCampaignMap.set(selectedCampaign.id, selectedCampaign);
      appliedCampaignMap.set(selectedCampaign.id, selectedCampaign);
      const percentNotice = appliedPercent ? ` (${appliedPercent}% off)` : "";
      itemSavingsExplanations.push(
        `${selectedCampaign.title}: Saved GH₵ ${bestDiscount.toLocaleString()}${percentNotice} on ${item.product.name}`
      );
    }
  }

  let totalItemDiscount = round2(
    Object.values(itemDiscounts).reduce((sum, d) => sum + d, 0)
  );

  // 2. Evaluate Bundle Promotions (strictly against qualifying bundle subtotal, penny-exact allocation)
  const bundleCampaigns = activeCampaigns.filter(
    (c) =>
      c.promotionType === "bundle" &&
      (c.bundleRequiredProductIds?.length ?? 0) >= 2 &&
      (c.minOrderSubtotal <= 0 || subtotalBeforeDiscount >= c.minOrderSubtotal)
  );

  let bestBundle: PromotionCampaign | null = null;
  let bestBundleDiscount = 0;

  const isBundleQualifyingItem = (item: CartItem, bundle: PromotionCampaign): boolean => {
    if (isItemExcludedByPromotion(item, bundle)) return false;
    const reqIds = bundle.bundleRequiredProductIds || [];
    return reqIds.includes(item.product.id) || reqIds.includes(item.product.slug);
  };

  for (const bundle of bundleCampaigns) {
    const requiredIds = bundle.bundleRequiredProductIds || [];
    const allRequiredPresent = requiredIds.every((reqId) =>
      standardItems.some(
        (it) =>
          !isItemExcludedByPromotion(it, bundle) &&
          (it.product.id === reqId || it.product.slug === reqId)
      )
    );
    if (!allRequiredPresent) continue;

    const qualifyingSubtotal = round2(
      standardItems
        .filter((it) => isBundleQualifyingItem(it, bundle))
        .reduce((sum, it) => sum + round2(getItemEffectivePrice(it) * it.quantity), 0)
    );
    if (qualifyingSubtotal <= 0) continue;

    let candidateBundleDiscount = 0;
    if (typeof bundle.bundleDiscountAmount === "number" && bundle.bundleDiscountAmount > 0) {
      candidateBundleDiscount = bundle.bundleDiscountAmount;
    } else if (
      typeof bundle.bundleDiscountPercent === "number" &&
      bundle.bundleDiscountPercent > 0
    ) {
      candidateBundleDiscount = round2(qualifyingSubtotal * (bundle.bundleDiscountPercent / 100));
    } else if (typeof bundle.promotionalPrice === "number" && bundle.promotionalPrice >= 0) {
      candidateBundleDiscount = Math.max(0, qualifyingSubtotal - bundle.promotionalPrice);
    }

    if (typeof bundle.maxDiscountAmount === "number" && bundle.maxDiscountAmount > 0) {
      candidateBundleDiscount = Math.min(candidateBundleDiscount, bundle.maxDiscountAmount);
    }
    candidateBundleDiscount = round2(
      Math.min(Math.max(0, candidateBundleDiscount), qualifyingSubtotal)
    );

    if (candidateBundleDiscount > bestBundleDiscount) {
      bestBundleDiscount = candidateBundleDiscount;
      bestBundle = bundle;
    }
  }

  let appliedBundle = false;
  let bundleSavingsNotice: string | null = null;

  if (bestBundle && bestBundleDiscount > 0) {
    const allExistingAllowStacking =
      totalItemDiscount === 0 ||
      Array.from(appliedItemCampaignMap.values()).every((promo) => Boolean(promo.allowStacking));

    let toAllocate = 0;
    if (totalItemDiscount === 0 || (bestBundle.allowStacking && allExistingAllowStacking)) {
      const remainingQualifying = round2(
        standardItems
          .filter((it) => isBundleQualifyingItem(it, bestBundle!))
          .reduce((sum, it) => {
            const key = cartItemKey(it);
            const gross = round2(getItemEffectivePrice(it) * it.quantity);
            const existing = itemDiscounts[key] ?? 0;
            return sum + Math.max(0, round2(gross - existing));
          }, 0)
      );
      toAllocate = round2(Math.min(bestBundleDiscount, remainingQualifying));
      if (toAllocate > 0) {
        appliedBundle = true;
      }
    } else if (bestBundleDiscount > totalItemDiscount) {
      // Non-stackable bundle yields higher savings: replace item-level discounts cleanly
      for (const k of Object.keys(itemDiscounts)) {
        delete itemDiscounts[k];
      }
      appliedCampaignMap.clear();
      appliedItemCampaignMap.clear();
      itemSavingsExplanations.length = 0;
      totalItemDiscount = 0;
      toAllocate = bestBundleDiscount;
      appliedBundle = true;
    }

    if (appliedBundle && toAllocate > 0) {
      const qualifyingLines = standardItems
        .map((it) => {
          const key = cartItemKey(it);
          const gross = round2(getItemEffectivePrice(it) * it.quantity);
          const remaining = round2(Math.max(0, gross - (itemDiscounts[key] ?? 0)));
          return { item: it, key, remaining };
        })
        .filter((entry) => isBundleQualifyingItem(entry.item, bestBundle!) && entry.remaining > 0);

      let remainingToAllocate = toAllocate;
      let remainingBasis = round2(
        qualifyingLines.reduce((sum, entry) => sum + entry.remaining, 0)
      );

      qualifyingLines.forEach((entry, idx) => {
        const isLast = idx >= qualifyingLines.length - 1 || remainingBasis <= entry.remaining;
        const share = isLast
          ? round2(Math.min(entry.remaining, remainingToAllocate))
          : round2(
              Math.min(
                entry.remaining,
                remainingToAllocate,
                round2(remainingToAllocate * (entry.remaining / remainingBasis))
              )
            );
        remainingToAllocate = round2(Math.max(0, remainingToAllocate - share));
        remainingBasis = round2(Math.max(0, remainingBasis - entry.remaining));
        if (share > 0) {
          itemDiscounts[entry.key] = round2((itemDiscounts[entry.key] ?? 0) + share);
        }
      });

      appliedCampaignMap.set(bestBundle.id, bestBundle);
      bundleSavingsNotice = `${bestBundle.title}: Bundle savings of GH₵ ${toAllocate.toLocaleString()}`;
    }
  }

  savingsExplanation.push(...itemSavingsExplanations);
  if (bundleSavingsNotice) {
    savingsExplanation.push(bundleSavingsNotice);
  }

  // 3. Evaluate Free Gift Promotions (single highest-priority qualifying gift campaign per order)
  const freeGiftCampaigns = activeCampaigns.filter(
    (c) =>
      c.promotionType === "free_gift" &&
      c.giftProductId &&
      c.giftStockQuantity > 0
  );

  for (const giftPromo of freeGiftCampaigns) {
    if (giftPromo.minOrderSubtotal > 0 && subtotalBeforeDiscount < giftPromo.minOrderSubtotal) {
      continue;
    }

    const qualifyingItems = standardItems.filter((it) =>
      isItemEligibleForPromotion(it, giftPromo)
    );

    if (qualifyingItems.length > 0) {
      const qualifyingCount = qualifyingItems.reduce((s, it) => s + it.quantity, 0);
      const giftQty = Math.min(
        qualifyingCount * (giftPromo.giftQuantityPerPurchase || 1),
        giftPromo.maxGiftsPerOrder || 1,
        giftPromo.giftStockQuantity
      );

      if (giftQty > 0) {
        appliedCampaignMap.set(giftPromo.id, giftPromo);

        freeGifts.push({
          id: `gift-${giftPromo.id}`,
          productId: giftPromo.giftProductId!,
          productName: giftPromo.giftProductName || "Promotional Free Gift",
          productSlug: giftPromo.giftProductSlug || "promotional-gift",
          productImage: giftPromo.giftProductImage || "/products/campaigns/accessory-magsafe-case.webp",
          quantity: giftQty,
          promotionId: giftPromo.id,
          qualifyingItemKey: cartItemKey(qualifyingItems[0]),
        });

        savingsExplanation.push(
          `${giftPromo.title}: ${giftQty} × ${giftPromo.giftProductName || "Free Gift"} included (GH₵ 0)`
        );
        break;
      }
    }
  }

  const totalDiscount = round2(
    Math.min(
      subtotalBeforeDiscount,
      Object.values(itemDiscounts).reduce((s, d) => s + d, 0)
    )
  );
  const finalSubtotal = round2(Math.max(0, subtotalBeforeDiscount - totalDiscount));

  return {
    appliedCampaigns: Array.from(appliedCampaignMap.values()),
    itemDiscounts,
    totalDiscount,
    freeGifts,
    subtotalBeforeDiscount,
    finalSubtotal,
    savingsExplanation,
  };
}

/**
 * Converts a FreeGift entry from evaluateCartPromotions into a synthetic zero-priced CartItem.
 */
export function freeGiftToCartItem(
  gift: CartPromotionResult["freeGifts"][0],
  catalogProduct?: Product
): CartItem {
  const baseProduct: Product = catalogProduct ?? {
    id: gift.productId,
    slug: gift.productSlug,
    name: gift.productName,
    category: "Accessories",
    subcategory: "Promotional Gift",
    brand: "Apple",
    model: gift.productName,
    price: 0,
    condition: "Brand New",
    storage: ["Standard"],
    colors: ["Standard"],
    stockStatus: "In Stock",
    stockQuantity: gift.quantity,
    imageTone: "light",
    images: [{ src: gift.productImage, alt: gift.productName }],
    available: true,
    specs: ["Complimentary original gift from Buy & Sell GH"],
    box: [gift.productName],
    description: "Complimentary promotional gift included with qualifying purchase.",
  };

  return {
    product: baseProduct,
    storage: "Standard",
    color: "Standard",
    quantity: gift.quantity,
    configuredPrice: 0,
    originalPrice: 350, // Typical nominal value for display
    colorImageSrc: gift.productImage,
    ...({
      isFreeGift: true,
      appliedPromotionId: gift.promotionId,
      qualifyingItemKey: gift.qualifyingItemKey,
    } as any),
  };
}
