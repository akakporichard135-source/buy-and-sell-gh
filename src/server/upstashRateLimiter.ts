import type { AssistantRateLimiter } from "./assistantEndpoint";

const MAX_LIMITER_RESPONSE_BYTES = 4_096;
const REQUEST_TIMEOUT_MS = 1_500;
const LIMIT_SCRIPT = [
  "local limits = {tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])}",
  "local ttls = {tonumber(ARGV[5]), tonumber(ARGV[6]), tonumber(ARGV[7]), tonumber(ARGV[8])}",
  "for i = 1, #KEYS do local count = tonumber(redis.call('GET', KEYS[i]) or '0'); if count >= limits[i] then return {0, i, count} end end",
  "for i = 1, #KEYS do local count = redis.call('INCR', KEYS[i]); if count == 1 then redis.call('PEXPIRE', KEYS[i], ttls[i]) end end",
  "return {1}",
].join(" ");

export interface UpstashRateLimiterConfig {
  url?: string;
  token?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export function createUpstashRateLimiter(config: UpstashRateLimiterConfig): AssistantRateLimiter | undefined {
  if (!config.url || !config.token) return undefined;
  let endpoint: URL;
  try { endpoint = new URL(config.url); } catch { return undefined; }
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".upstash.io") || endpoint.username || endpoint.password) return undefined;
  const fetcher = config.fetch ?? fetch;
  const now = config.now ?? Date.now;

  return {
    async limit(identifier: string): Promise<boolean> {
      const timestamp = now();
      const instant = new Date(timestamp);
      const minute = instant.toISOString().slice(0, 16).replace(/[-T:]/g, "");
      const hour = instant.toISOString().slice(0, 13).replace(/[-T]/g, "");
      const day = instant.toISOString().slice(0, 10).replace(/-/g, "");
      const month = instant.toISOString().slice(0, 7).replace(/-/g, "");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identifier));
      const clientHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      const keys = [
        `ai-assistant:ip:${clientHash}:minute:${minute}`,
        `ai-assistant:ip:${clientHash}:hour:${hour}`,
        `ai-assistant:global:day:${day}`,
        `ai-assistant:global:month:${month}`,
      ];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetcher(endpoint.href, {
          method: "POST",
          headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
          body: JSON.stringify([
            "EVAL", LIMIT_SCRIPT, String(keys.length), ...keys,
            "5", "40", "100", "1000", "120000", "7200000", "172800000", "5356800000",
          ]),
          signal: controller.signal,
        });
        if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_LIMITER_RESPONSE_BYTES) throw new Error("shared_rate_limiter_unavailable");
        const reader = response.body?.getReader();
        if (!reader) throw new Error("shared_rate_limiter_unavailable");
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_LIMITER_RESPONSE_BYTES) { await reader.cancel(); throw new Error("shared_rate_limiter_unavailable"); }
          chunks.push(value);
        }
        const bytes = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        const result = JSON.parse(text)?.result;
        if (!Array.isArray(result) || (result[0] !== 0 && result[0] !== 1)) throw new Error("shared_rate_limiter_unavailable");
        return result[0] === 1;
      } finally { clearTimeout(timer); }
    },
  };
}
