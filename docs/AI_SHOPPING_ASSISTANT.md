# AI Shopping Assistant — Phase 1

## Architecture

The assistant is rendered only inside the public storefront shell. It reads the existing `ProductCatalogContext.activeProducts` list, which uses the same published catalogue records as storefront pages. Candidate creation excludes products that are archived, unpublished (`available === false`), synthetic empty placeholders, or outside the customer’s budget. Only a small allowlisted projection of up to six candidates is sent to `/api/assistant`; variant projection contains orderable configurations only and never contains SKU or inventory quantities.

The Vercel Edge API does not query Supabase and has no Supabase client or service-role credential. It validates and size-limits the question and candidate fields, applies shared Upstash limits, and asks Gemini to return only candidate IDs. The browser verifies every returned ID against the candidate list, then renders details and links from the current catalogue object. Price calculations use the existing product selection/pricing helpers; links use `getProductShopBuyPath`. Model-generated product text, price, stock, specifications, compatibility claims and URLs are never shown. The public catalogue context classifies products with `available === false` as drafts and excludes archived rows; the assistant repeats those filters before candidate creation and omits non-orderable variants.

Migration 028 introduced broad anonymous SELECT policies on products and variants; Migration 033 replaced those policies with public visibility filters and has already been applied to Production. This AI change does not alter RLS. The assistant uses the storefront's `activeProducts` projection and relies on database RLS as the security boundary; apply and verify the same catalogue correction separately in any non-Production Supabase project used for Preview.

Order, account, administrator and payment questions are routed to the existing tracking, contact or shopping-information pages before a provider call. The assistant does not read or change orders, customers, payments, stock, pricing, products, or CMS data. It does not add online payments or change cart/checkout/order behavior.

## Feature flags

On Vercel, the assistant is visible in Preview only when the deployment is from `codex/ai-shopping-assistant-phase1-forward`; Preview always selects the deterministic mock provider and makes no paid AI request. Other Preview branches stay hidden. In Production it remains hidden unless `VITE_ENABLE_AI_ASSISTANT=true`, `VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION=true`, and `VITE_AI_ASSISTANT_PROVIDER=gemini` are all set. Vercel's `VITE_VERCEL_ENV` and `VITE_VERCEL_GIT_COMMIT_REF` variables keep these paths separate. Development builds still require `VITE_ENABLE_AI_ASSISTANT=true` and default to mock, which makes no external AI request.

The server endpoint independently remains disabled unless `AI_ASSISTANT_API_ENABLED=true` is present in trusted server runtime configuration. It returns a safe 503 when disabled or missing credentials/limits.

## Required environment variable names

Frontend build flags (these contain no credentials):

- `VITE_ENABLE_AI_ASSISTANT`
- `VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION`
- `VITE_AI_ASSISTANT_PROVIDER` (`mock` for Preview, `gemini` only for an explicitly enabled Production build)
- `VITE_VERCEL_ENV` (Vercel system variable; used to separate Preview from Production)

Server-only Vercel runtime settings:

- `AI_ASSISTANT_API_ENABLED`
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (optional; the code default is `gemini-3.5-flash-lite`)
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or the existing Vercel KV-compatible `KV_REST_API_URL` and `KV_REST_API_TOKEN` names)

Do not place Gemini or Upstash credentials in `VITE_` variables, source files, or chat. No production values are configured by this change.

## Request and cost controls

- Maximum request body: 10 KiB; question: 1,000 characters; up to six catalogue candidates.
- Provider input and output are separately byte-limited; provider timeout is 8 seconds.
- Shared Upstash limiter fails closed: 5 requests/minute and 40/hour per hashed IP, 100/day and 1,000/month globally.
- Only Vercel’s client-IP header is accepted; per-IP keys are SHA-256 hashed.
- Provider calls use JSON-only output constrained to candidate IDs, `store: false`, no tools, and temperature 0.
- Logs contain provider outcome, model, status and duration only; no IP, question, candidate data, provider body, or credential is logged.

## Verification and rollout

`npm test` includes mocked catalogue/provider/rate-limiter cases. Tests do not call Gemini. Production remains disabled until both frontend flags and the server runtime flag/configuration are deliberately set. Configure and test in a non-production Vercel Preview first; do not set production credentials until the Preview behavior, privacy text, rate limits and spend controls are accepted.
