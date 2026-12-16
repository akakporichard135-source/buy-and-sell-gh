export interface AssistantFeatureEnv {
  VITE_ENABLE_AI_ASSISTANT?: string;
  VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION?: string;
  PROD?: boolean;
  VITE_AI_ASSISTANT_PROVIDER?: string;
}

/** Build-time visibility only; never treat this flag as an authorization boundary. */
export function isShoppingAssistantEnabled(env: AssistantFeatureEnv): boolean {
  if (env.VITE_ENABLE_AI_ASSISTANT !== "true") return false;
  return !env.PROD || env.VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION === "true";
}

export function getShoppingAssistantProvider(env: AssistantFeatureEnv): "mock" | "gemini" {
  return env.VITE_AI_ASSISTANT_PROVIDER === "gemini" ? "gemini" : "mock";
}

export const futureProviderConfig = "Configure GEMINI_API_KEY and optional GEMINI_MODEL in trusted server-side environment settings; never put provider credentials in VITE_ variables.";
