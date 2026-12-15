-- ==============================================================================
-- Migration 032: Order Management State Machine & Payment Consistency Hardening
-- ==============================================================================
-- Strictly additive & idempotent function hardening on top of Migration 031:
-- - Does NOT rerun Migration 031.
-- - Does NOT delete, alter, or rewrite any existing customer orders, trade-ins,
--   or payment records.
-- - Does NOT recreate or modify unrelated tables.
--
-- Hardening applied:
-- 1. Trade-In State Machine Protection (admin_update_order_trade_in):
--    - Prevents invalid backward transitions once a trade-in reaches:
--      Device Received, Credit Applied, Completed, Rejected, or Cancelled.
--    - Device Received may ONLY advance via apply_credit.
--    - Credit Applied may ONLY advance via set_status('Completed').
--    - Completed, Rejected, and Cancelled are closed and cannot be reopened.
--    - Accepted / Awaiting Device Handover cannot jump back to inspection or
--      offer creation (may only record_handover or cancel).
-- 2. Explicit Completed Physical Inspection Requirement (send_offer):
--    - Requires ALL THREE:
--      a) v_trade.status IN ('Inspection Completed', 'Offer Sent', 'Declined')
--      b) v_trade.inspected_at IS NOT NULL
--      c) nullif(trim(coalesce(v_trade.verified_overall_condition, '')), '') IS NOT NULL
--    - "Save In Progress" (status = 'Inspection in Progress', inspected_at IS NULL)
--      can NEVER qualify to send a final trade-in offer.
-- 3. Payment Status & Ledger Consistency (admin_update_order_details):
--    - Rejects setting payment_status = 'Paid' when verified amount_paid is
--      below final_order_amount (for final_order_amount > 0).
--    - If an already-Paid order has its delivery_fee increased or amount_paid
--      lowered below final_order_amount, automatically reconciles payment_status
--      to 'Pending' (partial paid) or 'Unpaid' (0 paid) so Paid never conflicts
--      with a positive outstanding balance.
--    - Never counts approved_trade_in_credit as cash/MoMo amount_paid.
--
-- Companion rollback script:
--   supabase/migrations/rollback_032_order_management_state_machine_hardening.sql
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Harden public.admin_update_order_details (Payment Ledger Consistency)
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
  v_next_payment_status text;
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

  -- Never treat approved_trade_in_credit as money paid; compute_order_financials keeps them separate.
  v_fin := public.compute_order_financials(
    v_order.subtotal,
    COALESCE(v_order.discount_amount, 0),
    v_next_delivery,
    COALESCE(v_order.approved_trade_in_credit, 0),
    v_next_paid
  );
  v_next_total := (v_fin ->> 'final_order_amount')::numeric(12,2);

  v_next_payment_status := COALESCE(p_payment_status, v_order.payment_status);

  -- Guard 1: Prevent marking Paid while verified amount_paid is below final_order_amount
  IF p_payment_status = 'Paid' AND v_next_total > 0 AND v_next_paid < v_next_total THEN
    RAISE EXCEPTION
      'Cannot mark order Paid while verified Amount Paid (GHS %) is below Final Order Amount (GHS %). Record the verified payment amount first.',
      to_char(v_next_paid, 'FM999,999,990'),
      to_char(v_next_total, 'FM999,999,990');
  END IF;

  -- Guard 2: If an already-Paid order now has a shortfall (e.g. amount_paid lowered or delivery_fee added),
  -- reconcile payment_status automatically so Paid never coexists with an unpaid balance.
  IF p_payment_status IS NULL AND v_order.payment_status = 'Paid' AND v_next_total > 0 AND v_next_paid < v_next_total THEN
    v_next_payment_status := CASE WHEN v_next_paid > 0 THEN 'Pending' ELSE 'Unpaid' END;
  END IF;

  UPDATE public.orders
  SET
    order_status = COALESCE(p_order_status, order_status),
    payment_status = v_next_payment_status,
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

  IF (v_next_payment_status IS DISTINCT FROM v_order.payment_status)
     OR (p_amount_paid IS NOT NULL AND v_next_paid IS DISTINCT FROM v_order.amount_paid)
     OR (p_refund_status IS NOT NULL AND p_refund_status IS DISTINCT FROM v_order.refund_status) THEN
    INSERT INTO public.order_activity_events (
      order_id, reference_number, event_type, title, description,
      actor_type, actor_name, actor_id, visible_to_customer, metadata
    ) VALUES (
      v_order.id, v_order.reference_number, 'payment_updated',
      'Payment Status: ' || v_next_payment_status,
      format(
        'Payment status: %s. Verified paid: GHS %s. Outstanding balance: GHS %s.',
        v_next_payment_status,
        to_char(v_next_paid, 'FM999,999,990'),
        to_char((v_fin ->> 'outstanding_balance')::numeric, 'FM999,999,990')
      ),
      'admin', v_actor_email, v_actor_id, true,
      jsonb_build_object(
        'payment_status', v_next_payment_status,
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

-- ------------------------------------------------------------------------------
-- 2. Harden public.admin_update_order_trade_in (State Machine & Inspection Gate)
-- ------------------------------------------------------------------------------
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

  -- ============================================================================
  -- STATE MACHINE PROTECTION (Migration 032):
  -- Protect closed and post-handover states from invalid backward transitions.
  -- ============================================================================
  IF v_trade.status IN ('Completed', 'Rejected', 'Cancelled') THEN
    RAISE EXCEPTION
      'Trade-in % is closed (%) and cannot be reopened or modified.',
      v_trade.trade_in_reference,
      v_trade.status;
  END IF;

  IF v_trade.status = 'Credit Applied' THEN
    IF NOT (v_action = 'set_status' AND trim(coalesce(p_payload ->> 'status', '')) = 'Completed') THEN
      RAISE EXCEPTION
        'Trade-in credit has already been applied (%). It can only be marked Completed and cannot be reopened.',
        v_trade.trade_in_reference;
    END IF;
  END IF;

  IF v_trade.status = 'Device Received' THEN
    IF v_action <> 'apply_credit' THEN
      RAISE EXCEPTION
        'Physical trade-in device has already been received (%). Only Apply Trade-In Credit is permitted next.',
        v_trade.trade_in_reference;
    END IF;
  END IF;

  IF v_trade.status IN ('Accepted', 'Awaiting Device Handover') THEN
    IF v_action NOT IN ('record_handover', 'set_status')
       OR (v_action = 'set_status' AND trim(coalesce(p_payload ->> 'status', '')) <> 'Cancelled') THEN
      RAISE EXCEPTION
        'Customer has already accepted the trade-in offer (%). Record physical device handover or cancel if handover does not occur.',
        v_trade.trade_in_reference;
    END IF;
  END IF;

  -- ============================================================================
  -- CONTROLLED WORKFLOW ACTIONS
  -- ============================================================================
  IF v_action = 'schedule_inspection' THEN
    UPDATE public.order_trade_ins
    SET
      status = 'Inspection Scheduled',
      inspection_location = coalesce(nullif(trim(coalesce(p_payload ->> 'inspection_location', '')), ''), inspection_location),
      inspection_scheduled_at = coalesce(nullif(trim(coalesce(p_payload ->> 'inspection_scheduled_at', '')), '')::timestamptz, now()),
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

    IF v_next_status = 'Inspection Completed'
       AND nullif(trim(coalesce(p_payload ->> 'verified_overall_condition', '')), '') IS NULL THEN
      RAISE EXCEPTION 'Select the verified overall condition before completing the physical inspection.';
    END IF;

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
      -- Save In Progress explicitly leaves inspected_at NULL so it can never qualify for sending a final offer!
      inspected_at = CASE WHEN v_next_status = 'Inspection Completed' THEN now() ELSE NULL END,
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
    v_offer_amount := ROUND(nullif(trim(coalesce(p_payload ->> 'final_offer_amount', '')), '')::numeric, 2);
    IF v_offer_amount IS NULL OR v_offer_amount <= 0 THEN
      RAISE EXCEPTION 'Enter a valid positive final trade-in offer amount after physical inspection.';
    END IF;

    -- Explicit Completed Physical Inspection Gate (Migration 032):
    -- Requires completed timestamp, valid post-inspection status, AND verified overall condition.
    IF v_trade.inspected_at IS NULL
       OR v_trade.status NOT IN ('Inspection Completed', 'Offer Sent', 'Declined')
       OR nullif(trim(coalesce(v_trade.verified_overall_condition, '')), '') IS NULL THEN
      RAISE EXCEPTION
        'Complete the physical inspection (with verified overall condition and completed timestamp) before sending a final offer. "Save In Progress" does not qualify.';
    END IF;

    v_gross := GREATEST(0, v_order.subtotal - COALESCE(v_order.discount_amount, 0)) + COALESCE(v_order.delivery_fee, 0);
    IF v_offer_amount > v_gross THEN
      RAISE EXCEPTION 'Trade-in offer (GHS %) exceeds the order total (GHS %). Excess automatic cash payouts are not supported in v1.',
        to_char(v_offer_amount, 'FM999,999,990'), to_char(v_gross, 'FM999,999,990');
    END IF;

    -- Sending an offer NEVER silently applies credit or marks the order Paid.
    UPDATE public.order_trade_ins
    SET
      status = 'Offer Sent',
      final_offer_amount = v_offer_amount,
      offer_notes = nullif(trim(coalesce(p_payload ->> 'offer_notes', '')), ''),
      offer_sent_at = now(),
      offer_expires_at = nullif(trim(coalesce(p_payload ->> 'offer_expires_at', '')), '')::timestamptz,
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

REVOKE ALL ON FUNCTION public.admin_update_order_trade_in(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_trade_in(uuid, jsonb) TO authenticated;

COMMIT;

-- ==============================================================================
-- POST-MIGRATION 032 VERIFICATION QUERY (Run separately in Supabase SQL Editor)
-- All 6 checks should return TRUE:
-- ==============================================================================
-- SELECT
--   pg_get_functiondef('public.admin_update_order_trade_in(uuid, jsonb)'::regprocedure) ILIKE '%is closed (%) and cannot be reopened%' AS closed_state_guard_active,
--   pg_get_functiondef('public.admin_update_order_trade_in(uuid, jsonb)'::regprocedure) ILIKE '%Only Apply Trade-In Credit is permitted next%' AS device_received_guard_active,
--   pg_get_functiondef('public.admin_update_order_trade_in(uuid, jsonb)'::regprocedure) ILIKE '%It can only be marked Completed and cannot be reopened%' AS credit_applied_guard_active,
--   pg_get_functiondef('public.admin_update_order_trade_in(uuid, jsonb)'::regprocedure) ILIKE '%Save In Progress%' AS completed_inspection_gate_active,
--   pg_get_functiondef('public.admin_update_order_details(uuid, text, text, numeric, boolean, numeric, text, text, text, text)'::regprocedure) ILIKE '%Cannot mark order Paid while verified Amount Paid%' AS payment_paid_consistency_guard_active,
--   NOT has_function_privilege('anon', 'public.admin_update_order_trade_in(uuid, jsonb)', 'EXECUTE')
--     AND NOT has_function_privilege('anon', 'public.admin_update_order_details(uuid, text, text, numeric, boolean, numeric, text, text, text, text)', 'EXECUTE') AS anon_admin_rpcs_revoked;
