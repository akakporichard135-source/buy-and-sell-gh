-- ============================================================================
-- Buy & Sell GH — Supabase Production Least-Privilege Remediation (Phase 1 v2.2)
-- ============================================================================
-- STATUS: REVIEW ONLY — DO NOT EXECUTE AGAINST PRODUCTION WITHOUT:
--   1. Passing all positive & negative tests on BOTH disposable local PG 17
--      clones (Track 1: exact 24-table Production schema; Track 2: 29-table
--      expanded schema with optional tables) plus Track 1B core-omission abort.
--   2. Completing the read-only Production Drift Check and saving the
--      pre-change output of production_permissions_inventory_read_only.sql.
--   3. Taking & verifying a fresh Production backup (roles + schema + data).
--   4. Explicit owner approval.
--
-- CHANGES FROM PHASE 1 v2 -> v2.1 (PostgreSQL 17 MAINTAIN Hardening):
--   1. Adds explicit `MAINTAIN` revocation from `service_role` on all 19 core
--      non-internal public tables (Section 3i) and on all 5 optional public
--      tables when present (Section 3j). (`REVOKE ALL` already revokes
--      `MAINTAIN` from PUBLIC, anon, and authenticated, and from service_role
--      on the 5 Group C internal tables.)
--   2. Adds PostgreSQL 17+ pre-flight version check (Section 1d) so `MAINTAIN`
--      statements fail cleanly if ever tested against PostgreSQL < 17.
--   3. Adds `MAINTAIN` revocation from `service_role` in `ALTER DEFAULT
--      PRIVILEGES` for `postgres` and (membership-guarded) `supabase_admin`
--      in schema `public` (Sections 6a & 6b), directly addressing the live
--      `GRANT ALL ON TABLES TO service_role` default ACL finding on PG 17
--      without altering service_role DML or any unrelated permissions.
--   4. Extends Section 7 fail-closed postchecks (Asserts 1, 2, and 4) to
--      explicitly verify `has_table_privilege(..., 'MAINTAIN') = false` for
--      `anon`, `authenticated`, and `service_role` across all public and
--      private internal tables.
--   5. Preserves 100% of v2's core/optional table handling, audit-log
--      protections, Admin/storefront RPC grants, internal-schema exclusion,
--      transaction atomicity, idempotency, and rollback reference.
--
-- CHANGES FROM PHASE 1 v2.1 -> v2.2 (Pre-Execution Permission Safety Audit):
--   1. Revokes direct `DELETE` on `public.orders` (Section 3e) and
--      `public.order_items` (Section 3f) from `authenticated`. Live Production
--      already runs `public.admin_hard_delete_orders(uuid[], text, text)`
--      (SECURITY DEFINER, AAL2-enforced, atomic audit log into
--      `public.order_action_logs` using `auth.uid()`), which is the primary
--      path in deployed HEAD (`supabaseOrderRepository.ts:1588`). Removing
--      direct table DELETE closes an audit-log bypass on compromised AAL2
--      sessions with zero impact on legitimate Admin order deletion.
--   2. Moves `public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)`
--      from `v_admin_authenticated_only` into `v_internal_no_client_execute`
--      (Section 5). Zero frontend `.rpc()` callers exist; all live database
--      callers (`admin_update_order_details`, `admin_update_order_trade_in`,
--      and `order_confirmation_json` via `SECURITY DEFINER` entry points)
--      execute under owner `postgres`, so revoking `PUBLIC, anon, authenticated,
--      service_role` closes an unnecessary PostgREST RPC endpoint cleanly.
--   3. Extends Section 7 fail-closed postchecks (Asserts 6 & 7) to verify
--      `authenticated` holds NO direct `DELETE` on `public.orders` or
--      `public.order_items` and NO client role holds `EXECUTE` on
--      `public.compute_order_financials(...)`.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. FAIL-CLOSED PRE-FLIGHT CHECK (24 CORE PRODUCTION TABLES + SEQUENCE + PG17)
--    - Missing ANY of the 24 core tables or service_request_reference_seq
--      immediately aborts and rolls back with zero changes.
--    - Verifies RLS is enabled on all 24 core tables AND on any of the 5
--      optional tables that exist in the target database.
--    - Verifies PostgreSQL 17+ (`server_version_num >= 170000`) for `MAINTAIN`.
-- ============================================================================
DO $$
DECLARE
  v_core_tables text[] := ARRAY[
    -- Group A Core: 9 Publicly Readable Catalogue & CMS Tables
    'public.products',
    'public.product_variants',
    'public.site_settings',
    'public.homepage_content',
    'public.site_faqs',
    'public.page_content',
    'public.storefront_content',
    'public.learn_more_published',
    'public.promotions',
    -- Group B Core: 10 Private Admin, Order, Trade-In, Service Request & Audit Tables
    'public.admin_profiles',
    'public.media_library',
    'public.learn_more_drafts',
    'public.orders',
    'public.order_items',
    'public.order_trade_ins',
    'public.order_activity_events',
    'public.order_action_logs',
    'public.service_requests',
    'public.promotion_redemptions',
    -- Group C Core: 5 Private Internal Checkout & Rate-Limit Tables
    'public.order_inventory_reservations',
    'public.order_promotion_reservations',
    'public.order_request_idempotency',
    'public.order_request_line_context',
    'private.order_request_rate_limits'
  ];
  v_optional_tables text[] := ARRAY[
    'public.customer_reviews',
    'public.learn_more_revisions',
    'public.service_request_action_logs',
    'public.trade_in_requests',
    'public.device_requests'
  ];
  v_missing_core text[];
  v_rls_disabled text[];
