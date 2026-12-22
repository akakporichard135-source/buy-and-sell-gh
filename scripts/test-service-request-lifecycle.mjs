import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function testServiceRequestLifecycle(projectRoot, candidatePath) {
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
    for (const field of ["archived_at", "archived_by", "deleted_at", "deleted_by"]) {
      assert.match(candidate, new RegExp(field), "Candidate returns lifecycle field " + field);
    }
    assert.match(candidate, /has_table_privilege\(\s*v_role, 'public\.service_requests', v_privilege\s*\)/,
      "Candidate postchecks effective anon and service_role table privileges");
    assert.doesNotMatch(candidate, /CREATE OR REPLACE FUNCTION public\.submit_service_request/,
      "Candidate leaves the customer submission RPC untouched");
  }
}
