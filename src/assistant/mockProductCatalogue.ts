import type { PublicProduct } from "./types";

/** These are explicit public fields for the mock boundary, not a Supabase row shape. */
export const PUBLIC_PRODUCT_FIELDS = [
  "assistantId", "name", "category", "model", "description", "specifications", "displayPrice",
  "availability", "slug", "productPath", "categoryPath", "compatibleWith",
] as const satisfies readonly (keyof PublicProduct)[];

/** All prices and availability values below are invented demonstration data. */
export const MOCK_PRODUCTS: PublicProduct[] = [
  { assistantId: "iphone-15", name: "iPhone 15", category: "phones", model: "iPhone 15", description: "Mock phone for assistant development.", specifications: { Display: "6.1-inch", Chip: "A16 Bionic", Camera: "48 MP main" }, displayPrice: 7800, availability: "mock available", slug: "iphone-15", productPath: "/product/iphone-15", categoryPath: "/iphone" },
  { assistantId: "iphone-14", name: "iPhone 14", category: "phones", model: "iPhone 14", description: "Mock phone for assistant development.", specifications: { Display: "6.1-inch", Chip: "A15 Bionic", Camera: "12 MP main" }, displayPrice: 6200, availability: "mock available", slug: "iphone-14", productPath: "/product/iphone-14", categoryPath: "/iphone" },
  { assistantId: "macbook-air-13", name: "MacBook Air 13-inch", category: "laptops", model: "MacBook Air", description: "Mock laptop; link to the existing Mac collection.", specifications: { Display: "13.6-inch", Chip: "M3", Memory: "8 GB" }, displayPrice: 14500, availability: "mock available", categoryPath: "/mac" },
  { assistantId: "usb-c-20w-adapter", name: "USB-C 20W Adapter", category: "accessories", model: "USB-C adapter", description: "Mock accessory; compatibility is explicit in this sample record.", specifications: { Connector: "USB-C", Power: "20 W" }, displayPrice: 250, availability: "mock available", categoryPath: "/accessories", compatibleWith: ["iPhone 14", "iPhone 15"] },
  { assistantId: "ipad-air", name: "iPad Air", category: "tablets", model: "iPad Air", description: "Mock tablet for assistant development.", specifications: { Display: "11-inch", Chip: "M3" }, displayPrice: 9200, availability: "mock available", categoryPath: "/ipad" },
  { assistantId: "apple-watch-series-10", name: "Apple Watch Series 10", category: "watches", model: "Apple Watch", description: "Mock watch for assistant development.", specifications: { Case: "46 mm", Connectivity: "GPS" }, displayPrice: 5600, availability: "mock available", categoryPath: "/watch" },
  { assistantId: "airpods-4", name: "AirPods 4", category: "earphones", model: "AirPods", description: "Mock earphones for assistant development.", specifications: { Audio: "Spatial Audio", Charging: "USB-C case" }, displayPrice: 1900, availability: "mock available", categoryPath: "/airpods" },
];

export function toPublicProduct(product: PublicProduct): PublicProduct {
  const safe = Object.fromEntries(PUBLIC_PRODUCT_FIELDS.map((field) => [field, product[field]]));
  return safe as unknown as PublicProduct;
}

export function productRecommendationLink(product: PublicProduct): { href: string; label: string } {
  return product.productPath
    ? { href: product.productPath, label: "View product" }
    : { href: product.categoryPath, label: `Browse ${product.category}` };
}