BEGIN
  -- 1a. Fail closed if ANY of the 24 core Production tables is missing
  SELECT pg_catalog.array_agg(t) INTO v_missing_core
  FROM pg_catalog.unnest(v_core_tables) AS t
  WHERE pg_catalog.to_regclass(t) IS NULL;

  IF v_missing_core IS NOT NULL THEN
    RAISE EXCEPTION 'Phase 1 v2.2 pre-flight aborted: missing required core tables: %', v_missing_core;
  END IF;

  -- 1b. Fail closed if service_request_reference_seq is missing
  IF pg_catalog.to_regclass('public.service_request_reference_seq') IS NULL THEN
    RAISE EXCEPTION 'Phase 1 v2.2 pre-flight aborted: missing required sequence public.service_request_reference_seq';
  END IF;

  -- 1c. Fail closed if RLS is disabled on any core table OR any present optional table
  SELECT pg_catalog.array_agg(t.tbl_name) INTO v_rls_disabled
  FROM pg_catalog.unnest(v_core_tables || v_optional_tables) AS t(tbl_name)
  JOIN pg_catalog.pg_class AS c ON c.oid = pg_catalog.to_regclass(t.tbl_name)
  WHERE c.relrowsecurity IS DISTINCT FROM true;

  IF v_rls_disabled IS NOT NULL THEN
    RAISE EXCEPTION 'Phase 1 v2.2 pre-flight aborted: RLS is not enabled on table(s): %', v_rls_disabled;
  END IF;

  -- 1d. Confirm PostgreSQL 17+ for explicit MAINTAIN table-privilege support
  IF pg_catalog.current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'Phase 1 v2.2 pre-flight aborted: PostgreSQL 17+ required for explicit MAINTAIN revocations (found server_version_num=%).',
      pg_catalog.current_setting('server_version_num');
  END IF;
END $$;


-- ============================================================================
-- 2. GROUP A — PUBLICLY READABLE CATALOGUE & CMS TABLES (9 CORE + 1 OPTIONAL)
--    Rationale:
--      - Storefront visitors (anon) ONLY ever read these tables (and subscribe
--        to Realtime changes on products, product_variants, homepage_content,
--        storefront_content, promotions).
--      - Authenticated AAL2 admins manage them through RLS-protected CRUD.
--      - Neither anon nor authenticated ever needs TRUNCATE, REFERENCES,
--        TRIGGER, or MAINTAIN.
-- ============================================================================

-- 2a. Core public tables where Admin performs SELECT, INSERT, UPDATE, DELETE (5 tables)
REVOKE ALL PRIVILEGES ON TABLE
  public.products,
  public.product_variants,
  public.storefront_content,
  public.learn_more_published,
  public.promotions
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.products,
  public.product_variants,
  public.storefront_content,
  public.learn_more_published,
  public.promotions
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.products,
  public.product_variants,
  public.storefront_content,
  public.learn_more_published,
  public.promotions
TO authenticated;

-- 2b. Core public singleton/config CMS tables where Admin performs SELECT, INSERT, UPDATE (4 tables)
--     (No .delete() calls exist in the application for these 4 tables.)
REVOKE ALL PRIVILEGES ON TABLE
  public.site_settings,
  public.homepage_content,
  public.site_faqs,
  public.page_content
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.site_settings,
  public.homepage_content,
  public.site_faqs,
  public.page_content
TO anon;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.site_settings,
  public.homepage_content,
  public.site_faqs,
  public.page_content
TO authenticated;


