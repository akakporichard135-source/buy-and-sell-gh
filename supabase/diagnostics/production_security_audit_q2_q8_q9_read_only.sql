-- ============================================================================
-- Buy & Sell GH — Production Security Audit SQL Editor Script (Queries #2, #8, #9 + Companions)
-- ============================================================================
-- STRICTLY READ-ONLY:
-- - Contains ONLY SELECT / WITH ... SELECT statements over PostgreSQL pg_catalog
--   views and read-only catalog introspection functions.
-- - Contains ZERO write, DDL, or permission-changing statements (no INSERT,
--   UPDATE, DELETE, ALTER, DROP, CREATE, GRANT, REVOKE, TRUNCATE, DO, or CALL).
-- - Excludes all role password hashes, secrets, credentials, and customer data
--   (never reads rolpassword, pg_authid, pg_shadow, or application tables).
--
-- SOURCE BASELINE:
-- - Derived from supabase/diagnostics/production_permissions_inventory_read_only.sql.
-- - Queries #2, #8, and #9 are preserved verbatim without altering their logic.
-- - Adds two read-only companion queries (#8B and #9B) to inspect live function
--   definitions (internal authorization checks) and safe pg_roles attributes.
--
-- HOW TO RUN IN SUPABASE SQL EDITOR:
-- - Supabase SQL Editor displays only the final result grid when multiple
--   SELECT statements run at once. Highlight and execute each numbered section
--   individually (1 through 5) and export/save each result set.
-- ============================================================================


-- ============================================================================
-- SECTION 1 — QUERY #2 (ORIGINAL — UNCHANGED)
-- Purpose: Inspect explicit default privileges (pg_default_acl) for postgres,
--          supabase_admin, public-schema object owners, and roles with CREATE
--          on schema public across GLOBAL and SCHEMA scopes for tables,
--          sequences, and functions (showing PUBLIC, anon, authenticated,
--          service_role, and any other grantees).
-- Verifies:
--   1. Exact creator roles (postgres vs supabase_admin) owning permissive
--      default ACLs for future tables, sequences, and functions.
--   2. Whether missing pg_default_acl rows fall back to PostgreSQL built-in
--      defaults (notably PUBLIC EXECUTE on newly created functions).
--   3. Exact ALTER DEFAULT PRIVILEGES scope required for Phase 1 remediation.
-- ============================================================================

-- 2. Explicit default ACLs for likely public-schema object creators.
-- Includes postgres, supabase_admin, public-schema object owners, and roles
-- with effective CREATE on schema public. A missing pg_default_acl row means
-- PostgreSQL's built-in defaults apply for that role/object-type/scope.
WITH public_schema AS (
  SELECT n.oid, n.nspname
  FROM pg_catalog.pg_namespace AS n
  WHERE n.nspname = 'public'
),
role_candidates AS (
  SELECT r.oid AS role_oid, r.rolname AS role_name, 'named role'::text AS reason
  FROM pg_catalog.pg_roles AS r
  WHERE r.rolname IN ('postgres', 'supabase_admin')
  UNION ALL
  SELECT c.relowner, pg_catalog.pg_get_userbyid(c.relowner), 'owns public relation'::text
  FROM pg_catalog.pg_class AS c
  JOIN public_schema AS s ON s.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
  UNION ALL
  SELECT p.proowner, pg_catalog.pg_get_userbyid(p.proowner), 'owns public function/procedure'::text
  FROM pg_catalog.pg_proc AS p
  JOIN public_schema AS s ON s.oid = p.pronamespace
  UNION ALL
  SELECT d.defaclrole, pg_catalog.pg_get_userbyid(d.defaclrole), 'has explicit default ACL'::text
  FROM pg_catalog.pg_default_acl AS d
  UNION ALL
  SELECT r.oid, r.rolname, 'has effective CREATE on public schema'::text
  FROM pg_catalog.pg_roles AS r
  CROSS JOIN public_schema AS s
  WHERE pg_catalog.has_schema_privilege(r.oid, s.oid, 'CREATE')
),
roles AS (
  SELECT role_oid, role_name,
         pg_catalog.string_agg(DISTINCT reason, ', ' ORDER BY reason) AS candidate_basis
  FROM role_candidates
  GROUP BY role_oid, role_name
),
object_types AS (
  SELECT * FROM (VALUES
    ('r'::"char", 'tables'),
    ('S'::"char", 'sequences'),
    ('f'::"char", 'functions')
  ) AS x(object_type_code, object_type_name)
),
scopes AS (
  SELECT 0::oid AS schema_oid, 'GLOBAL'::text AS scope_type, NULL::name AS schema_name
  UNION ALL
  SELECT n.oid, 'SCHEMA'::text, n.nspname
  FROM pg_catalog.pg_namespace AS n
)
SELECT roles.role_name AS object_creator_role,
       roles.candidate_basis,
       scopes.scope_type,
       scopes.schema_name,
       object_types.object_type_name,
       CASE WHEN d.defaclrole IS NULL
            THEN 'no explicit pg_default_acl row; built-in defaults apply'
            ELSE 'explicit pg_default_acl row'
       END AS default_acl_source,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            WHEN acl.grantee IS NULL THEN NULL
            ELSE pg_catalog.pg_get_userbyid(acl.grantee)
       END AS grantee,
       CASE WHEN acl.grantor IS NULL THEN NULL
            ELSE pg_catalog.pg_get_userbyid(acl.grantor)
       END AS grantor,
       acl.privilege_type,
       acl.is_grantable
FROM roles
CROSS JOIN scopes
CROSS JOIN object_types
LEFT JOIN pg_catalog.pg_default_acl AS d
  ON d.defaclrole = roles.role_oid
 AND d.defaclnamespace = scopes.schema_oid
 AND d.defaclobjtype = object_types.object_type_code
LEFT JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS acl ON true
ORDER BY roles.role_name, scopes.scope_type, scopes.schema_name,
         object_types.object_type_name, grantee, acl.privilege_type;


-- ============================================================================
-- SECTION 2 — QUERY #8 (ORIGINAL — UNCHANGED)
-- Purpose: Inventory every function/procedure in schema public, showing exact
--          signature, owner, SECURITY DEFINER flag, proconfig (search_path),
--          stored/implicit ACL entries (including PUBLIC grantee OID 0), and
--          effective EXECUTE privilege for anon, authenticated, and service_role.
-- Verifies:
--   1. Which admin_*, internal/order-management, storefront, service-request,
--      and trade-in RPCs actually exist in live Production.
--   2. Whether PUBLIC or anon currently holds effective EXECUTE on any
--      admin_*, CMS publish/rollback, or internal helper function.
--   3. Whether all SECURITY DEFINER functions configure search_path = ''.
-- ============================================================================

-- 8. Function/procedure signatures, owners, security settings, direct ACLs,
-- and effective EXECUTE for anon/authenticated/service_role. PUBLIC is derived
-- from the ACL (grantee OID 0); has_function_privilege is never called as PUBLIC.
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_catalog.format('%I.%I(%s)', n.nspname, p.proname,
         pg_catalog.pg_get_function_identity_arguments(p.oid)) AS exact_signature,
       pg_catalog.pg_get_function_result(p.oid) AS return_type,
       pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       p.proacl IS NOT NULL AS has_explicit_acl,
       CASE WHEN p.proacl IS NULL THEN 'implicit PostgreSQL function ACL'
            ELSE 'stored function ACL'
       END AS acl_source,
       acl.grantee AS grantee_oid,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(acl.grantee)
       END AS direct_grantee,
       pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
       acl.privilege_type AS direct_privilege,
       acl.is_grantable AS direct_grantable,
       CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
            THEN pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') END AS anon_can_execute_effectively,
       CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated')
            THEN pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') END AS authenticated_can_execute_effectively,
       CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role')
            THEN pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE') END AS service_role_can_execute_effectively
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
) AS acl
WHERE n.nspname = 'public'
ORDER BY p.proname, exact_signature, direct_grantee;


-- ============================================================================
-- SECTION 3 — COMPANION QUERY #8B (READ-ONLY FUNCTION DEFINITIONS)
-- Purpose: Retrieve actual live Production function definitions via
--          pg_catalog.pg_get_functiondef(p.oid) and prosrc MD5 fingerprints
--          for all Buy & Sell GH application functions/procedures in BOTH
--          the public and private schemas (excluding extension-owned functions
--          and aggregate/window stubs).
-- Verifies:
--   1. Exact internal authorization guards inside every admin_* RPC (confirming
--      whether live Production still has any repo-level 021/024/025 auth bugs
--      or already enforces strict AAL2 + public.is_admin() checks).
--   2. Whether admin_* RPCs derive actor identity from auth.uid() or still
--      trust caller-supplied p_actor_id.
--   3. Exact live implementation of public storefront RPCs (create_order_request,
--      submit_service_request, get_customer_order_tracking,
--      customer_respond_to_trade_in_offer, increment_promotion_view/click),
--      order-inventory internals, service-request RPCs, trade-in RPCs,
--      auth/trigger helpers (is_admin, is_owner, set_updated_at), and any
--      helper functions/procedures stored in schema private.
-- ============================================================================

SELECT n.nspname AS schema_name,
       CASE
         WHEN p.proname LIKE 'admin_%' THEN 'admin_rpc'
         WHEN p.proname IN (
           'create_order_request',
           'submit_service_request',
           'get_customer_order_tracking',
           'customer_respond_to_trade_in_offer',
           'increment_promotion_view',
           'increment_promotion_click'
         ) THEN 'public_storefront_rpc'
         WHEN p.proname IN (
           'create_order_request_validated',
           'enforce_order_request_rate_limit',
           'order_confirmation_json',
           'order_confirmation_with_variant_snapshot',
           'compute_order_financials',
           'generate_order_reference',
           'generate_trade_in_reference',
           'generate_handover_reference',
           'reserve_order_inventory_line',
           'release_order_inventory',
           'rereserve_order_inventory',
           'consume_order_inventory',
           'manage_order_inventory_reservations',
           'attach_order_item_variant_snapshot',
           'protect_order_item_immutable_snapshot',
           'promotion_line_is_eligible',
           'promotion_resolve_item_discount'
         ) THEN 'internal_order_and_inventory'
         WHEN p.proname IN (
           'publish_learn_more_page',
           'rollback_learn_more_revision'
         ) THEN 'admin_cms_rpc'
         WHEN p.proname IN (
           'is_admin',
           'is_owner',
           'set_updated_at'
         ) THEN 'auth_helper_or_trigger'
         WHEN n.nspname = 'private' THEN 'private_schema_function'
         ELSE 'other_public_function'
       END AS function_category,
       p.proname AS function_name,
       pg_catalog.format('%I.%I(%s)', n.nspname, p.proname,
         pg_catalog.pg_get_function_identity_arguments(p.oid)) AS exact_signature,
       pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       pg_catalog.md5(p.prosrc) AS prosrc_md5,
       pg_catalog.pg_get_functiondef(p.oid) AS function_definition
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'private')
  AND p.prokind IN ('f', 'p')
  AND NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_depend AS dep
    WHERE dep.classid = 'pg_catalog.pg_proc'::pg_catalog.regclass
      AND dep.objid = p.oid
      AND dep.deptype = 'e'
  )
