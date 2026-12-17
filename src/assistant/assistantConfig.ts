export interface AssistantFeatureEnv {
  VITE_ENABLE_AI_ASSISTANT?: string;
  VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION?: string;
  VITE_AI_ASSISTANT_PROVIDER?: string;
  VITE_VERCEL_ENV?: string;
  VITE_VERCEL_GIT_COMMIT_REF?: string;
  PROD?: boolean;
}

const AI_PREVIEW_BRANCH = "codex/ai-shopping-assistant-phase1-forward";

/** This feature branch gets a mock-only Vercel Preview; Production remains separately gated. */
export function isShoppingAssistantEnabled(env: AssistantFeatureEnv): boolean {
  if (env.VITE_VERCEL_ENV === "preview") {
    return env.VITE_VERCEL_GIT_COMMIT_REF === AI_PREVIEW_BRANCH;
  }
  if (env.VITE_ENABLE_AI_ASSISTANT !== "true") return false;
  if (env.PROD) return env.VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION === "true" && env.VITE_AI_ASSISTANT_PROVIDER === "gemini";
  return true;
}

export function getShoppingAssistantProvider(env: AssistantFeatureEnv): "mock" | "gemini" {
  if (env.VITE_VERCEL_ENV === "preview") return "mock";
  if (env.PROD) return env.VITE_AI_ASSISTANT_PROVIDER === "gemini" ? "gemini" : "mock";
  return env.VITE_AI_ASSISTANT_PROVIDER === "gemini" ? "gemini" : "mock";
}