-- ============================================================================
-- 3. GROUP B — PRIVATE ADMIN, ORDER, TRADE-IN, SERVICE REQUEST & AUDIT TABLES
--    (10 CORE + 4 OPTIONAL — ZERO `anon` ACCESS!)
--    Rationale:
--      - ZERO direct privileges for PUBLIC and anon on every table below!
--        Public checkout, tracking, trade-in offer response, and service
--        request submissions operate strictly through SECURITY DEFINER RPCs.
--      - Authenticated grants are narrowed to exact required operations so
--        existing Admin workflows remain 100% intact while eliminating
--        TRUNCATE, MAINTAIN, audit tampering, and unauthorized column edits.
-- ============================================================================

-- 3a. Admin Profiles (Core)
--     Preserves AAL1 own-row SELECT for MFA bootstrap (adminAuthorization.ts:35)
--     and AAL2 owner verified-email sync UPDATE (AdminAccountPage.tsx:127).
--     Blocks direct INSERT, DELETE, TRUNCATE, MAINTAIN, and UPDATE on `role` or `user_id`.
REVOKE ALL PRIVILEGES ON TABLE public.admin_profiles
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_profiles TO authenticated;
GRANT UPDATE (email, updated_at) ON TABLE public.admin_profiles TO authenticated;

-- 3b. Admin Media Library & Learn More Drafts (Core — Admin AAL2 full CRUD, zero anon)
REVOKE ALL PRIVILEGES ON TABLE
  public.media_library,
  public.learn_more_drafts
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.media_library,
  public.learn_more_drafts
TO authenticated;

-- 3c. Core Append-Only Audit & Timeline Tables (NO UPDATE, NO DELETE, NO TRUNCATE, NO MAINTAIN!)
--     - order_action_logs: Admin appends on archive/restore/delete (fixes Migration 021's
--       over-broad UPDATE/DELETE grant on audit logs!).
--     - order_activity_events: Admin reads via nested order join (Phase 2 narrows to SELECT only).
REVOKE ALL PRIVILEGES ON TABLE
  public.order_action_logs,
  public.order_activity_events
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE
  public.order_action_logs,
  public.order_activity_events
TO authenticated;

-- 3d. Core Read-Only Admin Ledger Table (written exclusively by SECURITY DEFINER checkout RPC)
REVOKE ALL PRIVILEGES ON TABLE public.promotion_redemptions
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.promotion_redemptions TO authenticated;

-- 3e. Orders (Core)
--     Phase 1 v2.2 eliminates ALL anon access (including TRUNCATE/MAINTAIN/SELECT)
--     and removes INSERT/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN from
--     authenticated, forcing all permanent order deletions through the audited
--     SECURITY DEFINER RPC `public.admin_hard_delete_orders(...)` while
--     preserving SELECT and the existing 20-column Admin UPDATE allowlist.
--     (Phase 2 narrows financial/rider direct UPDATE columns after app cleanup.)
REVOKE ALL PRIVILEGES ON TABLE public.orders
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.orders TO authenticated;
GRANT UPDATE (
  order_status,
  payment_status,
  admin_note,
  archived_at,
  archived_by,
  deleted_at,
  deleted_by,
  updated_at,
  delivery_fee,
  amount_paid,
  approved_trade_in_credit,
  total_amount,
  payment_reference,
  refund_status,
  expected_delivery_note,
  rider_name,
  rider_phone,
  rider_delivery_note,
  rider_assigned_at,
  rider_assigned_by
) ON TABLE public.orders TO authenticated;

-- 3f. Order Items (Core)
--     Immutable order snapshots; Admin needs nested SELECT only. Hard order
--     deletions remove child `order_items` atomically inside the audited
--     SECURITY DEFINER RPC `public.admin_hard_delete_orders(...)`.
REVOKE ALL PRIVILEGES ON TABLE public.order_items
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_items TO authenticated;

-- 3g. Order Trade-Ins (Core)
--     Phase 1 strips anon and TRUNCATE/REFERENCES/TRIGGER/MAINTAIN while preserving
--     authenticated DML for zero breaking risk (Phase 2 narrows to SELECT only
--     since all Admin writes route through admin_update_order_trade_in).
REVOKE ALL PRIVILEGES ON TABLE public.order_trade_ins
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.order_trade_ins TO authenticated;

-- 3h. Service Requests (Core)
--     Admin reads (+ Realtime INSERT), logs direct in-store requests (INSERT),
--     and updates ONLY status/admin_notes/updated_at directly; archive/restore/
--     hard-delete execute exclusively via guarded SECURITY DEFINER RPCs in both
--     deployed HEAD (a1738aa) and current worktree.
REVOKE ALL PRIVILEGES ON TABLE public.service_requests
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.service_requests TO authenticated;
GRANT UPDATE (status, admin_notes, updated_at) ON TABLE public.service_requests TO authenticated;

