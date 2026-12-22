import type { MainWebsiteSection, Product, ProductCategory } from "../types/product";

export interface AppleModelTemplate {
  id: string;
  name: string;
  category: ProductCategory;
  section: MainWebsiteSection;
  aliases?: string[];
}

/** Current Apple model names only; no variant specs, prices, stock or images are inferred. */
const appleModelTemplateDefinitions = [
  ...[
    "iPhone 16", "iPhone 16 Plus", "iPhone 16e", "iPhone 16 Pro", "iPhone 16 Pro Max",
    "iPhone 17", "iPhone 17e", "iPhone Air", "iPhone 17 Pro", "iPhone 17 Pro Max",
    "iPhone 18 Pro", "iPhone 18 Pro Max", "iPhone Duo",
  ].map((name) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, category: "iPhones" as const, section: "iPhone" as const })),
  ...[
    { name: "MacBook Neo", category: "MacBooks" as const, section: "Mac" as const },
    { name: "MacBook Air 13-inch (M5)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "MacBook Air 15-inch (M5)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "MacBook Pro 14-inch (M6)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "MacBook Pro 14-inch (M5 Pro / M5 Max)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "MacBook Pro 16-inch (M5 Pro / M5 Max)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "iMac (M6)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "Mac mini (M6)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "Mac mini (M5 Pro)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "Mac Studio (M5 Max)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "Mac Studio (M5 Ultra)", category: "MacBooks" as const, section: "Mac" as const },
    { name: "Studio Display", category: "Accessories" as const, section: "Accessories" as const },
    { name: "Studio Display XDR", category: "Accessories" as const, section: "Accessories" as const },
  ],
  ...[
    { name: "iPad Pro 11-inch (M5)", category: "iPads" as const, section: "iPad" as const },
    { name: "iPad Pro 13-inch (M5)", category: "iPads" as const, section: "iPad" as const },
    { name: "iPad Air 11-inch (M4)", category: "iPads" as const, section: "iPad" as const },
    { name: "iPad Air 13-inch (M4)", category: "iPads" as const, section: "iPad" as const },
    { name: "iPad (A16)", category: "iPads" as const, section: "iPad" as const },
    { name: "iPad mini (A20 Pro)", category: "iPads" as const, section: "iPad" as const },
  ],
  ...[
    { name: "Apple Watch Series 12", category: "Apple Watches" as const, section: "Watch" as const, aliases: ["Watch Series 12"] },
    { name: "Apple Watch Ultra 4", category: "Apple Watches" as const, section: "Watch" as const, aliases: ["Watch Ultra 4"] },
    { name: "Apple Watch SE 3", category: "Apple Watches" as const, section: "Watch" as const, aliases: ["Watch SE 3"] },
  ],
  ...[
    { name: "AirPods 5", category: "AirPods" as const, section: "AirPods" as const },
    { name: "AirPods Pro 3", category: "AirPods" as const, section: "AirPods" as const },
    { name: "AirPods Max 2", category: "AirPods" as const, section: "AirPods" as const },
  ],
];

export const APPLE_MODEL_TEMPLATES: readonly AppleModelTemplate[] = appleModelTemplateDefinitions.map((template) => ({
  ...template,
  id: "id" in template && typeof template.id === "string"
    ? template.id
    : template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
}));

const normalizeModelName = (value: string | undefined): string =>
  (value ?? "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();

/** Exact name/slug/model matching prevents a base model from matching a Pro model. */
export function findExistingAppleModel(
  template: AppleModelTemplate,
  products: readonly Pick<Product, "id" | "slug" | "name" | "model">[],
) {
  const expected = new Set([template.name, ...(template.aliases ?? [])].map(normalizeModelName));
  return products.find((product) =>
    [product.id, product.slug, product.name, product.model].some((value) => expected.has(normalizeModelName(value)))
  );
}
