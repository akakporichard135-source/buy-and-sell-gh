import type { AssistantSelection } from "./types";

export type SupportHandoff = NonNullable<AssistantSelection["handoff"]>;

/** Private account, payment and administrator questions are routed away from Gemini. */
export function getSupportHandoff(question: string): SupportHandoff | null {
  const value = question.toLowerCase();
  if (/\b(track|where is|status of|update on)\b.{0,32}\b(my )?order\b|\bmy order\b|\border history\b/.test(value)) return "track-order";
  if (/\b(admin|administrator|customer records?|customer data|private account|personal information|personal details|password|login details|service requests?|account email|account phone|refund|payment confirmation|bank transfer|mobile money|momo|card details)\b/.test(value)) {
    return /\b(payment|refund|bank transfer|mobile money|momo|card details)\b/.test(value) ? "shopping-information" : "contact";
  }
  return null;
}

export function isComparisonQuestion(question: string): boolean {
  return /\b(compare|comparison|versus|vs\.?)\b/i.test(question);
}
