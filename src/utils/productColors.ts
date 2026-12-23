// ==============================================================================
// Universal Apple Finish Color Definitions for Buy & Sell GH
// Provides visually accurate hex values and accessibility metadata for genuine Apple hardware finishes.
// ==============================================================================

export interface ColorOption {
  name: string;
  hex: string;
  border?: boolean; // True if the color needs a subtle inner border on pure white backgrounds
}

export const APPLE_FINISH_PALETTE: Record<string, ColorOption> = {
  // --- Titanium Finishes ---
  "Natural Titanium": { name: "Natural Titanium", hex: "#b5b0a8" },
  "Desert Titanium": { name: "Desert Titanium", hex: "#c4a88f" },
  "Black Titanium": { name: "Black Titanium", hex: "#3b3a38" },
  "White Titanium": { name: "White Titanium", hex: "#f2f1ed", border: true },
  "Blue Titanium": { name: "Blue Titanium", hex: "#3d4753" },
  "Titanium": { name: "Titanium", hex: "#b5b0a8" },
  "Natural": { name: "Natural", hex: "#b5b0a8" },

  // --- Dark / Black / Space Finishes ---
  "Space Black": { name: "Space Black", hex: "#2b2b2d" },
  "Jet Black": { name: "Jet Black", hex: "#111111" },
  "Black": { name: "Black", hex: "#232426" },
  "Midnight": { name: "Midnight", hex: "#1e2530" },
  "Space Gray": { name: "Space Gray", hex: "#707175" },
  "Graphite": { name: "Graphite", hex: "#54524f" },
  "Slate": { name: "Slate", hex: "#404044" },
  "Black Keys": { name: "Black Keys", hex: "#1d1d1f" },
  "Black Multi-Touch Surface": { name: "Black Multi-Touch Surface", hex: "#1d1d1f" },

  // --- Light / Silver / Starlight Finishes ---
  "Silver": { name: "Silver", hex: "#e3e4e5", border: true },
  "White": { name: "White", hex: "#f7f7f7", border: true },
  "Pure White": { name: "Pure White", hex: "#f7f7f7", border: true },
  "Pearl White": { name: "Pearl White", hex: "#f2f1ee", border: true },
  "Starlight": { name: "Starlight", hex: "#e8dfd4", border: true },
  "Cloud White": { name: "Cloud White", hex: "#f5f5f7", border: true },
  "White Keys": { name: "White Keys", hex: "#ffffff", border: true },
  "White Multi-Touch Surface": { name: "White Multi-Touch Surface", hex: "#ffffff", border: true },
  "Clear": { name: "Clear", hex: "#e5e7eb", border: true },

  // --- Gold, Bronze & Warm Tones ---
  "Gold": { name: "Gold", hex: "#f0e5d3", border: true },
  "Radiant Gold": { name: "Radiant Gold", hex: "#d8c29d" },
  "Rose Gold": { name: "Rose Gold", hex: "#e0b0a8" },
  "Light Gold": { name: "Light Gold", hex: "#f5ecd7", border: true },
  "Dark Bronze": { name: "Dark Bronze", hex: "#6e5a4d" },
  "Yellow": { name: "Yellow", hex: "#f5df82" },
  "Citrus": { name: "Citrus", hex: "#d7df5a" },
  "Lime": { name: "Lime", hex: "#d7df5a" },

  // --- Blue, Indigo & Teal Tones ---
  "Light Blue": { name: "Light Blue", hex: "#7e9bb5" },
  "Blue": { name: "Blue", hex: "#4a7b9d" },
  "Deep Blue": { name: "Deep Blue", hex: "#2c3e50" },
  "Indigo": { name: "Indigo", hex: "#4b5a7d" },
  "Night Blue": { name: "Night Blue", hex: "#25344b" },
  "Mist Blue": { name: "Mist Blue", hex: "#7e9bb5" },
  "Sky Blue": { name: "Sky Blue", hex: "#7b9ec4" },
  "Sierra Blue": { name: "Sierra Blue", hex: "#9ab3c6" },
  "Pacific Blue": { name: "Pacific Blue", hex: "#2d4452" },
  "Ultramarine": { name: "Ultramarine", hex: "#3c4e78" },
  "Teal": { name: "Teal", hex: "#7ba59b" },

  // --- Red, Pink, Blush & Orange Tones ---
  "Deep Burgundy": { name: "Deep Burgundy", hex: "#4e1b24" },
  "Burgundy": { name: "Burgundy", hex: "#4e1b24" },
  "(PRODUCT)RED": { name: "(PRODUCT)RED", hex: "#e11c2a" },
  "Red": { name: "Red", hex: "#e11c2a" },
  "Pink": { name: "Pink", hex: "#e8a8b8" },
  "Blush": { name: "Blush", hex: "#efc3cb", border: true },
  "Orange": { name: "Orange", hex: "#d9724b" },
  "Cosmic Orange": { name: "Cosmic Orange", hex: "#e65c00" },

  // --- Purple & Green Tones ---
  "Purple": { name: "Purple", hex: "#b5a5c6" },
  "Deep Purple": { name: "Deep Purple", hex: "#483e50" },
  "Lavender": { name: "Lavender", hex: "#b8a8c8" },
  "Green": { name: "Green", hex: "#a4bba4" },
  "Midnight Green": { name: "Midnight Green", hex: "#4e5851" },
  "Alpine Green": { name: "Alpine Green", hex: "#505c4e" },
  "Sage": { name: "Sage", hex: "#8b9c8b" },

  // --- Fallback ---
  "Colour to Confirm": { name: "Colour to Confirm", hex: "#d2d2d7" },
};

