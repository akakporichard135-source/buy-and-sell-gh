/**
 * BUY & SELL GH — NON-DESTRUCTIVE MEDIA HYGIENE & ASSET REMEDIATION MANIFEST
 *
 * Maps verified contaminated, watermarked, foreign-language, currency-badged, or
 * wrong-product asset URLs to verified, clean, authentic Buy & Sell GH product
 * imagery stored under `public/products/`.
 *
 * Guarantees:
 * - Original uploaded Supabase and local files are NEVER overwritten or deleted.
 * - Any new clean image uploaded through Admin receives a brand-new URL and bypasses
 *   this manifest automatically.
 * - Every entry is explicitly documented, reversible, and validated by automated tests
 *   in `scripts/test-image-background-matching.mjs`.
 */

export type MediaHygieneDefectType =
  | "foreign-promo-text"
  | "template-mockup-text"
  | "currency-price-badge"
  | "stock-watermark-clipart"
  | "wrong-product-photo"
  | "foreign-keyboard-layout"
  | "numbered-listicle-badge"
  | "split-clipart-card-clash";

export interface MediaHygieneRemediationEntry {
  /** Exact source URL or suffix token matching the verified defective upload */
  matchToken: string;
  /** Verified clean replacement asset path under `public/` */
  replacementUrl: string;
  /** Defect classification */
  defectType: MediaHygieneDefectType;
  /** Human-readable audit reason */
  reason: string;
  /** Affected storefront / product surfaces */
  affectedSurfaces: readonly string[];
}