-- 3i. Strip dangerous non-DML table privileges (including PG 17 MAINTAIN) from
--     service_role on all 19 core non-internal tables.
--     Preserves existing service_role DML (SELECT, INSERT, UPDATE, DELETE) for
--     management/future Edge Functions (and never re-grants if already revoked),
--     while blocking TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE
  public.products,
  public.product_variants,
  public.site_settings,
  public.homepage_content,
  public.site_faqs,
  public.page_content,
  public.storefront_content,
  public.learn_more_published,
  public.promotions,
  public.admin_profiles,
  public.media_library,
  public.learn_more_drafts,
  public.orders,
  public.order_items,
  public.order_trade_ins,
  public.order_activity_events,
  public.order_action_logs,
  public.service_requests,
  public.promotion_redemptions
FROM service_role;


-- ============================================================================
-- 3j. FIVE OPTIONAL REPOSITORY-MIGRATION TABLES (SAFE EXISTENCE-GUARDED BLOCK)
--     Applies exact least-privilege grants ONLY if the table exists in the
--     target database; cleanly skips and logs notice if absent.
--       1. public.customer_reviews            -> anon: SELECT | auth: CRUD
--       2. public.learn_more_revisions        -> anon: NONE   | auth: SELECT, INSERT
--       3. public.service_request_action_logs -> anon: NONE   | auth: SELECT
--       4. public.trade_in_requests           -> anon: NONE   | auth: SELECT, UPDATE(status, admin_notes, updated_at)
--       5. public.device_requests             -> anon: NONE   | auth: SELECT, UPDATE(status, admin_notes, updated_at)
--     Also strips TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN from service_role when present.
-- ============================================================================
DO $$
DECLARE
  v_hardened text[] := ARRAY[]::text[];
  v_absent text[] := ARRAY[]::text[];
  v_tbl_name text;
BEGIN
  -- 1. Optional Group A: public.customer_reviews (Migration 015)
  IF pg_catalog.to_regclass('public.customer_reviews') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.customer_reviews FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT SELECT ON TABLE public.customer_reviews TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customer_reviews TO authenticated';
    EXECUTE 'REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.customer_reviews FROM service_role';
    v_hardened := pg_catalog.array_append(v_hardened, 'public.customer_reviews');
  ELSE
    v_absent := pg_catalog.array_append(v_absent, 'public.customer_reviews');
  END IF;

  -- 2. Optional Group B append-only: public.learn_more_revisions (Migration 023)
  IF pg_catalog.to_regclass('public.learn_more_revisions') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.learn_more_revisions FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT ON TABLE public.learn_more_revisions TO authenticated';
    EXECUTE 'REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.learn_more_revisions FROM service_role';
    v_hardened := pg_catalog.array_append(v_hardened, 'public.learn_more_revisions');
  ELSE
    v_absent := pg_catalog.array_append(v_absent, 'public.learn_more_revisions');
  END IF;

  -- 3. Optional Group B read-only audit: public.service_request_action_logs (Migration 025 / SR candidate)
  IF pg_catalog.to_regclass('public.service_request_action_logs') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.service_request_action_logs FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT SELECT ON TABLE public.service_request_action_logs TO authenticated';
    EXECUTE 'REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.service_request_action_logs FROM service_role';
    v_hardened := pg_catalog.array_append(v_hardened, 'public.service_request_action_logs');
  ELSE
    v_absent := pg_catalog.array_append(v_absent, 'public.service_request_action_logs');
  END IF;

  -- 4 & 5. Optional Group B legacy inquiries: public.trade_in_requests & public.device_requests (Migration 015)
  FOREACH v_tbl_name IN ARRAY ARRAY['trade_in_requests', 'device_requests'] LOOP
    IF pg_catalog.to_regclass(pg_catalog.format('public.%I', v_tbl_name)) IS NOT NULL THEN
      EXECUTE pg_catalog.format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tbl_name);
      EXECUTE pg_catalog.format('GRANT SELECT ON TABLE public.%I TO authenticated', v_tbl_name);
      EXECUTE pg_catalog.format('GRANT UPDATE (status, admin_notes, updated_at) ON TABLE public.%I TO authenticated', v_tbl_name);
      EXECUTE pg_catalog.format('REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.%I FROM service_role', v_tbl_name);
      v_hardened := pg_catalog.array_append(v_hardened, 'public.' || v_tbl_name);
    ELSE
      v_absent := pg_catalog.array_append(v_absent, 'public.' || v_tbl_name);
    END IF;
  END LOOP;

  RAISE NOTICE 'Phase 1 v2.2 optional tables hardened: % | absent (safely skipped): %', v_hardened, v_absent;
