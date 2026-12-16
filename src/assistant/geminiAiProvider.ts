import type { AiResponseProvider } from "./aiProvider";
import type { AssistantAnswer } from "./types";

interface GeminiSelectionResponse { productIds?: unknown; error?: string; message?: string }

export const geminiAiProvider: AiResponseProvider = {
  async respond(_question: string, context: AssistantAnswer): Promise<AssistantAnswer> {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: _question }),
    });
    let payload: GeminiSelectionResponse;
    try { payload = await response.json() as GeminiSelectionResponse; }
    catch { throw new Error("Shopping assistant server returned an invalid response. Please try again."); }
    if (!response.ok) throw new Error(typeof payload.message === "string" ? payload.message : "Shopping assistant is unavailable. Please try again.");
    const allowed = new Map(context.products.map((product) => [product.assistantId, product]));
    if (!Array.isArray(payload.productIds) || payload.productIds.some((id) => typeof id !== "string" || !allowed.has(id))) {
      throw new Error("Shopping assistant returned an unverified product selection. Please try again.");
    }
    const selected = new Set(payload.productIds as string[]);
    return { ...context, products: context.products.filter((product) => selected.has(product.assistantId)) };
  },
};
