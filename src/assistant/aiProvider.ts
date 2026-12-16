import type { AssistantAnswer } from "./types";

/** Provider contract. A future live implementation belongs behind a trusted server endpoint. */
export interface AiResponseProvider {
  respond(question: string, context: AssistantAnswer): Promise<AssistantAnswer>;
}
