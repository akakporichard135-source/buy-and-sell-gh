-- Restore the public catalogue boundary broadened by Migration 028.
-- This migration changes only two SELECT policies. It does not change table
-- grants, administrator policies, product data, variants, or is_admin().
-- Apply only after reviewing the preflight report in a disposable project.
BEGIN;

DO $migration_preflight$
DECLARE
  v_products oid := pg_catalog.to_regclass('public.products');
  v_variants oid := pg_catalog.to_regclass('public.product_variants');
  v_anon oid;
  v_authenticated oid;
  v_admin record;
  v_owner record;
BEGIN
  IF v_products IS NULL OR v_variants IS NULL THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: products or product_variants is missing';
  END IF;

  SELECT oid INTO v_anon FROM pg_catalog.pg_roles WHERE rolname = 'anon';
  SELECT oid INTO v_authenticated FROM pg_catalog.pg_roles WHERE rolname = 'authenticated';
  IF v_anon IS NULL OR v_authenticated IS NULL THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: Supabase anon/authenticated roles are missing';
  END IF;

  IF NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class
        WHERE oid = v_products AND relrowsecurity AND NOT relforcerowsecurity
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class
        WHERE oid = v_variants AND relrowsecurity AND NOT relforcerowsecurity
     ) THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: both tables must have RLS enabled and FORCE RLS disabled';
  END IF;

  -- The variant policy checks its parent through the same public products
  -- table. Keep the existing SELECT grants; fail closed if they are absent.
  IF NOT pg_catalog.has_table_privilege('anon', 'public.products', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.products', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('anon', 'public.product_variants', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.product_variants', 'SELECT') THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: existing storefront SELECT grants are not effective';
  END IF;

  SELECT r.rolname AS owner_name,
         p.prosecdef AS security_definer,
         p.prorettype = 'boolean'::pg_catalog.regtype AS returns_boolean,
         l.lanname AS language_name,
         pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_md5,
         pg_catalog.md5(p.prosrc) AS body_md5
    INTO v_admin
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
    JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
   WHERE p.oid = pg_catalog.to_regprocedure('public.is_admin()');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: public.is_admin() is missing';
  END IF;
  IF v_admin.owner_name <> 'postgres'
     OR NOT v_admin.security_definer
     OR NOT v_admin.returns_boolean
     OR v_admin.language_name <> 'sql'
     OR v_admin.definition_md5 <> '99564bcd7eda9502f58b7f6424229c69'
     OR v_admin.body_md5 <> 'f5e2c2501ea999116ead12b8e61ff7e5' THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: public.is_admin() does not match the reviewed AAL2 production baseline';
  END IF;

  IF NOT pg_catalog.has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: authenticated lacks the existing is_admin() execution privilege';
  END IF;

  -- The owner DELETE policy calls is_owner(), so pin its authorization body to
  -- the AAL2 implementation from Migration 012 as well. This function remains
  -- unchanged by this migration.
  SELECT pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
         p.prosecdef AS security_definer,
         p.prorettype = 'boolean'::pg_catalog.regtype AS returns_boolean,
         p.pronargs AS input_arg_count,
         l.lanname AS language_name,
         p.proconfig AS function_settings,
         pg_catalog.lower(pg_catalog.regexp_replace(p.prosrc, '\s+', '', 'g')) AS normalized_body
    INTO v_owner
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
   WHERE p.oid = pg_catalog.to_regprocedure('public.is_owner()');

  IF NOT FOUND
     OR v_owner.owner_name <> 'postgres'
     OR NOT v_owner.security_definer
     OR NOT v_owner.returns_boolean
     OR v_owner.input_arg_count <> 0
     OR v_owner.language_name <> 'sql'
     OR coalesce(pg_catalog.cardinality(v_owner.function_settings), 0) <> 1
     OR NOT coalesce('search_path=""' = ANY (v_owner.function_settings), false)
     OR v_owner.normalized_body NOT IN (
       'selectcoalesce(auth.jwt()->>''aal'',''aal1'')=''aal2''andexists(select1frompublic.admin_profileswhereuser_id=auth.uid()androle=''owner'');',
       'selectcoalesce(auth.jwt()->>''aal'',''aal1'')=''aal2''andexists(select1frompublic.admin_profileswhereuser_id=auth.uid()androle=''owner'')'
     ) THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: public.is_owner() does not match the reviewed AAL2 owner authorization from Migration 012';
  END IF;

  -- Match complete administrator policy metadata and expressions, not just
  -- a function-name marker. Policies are permissive and target authenticated
  -- only; the authorization expression must be exactly is_admin()/is_owner().
  IF (
    WITH policy_expressions AS (
      SELECT p.*,
        pg_catalog.replace(pg_catalog.lower(pg_catalog.regexp_replace(
          coalesce(pg_catalog.pg_get_expr(p.polqual, p.polrelid), ''), '\s+', '', 'g'
        )), 'public.', '') AS qual_norm,
        pg_catalog.replace(pg_catalog.lower(pg_catalog.regexp_replace(
          coalesce(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), ''), '\s+', '', 'g'
        )), 'public.', '') AS check_norm
      FROM pg_catalog.pg_policy AS p
      WHERE p.polrelid IN (v_products, v_variants)
        AND p.polname IN (
          'Admins can read all products',
          'Admins can insert products',
          'Admins can update products',
          'Owners can delete products',
          'Admins can manage product variants'
        )
    )
    SELECT count(*)
    FROM policy_expressions AS p
    WHERE p.polpermissive
      AND pg_catalog.cardinality(p.polroles) = 1
      AND v_authenticated = ANY (p.polroles)
      AND CASE p.polname
        WHEN 'Admins can read all products' THEN
          p.polrelid = v_products AND p.polcmd = 'r'
          AND p.qual_norm IN ('is_admin()', '(is_admin())') AND p.polwithcheck IS NULL
        WHEN 'Admins can insert products' THEN
          p.polrelid = v_products AND p.polcmd = 'a'
          AND p.polqual IS NULL AND p.check_norm IN ('is_admin()', '(is_admin())')
        WHEN 'Admins can update products' THEN
          p.polrelid = v_products AND p.polcmd = 'w'
          AND p.qual_norm IN ('is_admin()', '(is_admin())')
          AND p.check_norm IN ('is_admin()', '(is_admin())')
        WHEN 'Owners can delete products' THEN
          p.polrelid = v_products AND p.polcmd = 'd'
          AND p.qual_norm IN ('is_owner()', '(is_owner())') AND p.polwithcheck IS NULL
        WHEN 'Admins can manage product variants' THEN
          p.polrelid = v_variants AND p.polcmd = '*'
          AND p.qual_norm IN ('is_admin()', '(is_admin())')
          AND p.check_norm IN ('is_admin()', '(is_admin())')
        ELSE false
      END
  ) <> 5 THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: one or more complete administrator policy definitions differ from the reviewed baseline';
  END IF;

  -- Production baseline: exactly these two broad policies exist before this
  -- migration, each permissive SELECT to PUBLIC with USING (true).
  IF (
    SELECT count(*) FROM pg_catalog.pg_policy AS p
     WHERE p.polrelid = v_products
       AND p.polname = 'Public can read products'
       AND p.polcmd = 'r' AND p.polpermissive
       AND pg_catalog.cardinality(p.polroles) = 1
       AND 0::oid = ANY (p.polroles)
       AND pg_catalog.lower(pg_catalog.regexp_replace(
         coalesce(pg_catalog.pg_get_expr(p.polqual, p.polrelid), ''), '\s+', '', 'g'
       )) IN ('true', '(true)')
       AND p.polwithcheck IS NULL
  ) <> 1
     OR (
    SELECT count(*) FROM pg_catalog.pg_policy AS p
     WHERE p.polrelid = v_variants
       AND p.polname = 'Public can view product variants'
       AND p.polcmd = 'r' AND p.polpermissive
       AND pg_catalog.cardinality(p.polroles) = 1
       AND 0::oid = ANY (p.polroles)
       AND pg_catalog.lower(pg_catalog.regexp_replace(
         coalesce(pg_catalog.pg_get_expr(p.polqual, p.polrelid), ''), '\s+', '', 'g'
       )) IN ('true', '(true)')
       AND p.polwithcheck IS NULL
  ) <> 1 THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: existing public broad policies do not match the verified Production baseline';
  END IF;

  -- Permissive SELECT policies combine with OR. Abort if another permissive
  -- policy could broaden anon/authenticated reads beyond the reviewed names.
  IF EXISTS (
    SELECT 1
      FROM pg_catalog.pg_policy AS p
     WHERE p.polrelid IN (v_products, v_variants)
       AND p.polpermissive
       AND p.polcmd IN ('r', '*')
       AND (0::oid = ANY (p.polroles) OR v_anon = ANY (p.polroles) OR v_authenticated = ANY (p.polroles))
       AND NOT (
         (p.polrelid = v_products AND p.polname IN ('Public can read products', 'Admins can read all products'))
         OR
         (p.polrelid = v_variants AND p.polname IN ('Public can view product variants', 'Admins can manage product variants'))
       )
  ) THEN
    RAISE EXCEPTION 'Catalogue RLS preflight failed: an unreviewed permissive SELECT/ALL policy applies to anon or authenticated';
  END IF;
