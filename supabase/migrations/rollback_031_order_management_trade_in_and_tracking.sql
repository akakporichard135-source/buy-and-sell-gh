-- ==============================================================================
-- Rollback Script for Migration 031
-- Safely removes additive objects from 031 while preserving all existing orders,
-- order_items, customer records, and historical payment data.
-- ==============================================================================

BEGIN;

DROP FUNCTION IF EXISTS public.admin_update_order_trade_in(uuid, jsonb);
DROP FUNCTION IF EXISTS public.admin_assign_order_rider(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.admin_update_order_details(uuid, text, text, numeric, boolean, numeric, text, text, text, text);
DROP FUNCTION IF EXISTS public.customer_respond_to_trade_in_offer(text, text, text, text);
DROP FUNCTION IF EXISTS public.get_customer_order_tracking(text, text);
DROP FUNCTION IF EXISTS public.compute_order_financials(numeric, numeric, numeric, numeric, numeric);
DROP FUNCTION IF EXISTS public.generate_handover_reference();
DROP FUNCTION IF EXISTS public.generate_trade_in_reference();

DROP TABLE IF EXISTS public.order_activity_events;
DROP TABLE IF EXISTS public.order_trade_ins;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_financial_non_negative_check,
  DROP CONSTRAINT IF EXISTS orders_order_type_check;

DROP INDEX IF EXISTS public.orders_tracking_token_uidx;
DROP INDEX IF EXISTS public.orders_order_type_idx;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS rider_assigned_by,
  DROP COLUMN IF EXISTS rider_assigned_at,
  DROP COLUMN IF EXISTS rider_delivery_note,
  DROP COLUMN IF EXISTS rider_phone,
  DROP COLUMN IF EXISTS rider_name,
  DROP COLUMN IF EXISTS expected_delivery_note,
  DROP COLUMN IF EXISTS refund_status,
  DROP COLUMN IF EXISTS payment_reference,
  DROP COLUMN IF EXISTS approved_trade_in_credit,
  DROP COLUMN IF EXISTS amount_paid,
  DROP COLUMN IF EXISTS order_type,
  DROP COLUMN IF EXISTS tracking_token;

COMMIT;
