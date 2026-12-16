import { MOCK_PRODUCTS, toPublicProduct } from "./mockProductCatalogue";
import type { AssistantAnswer, AssistantCategory, PublicProduct } from "./types";

const categoryTerms: Record<AssistantCategory, string[]> = {
  phones: ["phone", "phones", "iphone", "smartphone", "mobile", "mobiles"],
  laptops: ["laptop", "laptops", "macbook", "notebook"],
  tablets: ["tablet", "tablets", "ipad"],
  watches: ["watch", "watches", "smartwatch"],
  earphones: ["earphones", "earphone", "earbuds", "airpods", "headphones", "earpods"],
  accessories: ["accessory", "accessories", "adapter", "charger", "case", "cable"],
};
const stopWords = new Set(["a", "an", "and", "are", "about", "best", "budget", "can", "for", "from", "how", "i", "in", "is", "me", "my", "of", "please", "recommend", "show", "some", "spec", "specs", "specification", "specifications", "tall", "tell", "the", "these", "two", "under", "what", "with", "you"]);
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tokens = (value: string) => normalize(value).split(/\s+/).filter((part) => part && !stopWords.has(part));

export function detectCategory(query: string): AssistantCategory | undefined {
  const words = new Set(normalize(query).split(" "));
  if (categoryTerms.accessories.some((term) => words.has(term))) return "accessories";
  return (Object.entries(categoryTerms) as [AssistantCategory, string[]][])
    .filter(([category]) => category !== "accessories")
    .find(([, terms]) => terms.some((term) => words.has(term)))?.[0];
}

export function searchProducts(query: string, products: PublicProduct[] = MOCK_PRODUCTS): PublicProduct[] {
  const clean = query.trim();
  if (!clean) return [];
  const category = detectCategory(clean);
  const wanted = tokens(clean);
  const categoryWords = new Set(Object.values(categoryTerms).flat());
  const specificWords = wanted.filter((word) => !categoryWords.has(word));
  return products.filter((product) => {
    if (category && product.category !== category) return false;
    const searchable = tokens(`${product.name} ${product.model} ${product.description}`);
    if (specificWords.length) return specificWords.some((word) => searchable.includes(word));
    return wanted.length === 0 || Boolean(category);
  }).map(toPublicProduct);
}

export function recommendByBudget(budget: number, category?: AssistantCategory, products: PublicProduct[] = MOCK_PRODUCTS): PublicProduct[] {
  if (!Number.isFinite(budget) || budget < 0) return [];
  return products.filter((product) => product.displayPrice <= budget && (!category || product.category === category))
    .sort((a, b) => b.displayPrice - a.displayPrice).map(toPublicProduct);
}

function mentionedProducts(text: string, products: PublicProduct[]): PublicProduct[] {
  const normalized = normalize(text);
  return products.filter((product) => normalize(product.name).split(" ").every((word) => normalized.includes(word)));
}

function parseBudget(text: string): number | undefined {
  const match = text.match(/(?:under|below|within|budget(?: of)?|less than)\s*(?:(?:GH₵|GHS?)\s*)?([\d][\d,]*(?:\.\d+)?)/i);
  if (!match) return undefined;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) ? value : undefined;
}

export function answerShoppingQuestion(input: string, products: PublicProduct[] = MOCK_PRODUCTS): AssistantAnswer {
  const query = input.trim();
  if (!query) throw new Error("Enter a shopping question.");
  const category = detectCategory(query);
  const lower = query.toLowerCase();
  const amount = parseBudget(query);

  if (/(compare|comparison|versus|\bvs\b)/i.test(query)) {
    let compared = mentionedProducts(query, products);
    if (compared.length < 2 && category) compared = products.filter((item) => item.category === category).slice(0, 2);
    if (compared.length >= 2) return { text: "Comparison using mock data only:", products: compared.slice(0, 2).map(toPublicProduct), comparison: true };
    return { text: "Name two products to compare, or tell me their category.", products: [] };
  }

  if (amount !== undefined) {
    const matches = recommendByBudget(amount, category, products);
    const categoryLabel = category ? `${category} ` : "products ";
    return { text: matches.length
      ? `Mock ${categoryLabel}within GH₵${amount.toLocaleString()} (demonstration prices):`
      : `No mock ${categoryLabel}match GH₵${amount.toLocaleString()}.`, products: matches };
  }

  if (/budget|afford|price range|spend/i.test(query) && category) {
    return { text: `What is your approximate budget in GH₵? I can then suggest mock ${category} options.`, products: searchProducts(category, products) };
  }

  if (/compatible|works with|fit for/i.test(query)) {
    const compatible = products.filter((item) => item.category === "accessories" &&
      item.compatibleWith?.some((name) => normalize(query).includes(normalize(name))));
    return compatible.length
      ? { text: "Compatibility is shown only where explicit mock data lists it:", products: compatible.map(toPublicProduct) }
      : { text: "I do not have compatibility information for that combination in the mock data.", products: [] };
  }

  if (/(spec|chip|display|camera|memory|screen|feature)/i.test(query)) {
    const matches = searchProducts(query, products);
    if (matches.length) {
      const details = matches.map((item) => `${item.name}: ${Object.entries(item.specifications).map(([key, value]) => `${key} ${value}`).join(", ")}.`).join("\n");
      return { text: `${details}\nSpecifications are mock data only.`, products: matches };
    }
  }

  const results = searchProducts(query, products);
  if (results.length) return { text: "Matching mock products. Prices and availability are demonstration data only.", products: results };
  return { text: "I can help with mock phones, laptops, tablets, watches, earphones, accessories, budgets, specs and comparisons. I cannot answer that from the supported sample data.", products: [] };
}