/**
 * Unambiguous abbreviated/misspelled finish aliases mapped to official full Apple finish names.
 * Only includes clear, verified aliases (never guesses ambiguous tokens).
 */
const COLOR_DISPLAY_ALIASES: Record<string, string> = {
  blu: "Blue",
  blk: "Black",
  wht: "White",
  slv: "Silver",
  silv: "Silver",
  gld: "Gold",
  grn: "Green",
  pnk: "Pink",
  pur: "Purple",
  prp: "Purple",
  org: "Orange",
  yel: "Yellow",
  "space grey": "Space Gray",
  "space-gray": "Space Gray",
  "space-grey": "Space Gray",
  "product red": "(PRODUCT)RED",
  "product-red": "(PRODUCT)RED",
  "(product) red": "(PRODUCT)RED",
  "(product)red": "(PRODUCT)RED",
  productred: "(PRODUCT)RED",
  "natural-titanium": "Natural Titanium",
  "desert-titanium": "Desert Titanium",
  "black-titanium": "Black Titanium",
  "white-titanium": "White Titanium",
  "blue-titanium": "Blue Titanium",
  "space-black": "Space Black",
  "jet-black": "Jet Black",
  "deep-burgundy": "Deep Burgundy",
  "light-blue": "Light Blue",
  "sky-blue": "Sky Blue",
  "mist-blue": "Mist Blue",
  "deep-blue": "Deep Blue",
  "sierra-blue": "Sierra Blue",
  "pacific-blue": "Pacific Blue",
  "night-blue": "Night Blue",
  "rose-gold": "Rose Gold",
  "light-gold": "Light Gold",
  "radiant-gold": "Radiant Gold",
  "dark-bronze": "Dark Bronze",
  "cloud-white": "Cloud White",
  "pure-white": "Pure White",
  "pearl-white": "Pearl White",
  "cosmic-orange": "Cosmic Orange",
  "deep-purple": "Deep Purple",
  "alpine-green": "Alpine Green",
  "midnight-green": "Midnight Green",
  "white-keys": "White Keys",
  "black-keys": "Black Keys",
  "white-multi-touch-surface": "White Multi-Touch Surface",
  "black-multi-touch-surface": "Black Multi-Touch Surface",
};

const PALETTE_BY_LOWER: Record<string, string> = Object.fromEntries(
  Object.keys(APPLE_FINISH_PALETTE).map((k) => [k.toLowerCase(), k])
);

function normalizeSingleColorSegment(segment: string): string {
  const collapsed = segment.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";
  if (APPLE_FINISH_PALETTE[collapsed]) return collapsed;

  const lower = collapsed.toLowerCase();
  if (COLOR_DISPLAY_ALIASES[lower]) return COLOR_DISPLAY_ALIASES[lower];
  if (PALETTE_BY_LOWER[lower]) return PALETTE_BY_LOWER[lower];

  // Expand unambiguous whole-word abbreviations inside multi-word labels (e.g. "Light Blu" -> "Light Blue")
  const expanded = collapsed
    .replace(/\bblu\b/gi, "Blue")
    .replace(/\bblk\b/gi, "Black")
    .replace(/\bwht\b/gi, "White")
    .replace(/\bslv\b|\bsilv\b/gi, "Silver")
    .replace(/\bgld\b/gi, "Gold")
    .replace(/\bgrn\b/gi, "Green")
    .replace(/\bpnk\b/gi, "Pink")
    .replace(/\bpur\b|\bprp\b/gi, "Purple")
    .replace(/\borg\b/gi, "Orange")
    .replace(/\byel\b/gi, "Yellow")
    .replace(/\bspace\s+grey\b/gi, "Space Gray");

  const expandedLower = expanded.toLowerCase();
  if (COLOR_DISPLAY_ALIASES[expandedLower]) return COLOR_DISPLAY_ALIASES[expandedLower];
  if (PALETTE_BY_LOWER[expandedLower]) return PALETTE_BY_LOWER[expandedLower];

  // If the entire custom label was typed all-lowercase (e.g. "matte bronze"), apply clean Title Case
  if (expanded === expandedLower) {
    return expanded.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }
  return expanded;
}

/**
 * Normalizes incomplete, abbreviated, or inconsistently cased colour names into full,
 * properly capitalised official finish labels (e.g. "blu" -> "Blue", "natural titanium" -> "Natural Titanium").
 * Preserves compound configuration labels (e.g. "11-inch / Blue / Wi-Fi" or "Natural Titanium / Alpine Loop").
 */
