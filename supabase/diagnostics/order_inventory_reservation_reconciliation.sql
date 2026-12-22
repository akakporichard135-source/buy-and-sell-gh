-- READ-ONLY: aggregate-only reconciliation for pre-Migration-035 orders.
-- Run before Migration 035 in an authorized database. This does not select customer
-- names, contact details, addresses, notes, raw order IDs, or payment references.
-- Results cannot prove whether older application releases already decremented stock;
-- correlate the observed order timeline with deployment records before classifying that.

-- Lifecycle totals by month/status/payment/deleted state, without customer fields.
SELECT
  date_trunc('month', o.created_at)::date AS order_month,
  o.order_status,
  o.payment_status,
  (o.deleted_at IS NOT NULL) AS soft_deleted,
  count(*) AS order_count
FROM public.orders AS o
GROUP BY 1, 2, 3, 4
ORDER BY 1, 2, 3, 4;

-- Historical lines grouped by how confidently their current catalogue row can be
-- associated with one variant. A current match is only a candidate: variants may have
-- changed since the order, and this must not be used to rewrite historical records.
WITH historical_line_candidates AS (
  SELECT
    oi.id,
    oi.order_id,
    oi.product_id,
    oi.quantity,
    CASE
      WHEN p.id IS NULL THEN 'missing_product'
      WHEN count(DISTINCT pv.id) = 0 THEN 'no_variant_candidate'
      WHEN count(DISTINCT pv.id) = 1 THEN 'one_variant_candidate'
      ELSE 'ambiguous_variant_candidates'
    END AS candidate_class
  FROM public.order_items AS oi
  LEFT JOIN public.products AS p ON p.id = oi.product_id
  LEFT JOIN public.product_variants AS pv
    ON pv.product_id = oi.product_id
   AND lower(trim(coalesce(pv.storage, ''))) = lower(trim(coalesce(oi.selected_storage, '')))
   AND lower(trim(coalesce(pv.condition, ''))) = lower(trim(coalesce(oi.selected_condition, '')))
   AND (
     nullif(trim(coalesce(oi.selected_colour, '')), '') IS NULL
     OR lower(trim(coalesce(pv.finish, ''))) = lower(trim(oi.selected_colour))
   )
  GROUP BY oi.id, oi.order_id, oi.product_id, oi.quantity, p.id
)
SELECT
  candidate_class,
  count(*) AS order_line_count,
  sum(quantity) AS total_units
FROM historical_line_candidates
GROUP BY candidate_class
ORDER BY candidate_class;

-- Quantity aggregates by lifecycle state. Do not interpret these as remaining holds:
-- Migration 019 decremented parent stock; Migration 026 replaced that RPC without
-- the decrement, and Migration 031 retained the no-decrement behavior.
-- The production deployment cutover and already-reserved quantities require separate
-- release-history evidence before any ledger backfill or stock adjustment is approved.
SELECT
  o.order_status,
  o.payment_status,
  (o.deleted_at IS NOT NULL) AS soft_deleted,
  count(DISTINCT o.id) AS order_count,
  count(oi.id) AS line_count,
  coalesce(sum(oi.quantity), 0) AS requested_units
FROM public.orders AS o
LEFT JOIN public.order_items AS oi ON oi.order_id = o.id
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;
