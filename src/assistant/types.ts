export type AssistantCategory = "phones" | "laptops" | "tablets" | "watches" | "earphones" | "accessories";

/** Safe customer-facing mock fields; deliberately excludes SKU and stock counts. */
export interface PublicProduct {
  assistantId: string;
  name: string;
  category: AssistantCategory;
  model: string;
  description: string;
  specifications: Record<string, string>;
  displayPrice: number;
  availability: "mock available" | "mock unavailable";
  slug?: string;
  /** Explicitly verified app route. No route is composed from a guessed slug. */
  productPath?: string;
  categoryPath: string;
  compatibleWith?: string[];
}

export interface AssistantAnswer {
  text: string;
  products: PublicProduct[];
  comparison?: boolean;
}
