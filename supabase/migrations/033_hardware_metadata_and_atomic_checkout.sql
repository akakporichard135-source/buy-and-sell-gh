-- PRODUCTION-SPECIFIC MIGRATION CANDIDATE V2 — DO NOT EXECUTE WITHOUT OWNER APPROVAL.
-- Separate corrected candidate prepared specifically for the audited live Production database
-- (kgbcytxhyqalzawkdghn.supabase.co). Does NOT overwrite v1
-- (production_candidate_hardware_metadata_and_atomic_checkout.sql) or any earlier local/Phase 4.5/Phase 3
-- candidates, and does not invent an unapproved official migration number.
--
-- Confirmed Production baseline targeted by this candidate:
--   - public.products: 35 columns (includes main_website_section), trigger set_products_updated_at
--   - public.product_variants: 21 columns (missing 4 hardware metadata columns), trigger set_product_variants_updated_at
--   - public.orders: 42 columns, trigger set_orders_updated_at
--   - public.order_items: 19 columns, no triggers
--   - public.promotions: 65 columns (includes Migration 026 + 027 advanced rules), no triggers
--   - public.create_order_request(jsonb,jsonb,text) body MD5: d1c029d6013d5da487bcd2048673d238
--   - public.create_order_request_validated(jsonb,jsonb,text) body MD5: f2b771f4626fe9ca8ddcb0af38db1fb8
--   - Absent tables: order_inventory_reservations, order_promotion_reservations, order_request_idempotency
--
-- Key corrections incorporated in V2 over V1:
--   1. Bundle discounts calculate percentage/fixed/promo-price savings strictly against the
--      qualifying bundle subtotal (never the non-qualifying cart subtotal), allocate bundle savings
--      proportionally (penny-exact) across qualifying order_items, and guarantee exact reconciliation:
--      SUM(order_items.promotional_discount) = orders.discount_amount and
--      SUM(order_items.line_total) = orders.total_amount.
--   2. Promotion max_discount_amount caps are enforced across the entire promotion redemption
--      on the order (across all eligible lines), never independently per line.
--   3. One strict global lock order across checkout, cancellation, release, and re-reservation:
--      all relevant public.products rows (cart + gift products) ASC ->
--      all relevant public.product_variants rows ASC ->
--      all relevant public.promotions rows ASC.
--   4. Full order_items snapshot immutability covering all 22 columns including product_image,
--      battery_health, warranty, and created_at while preserving PostgreSQL's legitimate
--      ON DELETE SET NULL FK cascade on order_items.product_id.
--   5. Non-overlapping promotion analytics attribution: total_attributed_sales allocates net line
--      revenue cleanly without double-counting the full order across multiple promotions, and
--      preserves exact symmetry on cancellation and re-reservation.
--   6. Strict bidirectional allow_stacking checks (both existing discount promos and bundle must
--      allow stacking; otherwise the higher-savings non-stacked result wins cleanly).

BEGIN;

DO $preflight$
DECLARE
  v_owner name;
  v_prosrc text;
  v_proconfig text[];
  v_proargnames text[];
  v_pronargs smallint;
  v_pronargdefaults smallint;
  v_prorettype oid;
  v_proretset boolean;
  v_prosecdef boolean;
  v_prolang name;
  v_hw_col_count integer;
  v_hw_check_count integer;