export function normalizeDisplayColorName(colorName?: string | null): string {
  if (!colorName || typeof colorName !== "string") return "";
  const trimmed = colorName.trim();
  if (!trimmed) return "";

  if (trimmed.includes(" / ")) {
    return trimmed
      .split(" / ")
      .map((part) => {
        const cleanPart = part.trim();
        // Keep dimension/connectivity tokens untouched
        if (/^\d+(\.\d+)?-inch$/i.test(cleanPart) || /^\d+mm$/i.test(cleanPart) || /^wi-?fi/i.test(cleanPart)) {
          return cleanPart;
        }
        return normalizeSingleColorSegment(cleanPart);
      })
      .filter(Boolean)
      .join(" / ");
  }

  return normalizeSingleColorSegment(trimmed);
}

/**
 * Normalizes and deduplicates a product's colour list while preserving order.
 */
export function normalizeColorList(colors?: string[] | null): string[] {
  if (!Array.isArray(colors)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of colors) {
    const clean = normalizeDisplayColorName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Resolves a given color string into an accurate ColorOption with valid hex.
 * Normalizes case, trims whitespace, expands verified aliases ("blu" -> "Blue"), and provides clean fallbacks.
 */
export function resolveColorOption(colorName: string): ColorOption {
  if (!colorName || typeof colorName !== "string") {
    return { name: "Standard", hex: "#707175" };
  }

  const normalized = normalizeDisplayColorName(colorName);
  if (!normalized) {
    return { name: "Standard", hex: "#707175" };
  }
  if (APPLE_FINISH_PALETTE[normalized]) {
    return APPLE_FINISH_PALETTE[normalized];
  }

  // Case-insensitive lookup returning canonical palette finish name
  const lower = normalized.toLowerCase();
  for (const [key, option] of Object.entries(APPLE_FINISH_PALETTE)) {
    if (key.toLowerCase() === lower) {
      return option;
    }
  }

  // Substring matching for compound labels (e.g. "Natural Titanium / Sport Loop")
  if (lower.includes("burgundy")) return { name: normalized, hex: "#4e1b24" };
  if (lower.includes("desert")) return { name: normalized, hex: "#c4a88f" };
  if (lower.includes("natural titanium") || lower.includes("natural")) return { name: normalized, hex: "#b5b0a8" };
  if (lower.includes("space black")) return { name: normalized, hex: "#2b2b2d" };
  if (lower.includes("jet black")) return { name: normalized, hex: "#111111" };
  if (lower.includes("space gray") || lower.includes("space grey")) return { name: normalized, hex: "#707175" };
  if (lower.includes("midnight")) return { name: normalized, hex: "#1e2530" };
  if (lower.includes("starlight")) return { name: normalized, hex: "#e8dfd4", border: true };
  if (lower.includes("silver")) return { name: normalized, hex: "#e3e4e5", border: true };
  if (lower.includes("white")) return { name: normalized, hex: "#f7f7f7", border: true };
  if (lower.includes("ultramarine")) return { name: normalized, hex: "#3c4e78" };
  if (lower.includes("indigo")) return { name: normalized, hex: "#4b5a7d" };
  if (lower.includes("teal")) return { name: normalized, hex: "#7ba59b" };
  if (lower.includes("blush")) return { name: normalized, hex: "#efc3cb", border: true };
  if (lower.includes("pink")) return { name: normalized, hex: "#e8a8b8" };
  if (lower.includes("lime") || lower.includes("citrus")) return { name: normalized, hex: "#d7df5a" };
  if (lower.includes("yellow")) return { name: normalized, hex: "#f5df82" };
  if (lower.includes("sage")) return { name: normalized, hex: "#8b9c8b" };
  if (lower.includes("green")) return { name: normalized, hex: "#a4bba4" };
  if (lower.includes("lavender")) return { name: normalized, hex: "#b8a8c8" };
  if (lower.includes("purple")) return { name: normalized, hex: "#b5a5c6" };
  if (lower.includes("orange")) return { name: normalized, hex: "#d9724b" };
  if (lower.includes("blue")) return { name: normalized, hex: "#4a7b9d" };
  if (lower.includes("red")) return { name: normalized, hex: "#e11c2a" };
  if (lower.includes("gold")) return { name: normalized, hex: "#f0e5d3", border: true };
  if (lower.includes("black")) return { name: normalized, hex: "#232426" };

  return { name: normalized, hex: "#8e8e93" };
}

/**
 * Normalizes an array of color strings into distinct, valid ColorOptions.
 */
export function resolveColorOptions(colors: string[] = []): ColorOption[] {
  const seen = new Set<string>();
  const result: ColorOption[] = [];

  for (const c of colors) {
    if (!c || typeof c !== "string") continue;
    const resolved = resolveColorOption(c);
    const key = resolved.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(resolved);
    }
  }

  return result;
}
