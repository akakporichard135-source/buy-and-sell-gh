import type { AiResponseProvider, AssistantCandidate, AssistantSelection } from "./types";

interface AssistantApiResponse { productIds?: unknown; handoff?: unknown; message?: unknown }
const MAX_CLIENT_RESPONSE_BYTES = 2_048;

async function readJsonBounded(response: Response): Promise<AssistantApiResponse> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The shopping assistant server returned an empty response.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_CLIENT_RESPONSE_BYTES) { await reader.cancel(); throw new Error("The shopping assistant server response was too large."); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as AssistantApiResponse;
}

export const geminiAiProvider: AiResponseProvider = {
  async select(question: string, candidates: AssistantCandidate[], previouslySuggestedIds: string[] = []): Promise<AssistantSelection> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, candidates, previouslySuggestedIds }),
        signal: controller.signal,
      });
      let payload: AssistantApiResponse;
      try { payload = await readJsonBounded(response); }
      catch { throw new Error("Shopping assistant server returned an invalid response. Please try again."); }
      if (!response.ok) throw new Error(typeof payload.message === "string" ? payload.message : "Shopping assistant is unavailable. Please try again.");
      if (payload.handoff === "contact" || payload.handoff === "track-order" || payload.handoff === "shopping-information") return { productIds: [], handoff: payload.handoff };
      const allowed = new Set(candidates.map((candidate) => candidate.assistantId));
      if (!Array.isArray(payload.productIds) || payload.productIds.some((id) => typeof id !== "string" || !allowed.has(id)) || new Set(payload.productIds).size !== payload.productIds.length || payload.productIds.length > 4) {
        throw new Error("Shopping assistant returned an unverified product selection. Please try again.");
      }
      return { productIds: payload.productIds as string[] };
    } catch (error) {
      if (controller.signal.aborted) throw new Error("Shopping assistant timed out. Please try again.");
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  },
};
