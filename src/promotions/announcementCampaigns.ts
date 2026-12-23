import { isPromotionCurrentlyActive } from "./promotionEngine";
import type { PromotionCampaign } from "../types/promotion";

export interface AnnouncementBannerItem {
  id: string;
  text: string;
  destination: string;
  ctaLabel: string;
  title: string;
}

/**
 * Selects ONLY currently active, published, date-eligible campaigns configured
 * for the top announcement banner.
 *
 * Guarantees:
 * - Returns an empty list when no eligible active campaign exists (zero hardcoded fallbacks).
 * - Excludes drafts, paused, disabled, expired, future-scheduled, and exhausted campaigns.
 * - Excludes campaigns whose `showOnAnnouncementBar` flag is off.
 */
export function getActiveAnnouncementCampaigns(
  promotions: PromotionCampaign[],
  now: Date = new Date()
): AnnouncementBannerItem[] {
  if (!Array.isArray(promotions) || promotions.length === 0) return [];

  return promotions
    .filter((promo) => {
      if (!promo || !promo.showOnAnnouncementBar) return false;
      if (!isPromotionCurrentlyActive(promo, now)) return false;
      const text =
        promo.announcementBarText?.trim() ||
        promo.shortDescription?.trim() ||
        promo.title?.trim() ||
        "";
      return text.length > 0;
    })
    .sort((a, b) => {
      const orderDiff = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return (b.priority ?? 0) - (a.priority ?? 0);
    })
    .map((promo) => {
      const text =
        promo.announcementBarText?.trim() ||
        promo.shortDescription?.trim() ||
        promo.title.trim();
      const destination = promo.ctaDestination?.trim() || `/offers#${promo.slug}`;
      const isExternal = /^https?:\/\//i.test(destination);
      const ctaLabel = promo.ctaText?.trim() || (isExternal ? "Learn more" : "Explore offer");
      return {
        id: promo.id,
        text,
        destination,
        ctaLabel,
        title: promo.title,
      };
    });
}
