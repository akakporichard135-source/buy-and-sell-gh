# Buy & Sell GH — Phase 1 v2.2 Supabase Least-Privilege Security Remediation Record

> **Status:** Applied to Production and verified (`0` discrepancies, all 4 drift checks passed, all 6 Admin modules and desktop/mobile storefront verified).
>
> **Important:** Do **not** rerun `supabase/migrations/034_least_privilege_remediation_phase1_v2_2.sql` against Production unless performing an explicitly approved recovery after a rollback. It has already been executed in Production Supabase SQL Editor as `postgres`.

---

## 1. Authoritative Artifacts Preserved in Repository

| Artifact | Repository Path | SHA-256 / Verification |
| --- | --- | --- |
| **Applied Phase 1 v2.2 Remediation SQL** | `supabase/migrations/034_least_privilege_remediation_phase1_v2_2.sql` | `2d24a4720898acf9cc52935e27ac5373c16e393ff013db39468d98c048ab1e7a` |
| **Baseline-Derived Rollback SQL** | `supabase/migrations/rollback_034_least_privilege_remediation_phase1_v2_2.sql` | Targeted (Part A) and exact pre-change ACL restore (Part B) |
| **Read-Only Production Permissions Inventory (12 Queries)** | `supabase/diagnostics/production_permissions_inventory_read_only.sql` | `feb9e4f35bb56ad0a0e4a9097f7fa20716f47696084cc53ec3b8c25ba94dae1a` |
| **Read-Only Security Audit Script (Q2 / Q8 / Q8B / Q9 / Q9B)** | `supabase/diagnostics/production_security_audit_q2_q8_q9_read_only.sql` | `0a365709047f0da050ffe493de11fa7846da26601d75d94429dc057302063301` |
| **Automated Security Regression Test Suite** | `scripts/test-phase1-security-remediation.mjs` | Runs in `npm test` (`scripts/run-tests.mjs`) |

> Pre-change ACL baseline CSVs, non-PII schema snapshots, and post-change ACL exports are retained strictly outside Git in an offline, `chmod 700`/`600` checksummed archive. No database dumps, customer PII, credentials, MFA secrets, tokens, or `.env` files are stored in Git.

---

## 2. Scope of Phase 1 v2.2 Database Hardening (Applied to Production)

Phase 1 v2.2 enforces PostgreSQL least-privilege table, column, sequence, function, and default-privilege controls across the `public` and `private` schemas without modifying RLS policies, function bodies, schema structures, or customer data.

### A. Table & Column Privilege Tightening (`public` Schema)
- **Eliminated `TRUNCATE`, `MAINTAIN`, `REFERENCES`, and `TRIGGER`** across all `public` tables for `PUBLIC`, `anon`, `authenticated`, and `service_role` (`unintended_trunc_maint_count = 0` across all 23 live `public` tables; optional tables `customer_reviews`, `learn_more_revisions`, `service_request_action_logs`, `trade_in_requests`, and `device_requests` are safely hardened when present and cleanly skipped when absent).
- **`anon` least-privilege matrix:**
  - Read-only `SELECT` retained only on public storefront tables: `products`, `product_variants`, `promotions`, `homepage_content`, `page_content`, `storefront_content`, `learn_more_published`, `site_settings`, and `site_faqs`.
  - All direct `anon` privileges revoked on sensitive operational, customer, audit, and admin tables (`orders`, `order_items`, `order_trade_ins`, `order_action_logs`, `order_activity_events`, `service_requests`, `admin_profiles`, `learn_more_drafts`, `media_library`, `promotion_redemptions`).