BEGIN
  -- 1. Verify exact confirmed Production checkout function baselines
  SELECT r.rolname, p.prosrc, p.proconfig, p.proargnames, p.pronargs,
         p.pronargdefaults, p.prorettype, p.proretset, p.prosecdef, l.lanname
    INTO v_owner, v_prosrc, v_proconfig, v_proargnames, v_pronargs,
         v_pronargdefaults, v_prorettype, v_proretset, v_prosecdef, v_prolang
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
  JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
  WHERE p.oid = pg_catalog.to_regprocedure('public.create_order_request(jsonb,jsonb,text)');

  IF NOT FOUND
     OR v_owner <> 'postgres'
     OR v_prosecdef IS DISTINCT FROM true
     OR v_prolang <> 'plpgsql'
     OR v_pronargs <> 3
     OR v_pronargdefaults <> 0
     OR v_prorettype <> 'jsonb'::regtype::oid
     OR v_proretset IS DISTINCT FROM false
     OR v_proargnames IS DISTINCT FROM ARRAY['customer_payload','items_payload','submission_token']::text[]
     OR NOT (coalesce(v_proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']::text[])
     OR pg_catalog.md5(v_prosrc) <> 'd1c029d6013d5da487bcd2048673d238' THEN
    RAISE EXCEPTION 'Production preflight failed: public.create_order_request differs from the confirmed Production baseline (found MD5: %).',
      coalesce(pg_catalog.md5(v_prosrc), '<missing>');
  END IF;

  SELECT r.rolname, p.prosrc, p.proconfig, p.proargnames, p.pronargs,
         p.pronargdefaults, p.prorettype, p.proretset, p.prosecdef, l.lanname
    INTO v_owner, v_prosrc, v_proconfig, v_proargnames, v_pronargs,
         v_pronargdefaults, v_prorettype, v_proretset, v_prosecdef, v_prolang
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
  JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
  WHERE p.oid = pg_catalog.to_regprocedure('public.create_order_request_validated(jsonb,jsonb,text)');

  IF NOT FOUND
     OR v_owner <> 'postgres'
     OR v_prosecdef IS DISTINCT FROM true
     OR v_prolang <> 'plpgsql'
     OR v_pronargs <> 3
     OR v_pronargdefaults <> 0
     OR v_prorettype <> 'jsonb'::regtype::oid
     OR v_proretset IS DISTINCT FROM false
     OR v_proargnames IS DISTINCT FROM ARRAY['customer_payload','items_payload','submission_token']::text[]
     OR NOT (coalesce(v_proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']::text[])
     OR pg_catalog.md5(v_prosrc) <> 'f2b771f4626fe9ca8ddcb0af38db1fb8' THEN
    RAISE EXCEPTION 'Production preflight failed: public.create_order_request_validated differs from the confirmed Production baseline (found MD5: %).',
      coalesce(pg_catalog.md5(v_prosrc), '<missing>');
  END IF;

  -- 2. Verify required existing helper functions used by checkout & confirmation
  IF pg_catalog.to_regprocedure('public.enforce_order_request_rate_limit()') IS NULL
     OR pg_catalog.to_regprocedure('public.generate_order_reference()') IS NULL
     OR pg_catalog.to_regprocedure('public.generate_trade_in_reference()') IS NULL
     OR pg_catalog.to_regprocedure('public.order_confirmation_json(uuid)') IS NULL
     OR pg_catalog.to_regprocedure('public.compute_order_financials(numeric,numeric,numeric,numeric,numeric)') IS NULL THEN
    RAISE EXCEPTION 'Production preflight failed: one or more required checkout helper functions are missing.';
  END IF;

  -- 3. Verify target new tables, columns, and helpers do not already exist
  IF pg_catalog.to_regclass('public.order_inventory_reservations') IS NOT NULL
     OR pg_catalog.to_regclass('public.order_promotion_reservations') IS NOT NULL
     OR pg_catalog.to_regclass('public.order_request_idempotency') IS NOT NULL
     OR pg_catalog.to_regclass('public.order_request_line_context') IS NOT NULL
     OR pg_catalog.to_regprocedure('public.order_confirmation_with_variant_snapshot(uuid)') IS NOT NULL
     OR EXISTS (
       SELECT 1 FROM pg_catalog.pg_attribute
       WHERE attrelid = 'public.order_items'::regclass
         AND attname IN ('variant_id', 'selected_configuration', 'request_item_index')
         AND NOT attisdropped
     ) THEN
    RAISE EXCEPTION 'Production preflight failed: reservation/idempotency tables or order_items snapshot columns already exist.';
  END IF;

  -- 4. Verify Production orders unique submission-token index
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS i
    JOIN pg_catalog.pg_attribute AS a
      ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
    WHERE i.indrelid = 'public.orders'::regclass
      AND i.indisunique AND i.indisvalid AND i.indpred IS NULL
      AND i.indnkeyatts = 1 AND a.attname = 'client_submission_token'
      AND a.attisdropped = false
  ) THEN
    RAISE EXCEPTION 'Production preflight failed: orders.client_submission_token must retain a valid unique index.';
  END IF;

  -- 5. Verify required tables and columns across products (35), product_variants (21), orders (42),
  --    order_items (19), promotions (65), promotion_redemptions, order_trade_ins, order_activity_events
  IF pg_catalog.to_regclass('public.promotions') IS NULL
     OR pg_catalog.to_regclass('public.promotion_redemptions') IS NULL
     OR pg_catalog.to_regclass('public.order_trade_ins') IS NULL
     OR pg_catalog.to_regclass('public.order_activity_events') IS NULL THEN
    RAISE EXCEPTION 'Production preflight failed: required promotions, trade-in, or activity tables are missing.';
  END IF;

  IF (
    SELECT pg_catalog.count(*) FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.products'::regclass AND NOT attisdropped
      AND attname IN (
        'id','slug','name','category','main_website_section','price','price_on_request',
        'condition','colour_options','battery_health','warranty','stock_quantity','stock_status',
        'available','archived','images','updated_at'
      )
  ) <> 17 OR (
    SELECT pg_catalog.count(*) FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.product_variants'::regclass AND NOT attisdropped
      AND attname IN (
        'id','product_id','storage','condition','screen_size','chip','memory',
        'connectivity','finish','glass','price','stock_quantity','stock_status','available','position','updated_at'
      )
  ) <> 16 OR (
    SELECT pg_catalog.count(*) FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.orders'::regclass AND NOT attisdropped
      AND attname IN (
        'id','reference_number','client_submission_token','tracking_token','order_type',
        'subtotal','discount_amount','delivery_fee','approved_trade_in_credit','total_amount',
        'amount_paid','payment_method','payment_status','order_status','applied_promotion_id',
        'promotion_snapshot','customer_notes','deleted_at'
      )
  ) <> 18 OR (
    SELECT pg_catalog.count(*) FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.order_items'::regclass AND NOT attisdropped
      AND attname IN (
        'id','order_id','product_id','product_name','product_slug','product_image','quantity',
        'unit_price','selected_storage','selected_colour','selected_condition','battery_health',
        'warranty','line_total','created_at','is_free_gift','promotional_discount',
        'qualifying_product_id','applied_promotion_id'
      )
  ) <> 19 OR (
    SELECT pg_catalog.count(*) FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.promotions'::regclass AND NOT attisdropped
      AND attname IN (
        'id','title','promotion_type','status','is_enabled','start_date','end_date',
        'priority','allow_stacking','eligible_product_ids','eligible_category',
        'eligible_variant_ids','eligible_storage_options','min_order_subtotal',
        'min_qualifying_item_price','max_discount_amount','discount_calculation_mode',
        'discount_tiers','product_discounts','variant_discounts','category_discounts',
        'excluded_product_ids','excluded_categories','discount_percent','discount_amount',
        'promotional_price','bundle_required_product_ids','bundle_discount_amount',
        'bundle_discount_percent','gift_product_id','gift_product_name','gift_product_slug',
        'gift_product_image','gift_quantity_per_purchase','max_gifts_per_order',
        'gift_stock_quantity','total_redemption_limit','current_redemptions',
        'customer_redemption_limit','orders_count','total_discount_given',
        'total_gifts_allocated','total_attributed_sales'
      )
  ) <> 43 THEN
    RAISE EXCEPTION 'Production preflight failed: one or more required columns on products, product_variants, orders, order_items, or promotions are missing.';
  END IF;

  -- 6. Verify Phase 4.5 hardware metadata state: either 0/4 absent (confirmed Production state)
  --    or already cleanly matching all 4 nullable text columns and 3 CHECK constraints.
  SELECT pg_catalog.count(*) INTO v_hw_col_count
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = 'public.product_variants'::regclass
    AND a.attname IN (
      'apple_model_identifier',
      'region_of_sale',
      'sim_configuration',
      'sim_configuration_description'
    )
    AND NOT a.attisdropped;

  SELECT pg_catalog.count(*) INTO v_hw_check_count
  FROM pg_catalog.pg_constraint AS c
  WHERE c.conrelid = 'public.product_variants'::regclass
    AND c.contype = 'c'
    AND c.conname IN (
      'product_variants_region_of_sale_format_check',
      'product_variants_sim_configuration_value_check',
      'product_variants_sim_configuration_description_check'
    );

  IF v_hw_col_count = 0 THEN
    IF v_hw_check_count <> 0 THEN
      RAISE EXCEPTION 'Production preflight failed: hardware metadata constraints exist without columns.';
    END IF;
  ELSIF v_hw_col_count = 4 THEN
    IF v_hw_check_count <> 3
       OR (
         SELECT pg_catalog.count(*)
         FROM pg_catalog.pg_attribute AS a
         WHERE a.attrelid = 'public.product_variants'::regclass
           AND a.attname IN (
             'apple_model_identifier',
             'region_of_sale',
             'sim_configuration',
             'sim_configuration_description'
           )
           AND a.atttypid = 'text'::regtype
           AND NOT a.attnotnull
           AND NOT a.attisdropped
       ) <> 4 THEN
      RAISE EXCEPTION 'Production preflight failed: existing product_variants hardware columns do not match Phase 4.5 types/constraints.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Production preflight failed: partial hardware metadata columns found on public.product_variants (%/4).', v_hw_col_count;
  END IF;
END;
$preflight$;

-- ==============================================================================
-- 1. ADDITIVE HARDWARE METADATA ON public.product_variants (Phase 4.5)
-- ==============================================================================
DO $ensure_hardware_metadata$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.product_variants'::regclass
      AND attname = 'apple_model_identifier'
      AND NOT attisdropped
  ) THEN
    ALTER TABLE public.product_variants
      ADD COLUMN apple_model_identifier text,
      ADD COLUMN region_of_sale text,
      ADD COLUMN sim_configuration text,
      ADD COLUMN sim_configuration_description text;

    ALTER TABLE public.product_variants
      ADD CONSTRAINT product_variants_region_of_sale_format_check
        CHECK (region_of_sale IS NULL OR region_of_sale ~ '^[A-Z]{2}$'),
      ADD CONSTRAINT product_variants_sim_configuration_value_check
        CHECK (
          sim_configuration IS NULL
          OR sim_configuration IN (
            'nano-sim-esim',
            'dual-physical-sim',
            'esim-only',
            'other-verified'
          )
        ),
      ADD CONSTRAINT product_variants_sim_configuration_description_check
        CHECK (
          CASE
            WHEN sim_configuration = 'other-verified'
              THEN NULLIF(pg_catalog.btrim(sim_configuration_description), '') IS NOT NULL
            ELSE sim_configuration_description IS NULL
          END
        );
  END IF;
END;
$ensure_hardware_metadata$;

-- ==============================================================================
-- 2. PRIVATE INVENTORY, PROMOTION, IDEMPOTENCY & LINE-CONTEXT TABLES
-- ==============================================================================
CREATE TABLE public.order_inventory_reservations (
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_index integer NOT NULL CHECK (item_index >= 0),
  product_id text REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id text REFERENCES public.product_variants(id) ON DELETE SET NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  parent_quantity integer NOT NULL DEFAULT 0 CHECK (parent_quantity >= 0),
  state text NOT NULL DEFAULT 'reserved'
    CHECK (state IN ('reserved', 'released', 'consumed')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (order_id, item_index)
);
ALTER TABLE public.order_inventory_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_inventory_reservations FROM PUBLIC, anon, authenticated, service_role;

-- Supports one or multiple promotions reserved atomically on the same order
-- (e.g. a discount campaign + a free-gift campaign, or stacked campaigns).
CREATE TABLE public.order_promotion_reservations (
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  promotion_id text NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
  gift_quantity integer NOT NULL DEFAULT 0 CHECK (gift_quantity >= 0),
  gift_product_id text REFERENCES public.products(id) ON DELETE SET NULL,
  gift_product_quantity integer NOT NULL DEFAULT 0 CHECK (gift_product_quantity >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  attributed_sales numeric(12,2) NOT NULL DEFAULT 0 CHECK (attributed_sales >= 0),
  state text NOT NULL DEFAULT 'reserved'
    CHECK (state IN ('reserved', 'released', 'consumed')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (order_id, promotion_id)
);
ALTER TABLE public.order_promotion_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_promotion_reservations FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.order_request_idempotency (
  submission_token text PRIMARY KEY CHECK (char_length(submission_token) BETWEEN 12 AND 128),
  request_fingerprint bytea NOT NULL CHECK (octet_length(request_fingerprint) = 32),
  order_id uuid,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE public.order_request_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_request_idempotency FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.order_request_line_context (
  submission_token text NOT NULL REFERENCES public.order_request_idempotency(submission_token) ON DELETE CASCADE,
  item_index integer NOT NULL CHECK (item_index >= 0),
  product_id text NOT NULL,
  product_slug text NOT NULL,
  product_category text NOT NULL,
  variant_id text,
  selected_storage text NOT NULL,
  selected_colour text NOT NULL,
  selected_condition text NOT NULL,
  selected_configuration jsonb NOT NULL CHECK (jsonb_typeof(selected_configuration) = 'object'),
  quantity integer NOT NULL CHECK (quantity > 0),
  expected_unit_price numeric(12,2) NOT NULL CHECK (expected_unit_price >= 0),
  PRIMARY KEY (submission_token, item_index)
);
ALTER TABLE public.order_request_line_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_request_line_context FROM PUBLIC, anon, authenticated, service_role;

-- Additive immutable snapshot columns on public.order_items (never backfills historical orders)
ALTER TABLE public.order_items ADD COLUMN variant_id text;
ALTER TABLE public.order_items ADD COLUMN selected_configuration jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.order_items ADD COLUMN request_item_index integer;
CREATE UNIQUE INDEX order_items_order_request_item_index_key
  ON public.order_items (order_id, request_item_index)
  WHERE request_item_index IS NOT NULL;

-- ==============================================================================
-- 3. ATOMIC INVENTORY & PROMOTION RESERVATION LIFECYCLE FUNCTIONS + TRIGGERS
--    Global Lock Hierarchy strictly enforced across checkout, release, and re-reserve:
--      Tier 1: ALL relevant public.products rows (cart + gift products) ORDER BY id ASC
--      Tier 2: ALL relevant public.product_variants rows ORDER BY id ASC
--      Tier 3: ALL relevant public.promotions rows ORDER BY id ASC
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.reserve_order_inventory_line(
  p_order_id uuid,
  p_item_index integer,
  p_product_id text,
  p_variant_id text,
  p_quantity integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_existing_state text;
  v_has_existing boolean := false;
  v_parent_stock integer := 0;
  v_parent_deducted integer := 0;
  v_remaining_variant_stock integer := 0;
BEGIN
  IF p_order_id IS NULL OR p_item_index < 0 OR p_product_id IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'Invalid inventory reservation request.' USING ERRCODE = '22023';
  END IF;

  SELECT r.state INTO v_existing_state
  FROM public.order_inventory_reservations AS r
  WHERE r.order_id = p_order_id AND r.item_index = p_item_index
  FOR UPDATE;
  v_has_existing := FOUND;

  IF v_has_existing AND v_existing_state <> 'released' THEN
    RAISE EXCEPTION 'Inventory for this order line is already reserved or consumed.';
  END IF;

  IF p_variant_id IS NOT NULL THEN
    -- Variant SKU is the authoritative stock source; parent must stay available, unarchived, not Sold.
    -- Caller has already acquired Tier 1 (products ASC) and Tier 2 (product_variants ASC) locks.
    SELECT p.stock_quantity INTO v_parent_stock
    FROM public.products AS p
    WHERE p.id = p_product_id
      AND p.archived = false
      AND p.available = true
      AND coalesce(p.stock_status::text, '') <> 'Sold'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in your cart is no longer available in the requested quantity.';
    END IF;

    UPDATE public.product_variants AS v
    SET stock_quantity = v.stock_quantity - p_quantity,
        stock_status = CASE
          WHEN v.stock_quantity - p_quantity <= 0 THEN 'Out of Stock'
          WHEN v.stock_quantity - p_quantity <= 2 THEN 'Low Stock'
          ELSE v.stock_status
        END,
        updated_at = pg_catalog.now()
    WHERE v.id = p_variant_id
      AND v.product_id = p_product_id
      AND v.available = true
      AND v.stock_status NOT IN ('Out of Stock', 'Sold')
      AND v.stock_quantity >= p_quantity;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The selected product configuration is no longer available in the requested quantity.';
    END IF;

    -- Deduct parent stock only up to available parent stock so stocked variants on parent=0 succeed cleanly.
    v_parent_deducted := least(greatest(coalesce(v_parent_stock, 0), 0), p_quantity);
    IF v_parent_deducted > 0 THEN
      SELECT coalesce(sum(pv.stock_quantity), 0)::integer
        INTO v_remaining_variant_stock
      FROM public.product_variants AS pv
      WHERE pv.product_id = p_product_id
        AND pv.available = true
        AND pv.stock_status NOT IN ('Out of Stock', 'Sold');

      UPDATE public.products AS p
      SET stock_quantity = p.stock_quantity - v_parent_deducted,
          stock_status = CASE
            WHEN p.stock_quantity - v_parent_deducted <= 0 AND v_remaining_variant_stock <= 0 THEN 'Out of Stock'
            WHEN p.stock_quantity - v_parent_deducted <= 2 AND v_remaining_variant_stock <= 2 THEN 'Low Stock'
            ELSE p.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE p.id = p_product_id
        AND p.stock_quantity >= v_parent_deducted;
    END IF;
  ELSE
    -- Non-variant product: parent stock is authoritative.
    UPDATE public.products AS p
    SET stock_quantity = p.stock_quantity - p_quantity,
        stock_status = CASE
          WHEN p.stock_quantity - p_quantity <= 0 THEN 'Out of Stock'
          WHEN p.stock_quantity - p_quantity <= 2 THEN 'Low Stock'
          ELSE p.stock_status
        END,
        updated_at = pg_catalog.now()
    WHERE p.id = p_product_id
      AND p.archived = false
      AND p.available = true
      AND p.stock_status NOT IN ('Out of Stock', 'Sold')
      AND p.stock_quantity >= p_quantity;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in your cart is no longer available in the requested quantity.';
    END IF;

    v_parent_deducted := p_quantity;
  END IF;

  IF v_has_existing THEN
    UPDATE public.order_inventory_reservations
    SET product_id = p_product_id,
        variant_id = p_variant_id,
        quantity = p_quantity,
        parent_quantity = v_parent_deducted,
        state = 'reserved',
        updated_at = pg_catalog.now()
    WHERE order_id = p_order_id AND item_index = p_item_index AND state = 'released';
  ELSE
    INSERT INTO public.order_inventory_reservations (
      order_id, item_index, product_id, variant_id, quantity, parent_quantity, state
    ) VALUES (
      p_order_id, p_item_index, p_product_id, p_variant_id, p_quantity, v_parent_deducted, 'reserved'
    );
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_order_inventory(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_lock_id text;
  v_reservation public.order_inventory_reservations%ROWTYPE;
  v_promo_res public.order_promotion_reservations%ROWTYPE;
BEGIN
  -- Tier 0: Lock this order's own reservation rows deterministically (disjoint per order_id).
  PERFORM 1
  FROM public.order_inventory_reservations AS r
  WHERE r.order_id = p_order_id AND r.state = 'reserved'
  ORDER BY r.item_index ASC
  FOR UPDATE;

  PERFORM 1
  FROM public.order_promotion_reservations AS pr
  WHERE pr.order_id = p_order_id AND pr.state = 'reserved'
  ORDER BY pr.promotion_id ASC
  FOR UPDATE;

  -- Tier 1: Lock ALL relevant product rows (cart products UNION gift products) in strict ascending ID order
  -- BEFORE acquiring any product_variants or promotions locks.
  FOR v_lock_id IN
    SELECT DISTINCT prod_id
    FROM (
      SELECT r.product_id AS prod_id
      FROM public.order_inventory_reservations AS r
      WHERE r.order_id = p_order_id AND r.state = 'reserved' AND r.product_id IS NOT NULL
      UNION
      SELECT pr.gift_product_id AS prod_id
      FROM public.order_promotion_reservations AS pr
      WHERE pr.order_id = p_order_id AND pr.state = 'reserved' AND pr.gift_product_id IS NOT NULL
    ) AS all_prods
    ORDER BY prod_id ASC
  LOOP
    PERFORM 1 FROM public.products AS p WHERE p.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Tier 2: Lock ALL relevant variant rows in strict ascending ID order BEFORE promotions.
  FOR v_lock_id IN
    SELECT DISTINCT r.variant_id
    FROM public.order_inventory_reservations AS r
    WHERE r.order_id = p_order_id AND r.state = 'reserved' AND r.variant_id IS NOT NULL
    ORDER BY r.variant_id ASC
  LOOP
    PERFORM 1 FROM public.product_variants AS pv WHERE pv.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Tier 3: Lock ALL relevant promotion rows in strict ascending ID order.
  FOR v_lock_id IN
    SELECT DISTINCT pr.promotion_id
    FROM public.order_promotion_reservations AS pr
    WHERE pr.order_id = p_order_id AND pr.state = 'reserved'
    ORDER BY pr.promotion_id ASC
  LOOP
    PERFORM 1 FROM public.promotions AS p WHERE p.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Apply stock restoration (all locks already held in global order).
  FOR v_reservation IN
    SELECT r.*
    FROM public.order_inventory_reservations AS r
    WHERE r.order_id = p_order_id AND r.state = 'reserved'
    ORDER BY r.item_index ASC
  LOOP
    IF v_reservation.product_id IS NOT NULL AND v_reservation.parent_quantity > 0 THEN
      UPDATE public.products AS p
      SET stock_quantity = p.stock_quantity + v_reservation.parent_quantity,
          stock_status = CASE
            WHEN p.stock_status = 'Sold' THEN p.stock_status
            WHEN p.stock_quantity + v_reservation.parent_quantity <= 0 THEN 'Out of Stock'
            WHEN p.stock_quantity + v_reservation.parent_quantity <= 2 THEN 'Low Stock'
            WHEN p.stock_status IN ('Out of Stock', 'Low Stock') THEN 'In Stock'
            ELSE p.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE p.id = v_reservation.product_id;
    END IF;

    IF v_reservation.variant_id IS NOT NULL THEN
      UPDATE public.product_variants AS v
      SET stock_quantity = v.stock_quantity + v_reservation.quantity,
          stock_status = CASE
            WHEN v.stock_status = 'Sold' THEN v.stock_status
            WHEN v.stock_quantity + v_reservation.quantity <= 0 THEN 'Out of Stock'
            WHEN v.stock_quantity + v_reservation.quantity <= 2 THEN 'Low Stock'
            WHEN v.stock_status IN ('Out of Stock', 'Low Stock') THEN 'In Stock'
            ELSE v.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE v.id = v_reservation.variant_id
        AND v.product_id = v_reservation.product_id;
    END IF;

    UPDATE public.order_inventory_reservations
    SET state = 'released', updated_at = pg_catalog.now()
    WHERE order_id = v_reservation.order_id AND item_index = v_reservation.item_index;
  END LOOP;

  FOR v_promo_res IN
    SELECT pr.*
    FROM public.order_promotion_reservations AS pr
    WHERE pr.order_id = p_order_id AND pr.state = 'reserved'
    ORDER BY pr.promotion_id ASC
  LOOP
    IF v_promo_res.gift_product_id IS NOT NULL AND v_promo_res.gift_product_quantity > 0 THEN
      UPDATE public.products AS gp
      SET stock_quantity = gp.stock_quantity + v_promo_res.gift_product_quantity,
          stock_status = CASE
            WHEN gp.stock_status = 'Sold' THEN gp.stock_status
            WHEN gp.stock_quantity + v_promo_res.gift_product_quantity <= 0 THEN 'Out of Stock'
            WHEN gp.stock_quantity + v_promo_res.gift_product_quantity <= 2 THEN 'Low Stock'
            WHEN gp.stock_status IN ('Out of Stock', 'Low Stock') THEN 'In Stock'
            ELSE gp.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE gp.id = v_promo_res.gift_product_id;
    END IF;

    UPDATE public.promotions AS p
    SET gift_stock_quantity = p.gift_stock_quantity + v_promo_res.gift_quantity,
        total_gifts_allocated = greatest(0, p.total_gifts_allocated - v_promo_res.gift_quantity),
        current_redemptions = greatest(0, p.current_redemptions - 1),
        orders_count = greatest(0, p.orders_count - 1),
        total_discount_given = greatest(0, p.total_discount_given - v_promo_res.discount_amount),
        total_attributed_sales = greatest(0, p.total_attributed_sales - v_promo_res.attributed_sales),
        updated_at = pg_catalog.now()
    WHERE p.id = v_promo_res.promotion_id;

    UPDATE public.order_promotion_reservations
    SET state = 'released', updated_at = pg_catalog.now()
    WHERE order_id = v_promo_res.order_id AND promotion_id = v_promo_res.promotion_id;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rereserve_order_inventory(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_lock_id text;
  v_reservation public.order_inventory_reservations%ROWTYPE;
  v_promo_res public.order_promotion_reservations%ROWTYPE;
BEGIN
  -- Tier 0: Lock this order's own reservation rows deterministically.
  PERFORM 1
  FROM public.order_inventory_reservations AS r
  WHERE r.order_id = p_order_id AND r.state = 'released'
  ORDER BY r.item_index ASC
  FOR UPDATE;

  PERFORM 1
  FROM public.order_promotion_reservations AS pr
  WHERE pr.order_id = p_order_id AND pr.state = 'released'
  ORDER BY pr.promotion_id ASC
  FOR UPDATE;

  -- Tier 1: Lock ALL relevant product rows (cart products UNION gift products) in strict ascending ID order
  -- BEFORE acquiring any product_variants or promotions locks.
  FOR v_lock_id IN
    SELECT DISTINCT prod_id
    FROM (
      SELECT r.product_id AS prod_id
      FROM public.order_inventory_reservations AS r
      WHERE r.order_id = p_order_id AND r.state = 'released' AND r.product_id IS NOT NULL
      UNION
      SELECT pr.gift_product_id AS prod_id
      FROM public.order_promotion_reservations AS pr
      WHERE pr.order_id = p_order_id AND pr.state = 'released' AND pr.gift_product_id IS NOT NULL
    ) AS all_prods
    ORDER BY prod_id ASC
  LOOP
    PERFORM 1 FROM public.products AS p WHERE p.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Tier 2: Lock ALL relevant variant rows in strict ascending ID order BEFORE promotions.
  FOR v_lock_id IN
    SELECT DISTINCT r.variant_id
    FROM public.order_inventory_reservations AS r
    WHERE r.order_id = p_order_id AND r.state = 'released' AND r.variant_id IS NOT NULL
    ORDER BY r.variant_id ASC
  LOOP
    PERFORM 1 FROM public.product_variants AS pv WHERE pv.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Tier 3: Lock ALL relevant promotion rows in strict ascending ID order.
  FOR v_lock_id IN
    SELECT DISTINCT pr.promotion_id
    FROM public.order_promotion_reservations AS pr
    WHERE pr.order_id = p_order_id AND pr.state = 'released'
    ORDER BY pr.promotion_id ASC
  LOOP
    PERFORM 1 FROM public.promotions AS p WHERE p.id = v_lock_id FOR UPDATE;
  END LOOP;

  -- Apply re-reservations (all locks already held in global order).
  FOR v_reservation IN
    SELECT r.*
    FROM public.order_inventory_reservations AS r
    WHERE r.order_id = p_order_id AND r.state = 'released'
    ORDER BY r.item_index ASC
  LOOP
    PERFORM public.reserve_order_inventory_line(
      v_reservation.order_id,
      v_reservation.item_index,
      v_reservation.product_id,
      v_reservation.variant_id,
      v_reservation.quantity
    );
  END LOOP;

  FOR v_promo_res IN
    SELECT pr.*
    FROM public.order_promotion_reservations AS pr
    WHERE pr.order_id = p_order_id AND pr.state = 'released'
    ORDER BY pr.promotion_id ASC
  LOOP
    IF v_promo_res.gift_product_id IS NOT NULL AND v_promo_res.gift_product_quantity > 0 THEN
      UPDATE public.products AS gp
      SET stock_quantity = gp.stock_quantity - v_promo_res.gift_product_quantity,
          stock_status = CASE
            WHEN gp.stock_quantity - v_promo_res.gift_product_quantity <= 0 THEN 'Out of Stock'
            WHEN gp.stock_quantity - v_promo_res.gift_product_quantity <= 2 THEN 'Low Stock'
            ELSE gp.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE gp.id = v_promo_res.gift_product_id
        AND gp.archived = false
        AND gp.available = true
        AND gp.stock_status NOT IN ('Out of Stock', 'Sold')
        AND gp.stock_quantity >= v_promo_res.gift_product_quantity;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'The promotional gift product for this order is no longer available in stock.';
      END IF;
    END IF;

    UPDATE public.promotions AS p
    SET gift_stock_quantity = p.gift_stock_quantity - v_promo_res.gift_quantity,
        total_gifts_allocated = p.total_gifts_allocated + v_promo_res.gift_quantity,
        current_redemptions = p.current_redemptions + 1,
        orders_count = p.orders_count + 1,
        total_discount_given = p.total_discount_given + v_promo_res.discount_amount,
        total_attributed_sales = p.total_attributed_sales + v_promo_res.attributed_sales,
        updated_at = pg_catalog.now()
    WHERE p.id = v_promo_res.promotion_id
      AND p.gift_stock_quantity >= v_promo_res.gift_quantity
      AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The promotional quota or gift stock for this order is no longer available.';
    END IF;

    UPDATE public.order_promotion_reservations
    SET state = 'reserved', updated_at = pg_catalog.now()
    WHERE order_id = v_promo_res.order_id AND promotion_id = v_promo_res.promotion_id;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.consume_order_inventory(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  UPDATE public.order_inventory_reservations
  SET state = 'consumed', updated_at = pg_catalog.now()
  WHERE order_id = p_order_id AND state = 'reserved';

  UPDATE public.order_promotion_reservations
  SET state = 'consumed', updated_at = pg_catalog.now()
  WHERE order_id = p_order_id AND state = 'reserved';
END;
$function$;

CREATE OR REPLACE FUNCTION public.manage_order_inventory_reservations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.release_order_inventory(OLD.id);
    RETURN OLD;
  END IF;

  -- Delivered and Collected are terminal fulfilled states that consume stock permanently.
  IF NEW.order_status IN ('Delivered', 'Collected') THEN
    IF OLD.deleted_at IS NOT NULL OR OLD.order_status = 'Cancelled' THEN
      PERFORM public.rereserve_order_inventory(NEW.id);
    END IF;
    PERFORM public.consume_order_inventory(NEW.id);
  ELSIF NEW.deleted_at IS NOT NULL OR NEW.order_status = 'Cancelled' THEN
    PERFORM public.release_order_inventory(NEW.id);
  ELSIF OLD.deleted_at IS NOT NULL OR OLD.order_status = 'Cancelled' THEN
    PERFORM public.rereserve_order_inventory(NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER order_inventory_reservation_status
AFTER UPDATE OF order_status, deleted_at ON public.orders
FOR EACH ROW
WHEN (OLD.order_status IS DISTINCT FROM NEW.order_status OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
EXECUTE FUNCTION public.manage_order_inventory_reservations();

CREATE TRIGGER order_inventory_reservation_delete
BEFORE DELETE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.manage_order_inventory_reservations();

-- ==============================================================================
-- 4. IMMUTABLE ORDER-ITEM SNAPSHOTS (ALL 22 COLUMNS) & CONFIRMATION PROJECTION
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.order_confirmation_with_variant_snapshot(p_order_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT pg_catalog.jsonb_set(
    public.order_confirmation_json(p_order_id),
    '{items}',
    coalesce(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'product_id', oi.product_id,
            'product_slug', oi.product_slug,
            'product_name', oi.product_name,
            'product_image', oi.product_image,
            'selected_storage', oi.selected_storage,
            'selected_colour', oi.selected_colour,
            'selected_condition', oi.selected_condition,
            'battery_health', oi.battery_health,
            'warranty', oi.warranty,
            'quantity', oi.quantity,
            'unit_price', oi.unit_price,
            'line_total', oi.line_total,
            'is_free_gift', coalesce(oi.is_free_gift, false),
            'promotional_discount', coalesce(oi.promotional_discount, 0),
            'qualifying_product_id', oi.qualifying_product_id,
            'applied_promotion_id', oi.applied_promotion_id,
            'variant_id', oi.variant_id,
            'selected_configuration', oi.selected_configuration
          ) ORDER BY oi.request_item_index NULLS LAST, oi.created_at, oi.id
        )
        FROM public.order_items AS oi
        WHERE oi.order_id = p_order_id
      ),
      '[]'::jsonb
    ),
    true
  );
$function$;

CREATE OR REPLACE FUNCTION public.attach_order_item_variant_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_submission_token text;
  v_next_item_index integer;
  v_context public.order_request_line_context%ROWTYPE;
BEGIN
  IF coalesce(NEW.is_free_gift, false) THEN
    RETURN NEW;
  END IF;

  SELECT o.client_submission_token INTO v_submission_token
  FROM public.orders AS o
  WHERE o.id = NEW.order_id;

  IF NOT FOUND OR v_submission_token IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*)::integer INTO v_next_item_index
  FROM public.order_items AS oi
  WHERE oi.order_id = NEW.order_id
    AND oi.request_item_index IS NOT NULL;

  SELECT c.* INTO v_context
  FROM public.order_request_line_context AS c
  WHERE c.submission_token = v_submission_token
    AND c.item_index = v_next_item_index
  FOR UPDATE;

  IF NOT FOUND THEN
    IF EXISTS (
      SELECT 1 FROM public.order_request_idempotency AS i
      WHERE i.submission_token = v_submission_token AND i.order_id IS NULL
    ) THEN
      RAISE EXCEPTION 'Order line selection could not be verified; the order request was rolled back.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.product_id IS DISTINCT FROM v_context.product_id
     OR NEW.quantity IS DISTINCT FROM v_context.quantity
     OR NEW.selected_storage IS DISTINCT FROM v_context.selected_storage
     OR NEW.selected_colour IS DISTINCT FROM v_context.selected_colour
     OR NEW.unit_price IS DISTINCT FROM v_context.expected_unit_price THEN
    RAISE EXCEPTION 'Order line selection or price changed during submission; please review your cart.';
  END IF;

  NEW.variant_id := v_context.variant_id;
  NEW.selected_configuration := v_context.selected_configuration;
  NEW.request_item_index := v_context.item_index;
  NEW.selected_condition := coalesce(
    nullif(v_context.selected_condition, ''),
    nullif(v_context.selected_configuration ->> 'condition', ''),
    NEW.selected_condition
  );
  RETURN NEW;
END;
$function$;

CREATE TRIGGER order_items_attach_variant_snapshot
BEFORE INSERT ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.attach_order_item_variant_snapshot();

CREATE OR REPLACE FUNCTION public.protect_order_item_immutable_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_fk_product_deleted boolean := false;
BEGIN
  -- Permit ONLY PostgreSQL's legitimate ON DELETE SET NULL FK cascade on order_items.product_id
  -- when a discontinued catalogue product row has already been deleted.
  IF NEW.product_id IS NULL
     AND OLD.product_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.products AS p WHERE p.id = OLD.product_id) THEN
    v_fk_product_deleted := true;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.order_id IS DISTINCT FROM OLD.order_id
     OR (NEW.product_id IS DISTINCT FROM OLD.product_id AND NOT v_fk_product_deleted)
     OR NEW.product_name IS DISTINCT FROM OLD.product_name
     OR NEW.product_slug IS DISTINCT FROM OLD.product_slug
     OR NEW.product_image IS DISTINCT FROM OLD.product_image
     OR NEW.battery_health IS DISTINCT FROM OLD.battery_health
     OR NEW.warranty IS DISTINCT FROM OLD.warranty
     OR NEW.variant_id IS DISTINCT FROM OLD.variant_id
     OR NEW.selected_storage IS DISTINCT FROM OLD.selected_storage
     OR NEW.selected_colour IS DISTINCT FROM OLD.selected_colour
     OR NEW.selected_condition IS DISTINCT FROM OLD.selected_condition
     OR NEW.selected_configuration IS DISTINCT FROM OLD.selected_configuration
     OR NEW.request_item_index IS DISTINCT FROM OLD.request_item_index
     OR NEW.quantity IS DISTINCT FROM OLD.quantity
     OR NEW.unit_price IS DISTINCT FROM OLD.unit_price
     OR NEW.line_total IS DISTINCT FROM OLD.line_total
     OR NEW.is_free_gift IS DISTINCT FROM OLD.is_free_gift
     OR NEW.promotional_discount IS DISTINCT FROM OLD.promotional_discount
     OR NEW.applied_promotion_id IS DISTINCT FROM OLD.applied_promotion_id
     OR NEW.qualifying_product_id IS DISTINCT FROM OLD.qualifying_product_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Recorded order-item snapshots are immutable and cannot be modified.' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER order_items_protect_immutable_snapshot
BEFORE UPDATE ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.protect_order_item_immutable_snapshot();

-- ==============================================================================
-- 5. FULL 65-COLUMN SERVER-SIDE PROMOTION ELIGIBILITY & DISCOUNT HELPERS
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.promotion_line_is_eligible(
  p_promo public.promotions,
  p_product_id text,
  p_product_slug text,
  p_product_category text,
  p_variant_id text,
  p_selected_storage text,
  p_unit_price numeric
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_cat text := lower(trim(coalesce(p_product_category, '')));
  v_storage text := lower(trim(coalesce(p_selected_storage, '')));
BEGIN
  IF p_unit_price IS NULL OR p_unit_price <= 0 THEN
    RETURN false;
  END IF;

  -- 1. Product exclusions
  IF coalesce(pg_catalog.array_length(p_promo.excluded_product_ids, 1), 0) > 0 THEN
    IF p_product_id = ANY(p_promo.excluded_product_ids)
       OR p_product_slug = ANY(p_promo.excluded_product_ids) THEN
      RETURN false;
    END IF;
  END IF;

  -- 2. Category exclusions (case-insensitive)
  IF coalesce(pg_catalog.array_length(p_promo.excluded_categories, 1), 0) > 0 THEN
    IF EXISTS (
      SELECT 1 FROM pg_catalog.unnest(p_promo.excluded_categories) AS ec(val)
      WHERE lower(trim(coalesce(ec.val, ''))) = v_cat
    ) THEN
      RETURN false;
    END IF;
  END IF;

  -- 3. Minimum qualifying item price threshold (e.g. >= GH₵ 2,000)
  IF coalesce(p_promo.min_qualifying_item_price, 0) > 0
     AND p_unit_price < p_promo.min_qualifying_item_price THEN
    RETURN false;
  END IF;

  -- 4. Eligible product IDs / slugs
  IF coalesce(pg_catalog.array_length(p_promo.eligible_product_ids, 1), 0) > 0 THEN
    IF NOT (
      p_product_id = ANY(p_promo.eligible_product_ids)
      OR p_product_slug = ANY(p_promo.eligible_product_ids)
    ) THEN
      RETURN false;
    END IF;
  END IF;

  -- 5. Eligible category (when specified and not 'all')
  IF nullif(trim(coalesce(p_promo.eligible_category, '')), '') IS NOT NULL
     AND lower(trim(p_promo.eligible_category)) <> 'all' THEN
    IF v_cat <> lower(trim(p_promo.eligible_category)) THEN
      RETURN false;
    END IF;
  END IF;

  -- 6. Eligible variant IDs
  IF coalesce(pg_catalog.array_length(p_promo.eligible_variant_ids, 1), 0) > 0 THEN
    IF p_variant_id IS NULL OR NOT (p_variant_id = ANY(p_promo.eligible_variant_ids)) THEN
      RETURN false;
    END IF;
  END IF;

  -- 7. Eligible storage options (case-insensitive)
  IF coalesce(pg_catalog.array_length(p_promo.eligible_storage_options, 1), 0) > 0 THEN
    IF v_storage = '' OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.unnest(p_promo.eligible_storage_options) AS es(val)
      WHERE lower(trim(coalesce(es.val, ''))) = v_storage
    ) THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
END;
$function$;

-- Computes uncapped raw item-level discount for a single line (bounded by unit_price * quantity).
-- Campaign-wide max_discount_amount caps are enforced across the entire promotion redemption
-- in create_order_request_validated so multiple eligible lines share one campaign cap.
CREATE OR REPLACE FUNCTION public.promotion_resolve_item_discount(
  p_promo public.promotions,
  p_product_id text,
  p_product_slug text,
  p_product_category text,
  p_variant_id text,
  p_selected_storage text,
  p_unit_price numeric,
  p_quantity integer
)
RETURNS numeric(12,2)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item_total numeric(12,2);
  v_pct numeric := NULL;
  v_raw_val text;
  v_tier jsonb;
  v_min_price numeric;
  v_max_price numeric;
  v_base_fixed numeric;
  v_discount numeric(12,2) := 0;
BEGIN
  IF p_unit_price IS NULL OR p_unit_price <= 0 OR p_quantity IS NULL OR p_quantity < 1 THEN
    RETURN 0;
  END IF;

  v_item_total := round(p_unit_price * p_quantity, 2);

  IF p_promo.promotion_type = 'percentage_discount' THEN
    -- 1. Product-specific percentage override
    IF jsonb_typeof(p_promo.product_discounts) = 'object' THEN
      v_raw_val := coalesce(
        p_promo.product_discounts ->> p_product_id,
        p_promo.product_discounts ->> p_product_slug
      );
      IF v_raw_val IS NOT NULL AND v_raw_val ~ '^[0-9]+(\.[0-9]+)?$' THEN
        v_pct := v_raw_val::numeric;
      END IF;
    END IF;

    -- 2. Variant ID / storage percentage override
    IF v_pct IS NULL AND jsonb_typeof(p_promo.variant_discounts) = 'object' THEN
      v_raw_val := coalesce(
        CASE WHEN p_variant_id IS NOT NULL THEN p_promo.variant_discounts ->> p_variant_id ELSE NULL END,
        CASE WHEN nullif(trim(coalesce(p_selected_storage, '')), '') IS NOT NULL THEN p_promo.variant_discounts ->> trim(p_selected_storage) ELSE NULL END
      );
      IF v_raw_val IS NOT NULL AND v_raw_val ~ '^[0-9]+(\.[0-9]+)?$' THEN
        v_pct := v_raw_val::numeric;
      END IF;
    END IF;

    -- 3. Category percentage override (exact or case-insensitive key match)
    IF v_pct IS NULL AND jsonb_typeof(p_promo.category_discounts) = 'object'
       AND nullif(trim(coalesce(p_product_category, '')), '') IS NOT NULL THEN
      SELECT cd.value #>> '{}' INTO v_raw_val
      FROM jsonb_each(p_promo.category_discounts) AS cd(key, value)
      WHERE lower(trim(cd.key)) = lower(trim(p_product_category))
        AND jsonb_typeof(cd.value) = 'number'
      LIMIT 1;
      IF v_raw_val IS NOT NULL AND v_raw_val ~ '^[0-9]+(\.[0-9]+)?$' THEN
        v_pct := v_raw_val::numeric;
      END IF;
    END IF;

    -- 4. Price-range discount tiers (e.g. GH₵2,000-4,000 -> 10%, GH₵4,001+ -> 15%)
    IF v_pct IS NULL AND (
      coalesce(p_promo.discount_calculation_mode, '') = 'price_tiers'
      OR (jsonb_typeof(p_promo.discount_tiers) = 'array' AND jsonb_array_length(p_promo.discount_tiers) > 0)
    ) THEN
      v_pct := 0;
      IF jsonb_typeof(p_promo.discount_tiers) = 'array' THEN
        FOR v_tier IN
          SELECT elem
          FROM jsonb_array_elements(p_promo.discount_tiers) AS elem
          WHERE jsonb_typeof(elem) = 'object'
            AND (elem ->> 'minPrice') ~ '^[0-9]+(\.[0-9]+)?$'
          ORDER BY (elem ->> 'minPrice')::numeric DESC
        LOOP
          v_min_price := (v_tier ->> 'minPrice')::numeric;
          v_max_price := CASE
            WHEN nullif(trim(coalesce(v_tier ->> 'maxPrice', '')), '') IS NULL THEN NULL
            WHEN (v_tier ->> 'maxPrice') ~ '^[0-9]+(\.[0-9]+)?$' THEN (v_tier ->> 'maxPrice')::numeric
            ELSE NULL
          END;
          IF p_unit_price >= v_min_price AND (v_max_price IS NULL OR p_unit_price <= v_max_price) THEN
            IF (v_tier ->> 'percent') ~ '^[0-9]+(\.[0-9]+)?$' THEN
              v_pct := (v_tier ->> 'percent')::numeric;
            END IF;
            EXIT;
          END IF;
        END LOOP;
      END IF;
    END IF;

    -- 5. Campaign global percentage fallback
    IF v_pct IS NULL THEN
      v_pct := coalesce(p_promo.discount_percent, 0);
    END IF;

    v_pct := least(100::numeric, greatest(0::numeric, coalesce(v_pct, 0)));
    IF v_pct > 0 THEN
      v_discount := round(p_unit_price * (v_pct / 100.0), 2) * p_quantity;
    END IF;

  ELSIF p_promo.promotion_type = 'fixed_discount' THEN
    v_base_fixed := coalesce(p_promo.discount_amount, 0);
    IF jsonb_typeof(p_promo.product_discounts) = 'object' THEN
      v_raw_val := coalesce(
        p_promo.product_discounts ->> p_product_id,
        p_promo.product_discounts ->> p_product_slug
      );
      IF v_raw_val IS NOT NULL AND v_raw_val ~ '^[0-9]+(\.[0-9]+)?$' THEN
        v_base_fixed := v_raw_val::numeric;
      END IF;
    END IF;
    v_discount := least(greatest(0::numeric, v_base_fixed), p_unit_price) * p_quantity;

  ELSIF p_promo.promotion_type = 'promotional_price'
        AND p_promo.promotional_price IS NOT NULL
        AND p_promo.promotional_price >= 0 THEN
    v_discount := greatest(0::numeric, p_unit_price - p_promo.promotional_price) * p_quantity;
  END IF;

  RETURN round(least(greatest(0::numeric, v_discount), v_item_total), 2);
END;
$function$;

-- ==============================================================================
-- 6. VALIDATED ORDER CREATOR & PUBLIC ENTRYPOINT (EXACT SIGNATURE PRESERVED)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.create_order_request_validated(
  customer_payload jsonb,
  items_payload jsonb,
  submission_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  now_ts timestamptz := pg_catalog.clock_timestamp();
  v_token text := trim(coalesce(submission_token, ''));
  v_new_order_id uuid;
  order_ref text;
  generated_tracking_token text;
  calculated_subtotal numeric(12,2) := 0;
  total_discount numeric(12,2) := 0;
  calculated_total numeric(12,2) := 0;
  v_ctx public.order_request_line_context%ROWTYPE;
  product_row public.products%ROWTYPE;
  promo_row public.promotions%ROWTYPE;
  gift_product_row public.products%ROWTYPE;
  line_total numeric(12,2);
  v_line_gross numeric(12,2);
  v_line_net numeric(12,2);
  v_best_line_discount numeric(12,2);
  v_best_line_promo_id text;
  v_cand_discount numeric(12,2);
  v_promo_used_so_far numeric(12,2);
  v_promo_cap_remaining numeric(12,2);
  v_bundle_discount numeric(12,2);
  v_bundle_qualifying_subtotal numeric(12,2);
  v_bundle_remaining_qualifying numeric(12,2);
  v_best_bundle_discount numeric(12,2) := 0;
  v_best_bundle_promo_id text := null;
  v_applied_bundle_promo_id text := null;
  v_applied_bundle_required_ids text[] := ARRAY[]::text[];
  v_all_existing_allow_stacking boolean := true;
  v_bundle_to_allocate numeric(12,2) := 0;
  v_bundle_remaining_basis numeric(12,2) := 0;
  v_bundle_line_remaining numeric(12,2) := 0;
  v_bundle_line_share numeric(12,2) := 0;
  v_bundle_qualifying_line_count integer := 0;
  v_bundle_line_idx integer := 0;
  v_primary_promo_id text := null;
  v_promo_snapshot jsonb := null;
  v_applied_promos jsonb := '[]'::jsonb;
  v_line_item_discounts jsonb := '{}'::jsonb;
  v_line_item_promo_ids jsonb := '{}'::jsonb;
  v_line_bundle_discounts jsonb := '{}'::jsonb;
  v_line_discounts jsonb := '{}'::jsonb;
  v_line_promo_ids jsonb := '{}'::jsonb;
  v_promo_discount_totals jsonb := '{}'::jsonb;
  v_promo_attributed_sales jsonb := '{}'::jsonb;
  v_line_attributed boolean := false;
  v_item_disc_part numeric(12,2);
  v_bundle_disc_part numeric(12,2);
  v_item_attr_share numeric(12,2);
  v_bundle_attr_share numeric(12,2);
  v_promo_id_iter text;
  v_promo_disc_iter numeric(12,2);
  v_promo_attr_iter numeric(12,2);
  v_gift_promo_id text := null;
  v_gift_qty_to_award integer := 0;
  v_gift_product_deducted integer := 0;
  v_gift_product_id_reserved text := null;
  v_gift_qualifying_product_id text := null;
  v_gift_attributed_sales numeric(12,2) := 0;
  v_qualifying_qty integer := 0;
  v_customer_phone text;
  v_customer_email text;
  v_prior_customer_redemptions integer := 0;
  v_all_bundle_present boolean;
  payment_method_value text;
  delivery_method_value text;
  trade_in_payload jsonb := null;
  has_trade_in boolean := false;
  trade_in_ref text := null;
  ti_category text;
  ti_brand text;
  ti_model text;
  ti_condition text;
  ti_arrangement text;
  ti_accessories jsonb;
  v_ctx_count integer := 0;
  v_line_discount_val numeric(12,2);
  v_line_promo_val text;
  v_gift_promo_already_reserved boolean := false;
  v_sum_line_totals numeric(12,2) := 0;
  v_sum_line_discounts numeric(12,2) := 0;
BEGIN
  IF v_token = '' OR char_length(v_token) < 12 OR char_length(v_token) > 128 THEN
    RAISE EXCEPTION 'Invalid order submission. Please refresh and try again.' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(items_payload) <> 'array' OR jsonb_array_length(items_payload) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty. Add at least one product before submitting.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::integer INTO v_ctx_count
  FROM public.order_request_line_context AS c
  WHERE c.submission_token = v_token;

  IF v_ctx_count <> jsonb_array_length(items_payload) THEN
    RAISE EXCEPTION 'Order line context is incomplete; submit orders through create_order_request.';
  END IF;

  payment_method_value := customer_payload ->> 'payment_method';
  delivery_method_value := customer_payload ->> 'fulfilment_type';
  v_customer_phone := trim(coalesce(customer_payload ->> 'phone', ''));
  v_customer_email := nullif(trim(coalesce(customer_payload ->> 'email', '')), '');

  IF coalesce(trim(customer_payload ->> 'full_name'), '') = '' THEN
    RAISE EXCEPTION 'Enter your full name.' USING ERRCODE = '22023';
  END IF;
  IF v_customer_phone = '' THEN
    RAISE EXCEPTION 'Enter your phone number.' USING ERRCODE = '22023';
  END IF;
  IF coalesce(trim(customer_payload ->> 'whatsapp'), '') = '' THEN
    RAISE EXCEPTION 'Enter your WhatsApp number.' USING ERRCODE = '22023';
  END IF;
  IF delivery_method_value NOT IN ('pickup', 'delivery') THEN
    RAISE EXCEPTION 'Choose delivery or pickup.' USING ERRCODE = '22023';
  END IF;
  IF delivery_method_value = 'delivery' AND coalesce(trim(customer_payload ->> 'delivery_address'), '') = '' THEN
    RAISE EXCEPTION 'Enter the delivery address.' USING ERRCODE = '22023';
  END IF;
  IF payment_method_value NOT IN ('Pay on Pickup', 'Mobile Money on Confirmation', 'Bank Transfer on Confirmation') THEN
    RAISE EXCEPTION 'Choose a valid payment preference.' USING ERRCODE = '22023';
  END IF;

  -- Validate optional trade-in payload (credit strictly 0 until physical inspection & handover)
  IF jsonb_typeof(customer_payload -> 'trade_in') = 'object' THEN
    trade_in_payload := customer_payload -> 'trade_in';
    has_trade_in := true;

    ti_category := trim(coalesce(trade_in_payload ->> 'device_category', ''));
    ti_brand := trim(coalesce(trade_in_payload ->> 'device_brand', ''));
    ti_model := trim(coalesce(trade_in_payload ->> 'device_model', ''));
    ti_condition := trim(coalesce(trade_in_payload ->> 'declared_overall_condition', ''));
    ti_arrangement := trim(coalesce(trade_in_payload ->> 'inspection_arrangement', 'store_visit'));

    IF ti_category NOT IN ('iPhone', 'Samsung Phone', 'Other Android Phone', 'MacBook', 'iPad', 'Apple Watch', 'Other Electronics') THEN
      RAISE EXCEPTION 'Choose a supported trade-in device category.' USING ERRCODE = '22023';
    END IF;
    IF ti_brand = '' OR char_length(ti_brand) > 80 THEN
      RAISE EXCEPTION 'Enter the brand of your trade-in device.' USING ERRCODE = '22023';
    END IF;
    IF ti_model = '' OR char_length(ti_model) > 160 THEN
      RAISE EXCEPTION 'Enter the model of your trade-in device.' USING ERRCODE = '22023';
    END IF;
    IF ti_condition NOT IN ('Excellent', 'Good', 'Fair', 'Damaged') THEN
      RAISE EXCEPTION 'Choose the overall condition of your trade-in device.' USING ERRCODE = '22023';
    END IF;
    IF ti_arrangement NOT IN ('store_visit', 'appointment_request') THEN
      RAISE EXCEPTION 'Choose how you will bring your device for physical inspection.' USING ERRCODE = '22023';
    END IF;
    IF coalesce((trade_in_payload ->> 'customer_declaration_accepted')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm the trade-in physical inspection declaration before submitting.' USING ERRCODE = '22023';
    END IF;
    ti_accessories := CASE
      WHEN jsonb_typeof(trade_in_payload -> 'declared_accessories') = 'array'
      THEN trade_in_payload -> 'declared_accessories'
      ELSE '[]'::jsonb
    END;
  END IF;

  -- Phase 1: Sum authoritative pre-locked line totals from order_request_line_context
  FOR v_ctx IN
    SELECT c.*
    FROM public.order_request_line_context AS c
    WHERE c.submission_token = v_token
    ORDER BY c.item_index ASC
  LOOP
    calculated_subtotal := calculated_subtotal + round(v_ctx.expected_unit_price * v_ctx.quantity, 2);
  END LOOP;

  -- Phase 2: Tier 3 lock — lock active candidate promotions in strict ascending ID order.
  -- Tier 1 (products ASC including all active/scheduled free-gift products) and
  -- Tier 2 (product_variants ASC) locks were already acquired by create_order_request.
  FOR promo_row IN
    SELECT p.*
    FROM public.promotions AS p
    WHERE p.status = 'active'
      AND p.is_enabled = true
      AND (p.start_date IS NULL OR p.start_date <= now_ts)
      AND (p.end_date IS NULL OR p.end_date >= now_ts)
      AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit)
      AND (p.min_order_subtotal <= calculated_subtotal)
    ORDER BY p.id ASC
    FOR UPDATE
  LOOP
    NULL;
  END LOOP;

  -- Phase 2A: Item-Level Discounts (percentage_discount, fixed_discount, promotional_price)
  -- Enforces campaign-wide max_discount_amount across ALL eligible lines receiving the same promotion.
  FOR v_ctx IN
    SELECT c.*
    FROM public.order_request_line_context AS c
    WHERE c.submission_token = v_token
    ORDER BY c.item_index ASC
  LOOP
    v_best_line_discount := 0;
    v_best_line_promo_id := NULL;

    FOR promo_row IN
      SELECT p.*
      FROM public.promotions AS p
      WHERE p.status = 'active'
        AND p.is_enabled = true
        AND p.promotion_type IN ('percentage_discount', 'fixed_discount', 'promotional_price')
        AND (p.start_date IS NULL OR p.start_date <= now_ts)
        AND (p.end_date IS NULL OR p.end_date >= now_ts)
        AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit)
        AND (p.min_order_subtotal <= calculated_subtotal)
      ORDER BY p.priority DESC, p.created_at ASC, p.id ASC
    LOOP
      -- Respect per-customer redemption limit (excluding cancelled or soft-deleted orders)
      IF coalesce(promo_row.customer_redemption_limit, 0) > 0 THEN
        SELECT count(*)::integer INTO v_prior_customer_redemptions
        FROM public.promotion_redemptions AS pr
        JOIN public.orders AS o ON o.id = pr.order_id
        WHERE pr.promotion_id = promo_row.id
          AND o.deleted_at IS NULL
          AND o.order_status <> 'Cancelled'
          AND (
            lower(trim(pr.customer_phone)) = lower(v_customer_phone)
            OR (v_customer_email IS NOT NULL AND lower(trim(coalesce(pr.customer_email, ''))) = lower(v_customer_email))
          );
        IF v_prior_customer_redemptions >= promo_row.customer_redemption_limit THEN
          CONTINUE;
        END IF;
      END IF;

      IF public.promotion_line_is_eligible(
        promo_row,
        v_ctx.product_id,
        v_ctx.product_slug,
        v_ctx.product_category,
        v_ctx.variant_id,
        v_ctx.selected_storage,
        v_ctx.expected_unit_price
      ) THEN
        v_cand_discount := public.promotion_resolve_item_discount(
          promo_row,
          v_ctx.product_id,
          v_ctx.product_slug,
          v_ctx.product_category,
          v_ctx.variant_id,
          v_ctx.selected_storage,
          v_ctx.expected_unit_price,
          v_ctx.quantity
        );

        -- Enforce campaign-wide max_discount_amount across the entire promotion redemption
        IF coalesce(promo_row.max_discount_amount, 0) > 0 THEN
          v_promo_used_so_far := coalesce((v_promo_discount_totals ->> promo_row.id)::numeric(12,2), 0);
          v_promo_cap_remaining := round(greatest(0::numeric, promo_row.max_discount_amount - v_promo_used_so_far), 2);
          v_cand_discount := least(v_cand_discount, v_promo_cap_remaining);
        END IF;

        IF v_cand_discount > v_best_line_discount THEN
          v_best_line_discount := v_cand_discount;
          v_best_line_promo_id := promo_row.id;
        END IF;
      END IF;
    END LOOP;

    IF v_best_line_discount > 0 AND v_best_line_promo_id IS NOT NULL THEN
      v_line_item_discounts := pg_catalog.jsonb_set(
        v_line_item_discounts,
        ARRAY[v_ctx.item_index::text],
        pg_catalog.to_jsonb(v_best_line_discount),
        true
      );
      v_line_item_promo_ids := pg_catalog.jsonb_set(
        v_line_item_promo_ids,
        ARRAY[v_ctx.item_index::text],
        pg_catalog.to_jsonb(v_best_line_promo_id),
        true
      );
      v_line_discounts := pg_catalog.jsonb_set(
        v_line_discounts,
        ARRAY[v_ctx.item_index::text],
        pg_catalog.to_jsonb(v_best_line_discount),
        true
      );
      v_line_promo_ids := pg_catalog.jsonb_set(
        v_line_promo_ids,
        ARRAY[v_ctx.item_index::text],
        pg_catalog.to_jsonb(v_best_line_promo_id),
        true
      );
      v_promo_discount_totals := pg_catalog.jsonb_set(
        v_promo_discount_totals,
        ARRAY[v_best_line_promo_id],
        pg_catalog.to_jsonb(
          round(coalesce((v_promo_discount_totals ->> v_best_line_promo_id)::numeric, 0) + v_best_line_discount, 2)
        ),
        true
      );
      total_discount := total_discount + v_best_line_discount;
      IF v_primary_promo_id IS NULL THEN
        v_primary_promo_id := v_best_line_promo_id;
      END IF;
    END IF;
  END LOOP;

  -- Phase 2B: Bundle Promotions
  -- Calculates percentage/fixed/promotional_price strictly against qualifying bundle subtotal,
  -- enforces bidirectional allow_stacking, and allocates bundle savings across qualifying order_items.
  FOR promo_row IN
    SELECT p.*
    FROM public.promotions AS p
    WHERE p.status = 'active'
      AND p.is_enabled = true
      AND p.promotion_type = 'bundle'
      AND coalesce(pg_catalog.array_length(p.bundle_required_product_ids, 1), 0) >= 2
      AND (p.start_date IS NULL OR p.start_date <= now_ts)
      AND (p.end_date IS NULL OR p.end_date >= now_ts)
      AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit)
      AND (p.min_order_subtotal <= calculated_subtotal)
    ORDER BY p.priority DESC, p.created_at ASC, p.id ASC
  LOOP
    IF coalesce(promo_row.customer_redemption_limit, 0) > 0 THEN
      SELECT count(*)::integer INTO v_prior_customer_redemptions
      FROM public.promotion_redemptions AS pr
      JOIN public.orders AS o ON o.id = pr.order_id
      WHERE pr.promotion_id = promo_row.id
        AND o.deleted_at IS NULL
        AND o.order_status <> 'Cancelled'
        AND (
          lower(trim(pr.customer_phone)) = lower(v_customer_phone)
          OR (v_customer_email IS NOT NULL AND lower(trim(coalesce(pr.customer_email, ''))) = lower(v_customer_email))
        );
      IF v_prior_customer_redemptions >= promo_row.customer_redemption_limit THEN
        CONTINUE;
      END IF;
    END IF;

    -- Every required product in bundle_required_product_ids must appear on a non-excluded cart line
    SELECT NOT EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(promo_row.bundle_required_product_ids) AS req(prod_ref)
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.order_request_line_context AS c
        WHERE c.submission_token = v_token
          AND (c.product_id = req.prod_ref OR c.product_slug = req.prod_ref)
          AND NOT (
            coalesce(pg_catalog.array_length(promo_row.excluded_product_ids, 1), 0) > 0
            AND (c.product_id = ANY(promo_row.excluded_product_ids) OR c.product_slug = ANY(promo_row.excluded_product_ids))
          )
          AND NOT (
            coalesce(pg_catalog.array_length(promo_row.excluded_categories, 1), 0) > 0
            AND EXISTS (
              SELECT 1 FROM pg_catalog.unnest(promo_row.excluded_categories) AS ec(val)
              WHERE lower(trim(coalesce(ec.val, ''))) = lower(trim(coalesce(c.product_category, '')))
            )
          )
      )
    ) INTO v_all_bundle_present;

    IF v_all_bundle_present THEN
      SELECT coalesce(sum(round(c.expected_unit_price * c.quantity, 2)), 0)::numeric(12,2)
        INTO v_bundle_qualifying_subtotal
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
        AND (
          c.product_id = ANY(promo_row.bundle_required_product_ids)
          OR c.product_slug = ANY(promo_row.bundle_required_product_ids)
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_product_ids, 1), 0) > 0
          AND (c.product_id = ANY(promo_row.excluded_product_ids) OR c.product_slug = ANY(promo_row.excluded_product_ids))
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_categories, 1), 0) > 0
          AND EXISTS (
            SELECT 1 FROM pg_catalog.unnest(promo_row.excluded_categories) AS ec(val)
            WHERE lower(trim(coalesce(ec.val, ''))) = lower(trim(coalesce(c.product_category, '')))
          )
        );

      v_bundle_discount := 0;
      IF coalesce(promo_row.bundle_discount_amount, 0) > 0 THEN
        v_bundle_discount := promo_row.bundle_discount_amount;
      ELSIF coalesce(promo_row.bundle_discount_percent, 0) > 0 THEN
        -- Percentage bundle discounts apply ONLY to the qualifying bundle subtotal
        v_bundle_discount := round(v_bundle_qualifying_subtotal * (promo_row.bundle_discount_percent / 100.0), 2);
      ELSIF promo_row.promotional_price IS NOT NULL AND promo_row.promotional_price >= 0 THEN
        v_bundle_discount := greatest(0::numeric, v_bundle_qualifying_subtotal - promo_row.promotional_price);
      END IF;

      -- Enforce campaign-wide max_discount_amount cap and bound strictly by qualifying bundle subtotal
      IF coalesce(promo_row.max_discount_amount, 0) > 0 THEN
        v_bundle_discount := least(v_bundle_discount, promo_row.max_discount_amount);
      END IF;
      v_bundle_discount := round(least(greatest(0::numeric, v_bundle_discount), v_bundle_qualifying_subtotal), 2);

      IF v_bundle_discount > v_best_bundle_discount THEN
        v_best_bundle_discount := v_bundle_discount;
        v_best_bundle_promo_id := promo_row.id;
      END IF;
    END IF;
  END LOOP;

  IF v_best_bundle_discount > 0 AND v_best_bundle_promo_id IS NOT NULL THEN
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_best_bundle_promo_id;

    -- Bidirectional allow_stacking: stack ONLY if the bundle AND every already-applied discount promo allow stacking.
    v_all_existing_allow_stacking := true;
    IF total_discount > 0 THEN
      SELECT coalesce(bool_and(p.allow_stacking), true)
        INTO v_all_existing_allow_stacking
      FROM jsonb_object_keys(v_promo_discount_totals) AS k(pid)
      JOIN public.promotions AS p ON p.id = k.pid;
    END IF;

    IF total_discount = 0 OR (promo_row.allow_stacking AND v_all_existing_allow_stacking) THEN
      -- Compute remaining undiscounted subtotal on qualifying bundle lines
      SELECT coalesce(
        sum(
          greatest(
            0::numeric,
            round(c.expected_unit_price * c.quantity, 2)
            - coalesce((v_line_item_discounts ->> c.item_index::text)::numeric(12,2), 0)
          )
        ),
        0
      )::numeric(12,2)
        INTO v_bundle_remaining_qualifying
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
        AND (
          c.product_id = ANY(promo_row.bundle_required_product_ids)
          OR c.product_slug = ANY(promo_row.bundle_required_product_ids)
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_product_ids, 1), 0) > 0
          AND (c.product_id = ANY(promo_row.excluded_product_ids) OR c.product_slug = ANY(promo_row.excluded_product_ids))
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_categories, 1), 0) > 0
          AND EXISTS (
            SELECT 1 FROM pg_catalog.unnest(promo_row.excluded_categories) AS ec(val)
            WHERE lower(trim(coalesce(ec.val, ''))) = lower(trim(coalesce(c.product_category, '')))
          )
        );

      v_bundle_to_allocate := round(least(v_best_bundle_discount, v_bundle_remaining_qualifying), 2);
      IF v_bundle_to_allocate > 0 THEN
        v_applied_bundle_promo_id := v_best_bundle_promo_id;
        v_applied_bundle_required_ids := coalesce(promo_row.bundle_required_product_ids, ARRAY[]::text[]);
        total_discount := round(least(calculated_subtotal, total_discount + v_bundle_to_allocate), 2);
        v_promo_discount_totals := pg_catalog.jsonb_set(
          v_promo_discount_totals,
          ARRAY[v_applied_bundle_promo_id],
          pg_catalog.to_jsonb(
            round(coalesce((v_promo_discount_totals ->> v_applied_bundle_promo_id)::numeric, 0) + v_bundle_to_allocate, 2)
          ),
          true
        );
        IF v_primary_promo_id IS NULL THEN
          v_primary_promo_id := v_applied_bundle_promo_id;
        END IF;
      END IF;
    ELSIF v_best_bundle_discount > total_discount THEN
      -- Non-stackable bundle yields higher savings than existing item discounts: replace cleanly
      v_bundle_to_allocate := v_best_bundle_discount;
      v_applied_bundle_promo_id := v_best_bundle_promo_id;
      v_applied_bundle_required_ids := coalesce(promo_row.bundle_required_product_ids, ARRAY[]::text[]);
      total_discount := v_bundle_to_allocate;
      v_line_item_discounts := '{}'::jsonb;
      v_line_item_promo_ids := '{}'::jsonb;
      v_line_discounts := '{}'::jsonb;
      v_line_promo_ids := '{}'::jsonb;
      v_promo_discount_totals := pg_catalog.jsonb_build_object(v_applied_bundle_promo_id, v_bundle_to_allocate);
      v_primary_promo_id := v_applied_bundle_promo_id;
    END IF;

    -- Allocate applied bundle savings proportionally (penny-exact) across qualifying bundle order_items
    IF v_applied_bundle_promo_id IS NOT NULL AND v_bundle_to_allocate > 0 THEN
      SELECT count(*)::integer,
             coalesce(
               sum(
                 greatest(
                   0::numeric,
                   round(c.expected_unit_price * c.quantity, 2)
                   - coalesce((v_line_item_discounts ->> c.item_index::text)::numeric(12,2), 0)
                 )
               ),
               0
             )::numeric(12,2)
        INTO v_bundle_qualifying_line_count, v_bundle_remaining_basis
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
        AND (
          c.product_id = ANY(v_applied_bundle_required_ids)
          OR c.product_slug = ANY(v_applied_bundle_required_ids)
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_product_ids, 1), 0) > 0
          AND (c.product_id = ANY(promo_row.excluded_product_ids) OR c.product_slug = ANY(promo_row.excluded_product_ids))
        )
        AND NOT (
          coalesce(pg_catalog.array_length(promo_row.excluded_categories, 1), 0) > 0
          AND EXISTS (
            SELECT 1 FROM pg_catalog.unnest(promo_row.excluded_categories) AS ec(val)
            WHERE lower(trim(coalesce(ec.val, ''))) = lower(trim(coalesce(c.product_category, '')))
          )
        )
        AND greatest(
              0::numeric,
              round(c.expected_unit_price * c.quantity, 2)
              - coalesce((v_line_item_discounts ->> c.item_index::text)::numeric(12,2), 0)
            ) > 0;

      v_bundle_line_idx := 0;
      FOR v_ctx IN
        SELECT c.*
        FROM public.order_request_line_context AS c
        WHERE c.submission_token = v_token
          AND (
            c.product_id = ANY(v_applied_bundle_required_ids)
            OR c.product_slug = ANY(v_applied_bundle_required_ids)
          )
          AND NOT (
            coalesce(pg_catalog.array_length(promo_row.excluded_product_ids, 1), 0) > 0
            AND (c.product_id = ANY(promo_row.excluded_product_ids) OR c.product_slug = ANY(promo_row.excluded_product_ids))
          )
          AND NOT (
            coalesce(pg_catalog.array_length(promo_row.excluded_categories, 1), 0) > 0
            AND EXISTS (
              SELECT 1 FROM pg_catalog.unnest(promo_row.excluded_categories) AS ec(val)
              WHERE lower(trim(coalesce(ec.val, ''))) = lower(trim(coalesce(c.product_category, '')))
            )
          )
          AND greatest(
                0::numeric,
                round(c.expected_unit_price * c.quantity, 2)
                - coalesce((v_line_item_discounts ->> c.item_index::text)::numeric(12,2), 0)
              ) > 0
        ORDER BY c.item_index ASC
      LOOP
        v_bundle_line_idx := v_bundle_line_idx + 1;
        v_bundle_line_remaining := round(
          greatest(
            0::numeric,
            round(v_ctx.expected_unit_price * v_ctx.quantity, 2)
            - coalesce((v_line_item_discounts ->> v_ctx.item_index::text)::numeric(12,2), 0)
          ),
          2
        );

        IF v_bundle_line_idx >= v_bundle_qualifying_line_count OR v_bundle_remaining_basis <= v_bundle_line_remaining THEN
          v_bundle_line_share := round(least(v_bundle_line_remaining, v_bundle_to_allocate), 2);
        ELSE
          v_bundle_line_share := round(
            least(
              v_bundle_line_remaining,
              v_bundle_to_allocate,
              round(v_bundle_to_allocate * (v_bundle_line_remaining / v_bundle_remaining_basis), 2)
            ),
            2
          );
        END IF;

        v_bundle_to_allocate := round(greatest(0::numeric, v_bundle_to_allocate - v_bundle_line_share), 2);
        v_bundle_remaining_basis := round(greatest(0::numeric, v_bundle_remaining_basis - v_bundle_line_remaining), 2);

        IF v_bundle_line_share > 0 THEN
          v_line_bundle_discounts := pg_catalog.jsonb_set(
            v_line_bundle_discounts,
            ARRAY[v_ctx.item_index::text],
            pg_catalog.to_jsonb(v_bundle_line_share),
            true
          );
          v_line_discounts := pg_catalog.jsonb_set(
            v_line_discounts,
            ARRAY[v_ctx.item_index::text],
            pg_catalog.to_jsonb(
              round(coalesce((v_line_discounts ->> v_ctx.item_index::text)::numeric, 0) + v_bundle_line_share, 2)
            ),
            true
          );
          IF (v_line_promo_ids ->> v_ctx.item_index::text) IS NULL THEN
            v_line_promo_ids := pg_catalog.jsonb_set(
              v_line_promo_ids,
              ARRAY[v_ctx.item_index::text],
              pg_catalog.to_jsonb(v_applied_bundle_promo_id),
              true
            );
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  -- Phase 2C: Free Gift Promotions (gift catalogue product rows ALREADY locked in Tier 1!)
  FOR promo_row IN
    SELECT p.*
    FROM public.promotions AS p
    WHERE p.status = 'active'
      AND p.is_enabled = true
      AND p.promotion_type = 'free_gift'
      AND p.gift_stock_quantity > 0
      AND (p.start_date IS NULL OR p.start_date <= now_ts)
      AND (p.end_date IS NULL OR p.end_date >= now_ts)
      AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit)
      AND (p.min_order_subtotal <= calculated_subtotal)
    ORDER BY p.priority DESC, p.created_at ASC, p.id ASC
  LOOP
    IF coalesce(promo_row.customer_redemption_limit, 0) > 0 THEN
      SELECT count(*)::integer INTO v_prior_customer_redemptions
      FROM public.promotion_redemptions AS pr
      JOIN public.orders AS o ON o.id = pr.order_id
      WHERE pr.promotion_id = promo_row.id
        AND o.deleted_at IS NULL
        AND o.order_status <> 'Cancelled'
        AND (
          lower(trim(pr.customer_phone)) = lower(v_customer_phone)
          OR (v_customer_email IS NOT NULL AND lower(trim(coalesce(pr.customer_email, ''))) = lower(v_customer_email))
        );
      IF v_prior_customer_redemptions >= promo_row.customer_redemption_limit THEN
        CONTINUE;
      END IF;
    END IF;

    v_qualifying_qty := 0;
    v_gift_qualifying_product_id := NULL;
    FOR v_ctx IN
      SELECT c.*
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
      ORDER BY c.item_index ASC
    LOOP
      IF public.promotion_line_is_eligible(
        promo_row,
        v_ctx.product_id,
        v_ctx.product_slug,
        v_ctx.product_category,
        v_ctx.variant_id,
        v_ctx.selected_storage,
        v_ctx.expected_unit_price
      ) THEN
        v_qualifying_qty := v_qualifying_qty + v_ctx.quantity;
        IF v_gift_qualifying_product_id IS NULL THEN
          v_gift_qualifying_product_id := v_ctx.product_id;
        END IF;
      END IF;
    END LOOP;

    IF v_qualifying_qty > 0 THEN
      v_gift_qty_to_award := least(
        v_qualifying_qty * greatest(1, coalesce(promo_row.gift_quantity_per_purchase, 1)),
        greatest(1, coalesce(promo_row.max_gifts_per_order, 1)),
        promo_row.gift_stock_quantity
      );
      v_gift_product_deducted := 0;
      v_gift_product_id_reserved := NULL;

      IF v_gift_qty_to_award > 0 AND nullif(trim(coalesce(promo_row.gift_product_id, '')), '') IS NOT NULL THEN
        -- Row is already locked in Tier 1 (products ASC) by create_order_request.
        SELECT gp.* INTO gift_product_row
        FROM public.products AS gp
        WHERE gp.id = promo_row.gift_product_id
           OR gp.slug = promo_row.gift_product_id
        ORDER BY (gp.id = promo_row.gift_product_id) DESC
        LIMIT 1;

        IF FOUND THEN
          IF gift_product_row.archived OR NOT gift_product_row.available
             OR gift_product_row.stock_status IN ('Out of Stock', 'Sold')
             OR gift_product_row.stock_quantity <= 0 THEN
            v_gift_qty_to_award := 0;
          ELSE
            v_gift_qty_to_award := least(v_gift_qty_to_award, gift_product_row.stock_quantity);
            v_gift_product_id_reserved := gift_product_row.id;
            v_gift_product_deducted := v_gift_qty_to_award;
          END IF;
        END IF;
      END IF;

      IF v_gift_qty_to_award > 0 THEN
        v_gift_promo_id := promo_row.id;
        IF v_primary_promo_id IS NULL THEN
          v_primary_promo_id := v_gift_promo_id;
        END IF;
        EXIT;
      END IF;
    END IF;
  END LOOP;

  -- Compute non-overlapping per-promotion attributed_sales directly from exact line net totals
  -- Guarantees SUM(attributed_sales across all promos on this order) <= orders.total_amount.
  v_sum_line_discounts := 0;
  v_sum_line_totals := 0;
  v_gift_attributed_sales := 0;

  IF v_gift_promo_id IS NOT NULL THEN
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_gift_promo_id;
  END IF;

  FOR v_ctx IN
    SELECT c.*
    FROM public.order_request_line_context AS c
    WHERE c.submission_token = v_token
    ORDER BY c.item_index ASC
  LOOP
    v_line_gross := round(v_ctx.expected_unit_price * v_ctx.quantity, 2);
    v_line_discount_val := coalesce((v_line_discounts ->> v_ctx.item_index::text)::numeric(12,2), 0);
    v_line_net := round(greatest(0::numeric, v_line_gross - v_line_discount_val), 2);
    v_sum_line_discounts := round(v_sum_line_discounts + v_line_discount_val, 2);
    v_sum_line_totals := round(v_sum_line_totals + v_line_net, 2);

    v_item_disc_part := coalesce((v_line_item_discounts ->> v_ctx.item_index::text)::numeric(12,2), 0);
    v_bundle_disc_part := coalesce((v_line_bundle_discounts ->> v_ctx.item_index::text)::numeric(12,2), 0);
    v_line_attributed := false;

    IF v_item_disc_part > 0 AND v_bundle_disc_part > 0 AND v_applied_bundle_promo_id IS NOT NULL THEN
      -- Line received stacked item + bundle discounts: split line net proportionally without double-counting
      v_item_attr_share := round(v_line_net * (v_item_disc_part / (v_item_disc_part + v_bundle_disc_part)), 2);
      v_bundle_attr_share := round(greatest(0::numeric, v_line_net - v_item_attr_share), 2);
      v_promo_id_iter := v_line_item_promo_ids ->> v_ctx.item_index::text;

      v_promo_attributed_sales := pg_catalog.jsonb_set(
        v_promo_attributed_sales,
        ARRAY[v_promo_id_iter],
        pg_catalog.to_jsonb(round(coalesce((v_promo_attributed_sales ->> v_promo_id_iter)::numeric, 0) + v_item_attr_share, 2)),
        true
      );
      v_promo_attributed_sales := pg_catalog.jsonb_set(
        v_promo_attributed_sales,
        ARRAY[v_applied_bundle_promo_id],
        pg_catalog.to_jsonb(round(coalesce((v_promo_attributed_sales ->> v_applied_bundle_promo_id)::numeric, 0) + v_bundle_attr_share, 2)),
        true
      );
      v_line_attributed := true;
    ELSIF v_item_disc_part > 0 THEN
      v_promo_id_iter := v_line_item_promo_ids ->> v_ctx.item_index::text;
      v_promo_attributed_sales := pg_catalog.jsonb_set(
        v_promo_attributed_sales,
        ARRAY[v_promo_id_iter],
        pg_catalog.to_jsonb(round(coalesce((v_promo_attributed_sales ->> v_promo_id_iter)::numeric, 0) + v_line_net, 2)),
        true
      );
      v_line_attributed := true;
    ELSIF v_bundle_disc_part > 0 AND v_applied_bundle_promo_id IS NOT NULL THEN
      v_promo_attributed_sales := pg_catalog.jsonb_set(
        v_promo_attributed_sales,
        ARRAY[v_applied_bundle_promo_id],
        pg_catalog.to_jsonb(round(coalesce((v_promo_attributed_sales ->> v_applied_bundle_promo_id)::numeric, 0) + v_line_net, 2)),
        true
      );
      v_line_attributed := true;
    END IF;

    -- Attribute unattributed qualifying lines to the free-gift promotion without double-counting discounted lines
    IF NOT v_line_attributed AND v_gift_promo_id IS NOT NULL AND v_gift_qty_to_award > 0 THEN
      IF public.promotion_line_is_eligible(
        promo_row,
        v_ctx.product_id,
        v_ctx.product_slug,
        v_ctx.product_category,
        v_ctx.variant_id,
        v_ctx.selected_storage,
        v_ctx.expected_unit_price
      ) THEN
        v_gift_attributed_sales := round(v_gift_attributed_sales + v_line_net, 2);
      END IF;
    END IF;
  END LOOP;

  total_discount := v_sum_line_discounts;
  calculated_total := v_sum_line_totals;

  -- Reconcile order totals strictly with sum of order_items
  IF calculated_total <> round(greatest(0::numeric, calculated_subtotal - total_discount), 2) THEN
    RAISE EXCEPTION 'Order total reconciliation mismatch detected; checkout aborted safely.';
  END IF;

  -- Build authoritative promotion_snapshot JSON preserving full applied promotion breakdown
  FOR v_promo_id_iter, v_promo_disc_iter IN
    SELECT kv.key, (kv.value #>> '{}')::numeric(12,2)
    FROM jsonb_each(v_promo_discount_totals) AS kv(key, value)
    WHERE (kv.value #>> '{}')::numeric(12,2) > 0
    ORDER BY kv.key
  LOOP
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_promo_id_iter;
    v_promo_attr_iter := coalesce((v_promo_attributed_sales ->> v_promo_id_iter)::numeric(12,2), 0);
    v_applied_promos := v_applied_promos || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'id', promo_row.id,
        'title', promo_row.title,
        'type', promo_row.promotion_type,
        'discount_amount', v_promo_disc_iter,
        'attributed_sales', v_promo_attr_iter
      )
    );
  END LOOP;

  IF v_gift_promo_id IS NOT NULL AND v_gift_qty_to_award > 0 THEN
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_gift_promo_id;
    v_applied_promos := v_applied_promos || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'id', promo_row.id,
        'title', promo_row.title,
        'type', promo_row.promotion_type,
        'gift_product_id', promo_row.gift_product_id,
        'gift_product_name', promo_row.gift_product_name,
        'gift_quantity', v_gift_qty_to_award,
        'attributed_sales', v_gift_attributed_sales
      )
    );
  END IF;

  IF v_primary_promo_id IS NOT NULL THEN
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_primary_promo_id;
    v_promo_snapshot := pg_catalog.jsonb_build_object(
      'id', promo_row.id,
      'title', promo_row.title,
      'type', promo_row.promotion_type,
      'discount_amount', total_discount,
      'gift_quantity', v_gift_qty_to_award,
      'applied_promotions', v_applied_promos
    );
  END IF;

  order_ref := public.generate_order_reference();
  generated_tracking_token := encode(extensions.gen_random_bytes(32), 'hex');

  -- Phase 3: Insert Order (strictly manual payment: Unpaid, amount_paid = 0, approved_trade_in_credit = 0)
  INSERT INTO public.orders (
    reference_number,
    client_submission_token,
    tracking_token,
    order_type,
    customer_name,
    customer_phone,
    customer_whatsapp,
    customer_email,
    delivery_method,
    delivery_address,
    region,
    city,
    landmark,
    delivery_notes,
    customer_notes,
    subtotal,
    discount_amount,
    delivery_fee,
    approved_trade_in_credit,
    total_amount,
    amount_paid,
    payment_method,
    payment_status,
    order_status,
    applied_promotion_id,
    promotion_snapshot
  ) VALUES (
    order_ref,
    v_token,
    generated_tracking_token,
    CASE WHEN has_trade_in THEN 'trade_in' ELSE 'regular' END,
    trim(customer_payload ->> 'full_name'),
    v_customer_phone,
    trim(customer_payload ->> 'whatsapp'),
    v_customer_email,
    delivery_method_value,
    nullif(trim(coalesce(customer_payload ->> 'delivery_address', '')), ''),
    nullif(trim(coalesce(customer_payload ->> 'region', '')), ''),
    nullif(trim(coalesce(customer_payload ->> 'city', '')), ''),
    nullif(trim(coalesce(customer_payload ->> 'landmark', '')), ''),
    nullif(trim(coalesce(customer_payload ->> 'delivery_notes', '')), ''),
    nullif(trim(coalesce(customer_payload ->> 'additional_note', '')), ''),
    calculated_subtotal,
    total_discount,
    null,
    0,
    calculated_total,
    0,
    payment_method_value,
    'Unpaid',
    'Pending',
    v_primary_promo_id,
    v_promo_snapshot
  )
  RETURNING id INTO v_new_order_id;

  -- Phase 4: Insert Standard Order Items with exact authoritative unit_price, allocated discounts,
  -- battery_health, warranty, and exact reconciled line_total
  FOR v_ctx IN
    SELECT c.*
    FROM public.order_request_line_context AS c
    WHERE c.submission_token = v_token
    ORDER BY c.item_index ASC
  LOOP
    SELECT pr.* INTO product_row FROM public.products AS pr WHERE pr.id = v_ctx.product_id;
    v_line_discount_val := coalesce((v_line_discounts ->> v_ctx.item_index::text)::numeric(12,2), 0);
    v_line_promo_val := v_line_promo_ids ->> v_ctx.item_index::text;
    line_total := round(greatest(0::numeric, round(v_ctx.expected_unit_price * v_ctx.quantity, 2) - v_line_discount_val), 2);

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name,
      product_slug,
      product_image,
      quantity,
      unit_price,
      selected_storage,
      selected_colour,
      selected_condition,
      battery_health,
      warranty,
      line_total,
      is_free_gift,
      promotional_discount,
      applied_promotion_id
    ) VALUES (
      v_new_order_id,
      product_row.id,
      product_row.name,
      product_row.slug,
      coalesce(nullif(product_row.images -> 0 ->> 'src', ''), ''),
      v_ctx.quantity,
      v_ctx.expected_unit_price,
      v_ctx.selected_storage,
      v_ctx.selected_colour,
      v_ctx.selected_condition,
      product_row.battery_health,
      product_row.warranty,
      line_total,
      false,
      v_line_discount_val,
      v_line_promo_val
    );
  END LOOP;

  -- Phase 5 & 6: Atomic Promotion Redemptions, Free-Gift Insertion & Promotion Reservations
  -- All promotions were already locked in Tier 3 (ascending ID order) and gift products in Tier 1.
  FOR v_promo_id_iter, v_promo_disc_iter IN
    SELECT kv.key, (kv.value #>> '{}')::numeric(12,2)
    FROM jsonb_each(v_promo_discount_totals) AS kv(key, value)
    WHERE (kv.value #>> '{}')::numeric(12,2) > 0
    ORDER BY kv.key ASC
  LOOP
    v_promo_attr_iter := coalesce((v_promo_attributed_sales ->> v_promo_id_iter)::numeric(12,2), 0);

    UPDATE public.promotions AS p
    SET current_redemptions = p.current_redemptions + 1,
        orders_count = p.orders_count + 1,
        total_discount_given = p.total_discount_given + v_promo_disc_iter,
        total_attributed_sales = p.total_attributed_sales + v_promo_attr_iter,
        updated_at = pg_catalog.now()
    WHERE p.id = v_promo_id_iter
      AND (p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Promotion redemption limit was reached during checkout; please retry.';
    END IF;

    INSERT INTO public.promotion_redemptions (
      promotion_id, order_id, order_reference, customer_phone, customer_email,
      discount_amount, gift_product_id, gift_quantity
    ) VALUES (
      v_promo_id_iter, v_new_order_id, order_ref, v_customer_phone, v_customer_email,
      v_promo_disc_iter, NULL, 0
    );

    INSERT INTO public.order_promotion_reservations (
      order_id, promotion_id, gift_quantity, gift_product_id, gift_product_quantity,
      discount_amount, attributed_sales, state
    ) VALUES (
      v_new_order_id, v_promo_id_iter, 0, NULL, 0,
      v_promo_disc_iter, v_promo_attr_iter, 'reserved'
    );

    IF v_promo_id_iter = v_gift_promo_id THEN
      v_gift_promo_already_reserved := true;
    END IF;
  END LOOP;

  IF v_gift_promo_id IS NOT NULL AND v_gift_qty_to_award > 0 THEN
    SELECT p.* INTO promo_row FROM public.promotions AS p WHERE p.id = v_gift_promo_id;

    IF v_gift_product_id_reserved IS NOT NULL AND v_gift_product_deducted > 0 THEN
      UPDATE public.products AS gp
      SET stock_quantity = gp.stock_quantity - v_gift_product_deducted,
          stock_status = CASE
            WHEN gp.stock_quantity - v_gift_product_deducted <= 0 THEN 'Out of Stock'
            WHEN gp.stock_quantity - v_gift_product_deducted <= 2 THEN 'Low Stock'
            ELSE gp.stock_status
          END,
          updated_at = pg_catalog.now()
      WHERE gp.id = v_gift_product_id_reserved
        AND gp.archived = false
        AND gp.available = true
        AND gp.stock_status NOT IN ('Out of Stock', 'Sold')
        AND gp.stock_quantity >= v_gift_product_deducted;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'The promotional free gift is no longer available in stock.';
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name,
      product_slug,
      product_image,
      quantity,
      unit_price,
      selected_storage,
      selected_colour,
      selected_condition,
      battery_health,
      warranty,
      line_total,
      is_free_gift,
      promotional_discount,
      qualifying_product_id,
      applied_promotion_id
    ) VALUES (
      v_new_order_id,
      v_gift_product_id_reserved,
      coalesce(promo_row.gift_product_name, 'Promotional Free Gift'),
      coalesce(promo_row.gift_product_slug, 'free-gift'),
      coalesce(promo_row.gift_product_image, ''),
      v_gift_qty_to_award,
      0.00,
      'Standard',
      'Standard',
      'Brand New',
      NULL,
      NULL,
      0.00,
      true,
      0.00,
      v_gift_qualifying_product_id,
      v_gift_promo_id
    );

    UPDATE public.promotions AS p
    SET gift_stock_quantity = p.gift_stock_quantity - v_gift_qty_to_award,
        total_gifts_allocated = p.total_gifts_allocated + v_gift_qty_to_award,
        current_redemptions = CASE WHEN v_gift_promo_already_reserved THEN p.current_redemptions ELSE p.current_redemptions + 1 END,
        orders_count = CASE WHEN v_gift_promo_already_reserved THEN p.orders_count ELSE p.orders_count + 1 END,
        total_attributed_sales = CASE WHEN v_gift_promo_already_reserved THEN p.total_attributed_sales ELSE p.total_attributed_sales + v_gift_attributed_sales END,
        updated_at = pg_catalog.now()
    WHERE p.id = v_gift_promo_id
      AND p.gift_stock_quantity >= v_gift_qty_to_award
      AND (v_gift_promo_already_reserved OR p.total_redemption_limit IS NULL OR p.current_redemptions < p.total_redemption_limit);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Promotional gift stock was exhausted during checkout; please retry.';
    END IF;

    IF NOT v_gift_promo_already_reserved THEN
      INSERT INTO public.promotion_redemptions (
        promotion_id, order_id, order_reference, customer_phone, customer_email,
        discount_amount, gift_product_id, gift_quantity
      ) VALUES (
        v_gift_promo_id, v_new_order_id, order_ref, v_customer_phone, v_customer_email,
        0, promo_row.gift_product_id, v_gift_qty_to_award
      );

      INSERT INTO public.order_promotion_reservations (
        order_id, promotion_id, gift_quantity, gift_product_id, gift_product_quantity,
        discount_amount, attributed_sales, state
      ) VALUES (
        v_new_order_id, v_gift_promo_id, v_gift_qty_to_award, v_gift_product_id_reserved, v_gift_product_deducted,
        0, v_gift_attributed_sales, 'reserved'
      );
    ELSE
      UPDATE public.order_promotion_reservations AS opr
      SET gift_quantity = v_gift_qty_to_award,
          gift_product_id = v_gift_product_id_reserved,
          gift_product_quantity = v_gift_product_deducted,
          updated_at = pg_catalog.now()
      WHERE opr.order_id = v_new_order_id AND opr.promotion_id = v_gift_promo_id;
    END IF;
  END IF;

  -- Phase 7: Log Order Created Activity Event
  INSERT INTO public.order_activity_events (
    order_id, reference_number, event_type, title, description,
    actor_type, actor_name, visible_to_customer, metadata
  ) VALUES (
    v_new_order_id,
    order_ref,
    'order_created',
    'Order Received',
    CASE
      WHEN has_trade_in THEN 'Order submitted with a physical trade-in request pending inspection at Buy & Sell GH.'
      ELSE 'Order request received and queued for review by Buy & Sell GH.'
    END,
    'customer',
    trim(customer_payload ->> 'full_name'),
    true,
    pg_catalog.jsonb_build_object('order_type', CASE WHEN has_trade_in THEN 'trade_in' ELSE 'regular' END)
  );

  -- Phase 8: Attach Physical Trade-In Record if requested
  IF has_trade_in THEN
    trade_in_ref := public.generate_trade_in_reference();

    INSERT INTO public.order_trade_ins (
      order_id, trade_in_reference, status, device_category, device_brand, device_model,
      device_storage, device_colour, device_year_or_generation, declared_overall_condition,
      declared_screen_condition, declared_body_condition, declared_powers_on,
      declared_touchscreen_works, declared_cameras_work, declared_speakers_buttons_work,
      declared_charging_port_works, declared_known_faults, declared_repaired,
      declared_repair_details, declared_water_damage, declared_battery_health,
      declared_accessories, declared_other_accessories, inspection_arrangement,
      requested_appointment_note, customer_declaration_accepted
    ) VALUES (
      v_new_order_id, trade_in_ref, 'Submitted', ti_category, ti_brand, ti_model,
      nullif(trim(coalesce(trade_in_payload ->> 'device_storage', '')), ''),
      nullif(trim(coalesce(trade_in_payload ->> 'device_colour', '')), ''),
      nullif(trim(coalesce(trade_in_payload ->> 'device_year_or_generation', '')), ''),
      ti_condition,
      coalesce(nullif(trim(coalesce(trade_in_payload ->> 'declared_screen_condition', '')), ''), 'To Confirm'),
      coalesce(nullif(trim(coalesce(trade_in_payload ->> 'declared_body_condition', '')), ''), 'To Confirm'),
      coalesce((trade_in_payload ->> 'declared_powers_on')::boolean, true),
      coalesce((trade_in_payload ->> 'declared_touchscreen_works')::boolean, true),
      coalesce((trade_in_payload ->> 'declared_cameras_work')::boolean, true),
      coalesce((trade_in_payload ->> 'declared_speakers_buttons_work')::boolean, true),
      coalesce((trade_in_payload ->> 'declared_charging_port_works')::boolean, true),
      nullif(trim(coalesce(trade_in_payload ->> 'declared_known_faults', '')), ''),
      coalesce((trade_in_payload ->> 'declared_repaired')::boolean, false),
      nullif(trim(coalesce(trade_in_payload ->> 'declared_repair_details', '')), ''),
      coalesce((trade_in_payload ->> 'declared_water_damage')::boolean, false),
      nullif(trim(coalesce(trade_in_payload ->> 'declared_battery_health', '')), ''),
      ti_accessories,
      nullif(trim(coalesce(trade_in_payload ->> 'declared_other_accessories', '')), ''),
      ti_arrangement,
      nullif(trim(coalesce(trade_in_payload ->> 'requested_appointment_note', '')), ''),
      true
    );

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, visible_to_customer, metadata
    ) VALUES (
      v_new_order_id,
      order_ref,
      'trade_in_submitted',
      'Trade-In Request Submitted',
      format('Trade-in request %s submitted for %s %s (%s). Final credit will only apply after physical inspection and handover.',
        trade_in_ref, ti_brand, ti_model, ti_condition),
      'customer',
      trim(customer_payload ->> 'full_name'),
      true,
      pg_catalog.jsonb_build_object('trade_in_reference', trade_in_ref, 'status', 'Submitted')
    );
  END IF;

  RETURN public.order_confirmation_json(v_new_order_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_order_request(
  customer_payload jsonb,
  items_payload jsonb,
  submission_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_product_id text;
  v_variant_lock_id text;
  v_locked_product_ids text[] := ARRAY[]::text[];
  v_item jsonb;
  v_resolved_item jsonb;
  v_item_index integer;
  v_quantity integer;
  v_cumulative_qty integer;
  v_storage text;
  v_colour text;
  v_storage_match text;
  v_finish_match text;
  v_requested_variant_id text;
  v_variant_id text;
  v_variant_price numeric(12,2);
  v_selected_condition text;
  v_condition_lane text;
  v_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_selected_configuration jsonb;
  v_config_key text;
  v_config_value text;
  v_product_has_screen_dim boolean := false;
  v_resolved_items_payload jsonb := '[]'::jsonb;
  v_request_fingerprint bytea;
  v_existing_fingerprint bytea;
  v_existing_order_id uuid;
  v_order_id uuid;
  v_result jsonb;
  v_token text;
BEGIN
  IF coalesce(jsonb_typeof(customer_payload), 'null') <> 'object' THEN
    RAISE EXCEPTION 'Enter valid customer details.' USING ERRCODE = '22023';
  END IF;
  IF octet_length(customer_payload::text) > 32768 THEN
    RAISE EXCEPTION 'Customer details are too large.' USING ERRCODE = '22023';
  END IF;
  IF coalesce(jsonb_typeof(items_payload), 'null') <> 'array' THEN
    RAISE EXCEPTION 'Choose valid products for your order.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(items_payload) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty. Add at least one product before submitting.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(items_payload) > 25 THEN
    RAISE EXCEPTION 'Too many cart lines. Submit no more than 25 products at a time.' USING ERRCODE = '22023';
  END IF;
  IF octet_length(items_payload::text) > 65536 THEN
    RAISE EXCEPTION 'Order items are too large.' USING ERRCODE = '22023';
  END IF;

  v_token := nullif(trim(submission_token), '');
  IF v_token IS NULL OR char_length(v_token) < 12 OR char_length(v_token) > 128 THEN
    RAISE EXCEPTION 'Invalid order submission. Please refresh and try again.' USING ERRCODE = '22023';
  END IF;

  v_request_fingerprint := extensions.digest(
    pg_catalog.convert_to(
      pg_catalog.jsonb_build_object(
        'customer_payload', customer_payload,
        'items_payload', items_payload
      )::text,
      'UTF8'
    ),
    'sha256'
  );

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_token, 0));

  SELECT i.request_fingerprint, i.order_id
    INTO v_existing_fingerprint, v_existing_order_id
  FROM public.order_request_idempotency AS i
  WHERE i.submission_token = v_token;

  IF FOUND THEN
    IF v_existing_fingerprint IS DISTINCT FROM v_request_fingerprint THEN
      RAISE EXCEPTION 'This order submission reference was already used with different cart details. Start a new order or contact support.';
    END IF;
    IF v_existing_order_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.orders AS o
      WHERE o.id = v_existing_order_id AND o.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'This order was already submitted but is no longer available for automatic retry. Contact Buy & Sell GH support.';
    END IF;
    RETURN public.order_confirmation_with_variant_snapshot(v_existing_order_id);
  END IF;

  -- Legacy pre-migration orders have no fingerprint; fail closed rather than duplicating.
  IF EXISTS (
    SELECT 1 FROM public.orders AS o
    WHERE o.client_submission_token = v_token
       OR pg_catalog.strpos(
            coalesce(o.customer_notes, ''),
            '[submission_token:' || v_token || ']'
          ) > 0
  ) THEN
    RAISE EXCEPTION 'A previous order uses this submission reference and cannot be verified automatically. Contact Buy & Sell GH support.';
  END IF;

  PERFORM public.enforce_order_request_rate_limit();

  -- Tier 1: Lock ALL relevant product rows (cart products UNION all free-gift catalogue
  -- products) in strict ascending ID order BEFORE any variant or promotion locks.
  FOR v_product_id IN
    SELECT DISTINCT p.id
    FROM public.products AS p
    WHERE p.id IN (
      SELECT requested.item ->> 'product_id'
      FROM jsonb_array_elements(items_payload) AS requested(item)
    )
    OR EXISTS (
      SELECT 1
      FROM public.promotions AS promo
      WHERE promo.promotion_type = 'free_gift'
        AND promo.gift_stock_quantity > 0
        AND (promo.gift_product_id = p.id OR promo.gift_product_id = p.slug)
    )
    ORDER BY p.id ASC
  LOOP
    PERFORM 1 FROM public.products AS p WHERE p.id = v_product_id FOR UPDATE;
    v_locked_product_ids := pg_catalog.array_append(v_locked_product_ids, v_product_id);
  END LOOP;

  -- Tier 2: Lock ALL relevant product_variants rows in strict ascending ID order BEFORE promotions.
  FOR v_variant_lock_id IN
    SELECT pv.id
    FROM public.product_variants AS pv
    WHERE pv.product_id = ANY(v_locked_product_ids)
    ORDER BY pv.id ASC
  LOOP
    PERFORM 1 FROM public.product_variants AS pv WHERE pv.id = v_variant_lock_id FOR UPDATE;
  END LOOP;

  INSERT INTO public.order_request_idempotency (
    submission_token, request_fingerprint, order_id
  ) VALUES (
    v_token, v_request_fingerprint, NULL
  );

  FOR v_item, v_item_index IN
    SELECT requested.item, (requested.ordinality - 1)::integer
    FROM jsonb_array_elements(items_payload) WITH ORDINALITY AS requested(item, ordinality)
  LOOP
    IF coalesce((v_item ->> 'is_free_gift')::boolean, false) IS TRUE THEN
      RAISE EXCEPTION 'Promotional free gifts are evaluated automatically and cannot be submitted as cart items.' USING ERRCODE = '22023';
    END IF;

    v_quantity := coalesce((v_item ->> 'quantity')::integer, 0);
    v_storage := trim(coalesce(v_item ->> 'selected_storage', ''));
    v_colour := trim(coalesce(v_item ->> 'selected_colour', ''));
    v_requested_variant_id := nullif(trim(coalesce(v_item ->> 'variant_id', '')), '');
    v_selected_configuration := coalesce(
      nullif(v_item -> 'selected_configuration', 'null'::jsonb),
      nullif(v_item -> 'specifications', 'null'::jsonb),
      '{}'::jsonb
    );
    v_condition_lane := nullif(lower(trim(coalesce(v_selected_configuration ->> 'conditionLane', ''))), '');

    v_storage_match := CASE
      WHEN nullif(trim(v_selected_configuration ->> 'caseSize'), '') IS NOT NULL THEN NULL
      ELSE nullif(nullif(lower(trim(v_storage)), ''), 'standard')
    END;
    v_finish_match := nullif(
      nullif(lower(trim(coalesce(v_selected_configuration ->> 'finish', v_colour))), ''),
      'standard'
    );

    IF v_quantity < 1 THEN
      RAISE EXCEPTION 'Choose a valid quantity for each product.' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_selected_configuration) <> 'object'
       OR octet_length(v_selected_configuration::text) > 8192 THEN
      RAISE EXCEPTION 'The selected product configuration is invalid.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_each(v_selected_configuration) AS c(key, value)
      WHERE jsonb_typeof(c.value) <> 'string'
    ) THEN
      RAISE EXCEPTION 'The selected product configuration is invalid.' USING ERRCODE = '22023';
    END IF;
    IF v_condition_lane IS NOT NULL AND v_condition_lane NOT IN ('brand-new', 'uk-used') THEN
      RAISE EXCEPTION 'Choose a valid storefront condition.' USING ERRCODE = '22023';
    END IF;

    SELECT p.* INTO v_product
    FROM public.products AS p
    WHERE p.id = v_item ->> 'product_id'
      AND p.slug = v_item ->> 'product_slug'
      AND p.archived = false
      AND p.available = true;

    IF NOT FOUND OR coalesce(v_product.stock_status::text, '') = 'Sold' THEN
      RAISE EXCEPTION 'A product in your cart is no longer available in the requested quantity.';
    END IF;

    v_variant_id := NULL;
    v_variant_price := NULL;
    v_selected_condition := v_product.condition;

    IF v_requested_variant_id IS NOT NULL THEN
      SELECT pv.* INTO v_variant
      FROM public.product_variants AS pv
      WHERE pv.id = v_requested_variant_id
        AND pv.product_id = v_product.id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'The selected product configuration does not belong to this product.' USING ERRCODE = '22023';
      END IF;
      v_variant_id := v_variant.id;
    ELSE
      IF EXISTS (SELECT 1 FROM public.product_variants AS pv WHERE pv.product_id = v_product.id) THEN
        RAISE EXCEPTION 'Choose the exact recorded product configuration before submitting.' USING ERRCODE = '22023';
      END IF;
      IF v_condition_lane IS NOT NULL
         OR nullif(trim(coalesce(v_selected_configuration ->> 'simConfiguration', '')), '') IS NOT NULL
         OR nullif(trim(coalesce(v_selected_configuration ->> 'simConfigurationDescription', '')), '') IS NOT NULL
         OR nullif(trim(coalesce(v_selected_configuration ->> 'regionOfSale', '')), '') IS NOT NULL
         OR nullif(trim(coalesce(v_selected_configuration ->> 'appleModelIdentifier', '')), '') IS NOT NULL THEN
        RAISE EXCEPTION 'A condition-lane or hardware-specific order requires an exact variant ID.' USING ERRCODE = '22023';
      END IF;
      IF coalesce(v_product.stock_status::text, '') = 'Out of Stock'
         OR v_product.stock_quantity < v_quantity THEN
        RAISE EXCEPTION 'A product in your cart is no longer available in the requested quantity.';
      END IF;
    END IF;

    IF v_variant_id IS NOT NULL THEN
      SELECT coalesce(sum(c.quantity), 0)::integer + v_quantity INTO v_cumulative_qty
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
        AND c.product_id = v_product.id
        AND c.variant_id = v_variant_id;

      IF v_variant.available IS DISTINCT FROM true
         OR v_variant.stock_status IN ('Out of Stock', 'Sold')
         OR v_variant.stock_quantity < v_cumulative_qty THEN
        RAISE EXCEPTION 'The selected product configuration is unavailable in the requested quantity.' USING ERRCODE = '22023';
      END IF;
      IF v_condition_lane = 'brand-new' AND lower(trim(v_variant.condition)) <> 'brand new' THEN
        RAISE EXCEPTION 'The selected variant is not Brand New.' USING ERRCODE = '22023';
      ELSIF v_condition_lane = 'uk-used'
        AND lower(trim(v_variant.condition)) NOT IN ('uk used', 'very good', 'excellent') THEN
        RAISE EXCEPTION 'The selected variant is not in the UK Used condition lane.' USING ERRCODE = '22023';
      ELSIF lower(trim(coalesce(v_variant.condition, ''))) IN ('', 'to confirm') THEN
        RAISE EXCEPTION 'The selected variant does not have a confirmed condition.' USING ERRCODE = '22023';
      END IF;

      IF v_storage_match IS NOT NULL THEN
        IF nullif(trim(coalesce(v_variant.storage, '')), '') IS NOT NULL THEN
          IF lower(trim(v_variant.storage)) <> v_storage_match THEN
            RAISE EXCEPTION 'The selected storage does not match the chosen product variant.' USING ERRCODE = '22023';
          END IF;
        ELSIF EXISTS (
          SELECT 1 FROM public.product_variants AS pv
          WHERE pv.product_id = v_product.id
            AND nullif(trim(coalesce(pv.storage, '')), '') IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'The selected storage does not match the chosen product variant.' USING ERRCODE = '22023';
        END IF;
      END IF;

      IF v_finish_match IS NOT NULL THEN
        IF nullif(trim(coalesce(v_variant.finish, '')), '') IS NOT NULL THEN
          IF lower(trim(v_variant.finish)) <> v_finish_match THEN
            RAISE EXCEPTION 'The selected finish does not match the chosen product variant.' USING ERRCODE = '22023';
          END IF;
        ELSIF jsonb_typeof(v_product.colour_options) = 'array'
              AND jsonb_array_length(v_product.colour_options) > 0 THEN
          IF NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements_text(v_product.colour_options) AS col(val)
            WHERE lower(trim(col.val)) = v_finish_match
          ) THEN
            RAISE EXCEPTION 'The selected finish does not match the chosen product variant.' USING ERRCODE = '22023';
          END IF;
        END IF;
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.product_variants AS pv
        WHERE pv.product_id = v_product.id
          AND nullif(trim(coalesce(pv.screen_size, '')), '') IS NOT NULL
      ) INTO v_product_has_screen_dim;

      FOR v_config_key, v_config_value IN
        SELECT c.key, c.value #>> '{}'
        FROM jsonb_each(v_selected_configuration) AS c(key, value)
        WHERE jsonb_typeof(c.value) = 'string'
      LOOP
        IF (CASE v_config_key
          WHEN 'screenSize' THEN
            (nullif(trim(coalesce(v_variant.screen_size, '')), '') IS NOT NULL OR v_product_has_screen_dim)
            AND nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.screen_size, ''))) <> lower(trim(v_config_value))
          WHEN 'caseSize' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.screen_size, ''))) <> lower(trim(v_config_value))
          WHEN 'chip' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.chip, ''))) <> lower(trim(v_config_value))
          WHEN 'memory' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.memory, ''))) <> lower(trim(v_config_value))
          WHEN 'connectivity' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.connectivity, ''))) <> lower(trim(v_config_value))
          WHEN 'finish' THEN
            nullif(trim(coalesce(v_variant.finish, '')), '') IS NOT NULL
            AND nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(v_variant.finish)) <> lower(trim(v_config_value))
          WHEN 'glass' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.glass, ''))) <> lower(trim(v_config_value))
          WHEN 'condition' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.condition, ''))) <> lower(trim(v_config_value))
          WHEN 'selectedCondition' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.condition, ''))) <> lower(trim(v_config_value))
          WHEN 'storage' THEN
            nullif(trim(v_selected_configuration ->> 'caseSize'), '') IS NULL
            AND nullif(trim(coalesce(v_variant.storage, '')), '') IS NOT NULL
            AND nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(v_variant.storage)) <> lower(trim(v_config_value))
          WHEN 'color' THEN
            nullif(trim(coalesce(v_variant.finish, '')), '') IS NOT NULL
            AND nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(v_variant.finish)) <> lower(trim(v_config_value))
          WHEN 'colour' THEN
            nullif(trim(coalesce(v_variant.finish, '')), '') IS NOT NULL
            AND nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(v_variant.finish)) <> lower(trim(v_config_value))
          WHEN 'appleModelIdentifier' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.apple_model_identifier, ''))) <> lower(trim(v_config_value))
          WHEN 'regionOfSale' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.region_of_sale, ''))) <> lower(trim(v_config_value))
          WHEN 'simConfiguration' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.sim_configuration, ''))) <> lower(trim(v_config_value))
          WHEN 'simConfigurationDescription' THEN
            nullif(nullif(lower(trim(v_config_value)), ''), 'standard') IS NOT NULL
            AND lower(trim(coalesce(v_variant.sim_configuration_description, ''))) <> lower(trim(v_config_value))
          ELSE false
        END) THEN
          RAISE EXCEPTION 'The selected product configuration does not match the chosen variant.' USING ERRCODE = '22023';
        END IF;
      END LOOP;

      v_selected_configuration := v_selected_configuration || pg_catalog.jsonb_strip_nulls(
        pg_catalog.jsonb_build_object(
          'condition', v_variant.condition,
          'selectedCondition', v_variant.condition,
          'storage', v_variant.storage,
          'finish', v_variant.finish,
          'appleModelIdentifier', v_variant.apple_model_identifier,
          'regionOfSale', v_variant.region_of_sale,
          'simConfiguration', v_variant.sim_configuration,
          'simConfigurationDescription', v_variant.sim_configuration_description
        )
      );

      v_selected_condition := v_variant.condition;
      v_variant_price := v_variant.price;
      IF coalesce(v_variant_price, 0) <= 0 THEN
        RAISE EXCEPTION 'The selected product configuration does not have a confirmed price.';
      END IF;
      v_resolved_item := pg_catalog.jsonb_set(v_item, '{variant_id}', pg_catalog.to_jsonb(v_variant_id), true);
    ELSE
      SELECT coalesce(sum(c.quantity), 0)::integer + v_quantity INTO v_cumulative_qty
      FROM public.order_request_line_context AS c
      WHERE c.submission_token = v_token
        AND c.product_id = v_product.id
        AND c.variant_id IS NULL;

      IF v_product.stock_quantity < v_cumulative_qty THEN
        RAISE EXCEPTION 'A product in your cart is no longer available in the requested quantity.';
      END IF;
      IF v_product.price_on_request OR v_product.price <= 0 THEN
        RAISE EXCEPTION 'This product does not have a confirmed price.';
      END IF;
      v_variant_price := v_product.price;
      v_resolved_item := v_item - 'variant_id';
    END IF;

    v_resolved_items_payload := v_resolved_items_payload || pg_catalog.jsonb_build_array(v_resolved_item);

    INSERT INTO public.order_request_line_context (
      submission_token, item_index, product_id, product_slug, product_category, variant_id,
      selected_storage, selected_colour, selected_condition, selected_configuration,
      quantity, expected_unit_price
    ) VALUES (
      v_token, v_item_index, v_product.id, v_product.slug, coalesce(v_product.category, ''),
      v_variant_id, v_storage, v_colour, v_selected_condition, v_selected_configuration,
      v_quantity, v_variant_price
    );
  END LOOP;

  v_result := public.create_order_request_validated(
    customer_payload, v_resolved_items_payload, v_token
  );
  v_order_id := nullif(v_result ->> 'id', '')::uuid;
  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'Order request did not return an order identifier; inventory was not reserved.';
  END IF;

  FOR v_item, v_item_index IN
    SELECT requested.item, (requested.ordinality - 1)::integer
    FROM jsonb_array_elements(v_resolved_items_payload) WITH ORDINALITY AS requested(item, ordinality)
  LOOP
    v_quantity := greatest(0, coalesce((v_item ->> 'quantity')::integer, 0));
    v_product_id := v_item ->> 'product_id';
    v_variant_id := nullif(v_item ->> 'variant_id', '');

    SELECT p.* INTO v_product
    FROM public.products AS p
    WHERE p.id = v_product_id
      AND p.archived = false
      AND p.available = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in your cart is no longer available.';
    END IF;

    PERFORM public.reserve_order_inventory_line(
      v_order_id, v_item_index, v_product.id, v_variant_id, v_quantity
    );
  END LOOP;

  UPDATE public.order_request_idempotency AS i
  SET order_id = v_order_id
  WHERE i.submission_token = v_token
    AND i.request_fingerprint = v_request_fingerprint
    AND i.order_id IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order idempotency record could not be completed; the request was rolled back.';
  END IF;

  DELETE FROM public.order_request_line_context AS c
  WHERE c.submission_token = v_token;

  RETURN public.order_confirmation_with_variant_snapshot(v_order_id);
