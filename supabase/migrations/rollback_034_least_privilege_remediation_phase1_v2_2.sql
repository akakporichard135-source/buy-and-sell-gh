-- ============================================================================
-- Buy & Sell GH — Exact Phase 1 v2.2 Rollback SQL (Generated from Archived Baseline)
-- ============================================================================
-- SOURCE ARCHIVE: Pre-Phase-1 v2.2 archived Production ACL baseline CSVs (stored offline outside Git)
-- TARGET ROLE:    Execute in Supabase SQL Editor as `postgres` ONLY IF Phase 1 v2.1
--                 causes an unexpected Production verification failure or regression.
-- WARNING:        Prefer restoring ONLY the specific failing grant first (Part A below).
--                 Use Part B ONLY for a full exact restore to the pre-Phase-1-v2.1
--                 Production ACL baseline (re-grants pre-existing TRUNCATE/MAINTAIN).
--                 NEVER roll back permissions by restoring a database dump over live orders!
-- ============================================================================

-- ============================================================================
-- PART A (RECOMMENDED FIRST): SAFE TARGETED FUNCTIONAL ROLLBACK SNIPPETS
-- Uncomment ONLY the specific block needed — does NOT restore anon TRUNCATE/MAINTAIN.
-- ============================================================================
-- BEGIN;
-- -- A1. Restore DELETE on public.site_faqs / site_settings / homepage_content / page_content for authenticated:
-- GRANT DELETE ON TABLE public.site_faqs, public.site_settings, public.homepage_content, public.page_content TO authenticated;
-- -- A2. Restore DELETE on public.service_requests for authenticated:
-- GRANT DELETE ON TABLE public.service_requests TO authenticated;
-- -- A3. Restore full DML on public.admin_profiles for authenticated:
-- GRANT INSERT, UPDATE, DELETE ON TABLE public.admin_profiles TO authenticated;
-- -- A4. Restore UPDATE/DELETE on public.order_action_logs or order_activity_events for authenticated:
-- GRANT UPDATE, DELETE ON TABLE public.order_action_logs, public.order_activity_events TO authenticated;
-- -- A5. Restore INSERT/UPDATE/DELETE on public.promotion_redemptions for authenticated:
-- GRANT INSERT, UPDATE, DELETE ON TABLE public.promotion_redemptions TO authenticated;
-- -- A6. Restore authenticated EXECUTE on helper functions:
-- GRANT EXECUTE ON FUNCTION public.set_updated_at() TO authenticated;
-- -- A7. Restore direct DELETE on public.orders & public.order_items for authenticated (only if admin_hard_delete_orders RPC fails):
-- GRANT DELETE ON TABLE public.orders, public.order_items TO authenticated;
-- -- A8. Restore authenticated EXECUTE on public.compute_order_financials(...) (if an external SQL/RPC caller requires it):
-- GRANT EXECUTE ON FUNCTION public.compute_order_financials(numeric, numeric, numeric, numeric, numeric) TO authenticated;
-- NOTIFY pgrst, 'reload schema';
-- COMMIT;

-- ============================================================================
-- PART B: FULL EXACT PRE-CHANGE ACL RESTORATION (GENERATED FROM BASELINE CSVS)
-- Restores every table, column, sequence, function, and `postgres` default ACL
-- recorded in acl-baseline/ (02, 03, 05, 06, 08) prior to Phase 1 v2.1.
-- ============================================================================
BEGIN;

-- B1. Restore exact pre-change table-level grants (from 03_direct_table_acls.csv)
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.admin_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.admin_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.homepage_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.homepage_content TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.homepage_content TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.learn_more_drafts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.learn_more_drafts TO service_role;
GRANT SELECT ON TABLE public.learn_more_published TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.learn_more_published TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.learn_more_published TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.media_library TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.media_library TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_action_logs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_action_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_action_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_activity_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_activity_events TO service_role;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_items TO anon;
GRANT SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_items TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_trade_ins TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.order_trade_ins TO service_role;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.orders TO anon;
GRANT SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.orders TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.page_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.page_content TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.page_content TO service_role;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.product_variants TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.product_variants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.product_variants TO service_role;
GRANT SELECT, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.products TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotion_redemptions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotion_redemptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotion_redemptions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.promotions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.service_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.service_requests TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_faqs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_faqs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_faqs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.site_settings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.storefront_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.storefront_content TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.storefront_content TO service_role;

-- B2. Restore exact pre-change explicit column-level grants (from 05_column_level_acls.csv)
GRANT UPDATE (admin_note, amount_paid, approved_trade_in_credit, archived_at, archived_by, deleted_at, deleted_by, delivery_fee, expected_delivery_note, order_status, payment_reference, payment_status, refund_status, rider_assigned_at, rider_assigned_by, rider_delivery_note, rider_name, rider_phone, total_amount, updated_at) ON TABLE public.orders TO authenticated;

-- B3. Restore exact pre-change sequence grants (from 06_direct_sequence_acls.csv)
GRANT USAGE, SELECT, UPDATE ON SEQUENCE public.service_request_reference_seq TO service_role;

-- B4. Restore exact pre-change function EXECUTE grants (from 08_function_acls_and_execute.csv)
GRANT EXECUTE ON FUNCTION public.admin_assign_order_rider(p_order_id uuid, p_rider_name text, p_rider_phone text, p_delivery_note text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_hard_delete_orders(p_order_ids uuid[], p_reason text, p_actor_id text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_service_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_soft_delete_orders(p_order_ids uuid[], p_reason text, p_actor_id text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order_details(p_order_id uuid, p_order_status text, p_payment_status text, p_delivery_fee numeric, p_clear_delivery_fee boolean, p_amount_paid numeric, p_payment_reference text, p_refund_status text, p_expected_delivery_note text, p_admin_note text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_order_trade_in(p_order_id uuid, p_payload jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_service_request(p_id uuid, p_status text, p_admin_notes text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.compute_order_financials(p_subtotal numeric, p_discount_amount numeric, p_delivery_fee numeric, p_approved_trade_in_credit numeric, p_amount_paid numeric) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_order_request(customer_payload jsonb, items_payload jsonb, submission_token text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.customer_respond_to_trade_in_offer(p_reference_number text, p_access_token text, p_decision text, p_note text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_order_request_rate_limit() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_handover_reference() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_order_reference() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_trade_in_reference() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_customer_order_tracking(p_reference_number text, p_access_token text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_promotion_click(promo_id text) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_promotion_view(promo_id text) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.order_confirmation_json(order_id_input uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_service_request(p_type text, p_name text, p_phone text, p_details jsonb, p_idempotency_key uuid, p_honeypot text) TO anon, authenticated, service_role;

-- B5. Restore exact pre-change `postgres` DEFAULT PRIVILEGES in public/private/GLOBAL (from 02_default_acls.csv)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES TO service_role;

-- Reload PostgREST schema cache cleanly after rollback
NOTIFY pgrst, 'reload schema';

COMMIT;
