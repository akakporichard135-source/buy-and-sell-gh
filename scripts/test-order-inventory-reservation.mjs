import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function testOrderInventoryReservation(projectRoot) {
  const migration = await readFile(
    path.join(projectRoot, "supabase/migrations/033_hardware_metadata_and_atomic_checkout.sql"),
    "utf8"
  );
  const previousOrderMigration = await readFile(
    path.join(projectRoot, "supabase/migrations/031_order_management_trade_in_and_tracking.sql"),
    "utf8"
  );
  const repository = await readFile(path.join(projectRoot, "src/orders/supabaseOrderRepository.ts"), "utf8");
  const orderUtility = await readFile(path.join(projectRoot, "src/utils/orders.ts"), "utf8");
  const orderTypes = await readFile(path.join(projectRoot, "src/types/order.ts"), "utf8");
  const reconciliation = await readFile(
    path.join(projectRoot, "supabase/diagnostics/order_inventory_reservation_reconciliation.sql"),
    "utf8"
  );
  const wrapper = migration.slice(
    migration.indexOf("CREATE OR REPLACE FUNCTION public.create_order_request("),
    migration.indexOf("REVOKE ALL ON FUNCTION public.reserve_order_inventory_line")
  );

  assert.match(migration, /(?:^|\n)BEGIN;\n/, "Inventory migration changes are transactional");
  assert.match(migration.trimEnd(), /COMMIT;$/, "The reviewed migration commits only after all postchecks");
  assert.match(migration, /d1c029d6013d5da487bcd2048673d238/, "Preflight fingerprints the verified live Production customer RPC");
  assert.match(migration, /f2b771f4626fe9ca8ddcb0af38db1fb8/, "Preflight fingerprints the verified live Production validated order RPC");
  assert.match(migration, /ARRAY\['customer_payload','items_payload','submission_token'\]::text\[\]/, "Preflight preserves public RPC argument names");
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.create_order_request\([\s\S]*?customer_payload jsonb,[\s\S]*?items_payload jsonb,[\s\S]*?submission_token text[\s\S]*?RETURNS jsonb/, "The public order RPC signature and return type remain compatible");

  assert.match(migration, /apple_model_identifier text[\s\S]*region_of_sale text[\s\S]*sim_configuration text[\s\S]*sim_configuration_description text/, "Migration adds all four variant hardware metadata columns");
  assert.match(migration, /product_variants_region_of_sale_format_check/, "Region of sale format constraint is enforced");
  assert.match(migration, /product_variants_sim_configuration_value_check/, "SIM configuration allow-list constraint is enforced");
  assert.match(migration, /product_variants_sim_configuration_description_check/, "SIM configuration description constraint is enforced");

  assert.match(wrapper, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(v_token, 0\)\)/, "Same-token requests take a transaction-scoped database lock");
  assert.match(wrapper, /extensions\.digest\([\s\S]*?'sha256'/, "A durable SHA-256 fingerprint covers customer and cart payloads");
  assert.match(migration, /submission_token text PRIMARY KEY[\s\S]*?request_fingerprint bytea NOT NULL/, "The idempotency registry has a unique token and durable payload fingerprint");
  assert.match(wrapper, /v_existing_fingerprint IS DISTINCT FROM v_request_fingerprint[\s\S]*different cart details/, "Token reuse with a different payload returns a conflict");
  assert.match(wrapper, /previous order uses this submission reference and cannot be verified automatically/, "Legacy orders without a fingerprint fail closed instead of being duplicated");
  assert.match(wrapper, /UPDATE public\.order_request_idempotency[\s\S]*SET order_id = v_order_id/, "The idempotency row is completed in the same transaction as the order");
  assert.match(wrapper, /INSERT INTO public\.order_request_idempotency[\s\S]*v_result := public\.create_order_request_validated[\s\S]*reserve_order_inventory_line[\s\S]*UPDATE public\.order_request_idempotency/, "Order creation, stock reservation and idempotency commit or roll back together");
  assert.match(migration, /orders\.client_submission_token must retain a valid unique index/, "Preflight verifies the pre-existing unique order-token backstop");

  assert.match(wrapper, /WHERE pv\.id = v_requested_variant_id\s+AND pv\.product_id = v_product\.id/, "A submitted variant ID is resolved by exact ID and parent product");
  assert.doesNotMatch(wrapper, /v_requested_variant_id[\s\S]{0,300}OR\s*\(pv\.product_id\s*=\s*v_product\.id\s+AND\s+pv\.storage/, "A bad supplied variant ID cannot fall back to a storage match");
  assert.match(wrapper, /does not belong to this product/, "Wrong-product variant IDs receive a clear safe rejection");
  assert.match(wrapper, /Choose the exact recorded product configuration before submitting/, "Variant-backed products require an exact recorded variant ID");
  assert.match(wrapper, /v_variant\.available IS DISTINCT FROM true[\s\S]*v_variant\.stock_quantity < v_cumulative_qty/, "Selected variant availability, status and cumulative requested quantity are checked");
  assert.match(wrapper, /does not match the chosen variant/, "Submitted storage, finish and known configuration dimensions are verified");
  for (const dimension of ["screenSize", "caseSize", "chip", "memory", "connectivity", "finish", "glass", "condition", "storage", "appleModelIdentifier", "regionOfSale", "simConfiguration", "simConfigurationDescription"]) {
    assert.ok(wrapper.includes(`WHEN '${dimension}' THEN`), `Variant selection checks recorded ${dimension}`);
  }
  assert.match(migration, /ADD COLUMN variant_id text[\s\S]*ADD COLUMN selected_configuration jsonb[\s\S]*ADD COLUMN request_item_index integer/, "Order items preserve stable variant ID and configuration snapshots");
  assert.match(migration, /NEW\.variant_id := v_context\.variant_id[\s\S]*NEW\.selected_configuration := v_context\.selected_configuration[\s\S]*NEW\.request_item_index := v_context\.item_index/, "The validated order-item insert stores its exact matched selection");
  assert.match(migration, /order_items_protect_immutable_snapshot/, "Order item snapshots are protected by an immutability trigger");
  assert.match(migration, /order_confirmation_with_variant_snapshot[\s\S]*'variant_id', oi\.variant_id[\s\S]*'selected_configuration', oi\.selected_configuration/, "Order RPC responses expose the stored selection snapshot");

  assert.match(migration, /FOR UPDATE/, "Catalogue rows are serialized before validation and reservations");
  assert.match(migration, /stock_quantity >= p_quantity/, "Conditional stock updates reject quantities no longer available");
  assert.match(migration, /public\.product_variants[\s\S]*?stock_quantity = v\.stock_quantity - p_quantity/, "Variant stock is reserved atomically");
  assert.match(migration, /order_status = 'Cancelled'[\s\S]*?public\.release_order_inventory/, "Cancellation releases active reservations");
  assert.match(migration, /NEW\.deleted_at IS NOT NULL[\s\S]*?public\.release_order_inventory/, "Soft deletion releases active reservations");
  assert.match(migration, /NEW\.order_status IN \('Delivered', 'Collected'\)[\s\S]*?public\.consume_order_inventory/, "Delivery or collection consumes a reservation without restoring stock");
  assert.match(migration, /ELSIF OLD\.deleted_at IS NOT NULL OR OLD\.order_status = 'Cancelled' THEN[\s\S]*?public\.rereserve_order_inventory/, "Reopening an order attempts to re-reserve released stock");
  assert.match(migration, /BEFORE DELETE ON public\.orders[\s\S]*?manage_order_inventory_reservations/, "Hard deletion releases active reservations before cascade deletion");
  assert.match(migration, /state IN \('reserved', 'released', 'consumed'\)/, "Reservation states are explicit and terminal consumption is recorded");
  assert.match(migration, /REVOKE ALL ON TABLE public\.order_inventory_reservations FROM PUBLIC, anon, authenticated, service_role/, "The reservation ledger is private");
  assert.match(migration, /REVOKE ALL ON TABLE public\.order_promotion_reservations FROM PUBLIC, anon, authenticated, service_role/, "The promotion reservation ledger is private");
  assert.match(migration, /REVOKE ALL ON TABLE public\.order_request_idempotency FROM PUBLIC, anon, authenticated, service_role/, "The idempotency registry is private");
  assert.match(migration, /REVOKE ALL ON TABLE public\.order_request_line_context FROM PUBLIC, anon, authenticated, service_role/, "The temporary line context is private");
  assert.match(migration, /SET search_path = ''/, "Security-definer functions use an empty search path");
  assert.match(migration, /has_table_privilege/, "Postchecks verify effective client table access is absent");
  assert.match(migration, /has_function_privilege/, "Postchecks verify effective role-level helper execution is absent");
  assert.doesNotMatch(migration, /expires_at|reservation_expir|payment_status\s*=\s*'Paid'/i, "No unapproved reservation expiry or automatic payment confirmation is introduced");
  assert.doesNotMatch(migration, /CREATE TABLE public\.orders|DELETE FROM public\.orders|UPDATE public\.orders[\s\S]*payment_status\s*=\s*'Paid'/, "Migration does not recreate or delete orders or auto-confirm payment");

  assert.match(repository, /variant_id: item\.variantId \?\? null/, "The client forwards the cart's exact selected variant ID without substituting another variant");
  assert.match(repository, /selected_configuration: item\.specifications \?\? \{\}/, "Checkout forwards the selected configuration to the server");
  assert.match(repository, /assertOrderLineMatchesCatalog\(/, "Checkout preflights the exact publicly visible product and variant selection");
  assert.doesNotMatch(repository, /CATALOG_SLUG_ALIASES|resolvedVariantId\s*=\s*storageVariant/, "Checkout never substitutes a stale product or variant identity");
  assert.doesNotMatch(repository, /storageVariant|\.from\("product_variants"\)[\s\S]{0,500}\.order\("position"/, "The client no longer substitutes another variant by storage or position");
  const orderV2Projection = repository.slice(repository.indexOf("const orderSelectV2"), repository.indexOf("const customerFromResponse"));
  assert.doesNotMatch(orderV2Projection, /variant_id|selected_configuration|request_item_index/, "The existing Migration 031 admin order projection does not depend on Migration 035 columns");
  assert.doesNotMatch(repository.slice(repository.indexOf("const MIGRATION_031_SCHEMA_IDENTIFIERS"), repository.indexOf("const MISSING_SCHEMA_ERROR_CODES")), /variant_id|selected_configuration|request_item_index/, "Missing Migration 035 columns cannot trigger the older Migration 031 fallback");
  assert.doesNotMatch(repository.slice(repository.indexOf("const orderSelectLegacy"), repository.indexOf("const orderSelectV2")), /variant_id|selected_configuration|request_item_index/, "Legacy schema fallback does not query new columns");
  assert.match(orderTypes, /export interface OrderRequestItem[\s\S]*variantId\?: string/, "The application order type carries variant identity");
  assert.match(orderTypes, /variantId: item\.variantId/, "Cart-to-order conversion preserves the variant ID");
  assert.match(orderUtility, /candidate\.variantId === savedItem\.variantId[\s\S]*candidate\.specifications/, "Order response enrichment matches by exact variant/configuration first");
  assert.match(orderUtility, /variantId: savedItem\.variantId \?\? matchingPayloadItem\?\.variantId/, "Order confirmation retains exact variant identity");

  assert.match(reconciliation, /SELECT[\s\S]*FROM public\.orders/, "The reconciliation report reads order lifecycle aggregates");
  assert.doesNotMatch(reconciliation.replace(/--.*$/gm, ""), /\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|CALL|DO)\b/i, "Reconciliation SQL is read-only");
  assert.doesNotMatch(reconciliation, /customer_name|customer_phone|customer_email|delivery_address|customer_notes|admin_note/i, "Reconciliation does not select customer or internal note fields");
  assert.match(previousOrderMigration, /CREATE OR REPLACE FUNCTION public\.create_order_request_validated/, "The reviewed Migration 031 baseline remains present and untouched");

  console.log("Order inventory reservation static regression checks passed (PostgreSQL behavior and concurrency not executed).");
}
