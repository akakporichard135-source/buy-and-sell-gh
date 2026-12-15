-- ==============================================================================
-- Migration 031: Master Order Management, Physical Trade-In, Rider Assignment,
--                Activity Timeline & Secure Customer Order Tracking
-- ==============================================================================
-- Strictly additive & backward-compatible:
-- - Never deletes existing orders, never changes existing order IDs, never
--   overwrites historical order_items snapshots or payment records.
-- - Preserves all existing RLS policies and AAL2 MFA admin guards.
-- - Existing orders without trade-in data continue working normally.
-- - Companion rollback script: rollback_031_order_management_trade_in_and_tracking.sql
-- ==============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------------------------
-- 1. Additive columns on public.orders
-- ------------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tracking_token text,
  ADD COLUMN IF NOT EXISTS order_type text NOT NULL DEFAULT 'regular',
  ADD COLUMN IF NOT EXISTS amount_paid numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS approved_trade_in_credit numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS refund_status text NOT NULL DEFAULT 'None',
  ADD COLUMN IF NOT EXISTS expected_delivery_note text,
  ADD COLUMN IF NOT EXISTS rider_name text,
  ADD COLUMN IF NOT EXISTS rider_phone text,
  ADD COLUMN IF NOT EXISTS rider_delivery_note text,
  ADD COLUMN IF NOT EXISTS rider_assigned_at timestamptz,
  ADD COLUMN IF NOT EXISTS rider_assigned_by text;

-- Backfill non-guessable 256-bit tracking tokens for historical orders that lack one
UPDATE public.orders
SET tracking_token = encode(extensions.gen_random_bytes(32), 'hex')
WHERE tracking_token IS NULL;

-- Backfill amount_paid conservatively for historical orders already marked Paid
UPDATE public.orders
SET amount_paid = total_amount
WHERE payment_status = 'Paid'
  AND amount_paid = 0
  AND total_amount > 0;

CREATE UNIQUE INDEX IF NOT EXISTS orders_tracking_token_uidx
  ON public.orders (tracking_token)
  WHERE tracking_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_order_type_idx ON public.orders (order_type);

