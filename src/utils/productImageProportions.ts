import type { CSSProperties } from "react";
import type { ImagePresentationConfig } from "../cms/types";

/**
 * BUY & SELL GH — PRODUCT-FAMILY IMAGE PROPORTION SYSTEM
 *
 * Prevents disparate hardware silhouettes (20W chargers, Apple Pencils, horizontal
 * Magic Keyboards, Apple Watches, phone cases, MacBooks, iPads, phones) from being
 * forced into identical full-box dimensions or dominating card copy zones.
 *
 * Rules:
 * - Always uses `object-fit: contain` (never stretches or distorts aspect ratios).
 * - Never overrides explicit Admin width / maxHeight / scale overrides.
 */

export type ProductProportionArchetype =
  | "watch"
  | "laptop"
  | "phone"
  | "tablet"
  | "desktop"
  | "audio-buds"
  | "audio-over-ear"
  | "pencil"
  | "keyboard"
  | "charger"
  | "cable"
  | "case"
  | "mouse-trackpad"
  | "default";

export interface ProductProportionProfile {
  archetype: ProductProportionArchetype;
  /** Bounds inside standard white/light product cards (e.g. StoreWhiteProductTile, catalog cards) */
  cardMaxWidthPct: number;
  cardMaxHeightPct: number;
  /** Bounds inside Store "The latest" showcase cards (400×500 dedicated middle visual stage) */
  latestMaxWidthPct: number;
  latestMaxHeightPx: number;
  /** Bounds inside Store editorial promo lower visual stages (400×500 two-zone cards) */
  editorialMaxWidthPct: number;
  editorialMaxHeightPx: number;
  /** Bounds inside category lineup cards (/iphone, /mac, /ipad, /watch, /airpods, /accessories) */
  lineupMaxWidthPct: number;
  lineupMaxHeightPct: number;
}

