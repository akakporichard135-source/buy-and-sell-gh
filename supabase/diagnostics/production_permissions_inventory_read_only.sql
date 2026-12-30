-- Buy & Sell GH Production permissions inventory.
-- READ-ONLY: every executable statement below is a SELECT/CTE over PostgreSQL
-- catalogs or read-only privilege-introspection functions. Do not append writes.
-- Run statements individually in Supabase SQL Editor and save each result set.

-- 1. PostgreSQL version and server version number.
SELECT pg_catalog.version() AS postgres_version,
       pg_catalog.current_setting('server_version_num') AS server_version_num;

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

-- 3. Direct ACL entries on public tables and partitioned tables.
-- acl_source distinguishes an explicit relacl from PostgreSQL's implicit
-- owner ACL when relacl is NULL. PUBLIC appears as grantee_oid 0.
SELECT n.nspname AS schema_name,
       c.relname AS object_name,
       CASE c.relkind WHEN 'p' THEN 'partitioned table' ELSE 'table' END AS object_type,
       pg_catalog.pg_get_userbyid(c.relowner) AS owner_name,
       c.relacl IS NOT NULL AS has_explicit_acl,
       CASE WHEN c.relacl IS NULL THEN 'implicit PostgreSQL owner ACL'
            ELSE 'stored object ACL'
       END AS acl_source,
       acl.grantee AS grantee_oid,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(acl.grantee)
       END AS grantee,
       pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
       acl.privilege_type,
       acl.is_grantable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))
) AS acl
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
ORDER BY c.relname, grantee, acl.privilege_type;

-- 4. Effective table-level privileges for anon/authenticated/service_role.
-- These include inherited role privileges. They are SQL privileges, not row
-- visibility: RLS is reported separately in statement 11. MAINTAIN is checked
-- only on PostgreSQL 17+, avoiding an unsupported privilege-name error earlier.
SELECT n.nspname AS schema_name,
       c.relname AS table_name,
       r.rolname AS checked_role,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'SELECT') AS can_select,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'INSERT') AS can_insert,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'UPDATE') AS can_update,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'DELETE') AS can_delete,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'TRUNCATE') AS can_truncate,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'REFERENCES') AS can_references,
       pg_catalog.has_table_privilege(r.rolname, c.oid, 'TRIGGER') AS can_trigger,
       CASE WHEN pg_catalog.current_setting('server_version_num')::integer >= 170000
            THEN pg_catalog.has_table_privilege(r.rolname, c.oid, 'MAINTAIN')
            ELSE NULL
       END AS can_maintain,
       pg_catalog.current_setting('server_version_num')::integer >= 170000
         AS maintain_check_supported
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN pg_catalog.pg_roles AS r
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND r.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY c.relname, r.rolname;

-- 5. Explicit column-level ACL entries on public table columns.
-- Effective column privileges are included so table-level grants are visible
-- as well. PUBLIC is represented only as an ACL grantee, not a SQL role lookup.
SELECT n.nspname AS schema_name,
       c.relname AS table_name,
       a.attname AS column_name,
       acl.grantee AS grantee_oid,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(acl.grantee)
       END AS direct_grantee,
       pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
       acl.privilege_type AS direct_column_privilege,
       acl.is_grantable AS direct_grantable,
       r.rolname AS checked_role,
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'SELECT') AS can_select,
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'INSERT') AS can_insert,
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'UPDATE') AS can_update,
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'REFERENCES') AS can_references
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
CROSS JOIN pg_catalog.pg_roles AS r
LEFT JOIN LATERAL pg_catalog.aclexplode(a.attacl) AS acl ON true
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND a.attnum > 0
  AND NOT a.attisdropped
  AND r.rolname IN ('anon', 'authenticated', 'service_role')
  AND (a.attacl IS NOT NULL OR
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'SELECT') OR
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'INSERT') OR
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'UPDATE') OR
       pg_catalog.has_column_privilege(r.rolname, c.oid, a.attnum, 'REFERENCES'))
ORDER BY c.relname, a.attnum, r.rolname, direct_grantee;

-- 6. Direct ACL entries on public sequences.
SELECT n.nspname AS schema_name,
       c.relname AS sequence_name,
       pg_catalog.pg_get_userbyid(c.relowner) AS owner_name,
       c.relacl IS NOT NULL AS has_explicit_acl,
       CASE WHEN c.relacl IS NULL THEN 'implicit PostgreSQL owner ACL'
            ELSE 'stored object ACL'
       END AS acl_source,
       acl.grantee AS grantee_oid,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(acl.grantee)
       END AS grantee,
       pg_catalog.pg_get_userbyid(acl.grantor) AS grantor,
       acl.privilege_type,
       acl.is_grantable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(c.relacl, pg_catalog.acldefault('S', c.relowner))
) AS acl
WHERE n.nspname = 'public'
  AND c.relkind = 'S'