-- Update order_status check constraint additively to support Preparing for Dispatch & Collected
DO $$
DECLARE
  v_constraint text;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.orders'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%order_status%Ready for Pickup%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', v_constraint);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_order_status_v2_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_order_status_v2_check
      CHECK (
        order_status IN (
          'Pending',
          'Confirmed',
          'Processing',
          'Preparing for Dispatch',
          'Ready for Pickup',
          'Out for Delivery',
          'Delivered',
          'Collected',
          'Cancelled'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_order_type_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_order_type_check
      CHECK (order_type IN ('regular', 'trade_in'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_financial_non_negative_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_financial_non_negative_check
      CHECK (
        amount_paid >= 0
        AND approved_trade_in_credit >= 0
        AND refund_status IN ('None', 'Pending Refund', 'Partially Refunded', 'Refunded')
      );
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. New Table: public.order_trade_ins (Physical Trade-In attached to an Order)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_trade_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  trade_in_reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'Submitted' CHECK (
    status IN (
      'Submitted',
      'Pending Review',
      'Inspection Scheduled',
      'Inspection in Progress',
      'Additional Information Required',
      'Inspection Completed',
      'Offer Sent',
      'Accepted',
      'Declined',
      'Awaiting Device Handover',
      'Device Received',
      'Credit Applied',
      'Completed',
      'Rejected',
      'Cancelled'
    )
  ),

  -- Customer-declared device identity & condition (no compulsory photos, no passwords)
  device_category text NOT NULL CHECK (
    device_category IN (
      'iPhone',
      'Samsung Phone',
      'Other Android Phone',
      'MacBook',
      'iPad',
      'Apple Watch',
      'Other Electronics'
    )
  ),
  device_brand text NOT NULL,
  device_model text NOT NULL,
  device_storage text,
  device_colour text,
  device_year_or_generation text,
  declared_overall_condition text NOT NULL CHECK (
    declared_overall_condition IN ('Excellent', 'Good', 'Fair', 'Damaged')
  ),
  declared_screen_condition text NOT NULL,
  declared_body_condition text NOT NULL,
  declared_powers_on boolean NOT NULL,
  declared_touchscreen_works boolean NOT NULL,
  declared_cameras_work boolean NOT NULL,
  declared_speakers_buttons_work boolean NOT NULL,
  declared_charging_port_works boolean NOT NULL,
  declared_known_faults text,
  declared_repaired boolean NOT NULL DEFAULT false,
  declared_repair_details text,
  declared_water_damage boolean NOT NULL DEFAULT false,
  declared_battery_health text,
  declared_accessories jsonb NOT NULL DEFAULT '[]'::jsonb,
  declared_other_accessories text,

  -- Physical inspection arrangement & customer ownership declaration
  inspection_arrangement text NOT NULL CHECK (
    inspection_arrangement IN ('store_visit', 'appointment_request')
  ),
  requested_appointment_note text,
  customer_declaration_accepted boolean NOT NULL DEFAULT true,
  customer_declared_at timestamptz NOT NULL DEFAULT now(),

  -- Admin inspection scheduling & clarification
  inspection_location text NOT NULL DEFAULT 'Dome Pillar 2, No Visa, Accra',
  inspection_scheduled_at timestamptz,
  clarification_request_note text,

  -- Admin physical inspection checklist
  verified_model text,
  verified_storage text,
  verified_overall_condition text CHECK (
    verified_overall_condition IS NULL
    OR verified_overall_condition IN ('Excellent', 'Good', 'Fair', 'Damaged')
  ),
  verified_screen_condition text,
  verified_body_condition text,
  verified_battery_health text,
  verified_power_and_functionality text,
  verified_cameras text,
  verified_speakers text,
  verified_buttons text,
  verified_charging text,
  verified_connectivity text,
  verified_repairs text,
  verified_water_damage text,
  verified_other_faults text,
  verified_accessories jsonb NOT NULL DEFAULT '[]'::jsonb,
  verified_find_my_off boolean,
  verified_activation_lock_clear boolean,
  condition_discrepancies text,
  inspector_name text,
  inspector_user_id text,
  inspected_at timestamptz,
  internal_inspection_notes text,

  -- Valuation & customer final offer
  preliminary_estimate numeric(12,2) CHECK (preliminary_estimate IS NULL OR preliminary_estimate >= 0),
  final_offer_amount numeric(12,2) CHECK (final_offer_amount IS NULL OR final_offer_amount >= 0),
  offer_notes text,
  offer_sent_at timestamptz,
  offer_expires_at timestamptz,
  customer_decision text CHECK (customer_decision IS NULL OR customer_decision IN ('accepted', 'declined')),
  customer_decision_at timestamptz,
  customer_decision_note text,

  -- Physical handover & applied credit
  handover_received_at timestamptz,
  handover_received_by text,
  handover_condition_at_receipt text,
  handover_reference text,
  credit_applied_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (credit_applied_amount >= 0),
  credit_applied_at timestamptz,
  credit_applied_by text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_trade_ins_order_id_idx ON public.order_trade_ins (order_id);
CREATE INDEX IF NOT EXISTS order_trade_ins_status_idx ON public.order_trade_ins (status);
CREATE INDEX IF NOT EXISTS order_trade_ins_ref_idx ON public.order_trade_ins (trade_in_reference);

DROP TRIGGER IF EXISTS set_order_trade_ins_updated_at ON public.order_trade_ins;
CREATE TRIGGER set_order_trade_ins_updated_at
BEFORE UPDATE ON public.order_trade_ins
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_trade_ins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage order_trade_ins" ON public.order_trade_ins;
CREATE POLICY "Admins can manage order_trade_ins"
ON public.order_trade_ins
FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.order_trade_ins FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.order_trade_ins TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. New Table: public.order_activity_events (Chronological Order Timeline)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  reference_number text NOT NULL,
  event_type text NOT NULL,
  title text NOT NULL,
  description text,
  actor_type text NOT NULL DEFAULT 'system' CHECK (actor_type IN ('customer', 'admin', 'system')),
  actor_name text,
  actor_id text,
  visible_to_customer boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_activity_events_order_created_idx
  ON public.order_activity_events (order_id, created_at ASC);

ALTER TABLE public.order_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read order_activity_events" ON public.order_activity_events;
CREATE POLICY "Admins can read order_activity_events"
ON public.order_activity_events
FOR SELECT
TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert order_activity_events" ON public.order_activity_events;
CREATE POLICY "Admins can insert order_activity_events"
ON public.order_activity_events
FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.order_activity_events FROM anon;
GRANT SELECT, INSERT ON TABLE public.order_activity_events TO authenticated;

-- Add new tables to supabase_realtime safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'order_trade_ins'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.order_trade_ins;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'order_activity_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.order_activity_events;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Reference Generators & Authoritative Financial Calculation Helper
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_trade_in_reference()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  candidate text;
BEGIN
  LOOP
    candidate := 'BSG-TI-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.order_trade_ins WHERE trade_in_reference = candidate);
  END LOOP;
  RETURN candidate;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_handover_reference()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  candidate text;
BEGIN
  LOOP
    candidate := 'BSG-HO-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(encode(extensions.gen_random_bytes(2), 'hex'), 1, 4));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.order_trade_ins WHERE handover_reference = candidate);
  END LOOP;
  RETURN candidate;
END;
$$;

CREATE OR REPLACE FUNCTION public.compute_order_financials(
  p_subtotal numeric,
  p_discount_amount numeric,
  p_delivery_fee numeric,
  p_approved_trade_in_credit numeric,
  p_amount_paid numeric
)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  WITH base AS (
    SELECT
      GREATEST(0::numeric, COALESCE(p_subtotal, 0)) AS subtotal_val,
      GREATEST(0::numeric, COALESCE(p_discount_amount, 0)) AS discount_val,
      GREATEST(0::numeric, COALESCE(p_delivery_fee, 0)) AS delivery_val,
      GREATEST(0::numeric, COALESCE(p_approved_trade_in_credit, 0)) AS raw_credit_val,
      GREATEST(0::numeric, COALESCE(p_amount_paid, 0)) AS paid_val
  ),
  calc AS (
    SELECT
      subtotal_val,
      discount_val,
      delivery_val,
      GREATEST(0::numeric, subtotal_val - discount_val) + delivery_val AS gross_with_delivery,
      LEAST(raw_credit_val, GREATEST(0::numeric, subtotal_val - discount_val) + delivery_val) AS capped_credit,
      paid_val
    FROM base
  )
  SELECT jsonb_build_object(
    'product_subtotal', ROUND(subtotal_val, 2),
    'discount_amount', ROUND(discount_val, 2),
    'delivery_fee', ROUND(delivery_val, 2),
    'approved_trade_in_credit', ROUND(capped_credit, 2),
    'final_order_amount', ROUND(GREATEST(0::numeric, gross_with_delivery - capped_credit), 2),
    'amount_paid', ROUND(paid_val, 2),
    'outstanding_balance', ROUND(GREATEST(0::numeric, GREATEST(0::numeric, gross_with_delivery - capped_credit) - paid_val), 2)
  )
  FROM calc;
$$;

REVOKE ALL ON FUNCTION public.generate_trade_in_reference() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_handover_reference() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.compute_order_financials(numeric, numeric, numeric, numeric, numeric) FROM public;
GRANT EXECUTE ON FUNCTION public.compute_order_financials(numeric, numeric, numeric, numeric, numeric) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. Sanitized Customer Order JSON Projection (Never exposes admin_note or
--    internal inspection notes; exposes rider ONLY when assigned + dispatch stage)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.order_confirmation_json(order_id_input uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'id', o.id,
    'reference_number', o.reference_number,
    'tracking_token', o.tracking_token,
    'order_type', o.order_type,
    'customer_name', o.customer_name,
    'customer_email', o.customer_email,
    'customer_phone', o.customer_phone,
    'customer_whatsapp', o.customer_whatsapp,
    'delivery_method', o.delivery_method,
    'delivery_address', o.delivery_address,
    'region', o.region,
    'city', o.city,
    'landmark', o.landmark,
    'customer_notes', o.customer_notes,
    'subtotal', o.subtotal,
    'discount_amount', COALESCE(o.discount_amount, 0),
    'delivery_fee', o.delivery_fee,
    'approved_trade_in_credit', COALESCE(o.approved_trade_in_credit, 0),
    'total_amount', o.total_amount,
    'amount_paid', COALESCE(o.amount_paid, 0),
    'payment_reference', o.payment_reference,
    'refund_status', COALESCE(o.refund_status, 'None'),
    'expected_delivery_note', o.expected_delivery_note,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'order_status', o.order_status,
    'applied_promotion_id', o.applied_promotion_id,
    'promotion_snapshot', o.promotion_snapshot,
    'financials', public.compute_order_financials(
      o.subtotal,
      COALESCE(o.discount_amount, 0),
      o.delivery_fee,
      COALESCE(o.approved_trade_in_credit, 0),
      COALESCE(o.amount_paid, 0)
    ),
    'rider', CASE
      WHEN o.delivery_method = 'delivery'
        AND nullif(trim(coalesce(o.rider_name, '')), '') IS NOT NULL
        AND nullif(trim(coalesce(o.rider_phone, '')), '') IS NOT NULL
        AND o.order_status IN ('Preparing for Dispatch', 'Out for Delivery', 'Delivered')
      THEN jsonb_build_object(
        'name', o.rider_name,
        'phone', o.rider_phone,
        'delivery_note', o.rider_delivery_note,
        'assigned_at', o.rider_assigned_at
      )
      ELSE NULL
    END,
    'trade_in', (
      SELECT jsonb_build_object(
        'id', t.id,
        'trade_in_reference', t.trade_in_reference,
        'status', t.status,
        'device_category', t.device_category,
        'device_brand', t.device_brand,
        'device_model', t.device_model,
        'device_storage', t.device_storage,
        'device_colour', t.device_colour,
        'device_year_or_generation', t.device_year_or_generation,
        'declared_overall_condition', t.declared_overall_condition,
        'declared_screen_condition', t.declared_screen_condition,
        'declared_body_condition', t.declared_body_condition,
        'declared_powers_on', t.declared_powers_on,
        'declared_touchscreen_works', t.declared_touchscreen_works,
        'declared_cameras_work', t.declared_cameras_work,
        'declared_speakers_buttons_work', t.declared_speakers_buttons_work,
        'declared_charging_port_works', t.declared_charging_port_works,
        'declared_known_faults', t.declared_known_faults,
        'declared_repaired', t.declared_repaired,
        'declared_repair_details', t.declared_repair_details,
        'declared_water_damage', t.declared_water_damage,
        'declared_battery_health', t.declared_battery_health,
        'declared_accessories', t.declared_accessories,
        'declared_other_accessories', t.declared_other_accessories,
        'inspection_arrangement', t.inspection_arrangement,
        'requested_appointment_note', t.requested_appointment_note,
        'inspection_location', t.inspection_location,
        'inspection_scheduled_at', t.inspection_scheduled_at,
        'clarification_request_note', t.clarification_request_note,
        'verified_model', t.verified_model,
        'verified_storage', t.verified_storage,
        'verified_overall_condition', t.verified_overall_condition,
        'verified_screen_condition', t.verified_screen_condition,
        'verified_body_condition', t.verified_body_condition,
        'verified_battery_health', t.verified_battery_health,
        'verified_accessories', t.verified_accessories,
        'condition_discrepancies', t.condition_discrepancies,
        'inspected_at', t.inspected_at,
        'preliminary_estimate', t.preliminary_estimate,
        'final_offer_amount', t.final_offer_amount,
        'offer_notes', t.offer_notes,
        'offer_sent_at', t.offer_sent_at,
        'offer_expires_at', t.offer_expires_at,
        'customer_decision', t.customer_decision,
        'customer_decision_at', t.customer_decision_at,
        'customer_decision_note', t.customer_decision_note,
        'handover_received_at', t.handover_received_at,
        'handover_reference', t.handover_reference,
        'credit_applied_amount', t.credit_applied_amount,
        'credit_applied_at', t.credit_applied_at,
        'created_at', t.created_at,
        'updated_at', t.updated_at
      )
      FROM public.order_trade_ins t
      WHERE t.order_id = o.id
      LIMIT 1
    ),
    'activity_events', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ev.id,
          'event_type', ev.event_type,
          'title', ev.title,
          'description', ev.description,
          'actor_type', ev.actor_type,
          'created_at', ev.created_at
        )
        ORDER BY ev.created_at ASC
      )
      FROM public.order_activity_events ev
      WHERE ev.order_id = o.id
        AND ev.visible_to_customer = true
    ), '[]'::jsonb),
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'items', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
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
            'is_free_gift', COALESCE(oi.is_free_gift, false),
            'applied_promotion_id', oi.applied_promotion_id
          )
          ORDER BY oi.created_at ASC
        )
        FROM public.order_items oi
        WHERE oi.order_id = o.id
      ),
      '[]'::jsonb
    )
  )
  FROM public.orders o
  WHERE o.id = order_id_input
    AND o.deleted_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.order_confirmation_json(uuid) FROM public, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. Upgrade create_order_request & create_order_request_validated