export const MEDIA_HYGIENE_REMEDIATION_ENTRIES: readonly MediaHygieneRemediationEntry[] = [
  {
    matchToken: "1796635271869-iphone-18-pro-max-telcel-256-gb-plata.jpg",
    replacementUrl: "/products/cutouts/colors/iphone-18-pro/light-blue-studio.png",
    defectType: "foreign-promo-text",
    reason:
      'Baked-in Spanish Telcel promotional headline ("Ceramic Shield adelante y atrás. Diseñado para durar.") in the photo.',
    affectedSurfaces: ["/store (The latest — iPhone 18 Pro)"],
  },
  {
    matchToken: "1796636288420-three-ipad-air-5-blue-copy.jpg",
    replacementUrl: "/products/cutouts/campaigns/ipad-air-colors.png",
    defectType: "template-mockup-text",
    reason:
      'Baked-in template watermark ("18 IPAD TABLET BLUE MOCKUP") printed across both iPad screens.',
    affectedSurfaces: ["/store (The latest — iPad Air)"],
  },
  {
    matchToken: "1796637103478-2-copy.jpg",
    replacementUrl: "/products/store-redesign/editorial-customize-lavender.webp",
    defectType: "foreign-promo-text",
    reason:
      "Baked-in Simplified Chinese watch-face UI copy (检查生命体征 / 2个异常值) across both Apple Watches.",
    affectedSurfaces: ["/store (Featured picks — Apple Watch Studio)"],
  },
  {
    matchToken: "/products/store-redesign/bento-sell-cash-yellow.webp",
    replacementUrl: "/products/store-redesign/bento-sell-cash-yellow-clean.png",
    defectType: "currency-price-badge",
    reason:
      'Baked-in gold "GH₵" currency coin badge overlaid on top of the iPhone photography.',
    affectedSurfaces: ["/store (The Buy & Sell GH difference — Instant Cash Buyout)"],
  },
  {
    matchToken: "1796640041278-2.jpg",
    replacementUrl: "/products/store-redesign/editorial-preorder-navy.webp",
    defectType: "stock-watermark-clipart",
    reason:
      'Adobe Stock watermarked (#446265980) "PRE ORDER" speech-bubble graphic colliding behind card copy.',
    affectedSurfaces: ["/store (Audio & sound — Pre-Order Service)"],
  },
  {
    matchToken: "1796049171393-download-3.jpg",
    replacementUrl: "/products/store-redesign/help-preorder.webp",
    defectType: "stock-watermark-clipart",
    reason:
      'Adobe Stock watermarked "PRE ORDER" speech-bubble clip-art used across Store, iPhone, and Watch pre-order cards.',
    affectedSurfaces: [
      "/store (Ways to save & support — Pre-Order Service)",
      "/iphone (Why Shop — Pre-Order)",
      "/watch (Why Shop — Pre-Order)",
    ],
  },
  {
    matchToken: "1796049241486-download-4.jpg",
    replacementUrl: "/products/store-redesign/help-refer.webp",
    defectType: "stock-watermark-clipart",
    reason: 'Baked-in "REFER A FRIEND" megaphone clip-art banner replacing product photography.',
    affectedSurfaces: ["/store (Ways to save & support — Customer Rewards)"],
  },
  {
    matchToken: "1796639799184-shopping-for-a-new-smartphone.jpg",
    replacementUrl: "/products/store-redesign/bento-showroom-sky.webp",
    defectType: "numbered-listicle-badge",
    reason: 'Baked-in white circle badge ("3") in top-left corner from an external numbered listicle.',
    affectedSurfaces: [
      "/store (The Buy & Sell GH difference — Dome Pillar 2 Showroom)",
      "/mac (Why Shop)",
      "/ipad (Why Shop)",
    ],
  },
  {
    matchToken: "1796048669776-a-guide-to-fix-turning-on-issues-of-mac-in-simple-steps.jpg",
    replacementUrl: "/products/store-redesign/help-repairs.webp",
    defectType: "split-clipart-card-clash",
    reason:
      "Stark white clip-art box creating a jarring two-tone split inside the dark Certified Repairs card.",
    affectedSurfaces: ["/store (Ways to save & support — Certified Repairs)"],
  },
  {
    matchToken: "1796049026902-installment-payments.jpg",
    replacementUrl: "/products/store-redesign/help-installment.webp",
    defectType: "split-clipart-card-clash",
    reason:
      "Bright green vector clip-art box splitting the dark Pay Small-Small card surface.",
    affectedSurfaces: ["/store (Ways to save & support — Pay Small-Small)"],
  },
  {
    matchToken: "1796640197041-30-port-usb-charger-150w-multiport-smart-charging-station.jpg",
    replacementUrl: "/products/store-redesign/editorial-colorful-peach.webp",
    defectType: "wrong-product-photo",
    reason:
      "Busy third-party 30-port industrial USB hub & handheld console obstructing dark heading typography.",
    affectedSurfaces: ["/store (Power, protection & style — Power & Workspace)"],
  },
  {
    matchToken: "1796639840801-whatsapp-icon-whatsapp-icon-png-images-whatsapp-icon-whatsap.jpg",
    replacementUrl: "/products/store-redesign/help-whatsapp-team.webp",
    defectType: "split-clipart-card-clash",
    reason:
      "Oversized generic WhatsApp logo clip-art colliding behind headings and descriptions.",
    affectedSurfaces: [
      "/store (The Buy & Sell GH difference — Local Team Support)",
      "/iphone (Why Shop — WhatsApp Guidance)",
      "/watch (Why Shop — WhatsApp Help)",
    ],
  },
  {
    matchToken: "1795456821121-whatsapp-icon-whatsapp-icon-png-images-whatsapp-icon-whatsap.jpg",
    replacementUrl: "/products/store-redesign/help-whatsapp-team.webp",
    defectType: "split-clipart-card-clash",
    reason: "Oversized generic WhatsApp logo clip-art replacing authentic Accra team photography.",
    affectedSurfaces: ["/store (Ways to save & support — Accra Team Support)"],
  },
  {
    matchToken:
      "1792264590313-high-speed-magnetic-wireless-charger-for-apple-watch-all-smart-watch-usb-c-cable.jpg",
    replacementUrl: "/products/cutouts/accessories-redesign/prod-trackpad.png",
    defectType: "wrong-product-photo",
    reason:
      "Apple Watch magnetic USB-C charger photo mistakenly assigned to Apple Magic Trackpad.",
    affectedSurfaces: [
      "/store (Power, protection & style — Magic Trackpad)",
      "/accessories",
      "/shop/buy-mac/* (Accessory upsells)",
    ],
  },
  {
    matchToken:
      "1792264236968-apple-magic-keyboard-mit-touch-id-f-r-mac-modelle-mit-apple-chip-usb-c-spanisch.jpg",
    replacementUrl: "/products/cutouts/accessories-redesign/prod-mk-touch.png",
    defectType: "foreign-keyboard-layout",
    reason: "Spanish ISO keyboard layout (Ñ / Ç / ¿) displayed instead of English US/UK layout.",
    affectedSurfaces: ["/accessories", "/shop/buy-mac/* (Magic Keyboard upsell)"],
  },
  {
    matchToken:
      "1792044608185-magic-keyboard-with-touch-id-for-mac-models-with-apple-silicon-usb-c-ukrainian-a.jpg",
    replacementUrl: "/products/cutouts/accessories-redesign/prod-mk-touch.png",
    defectType: "foreign-keyboard-layout",
    reason: "Cyrillic/Ukrainian keyboard layout displayed instead of English US/UK layout.",
    affectedSurfaces: [
      "/store (Power, protection & style — Magic Keyboard with Touch ID)",
      "/accessories",
      "/shop/buy-mac/* (Magic Keyboard with Touch ID upsell)",
    ],
  },
];

