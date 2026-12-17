import type { Product, ProductVariant } from "../types/product";
import { isProductOrderable } from "../catalog/productCatalog";
import { getProductStartingPrice } from "../catalog/shopClassification";
import { formatPrice, resolveConfiguredPrice } from "../utils/productPricing";
import type { AssistantCandidate } from "./types";
import { getSupportHandoff, isComparisonQuestion } from "./requestPolicy";
export { getSupportHandoff, isComparisonQuestion } from "./requestPolicy";

export const MAX_ASSISTANT_CANDIDATES = 6;
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "about", "best", "can", "could", "do", "for", "from", "get", "give", "good", "help", "i", "in", "is", "it", "looking", "me", "my", "of", "on", "please", "recommend", "show", "some", "tell", "that", "the", "these", "this", "to", "what", "which", "with", "would", "you",
]);
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const words = (value: string) => normalize(value).split(/\s+/).filter((word) => word && !STOP_WORDS.has(word));

function isSyntheticEmptyPlaceholder(product: Product): boolean {
  return product.id === product.slug && product.priceOnRequest === true && product.price <= 0 &&
    product.stockQuantity <= 0 && product.condition === "To Confirm" &&
    (product.variants?.length ?? 0) === 0 && product.generation === "";
}

function variantAvailable(product: Product, variant: ProductVariant): boolean {
  if (variant.available === false || variant.stockQuantity <= 0 || variant.stockStatus === "Out of Stock" || variant.stockStatus === "Sold") return false;
  const resolved = resolveConfiguredPrice(product, {
    variantId: variant.id,
    storage: variant.storage,
    color: variant.finish || product.defaultColor || product.colors[0],
    finish: variant.finish,
    chip: variant.chip,
    memory: variant.memory,
    screenSize: variant.screenSize,
    connectivity: variant.connectivity,
    condition: variant.condition,
  });
  return resolved.purchasable && resolved.price > 0;
}

function productAvailable(product: Product): boolean {
  if (product.archived || product.available === false) return false;
  if ((product.variants?.length ?? 0) > 0) return product.variants!.some((variant) => variantAvailable(product, variant));
  return isProductOrderable(product) && resolveConfiguredPrice(product).purchasable;
}

function publishedCataloguePrice(product: Product): number | null {
  const variantPrices = (product.variants ?? [])
    .filter((variant) => variant.available !== false)
    .map((variant) => resolveConfiguredPrice(product, {
      variantId: variant.id, storage: variant.storage, color: variant.finish || product.defaultColor || product.colors[0],
      finish: variant.finish, chip: variant.chip, memory: variant.memory, screenSize: variant.screenSize,
      connectivity: variant.connectivity, condition: variant.condition,
    }).price)
    .filter((price) => Number.isFinite(price) && price > 0);
  if (variantPrices.length) return Math.min(...variantPrices);
  const basePrice = resolveConfiguredPrice(product).price;
  return Number.isFinite(basePrice) && basePrice > 0 ? basePrice : null;
}

function variantLabel(variant: ProductVariant): string {
  return [variant.storage, variant.finish, variant.screenSize, variant.chip, variant.memory, variant.connectivity, variant.condition]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(" · ") || variant.title;
}

export function toAssistantCandidate(product: Product): AssistantCandidate | null {
  if (product.archived || product.available === false || isSyntheticEmptyPlaceholder(product)) return null;
  const available = productAvailable(product);
  const availableVariants = (product.variants ?? []).filter((variant) => variantAvailable(product, variant)).slice(0, 4);
  const startingPrice = available ? getProductStartingPrice(product) : publishedCataloguePrice(product);
  const price = startingPrice && startingPrice > 0 ? startingPrice : null;
  const priceLabel = price === null
    ? (product.priceOnRequest ? "Price confirmed on enquiry" : "Price unavailable")
    : (product.variants ?? []).filter((variant) => variant.available !== false).length > 1 ? `From ${formatPrice(price)}` : formatPrice(price);
  const specs = (product.specifications ?? product.specs ?? [])
    .filter((value) => typeof value === "string" && value.trim())
    .slice(0, 4)
    .map((value) => value.trim().slice(0, 90));
  const variants = availableVariants.map((variant) => {
    const resolved = resolveConfiguredPrice(product, {
      variantId: variant.id, storage: variant.storage, color: variant.finish || product.defaultColor || product.colors[0],
      finish: variant.finish, chip: variant.chip, memory: variant.memory, screenSize: variant.screenSize,
      connectivity: variant.connectivity, condition: variant.condition,
    });
    return { label: variantLabel(variant).slice(0, 70), price: resolved.price > 0 ? resolved.price : null, available: true };
  });
  return {
    assistantId: product.id,
    name: product.name.slice(0, 120),
    brand: product.brand.slice(0, 60),
    model: product.model.slice(0, 100),
    category: `${product.mainWebsiteSection || ""} ${product.category}`.trim().slice(0, 80),
    condition: product.condition,
    description: (product.shortDescription || product.description || "").trim().slice(0, 240),
    specifications: specs,
    price,
    priceLabel,
    priceOnRequest: price === null && product.priceOnRequest === true,
    availability: available ? "available" : "unavailable",
    variants,
  };
}