END $$;


-- ============================================================================
-- 4. GROUP C — PRIVATE INTERNAL TABLES & SEQUENCE (Re-assert ZERO Client Access)
--    Preserves Migration 033's verified zero-grant posture for anon,
--    authenticated, and service_role on private reservation/idempotency/rate-limit
--    tables (REVOKE ALL includes MAINTAIN), and revokes direct sequence access
--    from client roles.
-- ============================================================================
REVOKE ALL PRIVILEGES ON TABLE
  public.order_inventory_reservations,
  public.order_promotion_reservations,
  public.order_request_idempotency,
  public.order_request_line_context,
  private.order_request_rate_limits
FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON SEQUENCE public.service_request_reference_seq
FROM PUBLIC, anon, authenticated;


-- ============================================================================
-- 5. FUNCTION EXECUTE PERMISSION HYGIENE
--    - Preserves `authenticated` EXECUTE on ALL Admin RPCs (internal AAL2 +
--      public.is_admin() checks confirmed live in Production!).
--    - Revokes `PUBLIC` and `anon` EXECUTE from ALL Admin & CMS publish RPCs.
--    - Preserves `anon, authenticated` EXECUTE on the 6 required public
--      storefront RPCs while revoking implicit `PUBLIC` EXECUTE.
--    - Revokes `PUBLIC, anon, authenticated, service_role` EXECUTE on
--      internal-only helpers and trigger functions (PostgreSQL triggers still
--      fire normally on table DML without direct EXECUTE privilege).
--    - Checks `to_regprocedure(...)` so missing optional signatures (e.g., if
--      Migration 023 or SR candidate RPCs are absent) never abort safely.
-- ============================================================================
DO $$
DECLARE
  v_sig text;
  v_admin_authenticated_only text[] := ARRAY[
    'public.is_admin()',
    'public.is_owner()',
    'public.publish_learn_more_page(text,jsonb,text)',
    'public.rollback_learn_more_revision(text,integer)',
    'public.admin_soft_delete_orders(uuid[],text,text)',
    'public.admin_hard_delete_orders(uuid[],text,text)',
    'public.admin_update_order_details(uuid,text,text,numeric,boolean,numeric,text,text,text,text)',
    'public.admin_assign_order_rider(uuid,text,text,text)',
    'public.admin_update_order_trade_in(uuid,jsonb)',
    'public.admin_list_service_requests()',
    'public.admin_list_service_requests_v2()',
    'public.admin_update_service_request(uuid,text,text)',
    'public.admin_archive_service_request(uuid,text)',
    'public.admin_restore_service_request(uuid,text)',
    'public.admin_hard_delete_service_request(uuid,text,text)'
  ];
  v_internal_no_client_execute text[] := ARRAY[
    'public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)',
    'public.set_updated_at()',
    'public.generate_order_reference()',
    'public.generate_trade_in_reference()',
    'public.generate_handover_reference()',
    'public.order_confirmation_json(uuid)',
    'public.enforce_order_request_rate_limit()',
    'public.reserve_order_inventory_line(uuid,integer,text,text,integer)',
    'public.release_order_inventory(uuid)',
    'public.rereserve_order_inventory(uuid)',
    'public.consume_order_inventory(uuid)',
    'public.manage_order_inventory_reservations()',
    'public.attach_order_item_variant_snapshot()',
    'public.protect_order_item_immutable_snapshot()',
    'public.order_confirmation_with_variant_snapshot(uuid)',
    'public.promotion_line_is_eligible(public.promotions,text,text,text,text,text,numeric)',
    'public.promotion_resolve_item_discount(public.promotions,text,text,text,text,text,numeric,integer)',
    'public.create_order_request_validated(jsonb,jsonb,text)'
  ];
  v_public_storefront_rpcs text[] := ARRAY[
    'public.create_order_request(jsonb,jsonb,text)',
    'public.submit_service_request(text,text,text,jsonb,uuid,text)',
    'public.get_customer_order_tracking(text,text)',
    'public.customer_respond_to_trade_in_offer(text,text,text,text)',
    'public.increment_promotion_view(text)',
    'public.increment_promotion_click(text)'
  ];