ORDER BY function_category, n.nspname, p.proname, exact_signature;


-- ============================================================================
-- SECTION 4 — QUERY #9 (ORIGINAL — UNCHANGED)
-- Purpose: Inspect PostgreSQL role membership grant edges (pg_auth_members).
-- Verifies:
--   1. Exact role inheritance graph (e.g., whether authenticator inherits
--      anon/authenticated/service_role, and whether postgres holds membership
--      in supabase_admin or vice versa).
--   2. Whether anon or authenticated unexpectedly inherits any privileged role.
--   3. Whether role postgres has permission to run ALTER DEFAULT PRIVILEGES
--      FOR ROLE supabase_admin in Phase 1.
-- ============================================================================

-- 9. Role memberships. This shows grant edges, not application data.
SELECT granted.rolname AS granted_role,
       member.rolname AS member_role,
       pg_catalog.pg_get_userbyid(m.grantor) AS grantor,
       m.admin_option
FROM pg_catalog.pg_auth_members AS m
JOIN pg_catalog.pg_roles AS granted ON granted.oid = m.roleid
JOIN pg_catalog.pg_roles AS member ON member.oid = m.member
ORDER BY granted.rolname, member.rolname;


-- ============================================================================
-- SECTION 5 — COMPANION QUERY #9B (READ-ONLY ROLE ATTRIBUTES — NO CREDENTIALS)
-- Purpose: Inspect safe PostgreSQL role attributes from pg_catalog.pg_roles
--          for anon, authenticated, service_role, authenticator, postgres,
--          and supabase_admin. Explicitly omits rolpassword and never queries
--          pg_authid or pg_shadow.
-- Verifies:
--   1. anon and authenticated have rolsuper = false, rolbypassrls = false,
--      rolcreaterole = false, rolcreatedb = false, and rolcanlogin = false.
--   2. service_role has rolbypassrls = true (confirming why service_role
--      privileges must remain restricted on private internal tables).
--   3. authenticator has rolcanlogin = true and rolinherit = false (standard
--      PostgREST SET ROLE switching posture).
--   4. postgres vs supabase_admin superuser/bypassrls capabilities prior to
--      Phase 1 execution.
-- ============================================================================

SELECT r.rolname AS role_name,
       r.rolsuper AS is_superuser,
       r.rolinherit AS inherits_privileges,
       r.rolcreaterole AS can_create_role,
       r.rolcreatedb AS can_create_db,
       r.rolcanlogin AS can_login,
       r.rolreplication AS has_replication,
       r.rolbypassrls AS bypasses_rls,
       r.rolconnlimit AS connection_limit,
       r.rolvaliduntil AS valid_until,
       r.rolconfig AS role_session_config
FROM pg_catalog.pg_roles AS r
WHERE r.rolname IN (
  'anon',
  'authenticated',
  'service_role',
  'authenticator',
  'postgres',
  'supabase_admin'
)
ORDER BY r.rolname;
