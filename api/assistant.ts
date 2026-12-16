import { createAssistantHandler } from "../src/server/assistantEndpoint";
import { createUpstashRateLimiter } from "../src/server/upstashRateLimiter";

declare const process: { env: Record<string, string | undefined> };

const handler = createAssistantHandler({
  enabled: process.env.AI_ASSISTANT_API_ENABLED === "true",
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  rateLimiter: createUpstashRateLimiter({
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
  }),
});

export default { fetch: handler };