BEGIN
  FOREACH v_sig IN ARRAY v_admin_authenticated_only LOOP
    IF pg_catalog.to_regprocedure(v_sig) IS NOT NULL THEN
      EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_sig);
      EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_sig);
    END IF;
  END LOOP;

  -- Also catch any additional/overloaded public.admin_* signatures present in live Production
  FOR v_sig IN
    SELECT pg_catalog.format('%I.%I(%s)', n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid))
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname LIKE 'admin_%'
  LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_sig);
    EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_sig);
  END LOOP;

  FOREACH v_sig IN ARRAY v_internal_no_client_execute LOOP
    IF pg_catalog.to_regprocedure(v_sig) IS NOT NULL THEN
      EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_sig);
    END IF;
  END LOOP;

  FOREACH v_sig IN ARRAY v_public_storefront_rpcs LOOP
    IF pg_catalog.to_regprocedure(v_sig) IS NOT NULL THEN
      EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_sig);
      EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_sig);
    END IF;
  END LOOP;
END $$;


-- ============================================================================
-- 6. DEFAULT PRIVILEGES LOCKDOWN (APPLICATION SCHEMAS `public` & `private` ONLY)
--    - Confirmed by live Production Query #2 and Dec 22 schema backup: BOTH
--      `postgres` and `supabase_admin` currently hold `GRANT ALL ON TABLES TO
--      anon, authenticated, service_role` in schema `public` (which on PG 17
--      includes TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN!).
--    - Strips PUBLIC, anon, authenticated default privileges completely in
--      `public` & `private`, and strips TRUNCATE, REFERENCES, TRIGGER, and
--      MAINTAIN from `service_role` on future `public` tables while preserving
--      service_role DML (SELECT, INSERT, UPDATE, DELETE).
--    - Does NOT modify any existing object (zero immediate breakage).
--    - Strictly limited to `public` and `private` — NEVER alters Supabase
--      internal schemas (`auth`, `storage`, `realtime`, `vault`, `extensions`,
--      `pgsodium`, `supabase_migrations`, `graphql*`, etc.).
--    - Guarded membership check handles `supabase_admin` cleanly if executed
--      as non-member `postgres`.
-- ============================================================================

-- 6a. Role `postgres` in application schemas `public` and `private`:
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

-- Prevent PostgreSQL's built-in PUBLIC EXECUTE default for new functions created by `postgres`
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 6b. Role `supabase_admin` in application schemas `public` and `private` ONLY:
DO $$
DECLARE
  v_can_alter_supabase_admin boolean := false;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'supabase_admin') THEN
    SELECT (r.rolsuper OR pg_catalog.pg_has_role(current_user, 'supabase_admin', 'MEMBER'))
      INTO v_can_alter_supabase_admin
    FROM pg_catalog.pg_roles AS r
    WHERE r.rolname = current_user;

    IF v_can_alter_supabase_admin THEN
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM service_role';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA private REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA private REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA private REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role';
      EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC';
      RAISE NOTICE 'Phase 1 v2.2: Successfully locked down default privileges for BOTH postgres and supabase_admin in schemas public and private.';
    ELSE
      RAISE NOTICE 'Phase 1 v2.2 NOTICE: current_user (%) is not a member of supabase_admin. postgres default privileges were locked down, but supabase_admin default privileges in schemas public/private require a supabase_admin-privileged pass.', current_user;
    END IF;
  END IF;
END $$;