END;
$function$;

-- ==============================================================================
-- 7. LEAST-PRIVILEGE GRANTS & POSTGREST SCHEMA RELOAD
-- ==============================================================================
REVOKE ALL ON FUNCTION public.reserve_order_inventory_line(uuid, integer, text, text, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.release_order_inventory(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rereserve_order_inventory(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.consume_order_inventory(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.manage_order_inventory_reservations() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.attach_order_item_variant_snapshot() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_order_item_immutable_snapshot() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.order_confirmation_with_variant_snapshot(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.promotion_line_is_eligible(public.promotions, text, text, text, text, text, numeric) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.promotion_resolve_item_discount(public.promotions, text, text, text, text, text, numeric, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_order_request_validated(jsonb, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_order_request(jsonb, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order_request(jsonb, jsonb, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- ==============================================================================
-- 8. FAIL-CLOSED POSTCHECK
-- ==============================================================================
DO $postcheck$
DECLARE
  v_proc pg_catalog.pg_proc%ROWTYPE;
BEGIN
  SELECT p.* INTO v_proc
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = pg_catalog.to_regprocedure('public.create_order_request(jsonb,jsonb,text)');

  IF NOT FOUND
     OR v_proc.pronargs <> 3
     OR v_proc.pronargdefaults <> 0
     OR v_proc.prorettype <> 'jsonb'::regtype::oid
     OR v_proc.proretset IS DISTINCT FROM false
     OR v_proc.prosecdef IS DISTINCT FROM true
     OR v_proc.proowner <> 'postgres'::regrole::oid
     OR v_proc.proargnames IS DISTINCT FROM ARRAY['customer_payload','items_payload','submission_token']::text[]
     OR NOT (coalesce(v_proc.proconfig, ARRAY[]::text[]) @> ARRAY['search_path=""']::text[])
     OR NOT pg_catalog.has_function_privilege('anon', v_proc.oid, 'EXECUTE')
     OR NOT pg_catalog.has_function_privilege('authenticated', v_proc.oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Production postcheck failed: public.create_order_request metadata or privileges are invalid.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.order_inventory_reservations'),
      ('public.order_promotion_reservations'),
      ('public.order_request_idempotency'),
      ('public.order_request_line_context')
    ) AS tbl(name)
    CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
    CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) AS p(priv)
    WHERE pg_catalog.has_table_privilege(r.role_name, tbl.name, p.priv)
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: a private reservation or idempotency table grants unexpected privileges.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))
    ) AS a
    WHERE p.oid IN (
      pg_catalog.to_regprocedure('public.reserve_order_inventory_line(uuid,integer,text,text,integer)'),
      pg_catalog.to_regprocedure('public.release_order_inventory(uuid)'),
      pg_catalog.to_regprocedure('public.rereserve_order_inventory(uuid)'),
      pg_catalog.to_regprocedure('public.consume_order_inventory(uuid)'),
      pg_catalog.to_regprocedure('public.manage_order_inventory_reservations()'),
      pg_catalog.to_regprocedure('public.attach_order_item_variant_snapshot()'),
      pg_catalog.to_regprocedure('public.protect_order_item_immutable_snapshot()'),
      pg_catalog.to_regprocedure('public.order_confirmation_with_variant_snapshot(uuid)'),
      pg_catalog.to_regprocedure('public.promotion_line_is_eligible(public.promotions,text,text,text,text,text,numeric)'),
      pg_catalog.to_regprocedure('public.promotion_resolve_item_discount(public.promotions,text,text,text,text,text,numeric,integer)'),
      pg_catalog.to_regprocedure('public.create_order_request_validated(jsonb,jsonb,text)'),
      pg_catalog.to_regprocedure('public.create_order_request(jsonb,jsonb,text)')
    )
      AND a.grantee = 0
      AND a.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: a function still grants EXECUTE to PUBLIC.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.reserve_order_inventory_line(uuid,integer,text,text,integer)'::regprocedure),
      ('public.release_order_inventory(uuid)'::regprocedure),
      ('public.rereserve_order_inventory(uuid)'::regprocedure),
      ('public.consume_order_inventory(uuid)'::regprocedure),
      ('public.manage_order_inventory_reservations()'::regprocedure),
      ('public.attach_order_item_variant_snapshot()'::regprocedure),
      ('public.protect_order_item_immutable_snapshot()'::regprocedure),
      ('public.order_confirmation_with_variant_snapshot(uuid)'::regprocedure),
      ('public.promotion_line_is_eligible(public.promotions,text,text,text,text,text,numeric)'::regprocedure),
      ('public.promotion_resolve_item_discount(public.promotions,text,text,text,text,text,numeric,integer)'::regprocedure),
      ('public.create_order_request_validated(jsonb,jsonb,text)'::regprocedure)
    ) AS fn(fn_oid)
    CROSS JOIN (VALUES ('anon'::name), ('authenticated'::name), ('service_role'::name)) AS r(role_name)
    WHERE pg_catalog.has_function_privilege(r.role_name, fn.fn_oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: an internal helper function is executable by anon, authenticated, or service_role.';
  END IF;

  IF (
    SELECT pg_catalog.count(*)
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.product_variants'::regclass
      AND a.attname IN (
        'apple_model_identifier',
        'region_of_sale',
        'sim_configuration',
        'sim_configuration_description'
      )
      AND a.atttypid = 'text'::regtype
      AND NOT a.attnotnull
      AND NOT a.attisdropped
  ) <> 4 OR (
    SELECT pg_catalog.count(*)
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = 'public.product_variants'::regclass
      AND c.contype = 'c'
      AND c.conname IN (
        'product_variants_region_of_sale_format_check',
        'product_variants_sim_configuration_value_check',
        'product_variants_sim_configuration_description_check'
      )
  ) <> 3 THEN
    RAISE EXCEPTION 'Production postcheck failed: product_variants hardware metadata columns or CHECK constraints are incomplete.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.order_items'::regclass AND attname = 'variant_id'
      AND atttypid = 'text'::regtype AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.order_items'::regclass AND attname = 'selected_configuration'
      AND atttypid = 'jsonb'::regtype AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.order_items'::regclass AND attname = 'request_item_index'
      AND atttypid = 'integer'::regtype AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_index AS i
    WHERE i.indexrelid = 'public.order_items_order_request_item_index_key'::regclass
      AND i.indisunique AND i.indisvalid AND i.indpred IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: order_items snapshot columns or uniqueness index are missing.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class AS c
    WHERE c.oid IN (
      'public.order_inventory_reservations'::regclass,
      'public.order_promotion_reservations'::regclass,
      'public.order_request_idempotency'::regclass,
      'public.order_request_line_context'::regclass
    ) AND c.relrowsecurity IS DISTINCT FROM true
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: a private table has RLS disabled.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS t
    WHERE t.tgrelid = 'public.order_items'::regclass
      AND t.tgname = 'order_items_attach_variant_snapshot'
      AND NOT t.tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS t
    WHERE t.tgrelid = 'public.order_items'::regclass
      AND t.tgname = 'order_items_protect_immutable_snapshot'
      AND NOT t.tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS t
    WHERE t.tgrelid = 'public.orders'::regclass
      AND t.tgname = 'order_inventory_reservation_status'
      AND NOT t.tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger AS t
    WHERE t.tgrelid = 'public.orders'::regclass
      AND t.tgname = 'order_inventory_reservation_delete'
      AND NOT t.tgisinternal
  ) THEN
    RAISE EXCEPTION 'Production postcheck failed: one or more required triggers are missing.';
  END IF;
END;
$postcheck$;

COMMIT;
