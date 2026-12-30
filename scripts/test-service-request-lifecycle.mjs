import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function testServiceRequestLifecycle(projectRoot, candidatePath, bundle, outdir) {
  const repository = await readFile(
    path.join(projectRoot, "src/services/serviceRequestRepository.ts"),
    "utf8",
  );
  const functionSource = (name, nextName) => {
    const start = repository.indexOf("export async function " + name + "(");
    assert.notEqual(start, -1, name + " exists");
    const end = nextName
      ? repository.indexOf("export async function " + nextName + "(", start + 1)
      : repository.length;
    assert.ok(end > start, name + " has a bounded source section");
    return repository.slice(start, end);
  };

  const submission = functionSource("submitServiceRequest", "listServiceRequests");
  assert.match(submission, /rpc\("submit_service_request"/, "Customer requests still use the validated submission RPC");

  const listing = functionSource("listServiceRequests", "updateServiceRequest");
  for (const field of ["archived_at", "archived_by", "deleted_at", "deleted_by"]) {
    assert.match(listing, new RegExp(field), "Listing includes " + field);
  }
  assert.match(listing, /admin_list_service_requests_v2/, "Listing fallback uses the lifecycle-aware guarded RPC");
  assert.match(listing, /hasDatabaseLifecycle/, "Database lifecycle fields are detected");
  assert.match(listing, /hasDatabaseLifecycle\s*\?\s*raw\.archived_at/, "Database NULL archive state overrides old note markers");
  assert.match(listing, /hasDatabaseLifecycle\s*\?\s*raw\.deleted_at/, "Database NULL deletion state overrides old local markers");

  const update = functionSource("updateServiceRequest", "archiveServiceRequest");
  assert.match(update, /\.from\(["']service_requests["']\)/, "Service request updates use the RLS-protected direct table path");
  assert.doesNotMatch(update, /admin_update_service_request/, "Service request updates do not fall back to an unguarded SECURITY DEFINER RPC");
  assert.match(update, /if \(error \|\| !data\) throw error/, "A failed direct update is reported as a failure");
  assert.match(update, /status: data\.status/, "Returned Admin state comes from the confirmed database row");

  for (const [name, nextName, rpc] of [
    ["archiveServiceRequest", "restoreServiceRequest", "admin_archive_service_request"],
    ["restoreServiceRequest", "deleteServiceRequest", "admin_restore_service_request"],
    ["deleteServiceRequest", "logDirectServiceRequest", "admin_hard_delete_service_request"],
  ]) {
    const body = functionSource(name, nextName);
    const hasGuardedRpcCall =
      body.includes(`rpc("${rpc}"`) ||
      body.includes(`rpc('${rpc}'`);
    assert.ok(hasGuardedRpcCall, name + " calls its guarded RPC");
    assert.match(body, /if \(error\) throw error;/, name + " propagates RPC errors");
    assert.match(body, /data\?\.success !== true/, name + " rejects success:false and missing success data");
    assert.doesNotMatch(body, /\.from\(["']service_requests["']\)/, name + " has no direct service_requests fallback");
    assert.doesNotMatch(body, /admin_update_service_request/, name + " has no update-RPC fallback");
    const successCheck = body.indexOf("data?.success !== true");
    const localMutation = body.indexOf("getLocalLifecycle()");
    assert.ok(localMutation > successCheck, name + " changes local state only after confirmed RPC success");
  }

  const deletion = functionSource("deleteServiceRequest", "logDirectServiceRequest");
  assert.doesNotMatch(deletion, /p_actor_id|["']admin["']/, "Hard delete does not send a hard-coded actor identity");
  assert.doesNotMatch(deletion, /\.delete\(/, "Hard delete has no direct DELETE fallback");
  assert.doesNotMatch(deletion, /deleted_at:\s*now/, "Hard delete does not create a client-side tombstone before RPC confirmation");

  if (candidatePath) {
    const candidate = await readFile(candidatePath, "utf8");
    assert.match(candidate, /REVOKE ALL PRIVILEGES ON TABLE public\.service_requests\s+FROM PUBLIC, anon, authenticated, service_role;/,
      "Candidate removes direct table grants from PUBLIC, anon, authenticated, and service_role");
    assert.match(candidate, /CREATE OR REPLACE FUNCTION public\.admin_list_service_requests_v2\(\)/,
      "Candidate adds the guarded lifecycle-aware listing RPC");

    const sqlFunctionSource = (name, nextName) => {
      const start = candidate.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
      assert.notEqual(start, -1, `Candidate defines ${name}`);
      const end = nextName
        ? candidate.indexOf(`CREATE OR REPLACE FUNCTION public.${nextName}(`, start + 1)
        : candidate.indexOf("REVOKE ALL PRIVILEGES ON FUNCTION", start + 1);
      return candidate.slice(start, end === -1 ? candidate.length : end);
    };
    const archiveSql = sqlFunctionSource("admin_archive_service_request", "admin_restore_service_request");
    const restoreSql = sqlFunctionSource("admin_restore_service_request", "admin_hard_delete_service_request");
    const hardDeleteSql = sqlFunctionSource("admin_hard_delete_service_request", "admin_update_service_request");
    assert.match(archiveSql, /WHERE sr\.id = p_id\s+AND sr\.archived_at IS NULL/i,
      "Archive only updates active requests");
    assert.ok(archiveSql.indexOf("IF NOT FOUND") < archiveSql.indexOf("INSERT INTO public.service_request_action_logs"),
      "A duplicate archive returns before creating an audit entry");
    assert.match(restoreSql, /WHERE sr\.id = p_id\s+AND sr\.archived_at IS NOT NULL/i,
      "Restore only updates archived requests");
    assert.ok(restoreSql.indexOf("IF NOT FOUND") < restoreSql.indexOf("INSERT INTO public.service_request_action_logs"),
      "Restore of an active request returns before creating an audit entry");
    assert.match(hardDeleteSql, /WHERE sr\.id = p_id\s+FOR UPDATE/i,
      "Hard delete locks the target request before checking lifecycle state");
    assert.match(hardDeleteSql, /IF v_archived_at IS NULL THEN[\s\S]*?RETURN pg_catalog\.jsonb_build_object\([\s\S]*?'success', false/i,
      "Hard delete rejects active requests");
    assert.ok(hardDeleteSql.indexOf("IF v_archived_at IS NULL") < hardDeleteSql.indexOf("INSERT INTO public.service_request_action_logs"),
      "Hard delete of an active request returns before creating an audit entry");
    for (const field of ["archived_at", "archived_by", "deleted_at", "deleted_by"]) {
      assert.match(candidate, new RegExp(field), "Candidate returns lifecycle field " + field);
    }
    assert.match(candidate, /has_table_privilege\(\s*v_role, 'public\.service_requests', v_privilege\s*\)/,
      "Candidate postchecks effective anon and service_role table privileges");
    assert.doesNotMatch(candidate, /CREATE OR REPLACE FUNCTION public\.submit_service_request/,
      "Candidate leaves the customer submission RPC untouched");
  }

  // Runtime behavioral tests for lifecycle + legacy Migration 024 compatibility and strict error propagation
  if (bundle && outdir) {
    const repo = await bundle(
      path.join(projectRoot, "src/services/serviceRequestRepository.ts"),
      path.join(outdir, "serviceRequestRepository.mjs"),
    );
    const noopAuth = async () => {};

    const createMockDb = ({
      selectHandler,
      rpcHandler,
      updateHandler,
      legacyTableHandler,
    }) => ({
      from(table) {
        if (table === "trade_in_requests" || table === "device_requests") {
          return {
            select(cols) {
              return Promise.resolve(
                legacyTableHandler
                  ? legacyTableHandler(table, cols)
                  : { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } },
              );
            },
          };
        }
        return {
          select(cols) {
            return {
              order() {
                return Promise.resolve(selectHandler(table, cols));
              },
            };
          },
          update(payload) {
            return {
              eq(_col, id) {
                return {
                  select(cols) {
                    return {
                      single() {
                        return Promise.resolve(updateHandler(table, payload, id, cols));
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
      rpc(fn, args) {
        return Promise.resolve(rpcHandler(fn, args));
      },
    });

    // 1. Lifecycle DB happy path: prefers direct select with lifecycle columns
    repo.resetServiceRequestSchemaDetection();
    const rpcCalls1 = [];
    const dbLifecycle = createMockDb({
      selectHandler: (_t, cols) => {
        assert.match(cols, /archived_at/);
        return {
          data: [
            {
              id: "sr-1", reference: "BSG-SR-0000001", service_type: "repair",
              customer_name: "Ama", phone: "0240000001", details: { model: "iPhone 17" },
              status: "New", admin_notes: "Initial", source: "Website",
              created_at: "2026-12-30T10:00:00Z",
              archived_at: null, archived_by: null, deleted_at: null, deleted_by: null,
            },
          ],
          error: null,
        };
      },
      rpcHandler: (fn) => {
        rpcCalls1.push(fn);
        return { data: [], error: null };
      },
    });
    const res1 = await repo.listServiceRequests({ db: dbLifecycle, assertAdmin: noopAuth });
    assert.equal(res1.length, 1);
    assert.equal(res1[0].reference, "BSG-SR-0000001");
    assert.deepEqual(rpcCalls1, [], "Lifecycle DB never calls fallback RPCs");

    // 2. Legacy Migration 024 fallback: 42703 -> PGRST202 -> admin_list_service_requests()
    repo.resetServiceRequestSchemaDetection();
    const calls2 = [];
    const legacyRow = {
      id: "sr-legacy-1", reference: "BSG-SR-0000038", service_type: "installment",
      customer_name: "Kwame", phone: "0241111111", details: { model: "iPhone 18 Pro Max" },
      status: "In Review", admin_notes: "Follow up", source: "Website",
      created_at: "2026-12-29T12:00:00Z",
    };
    const dbLegacy = createMockDb({
      selectHandler: (_t, cols) => {
        calls2.push(`select:${cols.includes("archived_at") ? "lifecycle" : "core"}`);
        return {
          data: null,
          error: { code: "42703", message: "column service_requests.archived_at does not exist" },
        };
      },
      rpcHandler: (fn) => {
        calls2.push(`rpc:${fn}`);
        if (fn === "admin_list_service_requests_v2") {
          return {
            data: null,
            error: { code: "PGRST202", message: "Could not find the function public.admin_list_service_requests_v2" },
          };
        }
        if (fn === "admin_list_service_requests") {
          return { data: [legacyRow], error: null };
        }
        throw new Error("Unexpected RPC: " + fn);
      },
      updateHandler: (_t, payload, id, cols) => {
        calls2.push(`update:${cols.includes("archived_at") ? "lifecycle" : "core"}`);
        if (cols.includes("archived_at")) {
          return {
            data: null,
            error: { code: "42703", message: "column service_requests.archived_at does not exist" },
          };
        }
        return {
          data: { ...legacyRow, id, status: payload.status ?? legacyRow.status, admin_notes: payload.admin_notes ?? legacyRow.admin_notes },
          error: null,
        };
      },
    });
    const res2 = await repo.listServiceRequests({ db: dbLegacy, assertAdmin: noopAuth });
    assert.equal(res2.length, 1);
    assert.equal(res2[0].id, "sr-legacy-1");
    assert.equal(res2[0].archived_at, null);
    assert.equal(res2[0].deleted_at, null);
    assert.equal(res2[0].admin_notes, "Follow up");
    assert.deepEqual(calls2, [
      "select:lifecycle",
      "rpc:admin_list_service_requests_v2",
      "rpc:admin_list_service_requests",
    ]);

    // Subsequent list & update in same session use detected legacy mode directly (no repeated 400/404!)
    calls2.length = 0;
    const res2b = await repo.listServiceRequests({ db: dbLegacy, assertAdmin: noopAuth });
    assert.equal(res2b.length, 1);
    const upd2 = await repo.updateServiceRequest(
      res2b[0],
      { status: "Contacted", admin_notes: "Called customer" },
      { db: dbLegacy, assertAdmin: noopAuth },
    );
    assert.equal(upd2.status, "Contacted");
    assert.equal(upd2.admin_notes, "Called customer");
    assert.deepEqual(calls2, ["rpc:admin_list_service_requests", "update:core"]);

    // Direct updateServiceRequest on legacy DB BEFORE listServiceRequests detects 42703 & retries core select cleanly
    repo.resetServiceRequestSchemaDetection();
    calls2.length = 0;
    const updDirectLegacy = await repo.updateServiceRequest(
      res2b[0],
      { status: "Completed", admin_notes: "Done" },
      { db: dbLegacy, assertAdmin: noopAuth },
    );
    assert.equal(updDirectLegacy.status, "Completed");
    assert.deepEqual(calls2, ["update:lifecycle", "update:core"]);

    // 3. NEVER swallow 401, 403, 42501, network, or unrelated DB errors!
    for (const [label, err] of [
      ["42501 permission denied", { code: "42501", message: "permission denied for table service_requests" }],
      ["401 unauthorized", { status: 401, message: "JWT expired" }],
      ["403 forbidden", { status: 403, message: "Forbidden" }],
      ["network error", { message: "Failed to fetch" }],
      ["unrelated 42703 column", { code: "42703", message: "column service_requests.customer_name does not exist" }],
      ["unrelated DB timeout", { code: "57014", message: "canceling statement due to statement timeout" }],
    ]) {
      repo.resetServiceRequestSchemaDetection();
      let rpcCalled = false;
      const errDb = createMockDb({
        selectHandler: () => ({ data: null, error: err }),
        rpcHandler: () => {
          rpcCalled = true;
          return { data: [], error: null };
        },
        updateHandler: () => ({ data: null, error: err }),
      });
      await assert.rejects(
        () => repo.listServiceRequests({ db: errDb, assertAdmin: noopAuth }),
        (thrown) => thrown === err,
        `listServiceRequests must propagate ${label}`,
      );
      assert.equal(rpcCalled, false, `listServiceRequests must NOT fall back on ${label}`);
      await assert.rejects(
        () => repo.updateServiceRequest(res2b[0], { status: "Closed" }, { db: errDb, assertAdmin: noopAuth }),
        (thrown) => thrown === err,
        `updateServiceRequest must propagate ${label}`,
      );
    }

    // 4. Auth error on admin_list_service_requests_v2 must NOT fall back to legacy RPC
    repo.resetServiceRequestSchemaDetection();
    const v2AuthErr = { code: "42501", message: "Unauthorized: AAL2 administrator access required." };
    let legacyCalledAfterAuthFail = false;
    const dbV2AuthFail = createMockDb({
      selectHandler: () => ({ data: null, error: { code: "42703", message: "column service_requests.archived_at does not exist" } }),
      rpcHandler: (fn) => {
        if (fn === "admin_list_service_requests_v2") return { data: null, error: v2AuthErr };
        legacyCalledAfterAuthFail = true;
        return { data: [legacyRow], error: null };
      },
    });
    await assert.rejects(
      () => repo.listServiceRequests({ db: dbV2AuthFail, assertAdmin: noopAuth }),
      (thrown) => thrown === v2AuthErr,
      "AAL2/42501 error from _v2 RPC must propagate without falling back to legacy RPC",
    );
    assert.equal(legacyCalledAfterAuthFail, false);
    repo.resetServiceRequestSchemaDetection();
  }
}