- **`authenticated` least-privilege matrix (layered underneath RLS + `is_admin()` AAL2 checks):**
  - **Revoked direct `DELETE` on `public.orders` and `public.order_items`** (order deletion is restricted strictly to the `SECURITY DEFINER` `admin_hard_delete_orders` / `admin_soft_delete_orders` RPCs which enforce internal `is_admin()` AAL2 authorization and audit logging).
  - Preserved column-scoped `UPDATE` on `public.orders` for authorized Admin order management fields while keeping `INSERT` and `DELETE` revoked.
  - Restricted `public.admin_profiles` for `authenticated` to `SELECT` plus column-scoped `UPDATE (email)` (preventing self-promotion of `role`).
  - Restricted audit tables (`order_action_logs`, `order_activity_events`) to append-only (`SELECT`, `INSERT`) — no `UPDATE` or `DELETE`.
  - Restricted `promotion_redemptions` to read-only `SELECT`.
  - Restricted `service_requests` to `SELECT, UPDATE` (no direct `DELETE` or `INSERT`).
  - Preserved Admin CMS/catalogue CRUD (`SELECT, INSERT, UPDATE`, plus `DELETE` where required for `products`, `product_variants`, `promotions`, `media_library`, `learn_more_drafts`, `learn_more_published`, `storefront_content`) and `order_trade_ins` (`SELECT, INSERT, UPDATE`), all gated by existing RLS policies.
- **`service_role`:** Preserved `SELECT, INSERT, UPDATE, DELETE` on operational tables while revoking `TRUNCATE`, `MAINTAIN`, `REFERENCES`, and `TRIGGER`.
- **`private` schema (`order_inventory_reservations`, `order_promotion_reservations`, `order_request_idempotency`, `order_mutation_context`):** Verified zero direct `anon`, `authenticated`, or `service_role` table/schema privileges; accessed exclusively via `SECURITY DEFINER` checkout/order functions.

### B. Function `EXECUTE` Tightening
- **Revoked direct `EXECUTE` on `public.compute_order_financials(...)` from `PUBLIC`, `anon`, `authenticated`, and `service_role`** (internal pure order-accounting helper called only from inside `SECURITY DEFINER` order RPCs owned by `postgres`).
- **Revoked `PUBLIC` and `anon` `EXECUTE` on all `admin_*` RPCs, `is_admin()`, `is_owner()`, and internal helper/trigger functions** (`set_updated_at()`, `enforce_order_request_rate_limit()`, `generate_order_reference()`, `generate_trade_in_reference()`, `generate_handover_reference()`, `order_confirmation_json(...)`).
- **Preserved `authenticated` `EXECUTE` on Admin RPCs** (`admin_assign_order_rider`, `admin_hard_delete_orders`, `admin_list_service_requests`, `admin_soft_delete_orders`, `admin_update_order_details`, `admin_update_order_trade_in`, `admin_update_service_request`), each of which performs internal `is_admin()` (AAL2 + `admin`/`owner` role) authorization checks.
- **Preserved `anon` & `authenticated` `EXECUTE` on the 6 storefront RPCs required by the customer journey:**
  1. `create_order_request(jsonb, jsonb, text)`
  2. `get_customer_order_tracking(text, text)`
  3. `customer_respond_to_trade_in_offer(text, text, text, text)`
  4. `submit_service_request(text, text, text, jsonb, uuid, text)`
  5. `increment_promotion_view(text)`
  6. `increment_promotion_click(text)`

### C. Default Privileges (`pg_default_acl`)
- Tightened `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` (global and `IN SCHEMA public`) so future tables, sequences, and functions created by `postgres` do not inherit broad `anon`/`authenticated` `TRUNCATE`, `MAINTAIN`, write, or `PUBLIC EXECUTE` grants.
- **Known Supabase Managed-Role Limitation (Documented):** `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin` cannot be modified by the project `postgres` role on hosted Supabase because `supabase_admin` is a managed platform role. Any future database migration or object created via `supabase_admin` (for example, certain dashboard table-editor actions) must explicitly apply least-privilege `REVOKE`/`GRANT` statements and be audited with `supabase/diagnostics/production_permissions_inventory_read_only.sql`.

---

## 3. Frontend Security & Compatibility Hardening (Committed & Deployed)

| Commit | Summary | Security / Compatibility Impact |
| --- | --- | --- |
| `a17f2df` | `fix(admin): support legacy service requests RPC fallback when lifecycle columns are absent` | Restores Admin Service Requests (`38` live rows) via `admin_list_service_requests()` when `42703` / `PGRST202` confirms lifecycle columns are absent, while strictly rethrowing `401`, `403`, and `42501` authorization errors. |
| `e47f9c9` | `fix(polish): prevent mobile checkout label wrap and gate unauthenticated media fetch` | Gates `fetchMediaLibrary` and `syncMissingMediaToSupabase` on `hasAuthenticatedSupabaseSession()` and re-hydrates via `onAuthStateChange`, eliminating unauthenticated `401`/`42501` requests to `/rest/v1/media_library` on `/admin/login`. |
| `d4148aa` | `fix(admin): expose Short Summary field in product editor to prevent stale short_description` | Exposes `Short Summary` in `AdminProductManager.tsx` so product copy updates cleanly through the authenticated Admin UI without leaving stale `short_description` values. |