/**
 * Resolves any verified defective/contaminated asset URL non-destructively to its
 * approved clean local Buy & Sell GH replacement. Clean URLs pass through unchanged.
 */
export function remediateContaminatedImageUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  const cleanNoQuery = trimmed.split("?")[0].split("#")[0];
  for (const entry of MEDIA_HYGIENE_REMEDIATION_ENTRIES) {
    if (cleanNoQuery === entry.matchToken || cleanNoQuery.endsWith(`/${entry.matchToken}`)) {
      return entry.replacementUrl;
    }
  }
  return trimmed;
}

/**
 * True only for bespoke 4:5 full-bleed Store editorial backdrops specifically art-directed
 * with clean top negative space reserved for card headings & descriptions.
 * Uploaded studio product photos & graphics (e.g. blue iPhone case, colourful Apple icon,
 * isolated devices) return `false` so they render in the dedicated lower visual stage
 * without ever overlapping headings or copy.
 */
export function isPrecomposedStoreEditorialBackdrop(url?: string | null): boolean {
  const clean = (url || "").trim().split("?")[0].split("#")[0].toLowerCase();
  if (!clean) return false;
  if (clean.startsWith("/products/store-redesign/")) {
    const file = clean.slice("/products/store-redesign/".length);
    return (
      file.startsWith("bento-") ||
      file.startsWith("editorial-") ||
      file.startsWith("help-gift-cards")
    );
  }
  // Verified dark floating Buy & Sell GH Gift Card composition (clean dark top space)
  if (clean.endsWith("/1796638945745-floating-buy-sell-gh-card.png")) {
    return true;
  }
  return false;
}

/**
 * Cleans scraped third-party retail SEO or foreign-language `alt` attributes
 * (e.g. "| | S | AT&T | 2026) | Black | Best Buy", "Spanisch", "Explorez la gamme iPad")
 * without disturbing authentic English Buy & Sell GH product descriptions.
 */
export function sanitizeProductAltText(rawAlt?: string | null, fallbackLabel?: string): string {
  const alt = (rawAlt || "").trim();
  const fallback = (fallbackLabel || "Original Apple device at Buy & Sell GH").trim();
  if (!alt) return fallback;
  if (
    /\bbest buy\b|\bat&t\b|\bspanisch\b|\bukrainian\b|\bexplorez la gamme\b|\bwireless charger for apple watch\b|\bgh[₵c]\s*coin\s*badge\b|^download$|^_\s*\(\d+\)\.jpe?g$|\|\s*\|/i.test(
      alt
    )
  ) {
    return fallback;
  }
  return alt;
}
