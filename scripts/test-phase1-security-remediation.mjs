import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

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

export async function testPhase1SecurityRemediation(projectRoot) {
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

  console.log("Phase 1 v2.2 security remediation & repository hygiene tests passed!");
}
