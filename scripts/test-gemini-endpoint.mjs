import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { testUpstashLimiter } from "./test-upstash-rate-limiter.mjs";

const secret = "server-only-test-gemini-secret";
const request = (body, headers = {}, method = "POST") => new Request("https://local.test/api/assistant", {
  method, headers: { "content-type": "application/json", "x-vercel-forwarded-for": "198.51.100.12", ...headers },
  body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
});
const response = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
const geminiResponse = (text) => response({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });
const allowLimiter = { limit: async () => true };

export async function testGeminiEndpoint(root, outdir) {
  const outfile = path.join(outdir, "assistantEndpoint.mjs");
  await build({ entryPoints: [path.join(root, "src/server/assistantEndpoint.ts")], outfile, bundle: true, format: "esm", platform: "node" });
  const { createAssistantHandler } = await import(pathToFileURL(outfile).href);
  let call;
  const handler = createAssistantHandler({ enabled: true, apiKey: secret, model: "gemini-3.5-flash-lite", rateLimiter: allowLimiter, log: () => {}, fetch: async (url, init) => {
    call = { url, init };
    return geminiResponse('{"productIds":["macbook-air-13"]}');
  } });
  const valid = await handler(request({ message: "MacBook Air specs" }));
  assert.equal(valid.status, 200, "mock Gemini response is accepted");
  const safeResponseText = await valid.text();
  assert.doesNotMatch(safeResponseText, new RegExp(secret), "API key is absent from endpoint response");
  assert.deepEqual(JSON.parse(safeResponseText), { productIds: ["macbook-air-13"] });
  assert.equal(call.url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(call.init.headers["x-goog-api-key"], secret, "key is sent only to upstream auth header");
  assert.equal(call.init.headers["Api-Revision"], "2026-05-20", "documented Interactions API revision is explicit");
  const providerBody = JSON.parse(call.init.body);
  assert.ok(new TextEncoder().encode(call.init.body).byteLength <= 12_288, "provider context remains under server byte cap");
  assert.equal(providerBody.model, "gemini-3.5-flash-lite");
  assert.equal(providerBody.store, false, "Interactions are explicitly stateless and not retained");
  assert.equal(providerBody.stream, false);
  assert.equal(providerBody.generation_config.max_output_tokens, 64, "server fixes the maximum output tokens");
  assert.deepEqual(providerBody.response_format, { type: "text", mime_type: "application/json", schema: { type: "object", properties: { productIds: { type: "array", items: { type: "string" } } }, required: ["productIds"] } });
  assert.equal(Object.hasOwn(providerBody, "tools"), false, "provider receives no tools");
  assert.equal(Object.hasOwn(providerBody, "previous_interaction_id"), false, "request has no persisted conversation state");
  const promptText = providerBody.input;
  for (const forbidden of ["displayPrice", "availability", "productPath", "categoryPath", "compatibleWith", "slug"]) assert.doesNotMatch(promptText, new RegExp(`\\"${forbidden}\\"`), `${forbidden} is not sent to Gemini`);
  assert.match(promptText, /MacBook Air 13-inch/);

  const emptyHandler = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => { throw new Error("unsupported questions must not call provider"); } });
  const unsupported = await emptyHandler(request({ message: "How tall is Mount Kilimanjaro?" }));
  assert.equal(unsupported.status, 200, `unsupported questions avoid Gemini: ${await unsupported.clone().text()}`);
  assert.deepEqual(await unsupported.json(), { productIds: [] });

  let disabledProviderCalled = false;
  const disabled = createAssistantHandler({ apiKey: secret, rateLimiter: allowLimiter, fetch: async () => { disabledProviderCalled = true; throw new Error("disabled server must not call provider"); } });
  const disabledResponse = await disabled(request({ message: "iPhone 14" }));
  assert.equal(disabledResponse.status, 503, "missing server activation flag disables endpoint");
  assert.equal((await disabledResponse.json()).error, "assistant_disabled");
  assert.equal(disabledProviderCalled, false, "server-side switch blocks Gemini provider calls");
  assert.equal((await createAssistantHandler({ enabled: false })(request({ message: "iPhone 14" }))).status, 503, "explicit false server switch disables endpoint");

  const noLimiter = createAssistantHandler({ enabled: true, apiKey: secret, log: () => {}, fetch: async () => { throw new Error("limiter must fail closed"); } });
  assert.equal((await noLimiter(request({ message: "iPhone 14" }))).status, 503, "missing shared rate limiter fails closed");
  const unavailableLimiter = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: { limit: async () => { throw new Error("redis unavailable"); } }, log: () => {}, fetch: async () => { throw new Error("provider must not run"); } });
  assert.equal((await unavailableLimiter(request({ message: "iPhone 14" }))).status, 503, "rate limiter outage fails closed");

  let ipLimiterCalls = 0;
  const ipHandler = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: { limit: async (ip) => { ipLimiterCalls += 1; assert.equal(ip, "2001:db8::1"); return true; } }, log: () => {}, fetch: async () => geminiResponse('{"productIds":["iphone-14"]}') });
  assert.equal((await ipHandler(request({ message: "iPhone 14" }, { "x-vercel-forwarded-for": "2001:db8::1", "x-real-ip": "203.0.113.200" }))).status, 200, "valid Vercel IPv6 identity reaches shared limiter");
  assert.equal(ipLimiterCalls, 1);
  for (const headers of [
    { "x-vercel-forwarded-for": "255.500.1.2", "x-real-ip": "203.0.113.8" },
    { "x-vercel-forwarded-for": "198.51.100.1, 203.0.113.8" },
    { "x-vercel-forwarded-for": "", "x-real-ip": "203.0.113.8", "x-forwarded-for": "198.51.100.12" },
    { "x-vercel-forwarded-for": "2001:db8:::1" },
  ]) assert.equal((await ipHandler(request({ message: "iPhone 14" }, headers))).status, 503, "missing or malformed trusted platform IP fails closed");
  assert.equal(ipLimiterCalls, 1, "untrusted and invalid addresses never reach the rate limiter");

  const noKey = createAssistantHandler({ enabled: true, rateLimiter: allowLimiter, log: () => {} });
  const missing = await noKey(request({ message: "iPhone 14" }));
  assert.equal(missing.status, 503);
  assert.match((await missing.json()).message, /GEMINI_API_KEY/);
  assert.equal((await noKey(request({ message: "How tall is Mount Kilimanjaro?" }))).status, 200, "unsupported questions do not spend provider usage");

  const validationHandler = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => geminiResponse('{"productIds":["iphone-14"]}') });

  for (const [body, status] of [
    [{ message: " " }, 400], [{ message: "x".repeat(1_001) }, 400],
    [{ message: "iPhone 14", maxOutputTokens: 999_999 }, 400], [{ prompt: "iPhone 14" }, 400],
  ]) assert.equal((await validationHandler(request(body))).status, status, `invalid request rejected: ${JSON.stringify(Object.keys(body))}`);
  assert.equal((await validationHandler(request("{"))).status, 400, "invalid JSON rejected");
  assert.equal((await validationHandler(request({ message: "iPhone 14" }, { "content-length": "99999" }))).status, 413, "excessive body size rejected");
  assert.equal((await validationHandler(request({ message: "x".repeat(5_000) }))).status, 413, "streamed body is bounded even without Content-Length");
  assert.equal((await validationHandler(request({ message: "iPhone 14" }, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await validationHandler(request(undefined, {}, "GET"))).status, 405);

  const invalidModel = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => geminiResponse('{"productIds":["forged-product"]}') });
  assert.equal((await invalidModel(request({ message: "iPhone 14" }))).status, 502, "unknown model IDs are rejected");
  const malformedModel = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => geminiResponse('{"productIds":"iphone-14"}') });
  assert.equal((await malformedModel(request({ message: "iPhone 14" }))).status, 502, "wrong response shape is rejected");
  const incompleteModel = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => response({ status: "incomplete", steps: [{ type: "model_output", content: [{ type: "text", text: '{"productIds":["iphone-14"]}' }] }] }) });
  assert.equal((await incompleteModel(request({ message: "iPhone 14" }))).status, 502, "incomplete Interactions output is rejected");
  const toolOutputModel = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => response({ status: "completed", steps: [{ type: "function_call", name: "database" }, { type: "model_output", content: [{ type: "text", text: '{"productIds":["iphone-14"]}' }] }] }) });
  assert.equal((await toolOutputModel(request({ message: "iPhone 14" }))).status, 502, "unexpected tool execution response is rejected");
  const oversizedModel = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => geminiResponse(`{"productIds":["iphone-14"],"extra":"${"x".repeat(17_000)}"}`) });
  assert.equal((await oversizedModel(request({ message: "iPhone 14" }))).status, 502, "oversized provider response is rejected");
  const timedOut = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => { const error = new Error("aborted"); error.name = "AbortError"; throw error; } });
  assert.equal((await timedOut(request({ message: "iPhone 14" }))).status, 504, "provider timeout maps to safe gateway timeout");
  let limiterCalls = 0;
  const limited = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: { limit: async () => ++limiterCalls === 1 }, log: () => {}, fetch: async () => geminiResponse('{"productIds":["iphone-14"]}') });
  assert.equal((await limited(request({ message: "iPhone 14" }))).status, 200);
  assert.equal((await limited(request({ message: "iPhone 14" }))).status, 429, "rate limit blocks repeated request");
  const excessiveTokens = await handler(request({ message: "iPhone 14", maxOutputTokens: 100_000 }));
  assert.equal(excessiveTokens.status, 400, "client cannot select output token budget");

  for (const [upstreamStatus, expectedStatus] of [[429, 503], [403, 503], [500, 502]]) {
    let attempts = 0;
    const upstream = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: () => {}, fetch: async () => { attempts += 1; return response({ error: "private upstream detail" }, upstreamStatus); } });
    const mapped = await upstream(request({ message: "iPhone 14" }));
    assert.equal(mapped.status, expectedStatus, `upstream HTTP ${upstreamStatus} maps safely`);
    assert.doesNotMatch(await mapped.text(), /private upstream detail|server-only-test-gemini-secret/);
    assert.equal(attempts, 1, "upstream errors are not retried");
  }

  let safeLogEvent;
  const logHandler = createAssistantHandler({ enabled: true, apiKey: secret, rateLimiter: allowLimiter, log: (event) => { safeLogEvent = event; }, fetch: async () => geminiResponse('{"productIds":["iphone-14"]}') });
  await logHandler(request({ message: "iPhone 14 under my private budget" }));
  assert.equal(safeLogEvent.event, "assistant.provider_request");
  assert.doesNotMatch(JSON.stringify(safeLogEvent), /iPhone|private budget|198\.51\.100|server-only-test-gemini-secret/, "usage log excludes message, IP, and key");

  const server = await readFile(path.join(root, "src/server/assistantEndpoint.ts"), "utf8");
  const api = await readFile(path.join(root, "api/assistant.ts"), "utf8");
  assert.doesNotMatch(`${server}\n${api}`, /createClient|supabase|service.?role|\.from\s*\(|admin tools|payment gateway/i, "server assistant uses no database or privileged integrations");
  const frontend = await Promise.all(["src/App.tsx", "src/assistant/geminiAiProvider.ts", "src/assistant/assistantConfig.ts"].map((file) => readFile(path.join(root, file), "utf8")));
  const clientSource = frontend.join("\n");
  assert.doesNotMatch(clientSource, /VITE_GEMINI_API_KEY|process\.env|service.?role/i, "client source contains no server credentials");
  assert.doesNotMatch(clientSource, /src\/server|\.\.\/server|\/api\/assistant\.ts/, "client never imports server implementation");
  assert.match(api, /AI_ASSISTANT_API_ENABLED\s*===\s*"true"/, "Vercel function requires server-side kill switch");
  assert.match(api, /createUpstashRateLimiter/, "Vercel function requires shared limiter configuration");
  const vercelConfig = JSON.parse(await readFile(path.join(root, "vercel.json"), "utf8"));
  for (const rewrite of vercelConfig.rewrites) {
    assert.ok(rewrite.source.includes("api(?:/|$)"), "every SPA rewrite excludes /api paths");
    const regex = new RegExp(`^${rewrite.source}$`);
    assert.equal(regex.test("/api/assistant"), false, "API endpoint cannot fall through to index.html rewrite");
    assert.equal(regex.test("/iphone"), true, "SPA routes remain covered by rewrite");
  }
  assert.equal(typeof vercelConfig.rewrites.at(-1).destination, "string");
  await testUpstashLimiter(root, outdir);
  console.log("Gemini endpoint validation, mock provider, limits, grounding, and security tests passed");
}