---

## 4. Verification Summary

1. **Pre-Execution Disposable PostgreSQL 17.12 Verification:**
   - `177 / 177` assertions passed across Track 1 (24-table Production mirror), Track 1B (core-table fail-closed abort check), and Track 2 (expanded 29-table schema), verifying `anon`/`authenticated` `TRUNCATE` denial, AAL1 vs AAL2 enforcement, Admin RPCs, `set_updated_at()` triggers, customer checkout/tracking/trade-in flows, idempotency, and rollback.
2. **Post-Execution Production Verification (Read-Only):**
   - `0` discrepancies between expected v2.2 permissions and live Production ACL inventory.
   - All 4 Production drift checks passed cleanly.
   - `47 / 47` RLS policies unchanged; `33 / 33` function bodies/hashes unchanged; `0` unintended `TRUNCATE` or `MAINTAIN` grants across all 23 `public` tables; `authenticated` `DELETE` revoked on `orders` and `order_items`; direct client `EXECUTE` revoked on `compute_order_financials`.
3. **Live Application Verification:**
   - Unauthenticated `https://admin.buyandsellgh.com/admin/login`: `0` `/rest/v1/media_library` requests, `0` `401`/`42501` errors.
   - Authenticated AAL2 Admin (`https://admin.buyandsellgh.com/`): All 6 modules (Dashboard & Account MFA, Products & Inventory, Orders & Manual Payments, Service Requests, CMS & Page Publishing, Media Library `HTTP 200` with `781` isolated assets) verified functional with zero `401`/`403`/`42501` errors.
   - Public Storefront (`https://buyandsellgh.com/`): Desktop (`1440×900`) and mobile (`390×844`) checkout, homepage, `/uk-used`, `/track-order`, and `/shop/buy-mac/macbook-neo` verified functional with zero permission errors.

---

## 5. Rollback Reference

If an unexpected privilege regression is ever discovered:
1. Prefer **Part A** (targeted single-grant restore snippets) in `supabase/migrations/rollback_034_least_privilege_remediation_phase1_v2_2.sql` rather than restoring broad `TRUNCATE`/`MAINTAIN` grants.
2. **Part B** restores the exact pre-Phase-1 v2.2 Production table, column, sequence, function, and `postgres` default ACLs in one atomic transaction (`BEGIN; ... NOTIFY pgrst, 'reload schema'; COMMIT;`).
3. Never roll back permissions by restoring a full database dump over live orders or customer data.

---

## 6. Remaining Future Security Work (Phase 2 — Not Yet Scheduled)

These items are intentionally deferred from Phase 1 v2.2 because they modify function bodies, RLS policies, or infrastructure plans:
1. **Promotion Counter Abuse Controls:** Add active-status validation and rate/abuse controls to `public.increment_promotion_view(text)` and `public.increment_promotion_click(text)`.
2. **Public CMS Hygiene Review:** Audit `public.site_settings` (`deletedMediaIds` field) and other broad `USING (true)` CMS `SELECT` policies to ensure no draft or internal-only metadata is exposed publicly.
3. **Service Requests Lifecycle Schema Alignment (Optional):** When ready for a schema migration, apply the corrected lifecycle columns/RPCs (`archived_at`, `deleted_at`, `admin_list_service_requests_v2`) so the frontend no longer relies on the legacy `admin_list_service_requests()` fallback.
4. **Full Production Logical Backup & Upgrade Readiness:** Once upgraded beyond the Supabase Free plan (enabling direct/pooler `pg_dump` and automated PITR), schedule verified automated backups outside Git.
5. **Ongoing Drift Audits:** Re-run `supabase/diagnostics/production_permissions_inventory_read_only.sql` after any future schema migration or Supabase Dashboard table creation to verify `supabase_admin` default privileges did not introduce broad grants on new tables.
