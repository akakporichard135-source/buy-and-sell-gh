/** Public catalogue facts allowed into the assistant request. Never include internal stock counts, SKU, customer data or admin metadata. */
export interface AssistantVariantFact {
  label: string;
  price: number | null;
  available: boolean;
}

export interface AssistantCandidate {
  assistantId: string;
  name: string;
  brand: string;
  model: string;
  category: string;
  condition: string;
  description: string;
  specifications: string[];
  price: number | null;
  priceLabel: string;
  priceOnRequest: boolean;
  availability: "available" | "unavailable";
  variants: AssistantVariantFact[];
}

export interface AssistantSelection {
  productIds: string[];
  handoff?: "contact" | "track-order" | "shopping-information";
}

export interface AiResponseProvider {
  select(question: string, candidates: AssistantCandidate[], previouslySuggestedIds?: string[]): Promise<AssistantSelection>;
}