ORDER BY c.relname, grantee, acl.privilege_type;

-- 7. Effective sequence privileges for anon/authenticated/service_role.
SELECT n.nspname AS schema_name,
       c.relname AS sequence_name,
       r.rolname AS checked_role,
       pg_catalog.has_sequence_privilege(r.rolname, c.oid, 'USAGE') AS can_use,
       pg_catalog.has_sequence_privilege(r.rolname, c.oid, 'SELECT') AS can_select,
       pg_catalog.has_sequence_privilege(r.rolname, c.oid, 'UPDATE') AS can_update
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN pg_catalog.pg_roles AS r
WHERE n.nspname = 'public'
  AND c.relkind = 'S'
  AND r.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY c.relname, r.rolname;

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

-- 9. Role memberships. This shows grant edges, not application data.
SELECT granted.rolname AS granted_role,
       member.rolname AS member_role,
       pg_catalog.pg_get_userbyid(m.grantor) AS grantor,
       m.admin_option
FROM pg_catalog.pg_auth_members AS m
JOIN pg_catalog.pg_roles AS granted ON granted.oid = m.roleid
JOIN pg_catalog.pg_roles AS member ON member.oid = m.member
ORDER BY granted.rolname, member.rolname;

-- 10. Owners of public relations and functions/procedures.
SELECT 'relation'::text AS object_kind,
       n.nspname AS schema_name,
       c.relname AS object_name,
       CASE c.relkind
         WHEN 'r' THEN 'table'
         WHEN 'p' THEN 'partitioned table'
         WHEN 'v' THEN 'view'
         WHEN 'm' THEN 'materialized view'
         WHEN 'S' THEN 'sequence'
         WHEN 'f' THEN 'foreign table'
         ELSE c.relkind::text
       END AS object_type,
       pg_catalog.pg_get_userbyid(c.relowner) AS owner_name
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
UNION ALL
SELECT 'function/procedure',
       n.nspname,
       pg_catalog.format('%I(%s)', p.proname,
         pg_catalog.pg_get_function_identity_arguments(p.oid)),
       CASE p.prokind WHEN 'p' THEN 'procedure' ELSE 'function' END,
       pg_catalog.pg_get_userbyid(p.proowner)
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY object_kind, object_name;

-- 11. RLS state and policies on public tables. Expressions are returned raw
-- from pg_get_expr; this statement reports policy metadata, not effective rows.
SELECT n.nspname AS schema_name,
       c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls,
       p.polname AS policy_name,
       CASE p.polcmd
         WHEN 'r' THEN 'SELECT'
         WHEN 'a' THEN 'INSERT'
         WHEN 'w' THEN 'UPDATE'
         WHEN 'd' THEN 'DELETE'
         WHEN '*' THEN 'ALL'
         ELSE p.polcmd::text
       END AS policy_command,
       p.polpermissive AS permissive_policy,
       COALESCE((
         SELECT pg_catalog.string_agg(
           CASE WHEN role_oid = 0 THEN 'PUBLIC'
                ELSE pg_catalog.pg_get_userbyid(role_oid)
           END, ', ' ORDER BY role_oid
         )
         FROM pg_catalog.unnest(p.polroles) AS pr(role_oid)
       ), '(no policy)') AS policy_roles,
       pg_catalog.pg_get_expr(p.polqual, p.polrelid) AS using_expression,
       pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) AS with_check_expression
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
LEFT JOIN pg_catalog.pg_policy AS p ON p.polrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
ORDER BY c.relname, p.polname;

-- 12. Administrative RPCs (name prefix admin_) that PUBLIC or anon can execute.
-- PUBLIC execution is checked through ACL grantee OID 0; anon effective access
-- also includes inherited and PUBLIC grants. Function bodies are not displayed.
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_catalog.format('%I.%I(%s)', n.nspname, p.proname,
         pg_catalog.pg_get_function_identity_arguments(p.oid)) AS exact_signature,
       pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
       p.prosecdef AS security_definer,
       p.proconfig AS function_settings,
       EXISTS (
         SELECT 1
         FROM pg_catalog.aclexplode(
           COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
         ) AS a
         WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
       ) AS public_execute_effective,
       CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
            THEN pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') END AS anon_execute_effective,
       p.proacl IS NOT NULL AS has_explicit_acl
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND pg_catalog.left(p.proname, 6) = 'admin_'
  AND (
    EXISTS (
      SELECT 1
      FROM pg_catalog.aclexplode(
        COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
      ) AS a
      WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
    )
    OR (EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
        AND pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE'))
  )
ORDER BY p.proname, exact_signature;