function detectCategory(query: string): string | null {
  const text = normalize(query);
  const groups: Array<[string, RegExp]> = [
    ["iphone", /\biphone|smartphone|mobile phone|phone\b/],
    ["mac", /\bmacbook|laptop|notebook|mac mini|mac studio\b/],
    ["ipad", /\bipad|tablet\b/],
    ["watch", /\bwatch|smartwatch\b/],
    ["airpods", /\bairpods|earbuds|earphones|headphones\b/],
    ["accessories", /\baccessor|case|charger|cable|adapter|keyboard|mouse\b/],
  ];
  return groups.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

function parseBudget(query: string): number | null {
  const normalized = query.toLowerCase();
  const match = query.match(/(?:under|below|within|budget(?: of| is)?|less than|up to|for)\s*(?:(?:gh₵|ghs?)\s*)?([\d][\d,]*(?:\.\d+)?)(k)?\b/i);
  const currencyMatch = query.match(/(?:gh₵|ghs?)\s*([\d][\d,]*(?:\.\d+)?)(k)?\b/i);
  const selected = match ?? (currencyMatch && /\b(budget|spend|under|within|around|recommend|afford)\b/.test(normalized) ? currencyMatch : null);
  if (!selected) return null;
  const parsed = Number(selected[1].replace(/,/g, ""));
  const amount = selected[2] ? parsed * 1_000 : parsed;
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function matchesCategory(product: Product, category: string): boolean {
  const text = normalize(`${product.name} ${product.model} ${product.category} ${product.mainWebsiteSection || ""} ${product.slug}`);
  const aliases: Record<string, RegExp> = {
    iphone: /\biphone|phone\b/, mac: /\bmacbook|mac mini|mac studio|laptop\b/, ipad: /\bipad|tablet\b/,
    watch: /\bwatch\b/, airpods: /\bairpods|earbuds|earphones\b/, accessories: /\baccessor|case|charger|cable|adapter|keyboard|mouse\b/,
  };
  return aliases[category]?.test(text) ?? false;
}

function queryScore(query: string, product: Product): number {
  const wanted = words(query);
  const searchable = normalize([
    product.name, product.brand, product.model, product.generation || "", product.category,
    product.subcategory || "", product.description, product.shortDescription || "",
    ...(product.specifications ?? product.specs ?? []), ...product.storage, ...product.colors,
    ...(product.variants ?? []).flatMap((variant) => [variant.title, variant.storage || "", variant.finish || "", variant.chip || "", variant.memory || "", variant.screenSize || "", variant.connectivity || ""]),
  ].join(" ")).split(" ");
  const searchableSet = new Set(searchable);
  let score = 0;
  for (const word of wanted) if (searchableSet.has(word)) score += /\d/.test(word) ? 4 : 1;
  const normalizedQuery = normalize(query);
  if (normalize(product.name) && normalizedQuery.includes(normalize(product.name))) score += 8;
  if (normalize(product.model) && normalizedQuery.includes(normalize(product.model))) score += 6;
  return score;
}

function queryMentionsCategory(query: string, category: string): boolean {
  const text = normalize(query);
  const patterns: Record<string, RegExp> = {
    iphone: /\biphone|smartphone|mobile phone|phone\b/, mac: /\bmacbook|laptop|notebook|mac mini|mac studio\b/,
    ipad: /\bipad|tablet\b/, watch: /\bwatch|smartwatch\b/, airpods: /\bairpods|earbuds|earphones|headphones\b/,
    accessories: /\baccessor|case|charger|cable|adapter|keyboard|mouse\b/,
  };
  return patterns[category]?.test(text) ?? false;
}

/** Uses only the public catalogue objects already loaded by ProductCatalogContext. */
export function buildAssistantCandidatePool(question: string, products: Product[]): AssistantCandidate[] {
  const handoff = getSupportHandoff(question);
  if (handoff) return [];
  const detectedCategories = ["iphone", "mac", "ipad", "watch", "airpods", "accessories"].filter((category) => queryMentionsCategory(question, category));
  const category = isComparisonQuestion(question) && detectedCategories.length > 1 ? null : detectCategory(question);
  const budget = parseBudget(question);
  const ranked = products
    .filter((product) => !product.archived && product.available !== false && !isSyntheticEmptyPlaceholder(product))
    .map((product) => ({ product, candidate: toAssistantCandidate(product), score: queryScore(question, product) }))
    .filter((item): item is { product: Product; candidate: AssistantCandidate; score: number } => Boolean(item.candidate))
    .filter(({ product, candidate }) => !category || matchesCategory(product, category))
    .filter(({ candidate }) => budget === null || (candidate.availability === "available" && candidate.price !== null && candidate.price <= budget))
    .filter(({ score }) => score > 0 || Boolean(category) || budget !== null || words(question).length === 0)
    .sort((a, b) => b.score - a.score || (a.candidate.price ?? Number.MAX_SAFE_INTEGER) - (b.candidate.price ?? Number.MAX_SAFE_INTEGER));
  return ranked.slice(0, MAX_ASSISTANT_CANDIDATES).map(({ candidate }) => candidate);
}

export function assistantReplyText(question: string, selected: AssistantCandidate[]): string {
  if (!selected.length) return "I could not find a matching public catalogue item. Try a model, product type, or budget, or contact our team for help.";
  if (isComparisonQuestion(question) && selected.length < 2) return "Tell me the two product names you want compared, and I’ll compare their published catalogue details.";
  const budget = parseBudget(question);
  if (budget !== null) return `These available catalogue options are within your GH₵ ${Math.round(budget).toLocaleString("en-US")} budget. Prices and stock below come from the current public catalogue.`;
  if (isComparisonQuestion(question)) return "Here is a side-by-side comparison using the current public catalogue records.";
  return "Here are the closest matches from the current public catalogue. Product details, prices, availability, and links below are taken from those records.";
}