-- ============================================================================
-- 7. FAIL-CLOSED POSTCHECK ASSERTIONS
--    Automatically rolls back the entire transaction if ANY security invariant
--    or required application access check fails (on all 24 core tables AND any
--    present optional tables, including explicit PG 17 MAINTAIN verification).
-- ============================================================================
DO $$
BEGIN
  -- Assert 1: ZERO TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN for anon, authenticated, or service_role on ANY public table
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
    CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
    CROSS JOIN (VALUES ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) AS p(priv)
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND pg_catalog.has_table_privilege(r.role_name, c.oid, p.priv)
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: anon, authenticated, or service_role still holds TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN on a public table.';
  END IF;

  -- Assert 2: ZERO anon privileges (including MAINTAIN) on all 15 core private/internal tables + any present optional private tables
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      -- 15 Core private/internal tables (always present)
      ('public.admin_profiles'), ('public.media_library'),
      ('public.learn_more_drafts'),
      ('public.orders'), ('public.order_items'), ('public.order_trade_ins'),
      ('public.order_activity_events'), ('public.order_action_logs'),
      ('public.service_requests'), ('public.promotion_redemptions'),
      ('public.order_inventory_reservations'), ('public.order_promotion_reservations'),
      ('public.order_request_idempotency'), ('public.order_request_line_context'),
      ('private.order_request_rate_limits'),
      -- 4 Optional private tables (checked when present)
      ('public.learn_more_revisions'), ('public.service_request_action_logs'),
      ('public.trade_in_requests'), ('public.device_requests')
    ) AS t(name)
    CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) AS p(priv)
    WHERE pg_catalog.to_regclass(t.name) IS NOT NULL
      AND pg_catalog.has_table_privilege('anon', t.name, p.priv)
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: anon still holds a direct privilege on a private table.';
  END IF;

  -- Assert 3: anon has SELECT ONLY (and ZERO write privileges) on all 9 core public tables + optional customer_reviews if present
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.products'), ('public.product_variants'), ('public.site_settings'),
      ('public.homepage_content'), ('public.site_faqs'), ('public.page_content'),
      ('public.storefront_content'), ('public.learn_more_published'),
      ('public.promotions'), ('public.customer_reviews')
    ) AS t(name)
    WHERE pg_catalog.to_regclass(t.name) IS NOT NULL
      AND (
        NOT pg_catalog.has_table_privilege('anon', t.name, 'SELECT')
        OR pg_catalog.has_table_privilege('anon', t.name, 'INSERT')
        OR pg_catalog.has_table_privilege('anon', t.name, 'UPDATE')
        OR pg_catalog.has_table_privilege('anon', t.name, 'DELETE')
      )
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: anon privileges on a public table deviate from SELECT-only.';
  END IF;

  -- Assert 4: Migration 033 internal tables & private rate-limit table retain ZERO privileges (including MAINTAIN) for anon/authenticated/service_role
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.order_inventory_reservations'),
      ('public.order_promotion_reservations'),
      ('public.order_request_idempotency'),
      ('public.order_request_line_context'),
      ('private.order_request_rate_limits')
    ) AS t(name)
    CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
    CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) AS p(priv)
    WHERE pg_catalog.has_table_privilege(r.role_name, t.name, p.priv)
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: an internal reservation/idempotency/rate-limit table granted unexpected privileges.';
  END IF;

  -- Assert 5: Audit log immutability for authenticated (core order_action_logs + optional learn_more_revisions & service_request_action_logs)
  IF pg_catalog.has_table_privilege('authenticated', 'public.order_action_logs', 'UPDATE')
     OR pg_catalog.has_table_privilege('authenticated', 'public.order_action_logs', 'DELETE')
     OR (
       pg_catalog.to_regclass('public.learn_more_revisions') IS NOT NULL
       AND (
         pg_catalog.has_table_privilege('authenticated', 'public.learn_more_revisions', 'UPDATE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.learn_more_revisions', 'DELETE')
       )
     )
     OR (
       pg_catalog.to_regclass('public.service_request_action_logs') IS NOT NULL
       AND (
         pg_catalog.has_table_privilege('authenticated', 'public.service_request_action_logs', 'INSERT')
         OR pg_catalog.has_table_privilege('authenticated', 'public.service_request_action_logs', 'UPDATE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.service_request_action_logs', 'DELETE')
       )
     ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: an audit/revision log still grants unauthorized write privileges to authenticated.';
  END IF;

  -- Assert 6: Required Admin operational allowlist remains intact (core + present optional legacy tables)
  IF NOT pg_catalog.has_table_privilege('authenticated', 'public.admin_profiles', 'SELECT')
     OR NOT pg_catalog.has_column_privilege('authenticated', 'public.admin_profiles', 'email', 'UPDATE')
     OR pg_catalog.has_column_privilege('authenticated', 'public.admin_profiles', 'role', 'UPDATE')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.orders', 'SELECT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.orders', 'DELETE')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.order_items', 'SELECT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.order_items', 'DELETE')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.service_requests', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.service_requests', 'INSERT')
     OR NOT pg_catalog.has_column_privilege('authenticated', 'public.service_requests', 'status', 'UPDATE')
     OR NOT pg_catalog.has_column_privilege('authenticated', 'public.service_requests', 'admin_notes', 'UPDATE')
     OR pg_catalog.has_table_privilege('authenticated', 'public.service_requests', 'DELETE') THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: required core Admin operational privileges deviate from allowlist.';
  END IF;

  IF (
       pg_catalog.to_regclass('public.trade_in_requests') IS NOT NULL
       AND (
         NOT pg_catalog.has_table_privilege('authenticated', 'public.trade_in_requests', 'SELECT')
         OR NOT pg_catalog.has_column_privilege('authenticated', 'public.trade_in_requests', 'status', 'UPDATE')
         OR NOT pg_catalog.has_column_privilege('authenticated', 'public.trade_in_requests', 'admin_notes', 'UPDATE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.trade_in_requests', 'DELETE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.trade_in_requests', 'INSERT')
       )
     )
     OR (
       pg_catalog.to_regclass('public.device_requests') IS NOT NULL
       AND (
         NOT pg_catalog.has_table_privilege('authenticated', 'public.device_requests', 'SELECT')
         OR NOT pg_catalog.has_column_privilege('authenticated', 'public.device_requests', 'status', 'UPDATE')
         OR NOT pg_catalog.has_column_privilege('authenticated', 'public.device_requests', 'admin_notes', 'UPDATE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.device_requests', 'DELETE')
         OR pg_catalog.has_table_privilege('authenticated', 'public.device_requests', 'INSERT')
       )
     ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: optional legacy inquiry table privileges deviate from allowlist.';
  END IF;

  -- Assert 7: ZERO anon or PUBLIC EXECUTE on any admin_* or CMS publish/rollback or auth helper function
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (p.proname LIKE 'admin_%' OR p.proname IN ('publish_learn_more_page', 'rollback_learn_more_revision', 'is_admin', 'is_owner'))
      AND (
        pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        OR EXISTS (
          SELECT 1
          FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS a
          WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
        )
      )
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: PUBLIC or anon retains EXECUTE on an Admin/auth RPC.';
  END IF;

  -- Assert 7b: Internal pure helper `compute_order_financials` has ZERO client/service_role EXECUTE
  IF pg_catalog.to_regprocedure('public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)') IS NOT NULL
     AND (
       pg_catalog.has_function_privilege('anon', 'public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)', 'EXECUTE')
       OR pg_catalog.has_function_privilege('authenticated', 'public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)', 'EXECUTE')
       OR pg_catalog.has_function_privilege('service_role', 'public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)', 'EXECUTE')
       OR EXISTS (
         SELECT 1
         FROM pg_catalog.pg_proc AS p
         CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS a
         WHERE p.oid = 'public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)'::regprocedure
           AND a.grantee = 0 AND a.privilege_type = 'EXECUTE'
       )
     ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: compute_order_financials retains unnecessary direct client EXECUTE.';
  END IF;

  -- Assert 8: authenticated retains EXECUTE on all existing Admin/auth RPCs; anon & authenticated retain EXECUTE on all 6 storefront RPCs
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (p.proname LIKE 'admin_%' OR p.proname IN ('publish_learn_more_page', 'rollback_learn_more_revision', 'is_admin', 'is_owner'))
      AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: an Admin RPC lost EXECUTE for authenticated.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.create_order_request(jsonb,jsonb,text)'),
      ('public.submit_service_request(text,text,text,jsonb,uuid,text)'),
      ('public.get_customer_order_tracking(text,text)'),
      ('public.customer_respond_to_trade_in_offer(text,text,text,text)'),
      ('public.increment_promotion_view(text)'),
      ('public.increment_promotion_click(text)')
    ) AS f(sig)
    WHERE pg_catalog.to_regprocedure(f.sig) IS NOT NULL
      AND (
        NOT pg_catalog.has_function_privilege('anon', f.sig, 'EXECUTE')
        OR NOT pg_catalog.has_function_privilege('authenticated', f.sig, 'EXECUTE')
      )
  ) THEN
    RAISE EXCEPTION 'Phase 1 v2.2 postcheck FAILED: a required public storefront RPC lost EXECUTE for anon or authenticated.';
  END IF;
