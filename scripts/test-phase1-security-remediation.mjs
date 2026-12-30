import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const EXPECTED_PHASE1_V2_2_SHA256 =
  "2d24a4720898acf9cc52935e27ac5373c16e393ff013db39468d98c048ab1e7a";

const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

const stripSqlCommentsAndLiterals = (sql) =>
  sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .replace(/'(?:''|[^'])*'/g, "''");

async function walkFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

export async function testPhase1SecurityRemediation(projectRoot, _bundle, outdir) {
  // 1. Verify immutable Phase 1 v2.2 SQL migration record matches approved Production SHA-256
  const phase1Path = path.join(
    projectRoot,
    "supabase/migrations/034_least_privilege_remediation_phase1_v2_2.sql",
  );
  const phase1Buf = await readFile(phase1Path);
  const phase1Sql = phase1Buf.toString("utf8");
  assert.equal(
    sha256(phase1Buf),
    EXPECTED_PHASE1_V2_2_SHA256,
    "034_least_privilege_remediation_phase1_v2_2.sql must match the exact approved Production SHA-256",
  );

  // 2. Verify key least-privilege controls inside 034_least_privilege_remediation_phase1_v2_2.sql
  assert.match(phase1Sql, /\bBEGIN;/, "Phase 1 v2.2 runs inside an explicit transaction");
  assert.match(phase1Sql, /\bCOMMIT;/, "Phase 1 v2.2 commits atomically");
  assert.match(
    phase1Sql,
    /REVOKE[\s\S]*TRUNCATE[\s\S]*MAINTAIN/i,
    "Phase 1 v2.2 revokes TRUNCATE and MAINTAIN privileges",
  );
  assert.match(
    phase1Sql,
    /REVOKE\s+ALL\s+PRIVILEGES\s+ON\s+TABLE\s+public\.orders\s+FROM\s+PUBLIC,\s*anon,\s*authenticated;/i,
    "Phase 1 v2.2 revokes all broad privileges (including DELETE) on public.orders",
  );
  assert.doesNotMatch(
    stripSqlCommentsAndLiterals(phase1Sql),
    /GRANT[^;]*\bDELETE\b[^;]*ON\s+TABLE\s+public\.orders\b[^;]*TO\s+authenticated/i,
    "Phase 1 v2.2 never re-grants authenticated DELETE on public.orders",
  );
  assert.match(
    phase1Sql,
    /REVOKE\s+ALL\s+PRIVILEGES\s+ON\s+TABLE\s+public\.order_items\s+FROM\s+PUBLIC,\s*anon,\s*authenticated;/i,
    "Phase 1 v2.2 revokes all broad privileges (including DELETE) on public.order_items",
  );
  assert.doesNotMatch(
    stripSqlCommentsAndLiterals(phase1Sql),
    /GRANT[^;]*\bDELETE\b[^;]*ON\s+TABLE\s+public\.order_items\b[^;]*TO\s+authenticated/i,
    "Phase 1 v2.2 never re-grants authenticated DELETE on public.order_items",
  );
  assert.match(
    phase1Sql,
    /has_table_privilege\('authenticated',\s*'public\.orders',\s*'DELETE'\)/,
    "Phase 1 v2.2 postcheck enforces zero authenticated DELETE on public.orders",
  );
  assert.match(
    phase1Sql,
    /has_table_privilege\('authenticated',\s*'public\.order_items',\s*'DELETE'\)/,
    "Phase 1 v2.2 postcheck enforces zero authenticated DELETE on public.order_items",
  );
  assert.match(
    phase1Sql,
    /'public\.compute_order_financials\(numeric,numeric,numeric,numeric,numeric\)'/,
    "Phase 1 v2.2 includes compute_order_financials in internal EXECUTE revocation list",
  );
  assert.match(
    phase1Sql,
    /has_function_privilege\('authenticated',\s*'public\.compute_order_financials\(numeric,numeric,numeric,numeric,numeric\)',\s*'EXECUTE'\)/,
    "Phase 1 v2.2 postcheck enforces zero direct authenticated EXECUTE on compute_order_financials",
  );
  assert.match(
    phase1Sql,
    /ALTER\s+DEFAULT\s+PRIVILEGES\s+FOR\s+ROLE\s+postgres/i,
    "Phase 1 v2.2 tightens postgres default privileges",
  );
  assert.doesNotMatch(
    stripSqlCommentsAndLiterals(phase1Sql),
    /\b(CREATE\s+OR\s+REPLACE\s+FUNCTION|CREATE\s+POLICY|DROP\s+POLICY|ALTER\s+POLICY)\b/i,
    "Phase 1 v2.2 must not modify RLS policies or function bodies",
  );

  // 3. Verify baseline-derived rollback SQL is preserved and atomic
  const rollbackPath = path.join(
    projectRoot,
    "supabase/migrations/rollback_034_least_privilege_remediation_phase1_v2_2.sql",
  );
  const rollbackSql = await readFile(rollbackPath, "utf8");
  assert.match(rollbackSql, /\bBEGIN;/, "Rollback SQL wraps full restore in a transaction");
  assert.match(rollbackSql, /NOTIFY\s+pgrst,\s*'reload schema';/i, "Rollback reloads PostgREST schema cache");
  assert.match(rollbackSql, /\bCOMMIT;/, "Rollback SQL commits cleanly");

  // 4. Verify read-only Production security diagnostic scripts contain zero write/DDL/DCL or secret-table queries
  const readOnlyDiagnosticFiles = [
    "supabase/diagnostics/production_permissions_inventory_read_only.sql",
    "supabase/diagnostics/production_security_audit_q2_q8_q9_read_only.sql",
  ];
  for (const relPath of readOnlyDiagnosticFiles) {
    const raw = await readFile(path.join(projectRoot, relPath), "utf8");
    const executableSql = stripSqlCommentsAndLiterals(raw);
    assert.doesNotMatch(
      executableSql,
      /\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE|GRANT|REVOKE|COPY)\b/i,
      `${relPath} must remain strictly read-only`,
    );
    assert.doesNotMatch(
      executableSql,
      /\b(rolpassword|pg_authid|pg_shadow)\b/i,
      `${relPath} must never read password hashes or auth secret catalogs`,
    );
  }

  // 5. Verify security record documentation & committed SQL files contain zero secrets, emails, or local paths
  const docPath = path.join(
    projectRoot,
    "docs/security/PHASE1_V2_2_SECURITY_REMEDIATION_RECORD.md",
  );
  const docText = await readFile(docPath, "utf8");
  assert.ok(
    docText.includes(EXPECTED_PHASE1_V2_2_SHA256),
    "Security remediation record documents the exact applied Phase 1 v2.2 SHA-256",
  );

  const sanitizedArtifacts = [
    ["034_least_privilege_remediation_phase1_v2_2.sql", phase1Sql],
    ["rollback_034_least_privilege_remediation_phase1_v2_2.sql", rollbackSql],
    ["PHASE1_V2_2_SECURITY_REMEDIATION_RECORD.md", docText],
  ];
  for (const [label, content] of sanitizedArtifacts) {
    assert.doesNotMatch(
      content,
      /(postgres(?:ql)?:\/\/|sb_secret_|eyJhbGci|\/Users\/|@gmail\.com|@yahoo\.com)/i,
      `${label} must not contain credentials, tokens, local filesystem paths, or personal emails`,
    );
  }

  // 6. Verify frontend security invariants (no service_role key usage, auth-gated media fetch, non-swallowed 401/403/42501)
  const srcFiles = await walkFiles(path.join(projectRoot, "src"));
  for (const filePath of srcFiles) {
    if (!/\.(ts|tsx|js|mjs)$/.test(filePath)) continue;
    const src = await readFile(filePath, "utf8");
    assert.doesNotMatch(
      src,
      /\b(SUPABASE_SERVICE_ROLE_KEY|VITE_SUPABASE_SERVICE_ROLE_KEY|sb_secret_)\b/,
      `Frontend source ${path.relative(projectRoot, filePath)} must never reference a service-role key`,
    );
  }

  const serviceReqRepo = await readFile(
    path.join(projectRoot, "src/services/serviceRequestRepository.ts"),
    "utf8",
  );
  assert.match(
    serviceReqRepo,
    /code === "42501"/,
    "serviceRequestRepository explicitly recognizes 42501 permission errors so they are never swallowed",
  );
  assert.match(
    serviceReqRepo,
    /code !== "42703"/,
    "serviceRequestRepository restricts legacy column fallback strictly to SQLSTATE 42703",
  );
  assert.match(
    serviceReqRepo,
    /code === "PGRST202"/,
    "serviceRequestRepository restricts legacy RPC fallback strictly to PGRST202 / 42883",
  );

  const cmsRepo = await readFile(path.join(projectRoot, "src/cms/supabaseCmsRepository.ts"), "utf8");
  assert.match(
    cmsRepo,
    /export const hasAuthenticatedSupabaseSession\b/,
    "supabaseCmsRepository exports hasAuthenticatedSupabaseSession",
  );

  // 7. Priority 1 Security Regression Tests (HIGH-01, HIGH-02, MED-03, LOW-01, LOW-02)
  // 7a. HIGH-01 Runtime test: Production bundle MUST unconditionally block ?admin_preview=1 & forged localStorage admin bypass
  if (outdir) {
    const prodAdminHostOut = path.join(outdir, "prod-admin-host.mjs");
    const prodAdminAuthzOut = path.join(outdir, "prod-admin-authz.mjs");
    const devAdminHostOut = path.join(outdir, "dev-admin-host.mjs");

    await build({
      bundle: true,
      entryPoints: [path.join(projectRoot, "src/config/adminHost.ts")],
      define: {
        "import.meta.env": "{}",
        "import.meta.env.DEV": "false",
        "import.meta.env.PROD": "true",
        "import.meta.env.VITE_ADMIN_HOST": "undefined",
      },
      format: "esm",
      outfile: prodAdminHostOut,
      platform: "node",
    });

    await build({
      bundle: true,
      entryPoints: [path.join(projectRoot, "src/admin/adminAuthorization.ts")],
      define: {
        "import.meta.env": "{}",
        "import.meta.env.DEV": "false",
        "import.meta.env.PROD": "true",
        "import.meta.env.VITE_ENABLE_LOCAL_ADMIN": '"true"',
        "import.meta.env.VITE_SUPABASE_URL": '""',
        "import.meta.env.VITE_SUPABASE_ANON_KEY": '""',
      },
      format: "esm",
      outfile: prodAdminAuthzOut,
      platform: "node",
    });

    await build({
      bundle: true,
      entryPoints: [path.join(projectRoot, "src/config/adminHost.ts")],
      define: {
        "import.meta.env": "{}",
        "import.meta.env.DEV": "true",
        "import.meta.env.PROD": "false",
        "import.meta.env.VITE_ADMIN_HOST": "undefined",
      },
      format: "esm",
      outfile: devAdminHostOut,
      platform: "node",
    });

    const makeMemoryStorage = (seed = {}) => {
      const store = new Map(Object.entries(seed));
      return {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
        clear: () => store.clear(),
      };
    };

    const prevWindow = globalThis.window;
    const prevLocalStorage = globalThis.localStorage;
    const prevSessionStorage = globalThis.sessionStorage;

    try {
      const forgedSession = JSON.stringify({
        userId: "forged-attacker",
        email: "attacker@example.com",
        mode: "local",
        role: "owner",
        assuranceLevel: "aal2",
        verifiedTotpFactors: [],
      });

      const ls = makeMemoryStorage({
        admin_preview_active: "1",
        "buyandsell-gh-temp-admin-session": forgedSession,
      });
      const ss = makeMemoryStorage({
        admin_preview_active: "1",
      });

      globalThis.localStorage = ls;
      globalThis.sessionStorage = ss;
      globalThis.window = {
        location: {
          hostname: "buyandsellgh.com",
          host: "buyandsellgh.com",
          protocol: "https:",
          origin: "https://buyandsellgh.com",
          search: "?admin_preview=1",
        },
        localStorage: ls,
        sessionStorage: ss,
      };

      const prodAdminHost = await import(`${pathToFileURL(prodAdminHostOut).href}?t=${Date.now()}`);
      assert.equal(
        prodAdminHost.isLocalAdminPreviewEnvironment("buyandsellgh.com"),
        false,
        "HIGH-01: Production build rejects preview mode on public storefront host",
      );
      assert.equal(
        prodAdminHost.isLocalAdminPreviewEnvironment("localhost"),
        false,
        "HIGH-01: Production build rejects preview mode even on localhost",
      );
      assert.equal(
        prodAdminHost.isAdminHostname("buyandsellgh.com"),
        false,
        "HIGH-01: ?admin_preview=1 and poisoned sessionStorage cannot flip buyandsellgh.com into Admin mode in Production",
      );
      assert.equal(
        prodAdminHost.isAdminHostname("admin.buyandsellgh.com"),
        true,
        "HIGH-01: Legitimate admin.buyandsellgh.com host remains recognized",
      );

      const prodAdminAuthz = await import(`${pathToFileURL(prodAdminAuthzOut).href}?t=${Date.now()}`);
      assert.equal(
        prodAdminAuthz.isPreviewMode(),
        false,
        "HIGH-01: isPreviewMode() unconditionally returns false in Production even with ?admin_preview=1 and poisoned storage",
      );
      assert.equal(
        prodAdminAuthz.isLocalAdminActive(),
        false,
        "HIGH-01: isLocalAdminActive() returns false in Production even with forged localStorage session and VITE_ENABLE_LOCAL_ADMIN=true",
      );
      await assert.rejects(
        () => prodAdminAuthz.assertAdminAal2("owner"),
        /Secure admin authentication is not configured|Authenticator verification is required/,
        "HIGH-01: assertAdminAal2() rejects forged localStorage sessions in Production",
      );

      // Verify dev-only loopback preview remains confined to DEV + loopback hosts
      globalThis.window.location.hostname = "localhost";
      const devAdminHost = await import(`${pathToFileURL(devAdminHostOut).href}?t=${Date.now()}`);
      assert.equal(
        devAdminHost.isLocalAdminPreviewEnvironment("localhost"),
        true,
        "HIGH-01: Local Vite DEV mode allows loopback preview",
      );
      assert.equal(
        devAdminHost.isLocalAdminPreviewEnvironment("buyandsellgh.com"),
        false,
        "HIGH-01: Even in DEV mode, non-loopback hosts cannot activate preview mode",
      );
    } finally {
      globalThis.window = prevWindow;
      globalThis.localStorage = prevLocalStorage;
      globalThis.sessionStorage = prevSessionStorage;
    }
  }

  // 7b. HIGH-02: Verify admin-orders-realtime never broadcasts customer PII or accepts unauthenticated broadcast alerts
  const orderRepoSrc = await readFile(
    path.join(projectRoot, "src/orders/supabaseOrderRepository.ts"),
    "utf8",
  );
  assert.doesNotMatch(
    orderRepoSrc,
    /event:\s*"new_order"/,
    "HIGH-02: Unauthenticated public broadcast event 'new_order' must not be sent or accepted",
  );
  assert.doesNotMatch(
    orderRepoSrc,
    /\.on\(\s*"broadcast"\s*,\s*\{\s*event:\s*"new_order"/,
    "HIGH-02: subscribeToNewAdminOrders must not accept public broadcast alerts",
  );
  assert.match(
    orderRepoSrc,
    /\.channel\("admin-orders-realtime"\)\s*\.on\("postgres_changes",\s*\{\s*event:\s*"INSERT",\s*schema:\s*"public",\s*table:\s*"orders"\s*\}/,
    "HIGH-02: subscribeToNewAdminOrders uses RLS-authorized postgres_changes INSERT on public.orders",
  );

  // 7c. MED-03 & LOW-02: Verify vercel.json header precedence, Admin no-store, CSP origin pinning, and preview rewrite removal
  const vercelJsonRaw = await readFile(path.join(projectRoot, "vercel.json"), "utf8");
  const vercelConfig = JSON.parse(vercelJsonRaw);
  const headerSources = vercelConfig.headers.map((entry) => entry.source);
  const globalIdx = headerSources.indexOf("/(.*)");
  const adminIdx = headerSources.indexOf("/admin");
  const adminWildIdx = headerSources.indexOf("/admin/(.*)");
  const assetsIdx = headerSources.indexOf("/assets/(.*)");
  assert.ok(globalIdx !== -1 && adminIdx > globalIdx && adminWildIdx > globalIdx,
    "MED-03: /admin and /admin/(.*) header blocks must come AFTER /(.*) so no-store is not overridden");
  assert.ok(assetsIdx > adminWildIdx, "MED-03: /assets/(.*) immutable caching remains after Admin rules");

  const adminHostRule = vercelConfig.headers.find(
    (entry) =>
      Array.isArray(entry.has) &&
      entry.has.some((cond) => cond.type === "host" && cond.value === "admin.buyandsellgh.com"),
  );
  assert.ok(adminHostRule, "MED-03: vercel.json sets Cache-Control: no-store for admin.buyandsellgh.com host routes");
  for (const rule of [vercelConfig.headers[adminIdx], vercelConfig.headers[adminWildIdx], adminHostRule]) {
    const cc = rule.headers.find((h) => h.key.toLowerCase() === "cache-control");
    assert.ok(cc && /no-store/i.test(cc.value), `MED-03: ${rule.source} enforces Cache-Control: no-store`);
  }

  const cspHeader = vercelConfig.headers[globalIdx].headers.find(
    (h) => h.key.toLowerCase() === "content-security-policy",
  );
  assert.ok(cspHeader, "LOW-02: Content-Security-Policy header exists");
  assert.doesNotMatch(
    cspHeader.value,
    /\*\.supabase\.co/,
    "LOW-02: CSP must pin the specific Supabase project origin instead of wildcard *.supabase.co",
  );
  assert.match(
    cspHeader.value,
    /https:\/\/kgbcytxhyqalzawkdghn\.supabase\.co/,
    "LOW-02: CSP pins Production HTTPS Supabase origin",
  );
  assert.match(
    cspHeader.value,
    /wss:\/\/kgbcytxhyqalzawkdghn\.supabase\.co/,
    "LOW-02: CSP pins Production WSS Supabase origin",
  );

  for (const rewrite of vercelConfig.rewrites ?? []) {
    const hasConditions = JSON.stringify(rewrite.has ?? []);
    assert.doesNotMatch(
      hasConditions,
      /admin_preview/,
      "HIGH-01: vercel.json rewrites must not permit admin_preview query or cookie routing bypasses",
    );
  }

  // 7d. LOW-01: Verify hardcoded production Admin UUID and personal emails are absent from AdminAuth & AdminAccountPage
  const adminAuthSrc = await readFile(path.join(projectRoot, "src/admin/AdminAuth.tsx"), "utf8");
  const adminAccountSrc = await readFile(path.join(projectRoot, "src/pages/admin/AdminAccountPage.tsx"), "utf8");
  for (const [label, src] of [["AdminAuth.tsx", adminAuthSrc], ["AdminAccountPage.tsx", adminAccountSrc]]) {
    assert.doesNotMatch(
      src,
      /(EMAIL_CHANGE_ACCOUNT_ID|EMAIL_CHANGE_OLD|EMAIL_CHANGE_NEW|approvedEmailChangeAccount|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|@gmail\.com|@yahoo\.com)/i,
      `LOW-01: ${label} must not embed hardcoded production Admin UUID or personal email addresses`,
    );
  }

  console.log("Phase 1 v2.2 & Priority 1 security remediation tests passed!");
}