END;
$migration_preflight$;

-- Replace only the broad policies created by Migration 028.
DROP POLICY IF EXISTS "Public can read products" ON public.products;
CREATE POLICY "Public can read products"
ON public.products
FOR SELECT
TO anon, authenticated
USING (archived = false AND available = true);

DROP POLICY IF EXISTS "Public can view product variants" ON public.product_variants;
CREATE POLICY "Public can view product variants"
ON public.product_variants
FOR SELECT
TO anon, authenticated
USING (
  available = true
  AND EXISTS (
    SELECT 1
      FROM public.products AS p
     WHERE p.id = product_variants.product_id
       AND p.archived = false
       AND p.available = true
  )
);

DO $migration_postcheck$
DECLARE
  v_products oid := pg_catalog.to_regclass('public.products');
  v_variants oid := pg_catalog.to_regclass('public.product_variants');
  v_anon oid;
  v_authenticated oid;
  v_product_qual text;
  v_variant_qual text;
BEGIN
  SELECT oid INTO v_anon FROM pg_catalog.pg_roles WHERE rolname = 'anon';
  SELECT oid INTO v_authenticated FROM pg_catalog.pg_roles WHERE rolname = 'authenticated';

  SELECT pg_catalog.replace(
           pg_catalog.replace(
             pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual, p.polrelid), '\s+', '', 'g')),
             'public.', ''
           ),
           '"', ''
         )
    INTO v_product_qual
    FROM pg_catalog.pg_policy AS p
   WHERE p.polrelid = v_products AND p.polname = 'Public can read products'
     AND p.polcmd = 'r' AND p.polpermissive
     AND pg_catalog.cardinality(p.polroles) = 2
     AND v_anon = ANY (p.polroles) AND v_authenticated = ANY (p.polroles)
     AND NOT (0::oid = ANY (p.polroles)) AND p.polwithcheck IS NULL;

  IF v_product_qual IS NULL
     OR pg_catalog.regexp_replace(v_product_qual, '[()]', '', 'g') <> 'archived=falseandavailable=true' THEN
    RAISE EXCEPTION 'Catalogue RLS postcheck failed: the public product SELECT policy is not restricted to published, non-archived products';
  END IF;

  SELECT pg_catalog.replace(
           pg_catalog.replace(
             pg_catalog.replace(
               pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.pg_get_expr(p.polqual, p.polrelid), '\s+', '', 'g')),
               'public.', ''
             ),
             'product_variants.', ''
           ),
           '"', ''
         )
    INTO v_variant_qual
    FROM pg_catalog.pg_policy AS p
   WHERE p.polrelid = v_variants AND p.polname = 'Public can view product variants'
     AND p.polcmd = 'r' AND p.polpermissive
     AND pg_catalog.cardinality(p.polroles) = 2
     AND v_anon = ANY (p.polroles) AND v_authenticated = ANY (p.polroles)
     AND NOT (0::oid = ANY (p.polroles)) AND p.polwithcheck IS NULL;

  IF v_variant_qual IS NULL
     OR pg_catalog.regexp_replace(v_variant_qual, '[()]', '', 'g') NOT IN (
       'available=trueandexistsselect1fromproductsaspwherep.id=product_idandp.archived=falseandp.available=true',
       'available=trueandexistsselect1fromproductspwherep.id=product_idandp.archived=falseandp.available=true'
     ) THEN
    RAISE EXCEPTION 'Catalogue RLS postcheck failed: public variants are not restricted by availability and public parent visibility';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.pg_policy AS p
     WHERE p.polrelid IN (v_products, v_variants)
       AND p.polpermissive
       AND p.polcmd IN ('r', '*')
       AND (0::oid = ANY (p.polroles) OR v_anon = ANY (p.polroles) OR v_authenticated = ANY (p.polroles))
       AND NOT (
         (p.polrelid = v_products AND p.polname IN ('Public can read products', 'Admins can read all products'))
         OR
         (p.polrelid = v_variants AND p.polname IN ('Public can view product variants', 'Admins can manage product variants'))
       )
  ) THEN
    RAISE EXCEPTION 'Catalogue RLS postcheck failed: an unreviewed permissive SELECT/ALL policy still applies to anon or authenticated';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid = v_products AND relrowsecurity AND NOT relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid = v_variants AND relrowsecurity AND NOT relforcerowsecurity)
     OR (
       WITH policy_expressions AS (
         SELECT p.*,
           pg_catalog.replace(pg_catalog.lower(pg_catalog.regexp_replace(
             coalesce(pg_catalog.pg_get_expr(p.polqual, p.polrelid), ''), '\s+', '', 'g'
           )), 'public.', '') AS qual_norm,
           pg_catalog.replace(pg_catalog.lower(pg_catalog.regexp_replace(
             coalesce(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), ''), '\s+', '', 'g'
           )), 'public.', '') AS check_norm
         FROM pg_catalog.pg_policy AS p
         WHERE p.polrelid IN (v_products, v_variants)
           AND p.polname IN (
             'Admins can read all products',
             'Admins can insert products',
             'Admins can update products',
             'Owners can delete products',
             'Admins can manage product variants'
           )
       )
       SELECT count(*) FROM policy_expressions AS p
       WHERE p.polpermissive
         AND pg_catalog.cardinality(p.polroles) = 1
         AND v_authenticated = ANY (p.polroles)
         AND CASE p.polname
           WHEN 'Admins can read all products' THEN p.polrelid = v_products AND p.polcmd = 'r' AND p.qual_norm IN ('is_admin()', '(is_admin())') AND p.polwithcheck IS NULL
           WHEN 'Admins can insert products' THEN p.polrelid = v_products AND p.polcmd = 'a' AND p.polqual IS NULL AND p.check_norm IN ('is_admin()', '(is_admin())')
           WHEN 'Admins can update products' THEN p.polrelid = v_products AND p.polcmd = 'w' AND p.qual_norm IN ('is_admin()', '(is_admin())') AND p.check_norm IN ('is_admin()', '(is_admin())')
           WHEN 'Owners can delete products' THEN p.polrelid = v_products AND p.polcmd = 'd' AND p.qual_norm IN ('is_owner()', '(is_owner())') AND p.polwithcheck IS NULL
           WHEN 'Admins can manage product variants' THEN p.polrelid = v_variants AND p.polcmd = '*' AND p.qual_norm IN ('is_admin()', '(is_admin())') AND p.check_norm IN ('is_admin()', '(is_admin())')
           ELSE false
         END
     ) <> 5 THEN
    RAISE EXCEPTION 'Catalogue RLS postcheck failed: RLS state or an exact existing administrator policy definition changed';
  END IF;
END;
$migration_postcheck$;

COMMIT;