--    Supports optional physical trade-in inside customer_payload -> 'trade_in'
--    while remaining 100% backward-compatible with regular purchases!
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_order_request(
  customer_payload jsonb,
  items_payload jsonb,
  submission_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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

  PERFORM public.enforce_order_request_rate_limit();

  RETURN public.create_order_request_validated(
    customer_payload,
    items_payload,
    submission_token
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_order_request_validated(
  customer_payload jsonb,
  items_payload jsonb,
  submission_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  now_ts timestamptz := clock_timestamp();
  order_id uuid;
  order_ref text;
  generated_tracking_token text;
  calculated_subtotal numeric(12,2) := 0;
  total_discount numeric(12,2) := 0;
  calculated_total numeric(12,2) := 0;
  product_row record;
  variant_row record;
  promo_row record;
  item_payload jsonb;
  requested_quantity integer;
  selected_storage text;
  selected_colour text;
  resolved_unit_price numeric(12,2);
  line_total numeric(12,2);
  item_discount numeric(12,2) := 0;
  payment_method_value text;
  delivery_method_value text;
  existing_order record;
  applied_promo_id text := null;
  promo_snapshot_data jsonb := null;
  qualifying_product_found boolean := false;
  gift_qty_to_award integer := 0;
  best_discount numeric(12,2) := 0;
  trade_in_payload jsonb := null;
  has_trade_in boolean := false;
  trade_in_ref text := null;
  ti_category text;
  ti_brand text;
  ti_model text;
  ti_condition text;
  ti_arrangement text;
  ti_accessories jsonb;
BEGIN
  IF coalesce(trim(submission_token), '') = ''
     OR char_length(trim(submission_token)) < 12
     OR char_length(trim(submission_token)) > 128 THEN
    RAISE EXCEPTION 'Invalid order submission. Please refresh and try again.';
  END IF;

  -- Idempotency check across both client_submission_token column and legacy note marker
  SELECT * INTO existing_order
  FROM public.orders
  WHERE client_submission_token = trim(submission_token)
     OR customer_notes LIKE '%[submission_token:' || trim(submission_token) || ']%'
  LIMIT 1;

  IF FOUND THEN
    RETURN public.order_confirmation_json(existing_order.id);
  END IF;

  IF jsonb_typeof(items_payload) <> 'array' OR jsonb_array_length(items_payload) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty. Add at least one product before submitting.';
  END IF;

  payment_method_value := customer_payload ->> 'payment_method';
  delivery_method_value := customer_payload ->> 'fulfilment_type';

  IF coalesce(trim(customer_payload ->> 'full_name'), '') = '' THEN
    RAISE EXCEPTION 'Enter your full name.';
  END IF;
  IF coalesce(trim(customer_payload ->> 'phone'), '') = '' THEN
    RAISE EXCEPTION 'Enter your phone number.';
  END IF;
  IF coalesce(trim(customer_payload ->> 'whatsapp'), '') = '' THEN
    RAISE EXCEPTION 'Enter your WhatsApp number.';
  END IF;
  IF delivery_method_value NOT IN ('pickup', 'delivery') THEN
    RAISE EXCEPTION 'Choose delivery or pickup.';
  END IF;
  IF delivery_method_value = 'delivery' AND coalesce(trim(customer_payload ->> 'delivery_address'), '') = '' THEN
    RAISE EXCEPTION 'Enter the delivery address.';
  END IF;
  IF payment_method_value NOT IN ('Pay on Pickup', 'Mobile Money on Confirmation', 'Bank Transfer on Confirmation') THEN
    RAISE EXCEPTION 'Choose a valid payment preference.';
  END IF;

  -- Validate optional trade-in payload cleanly (no compulsory images, no credit deducted yet)
  IF jsonb_typeof(customer_payload -> 'trade_in') = 'object' THEN
    trade_in_payload := customer_payload -> 'trade_in';
    has_trade_in := true;

    ti_category := trim(coalesce(trade_in_payload ->> 'device_category', ''));
    ti_brand := trim(coalesce(trade_in_payload ->> 'device_brand', ''));
    ti_model := trim(coalesce(trade_in_payload ->> 'device_model', ''));
    ti_condition := trim(coalesce(trade_in_payload ->> 'declared_overall_condition', ''));
    ti_arrangement := trim(coalesce(trade_in_payload ->> 'inspection_arrangement', 'store_visit'));

    IF ti_category NOT IN ('iPhone', 'Samsung Phone', 'Other Android Phone', 'MacBook', 'iPad', 'Apple Watch', 'Other Electronics') THEN
      RAISE EXCEPTION 'Choose a supported trade-in device category.';
    END IF;
    IF ti_brand = '' OR char_length(ti_brand) > 80 THEN
      RAISE EXCEPTION 'Enter the brand of your trade-in device.';
    END IF;
    IF ti_model = '' OR char_length(ti_model) > 160 THEN
      RAISE EXCEPTION 'Enter the model of your trade-in device.';
    END IF;
    IF ti_condition NOT IN ('Excellent', 'Good', 'Fair', 'Damaged') THEN
      RAISE EXCEPTION 'Choose the overall condition of your trade-in device.';
    END IF;
    IF ti_arrangement NOT IN ('store_visit', 'appointment_request') THEN
      RAISE EXCEPTION 'Choose how you will bring your device for physical inspection.';
    END IF;
    IF coalesce((trade_in_payload ->> 'customer_declaration_accepted')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm the trade-in physical inspection declaration before submitting.';
    END IF;
    ti_accessories := CASE
      WHEN jsonb_typeof(trade_in_payload -> 'declared_accessories') = 'array'
      THEN trade_in_payload -> 'declared_accessories'
      ELSE '[]'::jsonb
    END;
  END IF;

  -- Phase 1: Validate items and resolve authoritative catalog/variant pricing
  FOR item_payload IN SELECT * FROM jsonb_array_elements(items_payload)
  LOOP
    requested_quantity := greatest(0, coalesce((item_payload ->> 'quantity')::integer, 0));
    selected_storage := trim(coalesce(item_payload ->> 'selected_storage', ''));
    selected_colour := trim(coalesce(item_payload ->> 'selected_colour', ''));

    IF requested_quantity < 1 THEN
      RAISE EXCEPTION 'Choose a valid quantity for each product.';
    END IF;

    SELECT * INTO product_row
    FROM public.products
    WHERE (id = item_payload ->> 'product_id' OR slug = item_payload ->> 'product_slug' OR slug = item_payload ->> 'product_id')
      AND archived = false
      AND available = true
    ORDER BY (id = item_payload ->> 'product_id') DESC, (slug = item_payload ->> 'product_slug') DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in your cart is no longer available.';
    END IF;
    IF product_row.stock_status IN ('Sold', 'Out of Stock') OR product_row.stock_quantity < requested_quantity THEN
      RAISE EXCEPTION '% is no longer available in the requested quantity.', product_row.name;
    END IF;

    resolved_unit_price := product_row.price;
    IF (item_payload ->> 'variant_id') IS NOT NULL AND (item_payload ->> 'variant_id') <> '' THEN
      SELECT * INTO variant_row
      FROM public.product_variants
      WHERE (id = item_payload ->> 'variant_id' OR (product_id = product_row.id AND storage = selected_storage AND selected_storage <> ''))
        AND product_id = product_row.id
        AND available = true
      ORDER BY (id = item_payload ->> 'variant_id') DESC, position ASC
      LIMIT 1;
      IF FOUND THEN
        resolved_unit_price := variant_row.price;
      END IF;
    ELSIF selected_storage <> '' THEN
      SELECT * INTO variant_row
      FROM public.product_variants
      WHERE product_id = product_row.id
        AND storage = selected_storage
        AND available = true
      ORDER BY position ASC
      LIMIT 1;
      IF FOUND THEN
        resolved_unit_price := variant_row.price;
      END IF;
    END IF;

    line_total := resolved_unit_price * requested_quantity;
    calculated_subtotal := calculated_subtotal + line_total;
  END LOOP;

  -- Phase 2: Authoritative Promotions Evaluation (unchanged from Migration 026)
  FOR promo_row IN
    SELECT * FROM public.promotions
    WHERE status = 'active'
      AND is_enabled = true
      AND (start_date IS NULL OR start_date <= now_ts)
      AND (end_date IS NULL OR end_date >= now_ts)
      AND (total_redemption_limit IS NULL OR current_redemptions < total_redemption_limit)
      AND (min_order_subtotal <= calculated_subtotal)
    ORDER BY priority DESC, created_at ASC
  LOOP
    IF promo_row.promotion_type = 'free_gift' AND promo_row.gift_stock_quantity > 0 THEN
      qualifying_product_found := false;
      FOR item_payload IN SELECT * FROM jsonb_array_elements(items_payload)
      LOOP
        IF promo_row.eligible_product_ids = '{}'
           OR (item_payload ->> 'product_id') = ANY(promo_row.eligible_product_ids)
           OR (item_payload ->> 'product_slug') = ANY(promo_row.eligible_product_ids) THEN
          qualifying_product_found := true;
          EXIT;
        END IF;
      END LOOP;

      IF qualifying_product_found THEN
        gift_qty_to_award := least(promo_row.gift_quantity_per_purchase, promo_row.max_gifts_per_order, promo_row.gift_stock_quantity);
        IF gift_qty_to_award > 0 AND applied_promo_id IS NULL THEN
          applied_promo_id := promo_row.id;
          promo_snapshot_data := jsonb_build_object(
            'id', promo_row.id,
            'title', promo_row.title,
            'type', promo_row.promotion_type,
            'gift_product_name', promo_row.gift_product_name,
            'gift_quantity', gift_qty_to_award
          );
        END IF;
      END IF;
    ELSIF promo_row.promotion_type = 'percentage_discount' AND promo_row.discount_percent > 0 THEN
      best_discount := 0;
      FOR item_payload IN SELECT * FROM jsonb_array_elements(items_payload)
      LOOP
        IF promo_row.eligible_product_ids = '{}'
           OR (item_payload ->> 'product_id') = ANY(promo_row.eligible_product_ids)
           OR (item_payload ->> 'product_slug') = ANY(promo_row.eligible_product_ids) THEN
          requested_quantity := greatest(0, coalesce((item_payload ->> 'quantity')::integer, 0));
          SELECT price INTO resolved_unit_price FROM public.products WHERE id = item_payload ->> 'product_id' OR slug = item_payload ->> 'product_slug' LIMIT 1;
          item_discount := round((resolved_unit_price * (promo_row.discount_percent / 100.0)), 2) * requested_quantity;
          best_discount := best_discount + item_discount;
        END IF;
      END LOOP;

      IF best_discount > total_discount AND (applied_promo_id IS NULL OR promo_row.allow_stacking) THEN
        total_discount := best_discount;
        applied_promo_id := promo_row.id;
        promo_snapshot_data := jsonb_build_object(
          'id', promo_row.id,
          'title', promo_row.title,
          'type', promo_row.promotion_type,
          'discount_percent', promo_row.discount_percent,
          'discount_amount', total_discount
        );
      END IF;
    ELSIF promo_row.promotion_type = 'fixed_discount' AND promo_row.discount_amount > 0 THEN
      qualifying_product_found := false;
      FOR item_payload IN SELECT * FROM jsonb_array_elements(items_payload)
      LOOP
        IF promo_row.eligible_product_ids = '{}'
           OR (item_payload ->> 'product_id') = ANY(promo_row.eligible_product_ids)
           OR (item_payload ->> 'product_slug') = ANY(promo_row.eligible_product_ids) THEN
          qualifying_product_found := true;
          EXIT;
        END IF;
      END LOOP;

      IF qualifying_product_found AND promo_row.discount_amount > total_discount AND (applied_promo_id IS NULL OR promo_row.allow_stacking) THEN
        total_discount := least(promo_row.discount_amount, calculated_subtotal);
        applied_promo_id := promo_row.id;
        promo_snapshot_data := jsonb_build_object(
          'id', promo_row.id,
          'title', promo_row.title,
          'type', promo_row.promotion_type,
          'discount_amount', total_discount
        );
      END IF;
    END IF;

    IF applied_promo_id IS NOT NULL AND NOT promo_row.allow_stacking THEN
      EXIT;
    END IF;
  END LOOP;

  -- Trade-in credit is strictly 0 at submission (never deducted before physical inspection, acceptance & handover)
  calculated_total := greatest(0, calculated_subtotal - total_discount);
  order_ref := public.generate_order_reference();
  generated_tracking_token := encode(extensions.gen_random_bytes(32), 'hex');

  -- Phase 3: Insert Order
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
    trim(submission_token),
    generated_tracking_token,
    CASE WHEN has_trade_in THEN 'trade_in' ELSE 'regular' END,
    trim(customer_payload ->> 'full_name'),
    trim(customer_payload ->> 'phone'),
    trim(customer_payload ->> 'whatsapp'),
    nullif(trim(coalesce(customer_payload ->> 'email', '')), ''),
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
    applied_promo_id,
    promo_snapshot_data
  )
  RETURNING id INTO order_id;

  -- Phase 4: Insert Standard Order Items
  FOR item_payload IN SELECT * FROM jsonb_array_elements(items_payload)
  LOOP
    requested_quantity := greatest(0, coalesce((item_payload ->> 'quantity')::integer, 0));
    selected_storage := trim(coalesce(item_payload ->> 'selected_storage', ''));
    selected_colour := trim(coalesce(item_payload ->> 'selected_colour', ''));

    SELECT * INTO product_row
    FROM public.products
    WHERE (id = item_payload ->> 'product_id' OR slug = item_payload ->> 'product_slug' OR slug = item_payload ->> 'product_id')
      AND archived = false
      AND available = true
    ORDER BY (id = item_payload ->> 'product_id') DESC, (slug = item_payload ->> 'product_slug') DESC
    LIMIT 1;

    resolved_unit_price := product_row.price;
    IF (item_payload ->> 'variant_id') IS NOT NULL AND (item_payload ->> 'variant_id') <> '' THEN
      SELECT * INTO variant_row
      FROM public.product_variants
      WHERE (id = item_payload ->> 'variant_id' OR (product_id = product_row.id AND storage = selected_storage AND selected_storage <> ''))
        AND product_id = product_row.id
        AND available = true
      ORDER BY (id = item_payload ->> 'variant_id') DESC, position ASC
      LIMIT 1;
      IF FOUND THEN
        resolved_unit_price := variant_row.price;
      END IF;
    ELSIF selected_storage <> '' THEN
      SELECT * INTO variant_row
      FROM public.product_variants
      WHERE product_id = product_row.id
        AND storage = selected_storage
        AND available = true
      ORDER BY position ASC
      LIMIT 1;
      IF FOUND THEN
        resolved_unit_price := variant_row.price;
      END IF;
    END IF;

    line_total := resolved_unit_price * requested_quantity;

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
      line_total,
      is_free_gift,
      applied_promotion_id
    ) VALUES (
      order_id,
      product_row.id,
      product_row.name,
      product_row.slug,
      coalesce(nullif(product_row.images -> 0 ->> 'src', ''), ''),
      requested_quantity,
      resolved_unit_price,
      selected_storage,
      selected_colour,
      product_row.condition,
      line_total,
      false,
      applied_promo_id
    );
  END LOOP;

  -- Phase 5: Insert Promotional Free Gift Item If Applicable
  IF gift_qty_to_award > 0 AND applied_promo_id IS NOT NULL THEN
    SELECT * INTO promo_row FROM public.promotions WHERE id = applied_promo_id;
    IF FOUND AND promo_row.promotion_type = 'free_gift' THEN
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
        line_total,
        is_free_gift,
        applied_promotion_id
      ) VALUES (
        order_id,
        promo_row.gift_product_id,
        coalesce(promo_row.gift_product_name, 'Promotional Free Gift'),
        coalesce(promo_row.gift_product_slug, 'free-gift'),
        coalesce(promo_row.gift_product_image, ''),
        gift_qty_to_award,
        0.00,
        'Standard',
        'Standard',
        'Brand New',
        0.00,
        true,
        applied_promo_id
      );

      UPDATE public.promotions
      SET gift_stock_quantity = greatest(0, gift_stock_quantity - gift_qty_to_award),
          total_gifts_allocated = total_gifts_allocated + gift_qty_to_award
      WHERE id = applied_promo_id;
    END IF;
  END IF;

  -- Phase 6: Promotion Redemption Audit
  IF applied_promo_id IS NOT NULL THEN
    INSERT INTO public.promotion_redemptions (
      promotion_id,
      order_id,
      order_reference,
      customer_phone,
      customer_email,
      discount_amount,
      gift_product_id,
      gift_quantity
    ) VALUES (
      applied_promo_id,
      order_id,
      order_ref,
      trim(customer_payload ->> 'phone'),
      nullif(trim(coalesce(customer_payload ->> 'email', '')), ''),
      total_discount,
      promo_row.gift_product_id,
      gift_qty_to_award
    );

    UPDATE public.promotions
    SET current_redemptions = current_redemptions + 1,
        orders_count = orders_count + 1,
        total_discount_given = total_discount_given + total_discount,
        total_attributed_sales = total_attributed_sales + calculated_total,
        updated_at = now()
    WHERE id = applied_promo_id;
  END IF;

  -- Phase 7: Log Order Created Activity Event
  INSERT INTO public.order_activity_events (
    order_id,
    reference_number,
    event_type,
    title,
    description,
    actor_type,
    actor_name,
    visible_to_customer,
    metadata
  ) VALUES (
    order_id,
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
    jsonb_build_object('order_type', CASE WHEN has_trade_in THEN 'trade_in' ELSE 'regular' END)
  );

  -- Phase 8: Attach Physical Trade-In Record if requested
  IF has_trade_in THEN
    trade_in_ref := public.generate_trade_in_reference();

    INSERT INTO public.order_trade_ins (
      order_id,
      trade_in_reference,
      status,
      device_category,
      device_brand,
      device_model,
      device_storage,
      device_colour,
      device_year_or_generation,
      declared_overall_condition,
      declared_screen_condition,
      declared_body_condition,
      declared_powers_on,
      declared_touchscreen_works,
      declared_cameras_work,
      declared_speakers_buttons_work,
      declared_charging_port_works,
      declared_known_faults,
      declared_repaired,
      declared_repair_details,
      declared_water_damage,
      declared_battery_health,
      declared_accessories,
      declared_other_accessories,
      inspection_arrangement,
      requested_appointment_note,
      customer_declaration_accepted
    ) VALUES (
      order_id,
      trade_in_ref,
      'Submitted',
      ti_category,
      ti_brand,
      ti_model,
      nullif(trim(coalesce(trade_in_payload ->> 'device_storage', '')), ''),
      nullif(trim(coalesce(trade_in_payload ->> 'device_colour', '')), ''),
      nullif(trim(coalesce(trade_in_payload ->> 'device_year_or_generation', '')), ''),
      ti_condition,
      coalesce(nullif(trim(coalesce(trade_in_payload ->> 'declared_screen_condition', '')), ''), 'Not specified'),
      coalesce(nullif(trim(coalesce(trade_in_payload ->> 'declared_body_condition', '')), ''), 'Not specified'),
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
      order_id,
      reference_number,
      event_type,
      title,
      description,
      actor_type,
      actor_name,
      visible_to_customer,
      metadata
    ) VALUES (
      order_id,
      order_ref,
      'trade_in_submitted',
      'Trade-In Request Submitted',
      format(
        'Customer declared %s %s (%s) — %s condition. Pending physical inspection (%s).',
        ti_brand,
        ti_model,
        coalesce(nullif(trim(coalesce(trade_in_payload ->> 'device_storage', '')), ''), 'Storage TBC'),
        ti_condition,
        CASE WHEN ti_arrangement = 'appointment_request' THEN 'Appointment Requested' ELSE 'Store Visit — Dome Pillar 2' END
      ),
      'customer',
      trim(customer_payload ->> 'full_name'),
      true,
      jsonb_build_object('trade_in_reference', trade_in_ref)
    );
  END IF;

  RETURN public.order_confirmation_json(order_id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_request(jsonb, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION public.create_order_request(jsonb, jsonb, text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.create_order_request_validated(jsonb, jsonb, text) FROM public, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 7. Secure Customer Order Tracking & Trade-In Offer Decision RPCs
--    Requires exact reference_number + non-guessable tracking_token
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_customer_order_tracking(
  p_reference_number text,
  p_access_token text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id uuid;
  v_ref text := upper(trim(coalesce(p_reference_number, '')));
  v_token text := trim(coalesce(p_access_token, ''));
BEGIN
  IF v_ref = '' OR char_length(v_token) < 32 THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_order_id
  FROM public.orders
  WHERE upper(reference_number) = v_ref
    AND tracking_token IS NOT NULL
    AND extensions.digest(tracking_token, 'sha256') = extensions.digest(v_token, 'sha256')
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_order_id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN public.order_confirmation_json(v_order_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_respond_to_trade_in_offer(
  p_reference_number text,
  p_access_token text,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%rowtype;
  v_trade public.order_trade_ins%rowtype;
  v_ref text := upper(trim(coalesce(p_reference_number, '')));
  v_token text := trim(coalesce(p_access_token, ''));
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_clean_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
BEGIN
  IF v_decision NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Choose either accepted or declined.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(reference_number) = v_ref
    AND tracking_token IS NOT NULL
    AND extensions.digest(tracking_token, 'sha256') = extensions.digest(v_token, 'sha256')
    AND deleted_at IS NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order access denied. Verify your order reference and access key.';
  END IF;

  SELECT * INTO v_trade
  FROM public.order_trade_ins
  WHERE order_id = v_order.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No trade-in request is attached to this order.';
  END IF;

  IF v_trade.status <> 'Offer Sent' OR v_trade.final_offer_amount IS NULL THEN
    RAISE EXCEPTION 'This trade-in does not currently have an open final offer waiting for a response.';
  END IF;

  IF v_trade.offer_expires_at IS NOT NULL AND v_trade.offer_expires_at < now() THEN
    RAISE EXCEPTION 'This trade-in offer has expired. Please contact Buy & Sell GH for an updated valuation.';
  END IF;

  IF v_decision = 'accepted' THEN
    -- Offer accepted moves to Awaiting Device Handover; credit is NOT applied until physical receipt!
    UPDATE public.order_trade_ins
    SET status = 'Awaiting Device Handover',
        customer_decision = 'accepted',
        customer_decision_at = now(),
        customer_decision_note = v_clean_note,
        updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, visible_to_customer, metadata
    ) VALUES (
      v_order.id,
      v_order.reference_number,
      'offer_accepted',
      'Trade-In Offer Accepted',
      format(
        'Customer accepted the final trade-in offer of GHS %s. Awaiting physical device handover before credit is applied.',
        to_char(v_trade.final_offer_amount, 'FM999,999,990')
      ),
      'customer',
      v_order.customer_name,
      true,
      jsonb_build_object('final_offer_amount', v_trade.final_offer_amount, 'note', v_clean_note)
    );
  ELSE
    UPDATE public.order_trade_ins
    SET status = 'Declined',
        customer_decision = 'declined',
        customer_decision_at = now(),
        customer_decision_note = v_clean_note,
        updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, visible_to_customer, metadata
    ) VALUES (
      v_order.id,
      v_order.reference_number,
      'offer_declined',
      'Trade-In Offer Declined',
      'Customer declined the trade-in offer. The original order price remains available without trade-in.',
      'customer',
      v_order.customer_name,
      true,
      jsonb_build_object('declined_offer_amount', v_trade.final_offer_amount, 'note', v_clean_note)
    );
  END IF;

  RETURN public.order_confirmation_json(v_order.id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_order_tracking(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_customer_order_tracking(text, text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_respond_to_trade_in_offer(text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.customer_respond_to_trade_in_offer(text, text, text, text) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 8. Admin AAL2 RPCs: Order Details, Rider Assignment, Trade-In Inspection/Offer/Handover
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_order_details(
  p_order_id uuid,
  p_order_status text DEFAULT NULL,
  p_payment_status text DEFAULT NULL,
  p_delivery_fee numeric DEFAULT NULL,
  p_clear_delivery_fee boolean DEFAULT false,
  p_amount_paid numeric DEFAULT NULL,
  p_payment_reference text DEFAULT NULL,
  p_refund_status text DEFAULT NULL,
  p_expected_delivery_note text DEFAULT NULL,
  p_admin_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%rowtype;
  v_next_delivery numeric(12,2);
  v_next_paid numeric(12,2);
  v_next_total numeric(12,2);
  v_fin jsonb;
  v_actor_email text := coalesce(auth.jwt() ->> 'email', 'Admin');
  v_actor_id text := coalesce(auth.uid()::text, 'admin');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: AAL2 verified administrator access required.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  v_next_delivery := CASE
    WHEN p_clear_delivery_fee THEN NULL
    WHEN p_delivery_fee IS NOT NULL THEN GREATEST(0, ROUND(p_delivery_fee, 2))
    ELSE v_order.delivery_fee
  END;

  v_next_paid := CASE
    WHEN p_amount_paid IS NOT NULL THEN GREATEST(0, ROUND(p_amount_paid, 2))
    ELSE COALESCE(v_order.amount_paid, 0)
  END;

  v_fin := public.compute_order_financials(
    v_order.subtotal,
    COALESCE(v_order.discount_amount, 0),
    v_next_delivery,
    COALESCE(v_order.approved_trade_in_credit, 0),
    v_next_paid
  );
  v_next_total := (v_fin ->> 'final_order_amount')::numeric(12,2);

  UPDATE public.orders
  SET
    order_status = COALESCE(p_order_status, order_status),
    payment_status = COALESCE(p_payment_status, payment_status),
    delivery_fee = v_next_delivery,
    amount_paid = v_next_paid,
    total_amount = v_next_total,
    payment_reference = CASE WHEN p_payment_reference IS NOT NULL THEN nullif(trim(p_payment_reference), '') ELSE payment_reference END,
    refund_status = COALESCE(p_refund_status, refund_status),
    expected_delivery_note = CASE WHEN p_expected_delivery_note IS NOT NULL THEN nullif(trim(p_expected_delivery_note), '') ELSE expected_delivery_note END,
    admin_note = CASE WHEN p_admin_note IS NOT NULL THEN left(p_admin_note, 4000) ELSE admin_note END,
    updated_at = now()
  WHERE id = p_order_id;

  IF p_order_status IS NOT NULL AND p_order_status IS DISTINCT FROM v_order.order_status THEN
    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'order_status_updated',
      'Order Status: ' || p_order_status,
      format('Fulfilment status updated from %s to %s.', v_order.order_status, p_order_status),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('from', v_order.order_status, 'to', p_order_status)
    );
  END IF;

  IF (p_payment_status IS NOT NULL AND p_payment_status IS DISTINCT FROM v_order.payment_status)
     OR (p_amount_paid IS NOT NULL AND p_amount_paid IS DISTINCT FROM v_order.amount_paid)
     OR (p_refund_status IS NOT NULL AND p_refund_status IS DISTINCT FROM v_order.refund_status) THEN
    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'payment_updated',
      'Payment Status: ' || COALESCE(p_payment_status, v_order.payment_status),
      format(
        'Payment status: %s. Verified paid: GHS %s. Outstanding balance: GHS %s.',
        COALESCE(p_payment_status, v_order.payment_status),
        to_char(v_next_paid, 'FM999,999,990'),
        to_char((v_fin ->> 'outstanding_balance')::numeric, 'FM999,999,990')
      ),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object(
        'payment_status', COALESCE(p_payment_status, v_order.payment_status),
        'amount_paid', v_next_paid,
        'payment_reference', nullif(trim(coalesce(p_payment_reference, v_order.payment_reference, '')), ''),
        'refund_status', COALESCE(p_refund_status, v_order.refund_status)
      )
    );
  END IF;

  IF p_admin_note IS NOT NULL AND p_admin_note IS DISTINCT FROM v_order.admin_note THEN
    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'admin_note_updated',
      'Internal Staff Note Updated',
      'Internal note saved (admin-only).',
      'admin', v_actor_email, v_actor_id, false,
      '{}'::jsonb
    );
  END IF;

  RETURN jsonb_build_object('success', true, 'financials', v_fin);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_order_rider(
  p_order_id uuid,
  p_rider_name text,
  p_rider_phone text,
  p_delivery_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%rowtype;
  v_name text := trim(coalesce(p_rider_name, ''));
  v_phone text := trim(coalesce(p_rider_phone, ''));
  v_note text := nullif(left(trim(coalesce(p_delivery_note, '')), 500), '');
  v_actor_email text := coalesce(auth.jwt() ->> 'email', 'Admin');
  v_actor_id text := coalesce(auth.uid()::text, 'admin');
  v_is_replacement boolean := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: AAL2 verified administrator access required.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.delivery_method <> 'delivery' THEN
    RAISE EXCEPTION 'Rider assignment is only available for doorstep delivery orders, not store pickup orders.';
  END IF;

  IF v_name = '' OR v_phone = '' THEN
    RAISE EXCEPTION 'Enter both the rider full name and phone number.';
  END IF;

  v_is_replacement := nullif(trim(coalesce(v_order.rider_name, '')), '') IS NOT NULL;

  UPDATE public.orders
  SET
    rider_name = left(v_name, 120),
    rider_phone = left(v_phone, 32),
    rider_delivery_note = v_note,
    rider_assigned_at = now(),
    rider_assigned_by = v_actor_email,
    updated_at = now()
  WHERE id = p_order_id;

  INSERT INTO public.order_activity_events (
    order_id, reference_number, event_type, title, description,
    actor_type, actor_name, actor_id, visible_to_customer, metadata
  ) VALUES (
    v_order.id,
    v_order.reference_number,
    CASE WHEN v_is_replacement THEN 'rider_updated' ELSE 'rider_assigned' END,
    CASE WHEN v_is_replacement THEN 'Delivery Rider Updated' ELSE 'Delivery Rider Assigned' END,
    format('Assigned delivery rider: %s (%s).', left(v_name, 120), left(v_phone, 32)),
    'admin',
    v_actor_email,
    v_actor_id,
    true,
    jsonb_build_object('rider_name', left(v_name, 120), 'rider_phone', left(v_phone, 32), 'note', v_note)
  );

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_order_trade_in(
  p_order_id uuid,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%rowtype;
  v_trade public.order_trade_ins%rowtype;
  v_action text := lower(trim(coalesce(p_payload ->> 'action', 'update_review')));
  v_actor_email text := coalesce(auth.jwt() ->> 'email', 'Admin');
  v_actor_id text := coalesce(auth.uid()::text, 'admin');
  v_offer_amount numeric(12,2);
  v_gross numeric(12,2);
  v_credit numeric(12,2);
  v_handover_ref text;
  v_fin jsonb;
  v_next_status text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: AAL2 verified administrator access required.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  SELECT * INTO v_trade FROM public.order_trade_ins WHERE order_id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No trade-in request is attached to this order.';
  END IF;

  IF v_action = 'schedule_inspection' THEN
    UPDATE public.order_trade_ins
    SET
      status = 'Inspection Scheduled',
      inspection_location = coalesce(nullif(trim(coalesce(p_payload ->> 'inspection_location', '')), ''), inspection_location),
      inspection_scheduled_at = (p_payload ->> 'inspection_scheduled_at')::timestamptz,
      internal_inspection_notes = coalesce(p_payload ->> 'internal_inspection_notes', internal_inspection_notes),
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'inspection_scheduled',
      'Physical Inspection Scheduled',
      format(
        'Physical inspection scheduled at %s.',
        coalesce(nullif(trim(coalesce(p_payload ->> 'inspection_location', '')), ''), v_trade.inspection_location)
      ),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('scheduled_at', p_payload ->> 'inspection_scheduled_at')
    );

  ELSIF v_action = 'request_clarification' THEN
    UPDATE public.order_trade_ins
    SET
      status = 'Additional Information Required',
      clarification_request_note = nullif(trim(coalesce(p_payload ->> 'clarification_request_note', '')), ''),
      internal_inspection_notes = coalesce(p_payload ->> 'internal_inspection_notes', internal_inspection_notes),
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'clarification_requested',
      'Additional Trade-In Information Requested',
      coalesce(nullif(trim(coalesce(p_payload ->> 'clarification_request_note', '')), ''), 'Our team needs additional details about your trade-in device.'),
      'admin', v_actor_email, v_actor_id, true,
      '{}'::jsonb
    );

  ELSIF v_action = 'save_inspection' THEN
    v_next_status := CASE
      WHEN coalesce((p_payload ->> 'mark_completed')::boolean, false) THEN 'Inspection Completed'
      ELSE 'Inspection in Progress'
    END;

    UPDATE public.order_trade_ins
    SET
      status = v_next_status,
      verified_model = nullif(trim(coalesce(p_payload ->> 'verified_model', '')), ''),
      verified_storage = nullif(trim(coalesce(p_payload ->> 'verified_storage', '')), ''),
      verified_overall_condition = nullif(trim(coalesce(p_payload ->> 'verified_overall_condition', '')), ''),
      verified_screen_condition = nullif(trim(coalesce(p_payload ->> 'verified_screen_condition', '')), ''),
      verified_body_condition = nullif(trim(coalesce(p_payload ->> 'verified_body_condition', '')), ''),
      verified_battery_health = nullif(trim(coalesce(p_payload ->> 'verified_battery_health', '')), ''),
      verified_power_and_functionality = nullif(trim(coalesce(p_payload ->> 'verified_power_and_functionality', '')), ''),
      verified_cameras = nullif(trim(coalesce(p_payload ->> 'verified_cameras', '')), ''),
      verified_speakers = nullif(trim(coalesce(p_payload ->> 'verified_speakers', '')), ''),
      verified_buttons = nullif(trim(coalesce(p_payload ->> 'verified_buttons', '')), ''),
      verified_charging = nullif(trim(coalesce(p_payload ->> 'verified_charging', '')), ''),
      verified_connectivity = nullif(trim(coalesce(p_payload ->> 'verified_connectivity', '')), ''),
      verified_repairs = nullif(trim(coalesce(p_payload ->> 'verified_repairs', '')), ''),
      verified_water_damage = nullif(trim(coalesce(p_payload ->> 'verified_water_damage', '')), ''),
      verified_other_faults = nullif(trim(coalesce(p_payload ->> 'verified_other_faults', '')), ''),
      verified_accessories = CASE
        WHEN jsonb_typeof(p_payload -> 'verified_accessories') = 'array' THEN p_payload -> 'verified_accessories'
        ELSE verified_accessories
      END,
      verified_find_my_off = CASE WHEN p_payload ? 'verified_find_my_off' THEN (p_payload ->> 'verified_find_my_off')::boolean ELSE verified_find_my_off END,
      verified_activation_lock_clear = CASE WHEN p_payload ? 'verified_activation_lock_clear' THEN (p_payload ->> 'verified_activation_lock_clear')::boolean ELSE verified_activation_lock_clear END,
      condition_discrepancies = nullif(trim(coalesce(p_payload ->> 'condition_discrepancies', '')), ''),
      preliminary_estimate = CASE
        WHEN nullif(trim(coalesce(p_payload ->> 'preliminary_estimate', '')), '') IS NOT NULL
        THEN GREATEST(0, ROUND((p_payload ->> 'preliminary_estimate')::numeric, 2))
        ELSE preliminary_estimate
      END,
      inspector_name = coalesce(nullif(trim(coalesce(p_payload ->> 'inspector_name', '')), ''), v_actor_email),
      inspector_user_id = v_actor_id,
      inspected_at = CASE WHEN v_next_status = 'Inspection Completed' THEN now() ELSE inspected_at END,
      internal_inspection_notes = coalesce(p_payload ->> 'internal_inspection_notes', internal_inspection_notes),
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number,
      CASE WHEN v_next_status = 'Inspection Completed' THEN 'inspection_completed' ELSE 'trade_in_status_updated' END,
      CASE WHEN v_next_status = 'Inspection Completed' THEN 'Physical Inspection Completed' ELSE 'Inspection In Progress' END,
      format(
        'Physical inspection recorded by %s. Verified condition: %s.',
        coalesce(nullif(trim(coalesce(p_payload ->> 'inspector_name', '')), ''), v_actor_email),
        coalesce(nullif(trim(coalesce(p_payload ->> 'verified_overall_condition', '')), ''), 'Recorded')
      ),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('status', v_next_status)
    );

  ELSIF v_action = 'send_offer' THEN
    v_offer_amount := ROUND((p_payload ->> 'final_offer_amount')::numeric, 2);
    IF v_offer_amount IS NULL OR v_offer_amount <= 0 THEN
      RAISE EXCEPTION 'Enter a valid positive final trade-in offer amount after physical inspection.';
    END IF;
    IF v_trade.inspected_at IS NULL AND nullif(trim(coalesce(v_trade.verified_overall_condition, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Complete and save the physical inspection checklist before sending a final offer.';
    END IF;

    -- Cap check: warn/block excess credit beyond order total in v1 (no automatic cash payouts)
    v_gross := GREATEST(0, v_order.subtotal - COALESCE(v_order.discount_amount, 0)) + COALESCE(v_order.delivery_fee, 0);
    IF v_offer_amount > v_gross THEN
      RAISE EXCEPTION 'Trade-in offer (GHS %) exceeds the order total (GHS %). Excess automatic cash payouts are not supported in v1.',
        to_char(v_offer_amount, 'FM999,999,990'), to_char(v_gross, 'FM999,999,990');
    END IF;

    -- Sending an offer NEVER silently applies credit or marks the order Paid!
    UPDATE public.order_trade_ins
    SET
      status = 'Offer Sent',
      final_offer_amount = v_offer_amount,
      offer_notes = nullif(trim(coalesce(p_payload ->> 'offer_notes', '')), ''),
      offer_sent_at = now(),
      offer_expires_at = CASE
        WHEN nullif(trim(coalesce(p_payload ->> 'offer_expires_at', '')), '') IS NOT NULL
        THEN (p_payload ->> 'offer_expires_at')::timestamptz
        ELSE NULL
      END,
      customer_decision = NULL,
      customer_decision_at = NULL,
      customer_decision_note = NULL,
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'offer_sent',
      'Final Trade-In Offer Sent',
      format('Final trade-in offer of GHS %s sent to customer for acceptance.', to_char(v_offer_amount, 'FM999,999,990')),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('final_offer_amount', v_offer_amount)
    );

  ELSIF v_action = 'record_handover' THEN
    IF v_trade.customer_decision <> 'accepted' OR v_trade.status NOT IN ('Accepted', 'Awaiting Device Handover') THEN
      RAISE EXCEPTION 'The customer must accept the final trade-in offer before device handover can be recorded.';
    END IF;

    v_handover_ref := coalesce(v_trade.handover_reference, public.generate_handover_reference());

    UPDATE public.order_trade_ins
    SET
      status = 'Device Received',
      handover_received_at = now(),
      handover_received_by = coalesce(nullif(trim(coalesce(p_payload ->> 'handover_received_by', '')), ''), v_actor_email),
      handover_condition_at_receipt = coalesce(nullif(trim(coalesce(p_payload ->> 'handover_condition_at_receipt', '')), ''), v_trade.verified_overall_condition, 'Verified at receipt'),
      handover_reference = v_handover_ref,
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'device_received',
      'Trade-In Device Received',
      format('Physical trade-in device received at Buy & Sell GH. Handover Receipt: %s.', v_handover_ref),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('handover_reference', v_handover_ref)
    );

  ELSIF v_action = 'apply_credit' THEN
    IF v_trade.customer_decision <> 'accepted' OR v_trade.handover_received_at IS NULL OR v_trade.status <> 'Device Received' THEN
      RAISE EXCEPTION 'Trade-in credit can only be applied after the customer accepts the offer AND physical device handover is recorded.';
    END IF;
    IF v_trade.final_offer_amount IS NULL OR v_trade.final_offer_amount <= 0 THEN
      RAISE EXCEPTION 'No approved final offer amount is available to apply.';
    END IF;

    v_gross := GREATEST(0, v_order.subtotal - COALESCE(v_order.discount_amount, 0)) + COALESCE(v_order.delivery_fee, 0);
    v_credit := LEAST(v_trade.final_offer_amount, v_gross);

    UPDATE public.order_trade_ins
    SET
      status = 'Credit Applied',
      credit_applied_amount = v_credit,
      credit_applied_at = now(),
      credit_applied_by = v_actor_email,
      updated_at = now()
    WHERE id = v_trade.id;

    v_fin := public.compute_order_financials(
      v_order.subtotal,
      COALESCE(v_order.discount_amount, 0),
      v_order.delivery_fee,
      v_credit,
      COALESCE(v_order.amount_paid, 0)
    );

    -- Apply approved trade-in credit cleanly; NEVER auto-mark payment_status as 'Paid'!
    UPDATE public.orders
    SET
      approved_trade_in_credit = v_credit,
      total_amount = (v_fin ->> 'final_order_amount')::numeric(12,2),
      updated_at = now()
    WHERE id = v_order.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'credit_applied',
      'Trade-In Credit Applied',
      format(
        'Approved trade-in credit of GHS %s applied to order. Remaining customer balance: GHS %s.',
        to_char(v_credit, 'FM999,999,990'),
        to_char((v_fin ->> 'outstanding_balance')::numeric, 'FM999,999,990')
      ),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('credit_applied_amount', v_credit, 'outstanding_balance', (v_fin ->> 'outstanding_balance')::numeric)
    );

  ELSIF v_action = 'set_status' THEN
    v_next_status := trim(coalesce(p_payload ->> 'status', ''));
    IF v_next_status NOT IN ('Pending Review', 'Inspection in Progress', 'Completed', 'Rejected', 'Cancelled') THEN
      RAISE EXCEPTION 'Use the dedicated workflow action for status "%".', v_next_status;
    END IF;
    IF v_next_status = 'Completed' AND v_trade.status <> 'Credit Applied' THEN
      RAISE EXCEPTION 'Trade-in can only be marked Completed after credit has been applied.';
    END IF;

    UPDATE public.order_trade_ins
    SET
      status = v_next_status,
      internal_inspection_notes = coalesce(p_payload ->> 'internal_inspection_notes', internal_inspection_notes),
      updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'trade_in_status_updated',
      'Trade-In Status: ' || v_next_status,
      coalesce(nullif(trim(coalesce(p_payload ->> 'reason', '')), ''), format('Trade-in status updated to %s.', v_next_status)),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object('from', v_trade.status, 'to', v_next_status)
    );
  ELSE
    UPDATE public.order_trade_ins
    SET
      internal_inspection_notes = coalesce(p_payload ->> 'internal_inspection_notes', internal_inspection_notes),
      updated_at = now()
    WHERE id = v_trade.id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_order_details(uuid, text, text, numeric, boolean, numeric, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_details(uuid, text, text, numeric, boolean, numeric, text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_assign_order_rider(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_order_rider(uuid, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_order_trade_in(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_trade_in(uuid, jsonb) TO authenticated;

-- Grant explicit column update rights for direct admin table operations as defence in depth
GRANT UPDATE (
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
) ON public.orders TO authenticated;

COMMIT;