END $$;

-- Reload PostgREST schema cache cleanly on commit
NOTIFY pgrst, 'reload schema';

COMMIT;


-- ============================================================================
-- COMMENTED EMERGENCY TARGETED ROLLBACK REFERENCE (DO NOT UNCOMMENT FOR APPLY)
-- Restore ONLY an impacted functional grant if an unexpected regression occurs.
-- NEVER re-grant TRUNCATE or MAINTAIN to anon!
-- ============================================================================
-- BEGIN;
-- -- Example 1: Restore broad authenticated DML on a specific table if needed:
-- -- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.<table_name> TO authenticated;
--
-- -- Example 2: Restore DELETE on public.orders/order_items/service_requests for authenticated if a legacy caller requires it:
-- -- GRANT DELETE ON TABLE public.orders, public.order_items, public.service_requests TO authenticated;
--
-- -- Example 3: Restore broader authenticated UPDATE/INSERT/DELETE on public.admin_profiles if needed:
-- -- GRANT INSERT, UPDATE, DELETE ON TABLE public.admin_profiles TO authenticated;
--
-- -- Example 4: Restore authenticated default privileges for postgres in public (only if blocking an external tool):
-- -- ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
-- --   GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
-- -- ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
-- --   GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
-- -- ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
-- --   GRANT EXECUTE ON FUNCTIONS TO authenticated;
--
-- -- NOTIFY pgrst, 'reload schema';
-- COMMIT;
