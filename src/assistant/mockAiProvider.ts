import type { AiResponseProvider } from "./types";
import { isComparisonQuestion } from "./catalogueGrounding";

/** Development-only deterministic provider; it returns IDs from the supplied real catalogue candidates. */
export const mockAiProvider: AiResponseProvider = {
  async select(question, candidates, previouslySuggestedIds = []) {
    const query = question.toLowerCase();
    const mentions = candidates.filter((candidate) =>
      `${candidate.name} ${candidate.model} ${candidate.brand}`.toLowerCase().split(/[^a-z0-9]+/).some((part) => part.length > 2 && query.includes(part))
    );
    const prior = previouslySuggestedIds.map((id) => candidates.find((candidate) => candidate.assistantId === id)).filter((item) => item !== undefined);
    const selected = mentions.length ? mentions : prior.length ? prior : candidates.slice(0, isComparisonQuestion(question) ? 2 : 4);
    return { productIds: selected.slice(0, isComparisonQuestion(question) ? 2 : 4).map((candidate) => candidate.assistantId) };
  },
};
