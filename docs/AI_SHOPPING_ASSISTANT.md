# AI Shopping Assistant — Phase 1

The assistant uses a local mock catalogue. Product search, category/budget filtering, prices, availability, specifications, compatibility checks, and links remain application-controlled. Prices and availability are demonstration values. Gemini receives only approved descriptive/specification fields and candidate IDs, and may return only candidate IDs. The UI continues to use application-owned values and routes.

## Source structure

- `src/assistant/types.ts`: shared safe product and answer types.
- `src/assistant/mockProductCatalogue.ts`: mock records, public-field allowlist, and projection helper.
- `src/assistant/productSearchService.ts`: category intent, search, budget filtering, specifications, comparisons, and mock compatibility.
- `src/assistant/aiProvider.ts`: shared response provider interface.
- `src/assistant/mockAiProvider.ts`: delayed local mock provider.
- `src/assistant/geminiAiProvider.ts`: browser service that calls the same-origin server endpoint and validates returned candidate IDs.
- `src/assistant/assistantConfig.ts`: build-time feature flag and explicit `mock`/`gemini` provider selection.
- `src/server/assistantEndpoint.ts`: request validation, app-controlled candidate filtering, stateless Gemini Interactions REST adapter, trusted Vercel IP validation, rate/usage limits, timeout, and response validation.
- `src/server/upstashRateLimiter.ts`: shared atomic Upstash REST limiter; returns unavailable when credentials/configuration are missing.
- `api/assistant.ts`: Vercel Node.js function entry point. Vercel maps TypeScript files under `/api` to server functions.
- `src/assistant/ShoppingAssistant.tsx` and `shoppingAssistant.css`: accessible chat interface and responsive comparison display.

Recommendation cards use an explicit product path only for the two verified seeded iPhone records. Other mock items link to their existing category route; no product URL is composed from a guessed slug.

## Feature flag

The assistant is hidden unless `VITE_ENABLE_AI_ASSISTANT=true`. Production requires both that flag and `VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION=true`. Do not enable the production opt-in until a reviewed server provider and public catalogue boundary are ready. These client flags control visibility only; they are not authorization controls.

## Provider selection

The assistant remains hidden by default. For local mock use, set `VITE_ENABLE_AI_ASSISTANT=true`; the provider defaults to `mock`. To explicitly use the server endpoint, set `VITE_AI_ASSISTANT_PROVIDER=gemini` in the frontend build environment. This public setting selects a provider; it is not a credential. If Gemini is selected while the server switch is off, credentials are missing, or the shared limiter is unavailable, the UI shows an error and does not silently fall back to the mock provider.

To activate Gemini later, configure `GEMINI_API_KEY` in Vercel's server-side environment settings and optionally set `GEMINI_MODEL` (default `gemini-3.5-flash-lite`). Never use `VITE_GEMINI_API_KEY`, expose the key through `import.meta.env`, or add it to source control. Do not add these variables to production until activation is explicitly planned. No key is required for the local mock mode.

The server uses Google's recommended Gemini Interactions REST API (`POST /v1beta/interactions`) over HTTPS with the API key in the `x-goog-api-key` header. Each request sets `store: false` and `stream: false`, has no `previous_interaction_id`, and registers no tools. It requests JSON structured output and caps generation at 64 tokens. The endpoint requires a completed interaction with exactly one text model output, then rejects unknown IDs, malformed output, and incorrect comparison counts. It does not send prices, availability, product links, slugs, or compatibility claims. Local filtering controls the candidate set before the request. Unsupported requests avoid a Gemini call.

The React UI holds the active chat in component memory only; it does not write messages to localStorage, sessionStorage, or a database. When Gemini is selected, the chat displays a notice before any message is sent: messages may be processed by Google Gemini, and customers should not enter passwords, payment information, private account information, or sensitive personal information. Google's Interactions API storage is explicitly disabled with `store: false`.

The server function requires `AI_ASSISTANT_API_ENABLED=true` independently of the browser flags. It also requires a shared rate limiter; absence or failure of the limiter blocks provider use. The Vercel adapter supports Upstash REST credentials `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` or Marketplace-injected `KV_REST_API_URL`/`KV_REST_API_TOKEN`. It hashes client IPs before storing limiter keys and uses atomic shared fixed-window limits: 5 requests/minute and 40/hour per IP, plus 100/day and 1,000/month globally. The endpoint also enforces a 4 KiB customer request limit, 1,000-character message limit, 12 KiB provider input context limit, 16 KiB provider response limit, 2 KiB endpoint response limit, fixed 64-token output, and an 8-second upstream timeout. Requests are never retried automatically. Provider logs contain model, outcome/status, and duration only; they exclude message, IP, and key. Provider failures return safe errors without upstream response bodies or credential values.

The shared limiter is implemented with the Upstash Redis REST API and atomic Lua execution; no service has been provisioned here. Upstash credentials must be configured server-side before enabling the endpoint. Client identity is taken only from Vercel's `x-vercel-forwarded-for` platform header and strictly validated as one IPv4 or IPv6 address. The trust assumption is that traffic reaches the function through Vercel's edge, which supplies this header from the public client IP; requests without a valid platform value fail closed. `x-real-ip` and other client-controlled headers are ignored.

The quotas remain 5 requests/minute and 40/hour per IP, plus 100/day and 1,000/month globally. The endpoint enforces a 4,096-byte incoming body, 1,000-character message, 12,288-byte serialized provider request/context, 16,384-byte provider response, 2,048-byte API response, fixed 64-token output ceiling, and 8-second upstream timeout. Requests are never retried. These existing limits were retained. For a deliberately conservative bound, assume every byte of the maximum 12,288-byte serialized input equals one billable input token (the actual provider input is the full JSON prompt, system instruction, candidate data, and schema) and all 64 output tokens are billed. At the published paid text rates of $0.30/1M input and $2.50/1M output, the upper estimate is `(12,288 × $0.30 + 64 × $2.50)/1,000,000 = $0.0038464/request`; quotas therefore cap Gemini text usage at about $0.38464/day or $3.8464/month, with 1,000/month as the binding long-run cap. Actual tokenization is usually below the byte bound; confirm with token-count and billing dashboards before activation. Rates can change. No grounding, tools, or caching costs apply. The Redis script checks and increments four counters, about 9–13 Redis commands/request; 1,000 requests/month is within Upstash's published 500K free command allowance, and roughly $0.02/month at $0.20/100K commands if no free allowance applies.

Vercel Preview has not been configured or deployed. Before production planning, verify the API route and GET 405 behavior on a Preview deployment with no Gemini variables configured, confirm the server kill switch and missing Upstash configuration both return safe unavailable responses, inspect deployment environment scopes and browser assets, and then test rate limiting with an isolated disposable Redis database. Any future actual Gemini smoke test must be separately approved and use a bounded test project/key; this worktree has made no provider calls or configured Preview/Production credentials.

The frontend never queries Supabase for the assistant. The server imports only the mock product service. It has no database, customer, order, payment, or administrator access. The request contains only the customer message. The future server integration should retain this boundary and add authentication/abuse controls as needed; no model should receive tools or privileged credentials.

## Test runner modes

Run `npm test` for the local suite. Legacy live Supabase checks are not called because they target live project data and have no safe disposable fixture configured; the runner reports them as skipped with reasons. Set `BUYSELL_TEST_MODE=offline` to mark that intent explicitly. Each run reports PASSED, FAILED, and SKIPPED separately. Gemini endpoint tests inject a mocked fetch and do not make external requests.