const PROPORTION_PROFILES: Record<ProductProportionArchetype, ProductProportionProfile> = {
  watch: {
    archetype: "watch",
    cardMaxWidthPct: 66,
    cardMaxHeightPct: 78,
    latestMaxWidthPct: 68,
    latestMaxHeightPx: 214,
    editorialMaxWidthPct: 72,
    editorialMaxHeightPx: 230,
    lineupMaxWidthPct: 72,
    lineupMaxHeightPct: 78,
  },
  laptop: {
    archetype: "laptop",
    cardMaxWidthPct: 90,
    cardMaxHeightPct: 78,
    latestMaxWidthPct: 94,
    latestMaxHeightPx: 256,
    editorialMaxWidthPct: 88,
    editorialMaxHeightPx: 238,
    lineupMaxWidthPct: 88,
    lineupMaxHeightPct: 78,
  },
  phone: {
    archetype: "phone",
    cardMaxWidthPct: 76,
    cardMaxHeightPct: 82,
    latestMaxWidthPct: 88,
    latestMaxHeightPx: 252,
    editorialMaxWidthPct: 78,
    editorialMaxHeightPx: 244,
    lineupMaxWidthPct: 78,
    lineupMaxHeightPct: 82,
  },
  tablet: {
    archetype: "tablet",
    cardMaxWidthPct: 84,
    cardMaxHeightPct: 82,
    latestMaxWidthPct: 88,
    latestMaxHeightPx: 266,
    editorialMaxWidthPct: 84,
    editorialMaxHeightPx: 248,
    lineupMaxWidthPct: 84,
    lineupMaxHeightPct: 84,
  },
  desktop: {
    archetype: "desktop",
    cardMaxWidthPct: 82,
    cardMaxHeightPct: 76,
    latestMaxWidthPct: 88,
    latestMaxHeightPx: 224,
    editorialMaxWidthPct: 84,
    editorialMaxHeightPx: 232,
    lineupMaxWidthPct: 82,
    lineupMaxHeightPct: 78,
  },
  "audio-buds": {
    archetype: "audio-buds",
    cardMaxWidthPct: 74,
    cardMaxHeightPct: 74,
    latestMaxWidthPct: 76,
    latestMaxHeightPx: 228,
    editorialMaxWidthPct: 76,
    editorialMaxHeightPx: 226,
    lineupMaxWidthPct: 74,
    lineupMaxHeightPct: 76,
  },
  "audio-over-ear": {
    archetype: "audio-over-ear",
    cardMaxWidthPct: 76,
    cardMaxHeightPct: 80,
    latestMaxWidthPct: 76,
    latestMaxHeightPx: 216,
    editorialMaxWidthPct: 76,
    editorialMaxHeightPx: 232,
    lineupMaxWidthPct: 78,
    lineupMaxHeightPct: 80,
  },
  pencil: {
    archetype: "pencil",
    cardMaxWidthPct: 80,
    cardMaxHeightPct: 74,
    latestMaxWidthPct: 80,
    latestMaxHeightPx: 196,
    editorialMaxWidthPct: 80,
    editorialMaxHeightPx: 214,
    lineupMaxWidthPct: 80,
    lineupMaxHeightPct: 74,
  },
  keyboard: {
    archetype: "keyboard",
    cardMaxWidthPct: 88,
    cardMaxHeightPct: 66,
    latestMaxWidthPct: 88,
    latestMaxHeightPx: 192,
    editorialMaxWidthPct: 86,
    editorialMaxHeightPx: 212,
    lineupMaxWidthPct: 88,
    lineupMaxHeightPct: 68,
  },
  charger: {
    archetype: "charger",
    cardMaxWidthPct: 74,
    cardMaxHeightPct: 76,
    latestMaxWidthPct: 68,
    latestMaxHeightPx: 196,
    editorialMaxWidthPct: 70,
    editorialMaxHeightPx: 214,
    lineupMaxWidthPct: 70,
    lineupMaxHeightPct: 72,
  },
  cable: {
    archetype: "cable",
    cardMaxWidthPct: 72,
    cardMaxHeightPct: 72,
    latestMaxWidthPct: 72,
    latestMaxHeightPx: 196,
    editorialMaxWidthPct: 74,
    editorialMaxHeightPx: 214,
    lineupMaxWidthPct: 74,
    lineupMaxHeightPct: 72,
  },
  case: {
    archetype: "case",
    cardMaxWidthPct: 66,
    cardMaxHeightPct: 78,
    latestMaxWidthPct: 68,
    latestMaxHeightPx: 214,
    editorialMaxWidthPct: 66,
    editorialMaxHeightPx: 236,
    lineupMaxWidthPct: 68,
    lineupMaxHeightPct: 78,
  },
  "mouse-trackpad": {
    archetype: "mouse-trackpad",
    cardMaxWidthPct: 74,
    cardMaxHeightPct: 66,
    latestMaxWidthPct: 76,
    latestMaxHeightPx: 188,
    editorialMaxWidthPct: 76,
    editorialMaxHeightPx: 210,
    lineupMaxWidthPct: 76,
    lineupMaxHeightPct: 68,
  },
  default: {
    archetype: "default",
    cardMaxWidthPct: 80,
    cardMaxHeightPct: 80,
    latestMaxWidthPct: 80,
    latestMaxHeightPx: 212,
    editorialMaxWidthPct: 78,
    editorialMaxHeightPx: 234,
    lineupMaxWidthPct: 80,
    lineupMaxHeightPct: 80,
  },
};

