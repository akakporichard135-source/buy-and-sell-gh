import assert from "node:assert/strict";
import { build } from "esbuild";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function testUpstashLimiter(root, outdir) {
  const outfile = path.join(outdir, "upstashRateLimiter.mjs");
  await build({ entryPoints: [path.join(root, "src/server/upstashRateLimiter.ts")], outfile, bundle: true, format: "esm", platform: "node" });
  const { createUpstashRateLimiter } = await import(pathToFileURL(outfile).href);
  assert.equal(createUpstashRateLimiter({ url: "https://redis.example.com", token: "token" }), undefined, "non-Upstash HTTPS is rejected");
  assert.equal(createUpstashRateLimiter({ url: "http://db.upstash.io", token: "token" }), undefined, "insecure Redis URL is rejected");
  assert.equal(createUpstashRateLimiter({ url: "https://db.upstash.io" }), undefined, "missing limiter credential fails closed");

  let call;
  const limiter = createUpstashRateLimiter({
    url: "https://db.upstash.io", token: "redis-rest-secret", now: () => Date.UTC(2026, 11, 16, 12, 34, 56),
    fetch: async (url, init) => { call = { url, init }; return new Response(JSON.stringify({ result: [1] })); },
  });
  assert.ok(limiter);
  assert.equal(await limiter.limit("198.51.100.12"), true);
  assert.equal(call.url, "https://db.upstash.io/");
  assert.equal(call.init.headers.Authorization, "Bearer redis-rest-secret");
  const args = JSON.parse(call.init.body);
  assert.equal(args[0], "EVAL", "one Redis Lua operation evaluates quotas atomically");
  assert.equal(args[2], "4", "per-IP minute/hour and global day/month buckets are checked together");
  assert.ok(!call.init.body.includes("198.51.100.12"), "raw client IP is not stored in Redis keys");
  assert.ok(args.includes("100") && args.includes("1000"), "global daily and monthly quotas are configured");

  const limited = createUpstashRateLimiter({ url: "https://db.upstash.io", token: "token", fetch: async () => new Response(JSON.stringify({ result: [0, 3, 1000] })) });
  assert.equal(await limited.limit("client"), false, "global/IP limit denial is returned to the endpoint");
  const unavailable = createUpstashRateLimiter({ url: "https://db.upstash.io", token: "token", fetch: async () => new Response("{}", { status: 503 }) });
  await assert.rejects(unavailable.limit("client"), /shared_rate_limiter_unavailable/);
  const malformed = createUpstashRateLimiter({ url: "https://db.upstash.io", token: "token", fetch: async () => new Response('{"result":"unexpected"}') });
  await assert.rejects(malformed.limit("client"), /shared_rate_limiter_unavailable/);
}
