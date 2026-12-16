import type { AiResponseProvider } from "./aiProvider";
import type { AssistantAnswer } from "./types";

export const mockAiProvider: AiResponseProvider = {
  async respond(question: string, context: AssistantAnswer): Promise<AssistantAnswer> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!question.trim()) throw new Error("Enter a shopping question.");
    return context;
  },
};