export function classifyProductProportion(meta: {
  slug?: string | null;
  name?: string | null;
  category?: string | null;
  family?: string | null;
  alt?: string | null;
}): ProductProportionArchetype {
  const text = `${meta.slug || ""} ${meta.name || ""} ${meta.category || ""} ${meta.family || ""} ${meta.alt || ""}`
    .toLowerCase()
    .trim();

  if (!text) return "default";

  // Accessories & peripherals (checked before device names because e.g. "iPhone MagSafe Silicone Case"
  // or "Magic Keyboard for iPad" mentions iPhone / iPad!)
  if (/\bpencil\b|\bstylus\b/.test(text)) return "pencil";
  if (/\bkeyboard\b|\bfolio\b/.test(text)) return "keyboard";
  if (/\bmouse\b|\btrackpad\b/.test(text)) return "mouse-trackpad";
  if (/\bcase\b|\bcover\b|\bsleeve\b|\bwallet\b/.test(text)) return "case";
  if (/\bcable\b|\bcord\b|\bmagsafe\s*3\b|\busb-c\s+charge\b|\blightning\b/.test(text)) {
    return "cable";
  }
  if (
    /\bpower\s*adapter\b|\badapter\b|\bcharger\b|\bmagsafe\b|\b20w\b|\b30w\b|\b35w\b|\b70w\b|\b96w\b|\b140w\b|\bpower\s*bank\b/.test(
      text
    )
  ) {
    return "charger";
  }

  // Wearables
  if (/\bwatch\b|\bseries\s*\d+\b|\bultra\s*[234]\b|\bse\s*[23]\b/.test(text)) return "watch";

  // Audio
  if (/\bairpods\s*max\b|\bheadphone\b|\bover-ear\b/.test(text)) return "audio-over-ear";
  if (/\bairpods\b|\bearbud\b|\baudio\b/.test(text)) return "audio-buds";

  // Computers
  if (/\bmac\s*mini\b|\bmac\s*studio\b|\bimac\b|\bhome\s*view\b|\bhomeview\b/.test(text)) {
    return "desktop";
  }
  if (/\bmacbook\b|\blaptop\b/.test(text)) return "laptop";

  // Tablets
  if (/\bipad\b|\btablet\b/.test(text)) return "tablet";

  // Phones
  if (/\biphone\b|\bpixel\b|\bgalaxy\b|\bphone\b|\bduo\b/.test(text)) return "phone";

  return "default";
}

export function getProductImageProportionProfile(meta: {
  slug?: string | null;
  name?: string | null;
  category?: string | null;
  family?: string | null;
  alt?: string | null;
}): ProductProportionProfile {
  return PROPORTION_PROFILES[classifyProductProportion(meta)];
}

export function applyProductProportionStyle(
  baseStyle: CSSProperties | undefined,
  profile: ProductProportionProfile,
  surface: "card" | "latest" | "editorial" | "lineup",
  presentation?: ImagePresentationConfig | null,
  isMobile = false
): CSSProperties {
  const hasExplicitWidth = Boolean(
    isMobile
      ? presentation?.mobileWidthPct ?? presentation?.desktopWidthPct
      : presentation?.desktopWidthPct
  );
  const hasExplicitMaxHeight = Boolean(
    isMobile
      ? presentation?.mobileMaxHeightPx ?? presentation?.desktopMaxHeightPx
      : presentation?.desktopMaxHeightPx
  );

  const out: CSSProperties = { ...(baseStyle || {}) };
  if (!out.objectFit) {
    out.objectFit = "contain";
  }

  if (surface === "latest") {
    if (!hasExplicitWidth) out.maxWidth = `${profile.latestMaxWidthPct}%`;
    if (!hasExplicitMaxHeight) {
      out.maxHeight = `${isMobile ? Math.round(profile.latestMaxHeightPx * 0.88) : profile.latestMaxHeightPx}px`;
    }
  } else if (surface === "editorial") {
    if (!hasExplicitWidth) out.maxWidth = `${profile.editorialMaxWidthPct}%`;
    if (!hasExplicitMaxHeight) {
      out.maxHeight = `${isMobile ? Math.round(profile.editorialMaxHeightPx * 0.86) : profile.editorialMaxHeightPx}px`;
    }
  } else if (surface === "lineup") {
    if (!hasExplicitWidth) out.maxWidth = `${profile.lineupMaxWidthPct}%`;
    if (!hasExplicitMaxHeight) out.maxHeight = `${profile.lineupMaxHeightPct}%`;
  } else {
    if (!hasExplicitWidth) out.maxWidth = `${profile.cardMaxWidthPct}%`;
    if (!hasExplicitMaxHeight) out.maxHeight = `${profile.cardMaxHeightPct}%`;
  }

  return out;
}
