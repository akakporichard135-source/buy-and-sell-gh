import { getSupabaseOrThrow, supabase } from "../lib/supabase";
import { assertOrderLineMatchesCatalog, type OrderCatalogVariant } from "./orderSelectionValidation";
import { assertAdminAal2, isLocalAdminActive } from "../admin/adminAuthorization";
import { business } from "../config/business";
import { products } from "../data/products";
import {
  formatOrderConfigurationSummary,
  type OrderActivityEvent,
  type OrderCustomerDetails,
  type OrderRequestItem,
  type OrderRiderDetails,
  type OrderStatus,
  type OrderSubmissionInput,
  type OrderTradeInRecord,
  type OrderType,
  type PaymentStatus,
  type RefundStatus,
  type StoredOrderRequest,
} from "../types/order";
import { resolveProductColorImage } from "../utils/productColorImages";
import { resolveProductImage } from "../utils/productImages";
import {
  formatTradeInSummaryNote,
  resolveOrderFinancials,
  sanitizeOrderForCustomer,
  saveTrackedOrderCredential,
} from "./orderWorkflow";
import {
  isLocalOrderPreviewEnabled,
  localPreviewAssignRider,
  localPreviewCustomerRespondToOffer,
  localPreviewFetchAdminOrderById,
  localPreviewFetchAdminOrders,
  localPreviewFetchCustomerTracking,
  localPreviewUpdateOrderDetails,
  localPreviewUpdateTradeIn,
} from "./localOrderPreviewStore";

interface OrderVariantQueryRow {
  id: string;
  product_id: string;
  condition: string;
  storage: string | null;
  screen_size: string | null;
  chip: string | null;
  memory: string | null;
  connectivity: string | null;
  finish: string | null;
  price: number;
  stock_status: string;
  stock_quantity: number;
  available: boolean;
  apple_model_identifier?: string | null;
  region_of_sale?: string | null;
  sim_configuration?: string | null;
  sim_configuration_description?: string | null;
}

interface OrderRpcItem {
  product_id: string;
  product_slug: string;
  product_name: string;
  product_image: string;
  selected_storage: string;
  selected_colour: string;
  selected_condition: string;
  variant_id?: string | null;
  selected_configuration?: Record<string, string> | null;
  battery_health: string | null;
  warranty: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_free_gift?: boolean;
  promotional_discount?: number;
  applied_promotion_id?: string | null;
  qualifying_product_id?: string | null;
}

interface OrderTradeInRow {
  id: string;
  order_id?: string;
  trade_in_reference: string;
  status: OrderTradeInRecord["status"];
  device_category: OrderTradeInRecord["deviceCategory"];
  device_brand: string;
  device_model: string;
  device_storage?: string | null;
  device_colour?: string | null;
  device_year_or_generation?: string | null;
  declared_overall_condition: OrderTradeInRecord["declaredOverallCondition"];
  declared_screen_condition: string;
  declared_body_condition: string;
  declared_powers_on: boolean;
  declared_touchscreen_works: boolean;
  declared_cameras_work: boolean;
  declared_speakers_buttons_work: boolean;
  declared_charging_port_works: boolean;
  declared_known_faults?: string | null;
  declared_repaired: boolean;
  declared_repair_details?: string | null;
  declared_water_damage: boolean;
  declared_battery_health?: string | null;
  declared_accessories?: string[] | null;
  declared_other_accessories?: string | null;
  inspection_arrangement: OrderTradeInRecord["inspectionArrangement"];
  requested_appointment_note?: string | null;
  customer_declaration_accepted?: boolean;
  customer_declared_at?: string | null;
  inspection_location?: string | null;
  inspection_scheduled_at?: string | null;
  clarification_request_note?: string | null;
  verified_model?: string | null;
  verified_storage?: string | null;
  verified_overall_condition?: OrderTradeInRecord["verifiedOverallCondition"];
  verified_screen_condition?: string | null;
  verified_body_condition?: string | null;
  verified_battery_health?: string | null;
  verified_power_and_functionality?: string | null;
  verified_cameras?: string | null;
  verified_speakers?: string | null;
  verified_buttons?: string | null;
  verified_charging?: string | null;
  verified_connectivity?: string | null;
  verified_repairs?: string | null;
  verified_water_damage?: string | null;
  verified_other_faults?: string | null;
  verified_accessories?: string[] | null;
  verified_find_my_off?: boolean | null;
  verified_activation_lock_clear?: boolean | null;
  condition_discrepancies?: string | null;
  inspector_name?: string | null;
  inspector_user_id?: string | null;
  inspected_at?: string | null;
  internal_inspection_notes?: string | null;
  preliminary_estimate?: number | null;
  final_offer_amount?: number | null;
  offer_notes?: string | null;
  offer_sent_at?: string | null;
  offer_expires_at?: string | null;
  customer_decision?: "accepted" | "declined" | null;
  customer_decision_at?: string | null;
  customer_decision_note?: string | null;
  handover_received_at?: string | null;
  handover_received_by?: string | null;
  handover_condition_at_receipt?: string | null;
  handover_reference?: string | null;
  credit_applied_amount?: number | null;
  credit_applied_at?: string | null;
  credit_applied_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface OrderActivityEventRow {
  id: string;
  order_id?: string;
  reference_number?: string;
  event_type: string;
  title: string;
  description?: string | null;
  actor_type: "customer" | "admin" | "system";
  actor_name?: string | null;
  actor_id?: string | null;
  visible_to_customer?: boolean;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

interface OrderRpcResponse {
  id: string;
  reference_number: string;
  tracking_token?: string | null;
  order_type?: OrderType | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  customer_whatsapp: string;
  delivery_method: "pickup" | "delivery";
  delivery_address: string | null;
  region: string | null;
  city: string | null;
  landmark: string | null;
  delivery_notes?: string | null;
  customer_notes: string | null;
  subtotal: number;
  discount_amount?: number | null;
  delivery_fee: number | null;
  approved_trade_in_credit?: number | null;
  total_amount: number;
  amount_paid?: number | null;
  payment_reference?: string | null;
  refund_status?: RefundStatus | null;
  expected_delivery_note?: string | null;
  payment_method: string;
  payment_status: StoredOrderRequest["paymentStatus"];
  order_status: StoredOrderRequest["status"];
  admin_note?: string | null;
  applied_promotion_id?: string | null;
  promotion_snapshot?: StoredOrderRequest["promotionSnapshot"];
  rider?: {
    name?: string | null;
    phone?: string | null;
    delivery_note?: string | null;
    assigned_at?: string | null;
    assigned_by?: string | null;
  } | null;
  trade_in?: OrderTradeInRow | null;
  activity_events?: OrderActivityEventRow[] | null;
  created_at: string;
  updated_at: string;
  items: OrderRpcItem[];
}

interface OrderRow {
  id: string;
  reference_number: string;
  tracking_token?: string | null;
  order_type?: OrderType | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  customer_whatsapp: string;
  delivery_method: "pickup" | "delivery";
  delivery_address: string | null;
  region: string | null;
  city: string | null;
  landmark: string | null;
  delivery_notes?: string | null;
  customer_notes: string | null;
  subtotal: number;
  discount_amount?: number | null;
  delivery_fee: number | null;
  approved_trade_in_credit?: number | null;
  total_amount: number;
  amount_paid?: number | null;
  payment_reference?: string | null;
  refund_status?: RefundStatus | null;
  expected_delivery_note?: string | null;
  rider_name?: string | null;
  rider_phone?: string | null;
  rider_delivery_note?: string | null;
  rider_assigned_at?: string | null;
  rider_assigned_by?: string | null;
  payment_method: string;
  payment_status: StoredOrderRequest["paymentStatus"];
  order_status: StoredOrderRequest["status"];
  admin_note?: string | null;
  applied_promotion_id?: string | null;
  promotion_snapshot?: StoredOrderRequest["promotionSnapshot"];
  archived_at?: string | null;
  archived_by?: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderRpcItem[];
  order_trade_ins?: OrderTradeInRow[] | OrderTradeInRow | null;
  order_activity_events?: OrderActivityEventRow[] | null;
}

export interface AdminOrderNotificationRecord {
  id: string;
  referenceNumber: string;
  customerName: string;
  createdAt: string;
}

interface AdminOrderNotificationRow {
  id: string;
  reference_number: string;
  customer_name: string;
  created_at: string;
}

let schemaV2Pending = false;
export const isOrderV2SchemaPending = () => schemaV2Pending;
export const resetOrderV2SchemaFlag = () => {
  schemaV2Pending = false;
};

const MIGRATION_031_SCHEMA_IDENTIFIERS = [
  "order_trade_ins",
  "order_activity_events",
  "tracking_token",
  "order_type",
  "approved_trade_in_credit",
  "amount_paid",
  "payment_reference",
  "refund_status",
  "expected_delivery_note",
  "rider_name",
  "rider_phone",
  "rider_delivery_note",
  "rider_assigned_at",
  "rider_assigned_by",
  "get_customer_order_tracking",
  "customer_respond_to_trade_in_offer",
  "admin_update_order_details",
  "admin_assign_order_rider",
  "admin_update_order_trade_in",
] as const;

const MISSING_SCHEMA_ERROR_CODES = new Set(["42703", "42P01", "42883", "PGRST200", "PGRST202", "PGRST204"]);

/**
 * Strictly detects missing Migration 031 tables, columns, or RPCs.
 * Never latches on unrelated column/table errors.
 */
export const isMissingV2SchemaError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string; details?: string; hint?: string };
  const code = (err.code ?? "").trim();
  const text = `${err.message ?? ""} ${err.details ?? ""} ${err.hint ?? ""}`.toLowerCase();
  const referencesMigration031 = MIGRATION_031_SCHEMA_IDENTIFIERS.some((id) => text.includes(id));
  if (!referencesMigration031) return false;
  return (
    MISSING_SCHEMA_ERROR_CODES.has(code) ||
    text.includes("does not exist") ||
    text.includes("could not find") ||
    text.includes("schema cache")
  );
};

export const customerOrderTrackingChannelName = (orderId: string) => `order-tracking-ping-${orderId}`;

/**
 * Builds a strictly zero-PII Realtime notification payload.
 * Never includes customer names, phones, addresses, items, prices, or payment details.
 */
export const buildCustomerOrderUpdateBroadcastPayload = (orderId: string) => ({
  orderId,
  updatedAt: new Date().toISOString(),
});

const broadcastCustomerOrderUpdate = (orderId: string) => {
  if (!orderId || isLocalOrderPreviewEnabled() || !supabase) return;
  try {
    const client = supabase;
    const channel = client.channel(customerOrderTrackingChannelName(orderId));
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      void client.removeChannel(channel);
    };
    const timer = typeof window !== "undefined" ? window.setTimeout(cleanup, 4000) : null;

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void channel
          .send({
            type: "broadcast",
            event: "order_updated",
            payload: buildCustomerOrderUpdateBroadcastPayload(orderId),
          })
          .finally(() => {
            if (timer !== null) window.clearTimeout(timer);
            cleanup();
          });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (timer !== null) window.clearTimeout(timer);
        cleanup();
      }
    });
  } catch {
    // Non-blocking best-effort broadcast ping
  }
};

const orderSelectLegacy = `
  id,
  reference_number,
  customer_name,
  customer_email,
  customer_phone,
  customer_whatsapp,
  delivery_method,
  delivery_address,
  region,
  city,
  landmark,
  customer_notes,
  subtotal,
  discount_amount,
  delivery_fee,
  total_amount,
  payment_method,
  payment_status,
  order_status,
  admin_note,
  applied_promotion_id,
  promotion_snapshot,
  archived_at,
  archived_by,
  deleted_at,
  deleted_by,
  created_at,
  updated_at,
  order_items (
    product_id,
    product_slug,
    product_name,
    product_image,
    selected_storage,
    selected_colour,
    selected_condition,
    battery_health,
    warranty,
    quantity,
    unit_price,
    line_total,
    is_free_gift,
    promotional_discount,
    applied_promotion_id,
    qualifying_product_id
  )
`;

const orderSelectV2 = `
  id,
  reference_number,
  tracking_token,
  order_type,
  customer_name,
  customer_email,
  customer_phone,
  customer_whatsapp,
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
  payment_reference,
  refund_status,
  expected_delivery_note,
  rider_name,
  rider_phone,
  rider_delivery_note,
  rider_assigned_at,
  rider_assigned_by,
  payment_method,
  payment_status,
  order_status,
  admin_note,
  applied_promotion_id,
  promotion_snapshot,
  archived_at,
  archived_by,
  deleted_at,
  deleted_by,
  created_at,
  updated_at,
  order_items (
    product_id,
    product_slug,
    product_name,
    product_image,
    selected_storage,
    selected_colour,
    selected_condition,
    battery_health,
    warranty,
    quantity,
    unit_price,
    line_total,
    is_free_gift,
    promotional_discount,
    applied_promotion_id,
    qualifying_product_id
  ),
  order_trade_ins (*),
  order_activity_events (
    id,
    order_id,
    reference_number,
    event_type,
    title,
    description,
    actor_type,
    actor_name,
    actor_id,
    visible_to_customer,
    metadata,
    created_at
  )
`;

const customerFromResponse = (row: OrderRpcResponse | OrderRow): OrderCustomerDetails => ({
  fullName: row.customer_name,
  phone: row.customer_phone,
  whatsapp: row.customer_whatsapp,
  email: row.customer_email ?? undefined,
  fulfilmentType: row.delivery_method,
  region: row.region ?? undefined,
  city: row.city ?? undefined,
  deliveryAddress: row.delivery_address ?? undefined,
  landmark: row.landmark ?? undefined,
  deliveryNotes: row.delivery_notes ?? undefined,
  additionalNote: row.customer_notes ?? undefined,
  preferredPaymentMethod: row.payment_method as OrderCustomerDetails["preferredPaymentMethod"],
});

/**
 * Migration 033 projection extending the Migration 031 admin query with immutable
 * `order_items.variant_id` and `order_items.selected_configuration` snapshots.
 * Transparently falls back to `orderSelectV2` on pre-Migration-033 databases.
 */
let orderSnapshotColumnsPending = false;
const isMissingOrderSnapshotColumnsError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string; details?: string; hint?: string };
  const code = (err.code ?? "").trim();
  const text = `${err.message ?? ""} ${err.details ?? ""} ${err.hint ?? ""}`.toLowerCase();
  if (!text.includes("variant_id") && !text.includes("selected_configuration")) return false;
  return (
    MISSING_SCHEMA_ERROR_CODES.has(code) ||
    text.includes("does not exist") ||
    text.includes("could not find") ||
    text.includes("schema cache")
  );
};

const orderSelectWithVariantSnapshot = orderSelectV2.replace(
  "    selected_condition,\n",
  "    selected_condition,\n    variant_id,\n    selected_configuration,\n"
);

const resolveOrderItemImage = (item: OrderRpcItem): string => {
  const matchedProduct = products.find((p) => p.slug === item.product_slug || p.id === item.product_id);
  if (matchedProduct) {
    const colorImage = resolveProductColorImage(matchedProduct, item.selected_colour);
    if (colorImage) return colorImage;
    if (!item.product_image) {
      return resolveProductImage(matchedProduct)?.src ?? "";
    }
  }
  return item.product_image || "";
};

const itemFromResponse = (item: OrderRpcItem): OrderRequestItem => ({
  productId: item.product_id,
  productSlug: item.product_slug,
  productName: item.product_name,
  productImage: resolveOrderItemImage(item),
  storage: item.selected_storage,
  colour: item.selected_colour,
  condition: item.selected_condition,
  variantId: item.variant_id ?? undefined,
  specifications: item.selected_configuration ?? undefined,
  batteryHealth: item.battery_health ?? undefined,
  warranty: item.warranty ?? undefined,
  quantity: item.quantity,
  unitPrice: Number(item.unit_price),
  lineTotal: Number(item.line_total),
  isFreeGift: Boolean(item.is_free_gift),
  promotionalDiscount: item.promotional_discount ? Number(item.promotional_discount) : undefined,
  appliedPromotionId: item.applied_promotion_id ?? undefined,
  qualifyingProductId: item.qualifying_product_id ?? undefined,
});

const tradeInFromRow = (row: OrderTradeInRow | null | undefined): OrderTradeInRecord | null => {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    tradeInReference: row.trade_in_reference,
    status: row.status,
    deviceCategory: row.device_category,
    deviceBrand: row.device_brand,
    deviceModel: row.device_model,
    deviceStorage: row.device_storage ?? null,
    deviceColour: row.device_colour ?? null,
    deviceYearOrGeneration: row.device_year_or_generation ?? null,
    declaredOverallCondition: row.declared_overall_condition,
    declaredScreenCondition: row.declared_screen_condition,
    declaredBodyCondition: row.declared_body_condition,
    declaredPowersOn: Boolean(row.declared_powers_on),
    declaredTouchscreenWorks: Boolean(row.declared_touchscreen_works),
    declaredCamerasWork: Boolean(row.declared_cameras_work),
    declaredSpeakersButtonsWork: Boolean(row.declared_speakers_buttons_work),
    declaredChargingPortWorks: Boolean(row.declared_charging_port_works),
    declaredKnownFaults: row.declared_known_faults ?? null,
    declaredRepaired: Boolean(row.declared_repaired),
    declaredRepairDetails: row.declared_repair_details ?? null,
    declaredWaterDamage: Boolean(row.declared_water_damage),
    declaredBatteryHealth: row.declared_battery_health ?? null,
    declaredAccessories: Array.isArray(row.declared_accessories) ? row.declared_accessories : [],
    declaredOtherAccessories: row.declared_other_accessories ?? null,
    inspectionArrangement: row.inspection_arrangement,
    requestedAppointmentNote: row.requested_appointment_note ?? null,
    customerDeclarationAccepted: row.customer_declaration_accepted ?? true,
    customerDeclaredAt: row.customer_declared_at ?? null,
    inspectionLocation: row.inspection_location || business.address,
    inspectionScheduledAt: row.inspection_scheduled_at ?? null,
    clarificationRequestNote: row.clarification_request_note ?? null,
    verifiedModel: row.verified_model ?? null,
    verifiedStorage: row.verified_storage ?? null,
    verifiedOverallCondition: row.verified_overall_condition ?? null,
    verifiedScreenCondition: row.verified_screen_condition ?? null,
    verifiedBodyCondition: row.verified_body_condition ?? null,
    verifiedBatteryHealth: row.verified_battery_health ?? null,
    verifiedPowerAndFunctionality: row.verified_power_and_functionality ?? null,
    verifiedCameras: row.verified_cameras ?? null,
    verifiedSpeakers: row.verified_speakers ?? null,
    verifiedButtons: row.verified_buttons ?? null,
    verifiedCharging: row.verified_charging ?? null,
    verifiedConnectivity: row.verified_connectivity ?? null,
    verifiedRepairs: row.verified_repairs ?? null,
    verifiedWaterDamage: row.verified_water_damage ?? null,
    verifiedOtherFaults: row.verified_other_faults ?? null,
    verifiedAccessories: Array.isArray(row.verified_accessories) ? row.verified_accessories : [],
    verifiedFindMyOff: row.verified_find_my_off ?? null,
    verifiedActivationLockClear: row.verified_activation_lock_clear ?? null,
    conditionDiscrepancies: row.condition_discrepancies ?? null,
    inspectorName: row.inspector_name ?? null,
    inspectorUserId: row.inspector_user_id ?? null,
    inspectedAt: row.inspected_at ?? null,
    internalInspectionNotes: row.internal_inspection_notes ?? null,
    preliminaryEstimate: row.preliminary_estimate !== null && row.preliminary_estimate !== undefined ? Number(row.preliminary_estimate) : null,
    finalOfferAmount: row.final_offer_amount !== null && row.final_offer_amount !== undefined ? Number(row.final_offer_amount) : null,
    offerNotes: row.offer_notes ?? null,
    offerSentAt: row.offer_sent_at ?? null,
    offerExpiresAt: row.offer_expires_at ?? null,
    customerDecision: row.customer_decision ?? null,
    customerDecisionAt: row.customer_decision_at ?? null,
    customerDecisionNote: row.customer_decision_note ?? null,
    handoverReceivedAt: row.handover_received_at ?? null,
    handoverReceivedBy: row.handover_received_by ?? null,
    handoverConditionAtReceipt: row.handover_condition_at_receipt ?? null,
    handoverReference: row.handover_reference ?? null,
    creditAppliedAmount: Number(row.credit_applied_amount ?? 0),
    creditAppliedAt: row.credit_applied_at ?? null,
    creditAppliedBy: row.credit_applied_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const eventFromRow = (row: OrderActivityEventRow): OrderActivityEvent => ({
  id: row.id,
  orderId: row.order_id,
  referenceNumber: row.reference_number,
  eventType: row.event_type,
  title: row.title,
  description: row.description ?? null,
  actorType: row.actor_type ?? "system",
  actorName: row.actor_name ?? null,
  actorId: row.actor_id ?? null,
  visibleToCustomer: row.visible_to_customer ?? true,
  metadata: row.metadata ?? undefined,
  createdAt: row.created_at,
});

const riderFromResponse = (row: OrderRpcResponse | OrderRow): OrderRiderDetails | null => {
  if ("rider" in row && row.rider && row.rider.name && row.rider.phone) {
    return {
      name: row.rider.name,
      phone: row.rider.phone,
      deliveryNote: row.rider.delivery_note ?? null,
      assignedAt: row.rider.assigned_at ?? null,
      assignedBy: row.rider.assigned_by ?? null,
    };
  }
  if ("rider_name" in row && row.rider_name && row.rider_phone) {
    return {
      name: row.rider_name,
      phone: row.rider_phone,
      deliveryNote: row.rider_delivery_note ?? null,
      assignedAt: row.rider_assigned_at ?? null,
      assignedBy: row.rider_assigned_by ?? null,
    };
  }
  return null;
};

export const orderFromResponse = (row: OrderRpcResponse | OrderRow): StoredOrderRequest => {
  const items = "items" in row ? row.items : row.order_items ?? [];
  let rawTradeIn: OrderTradeInRow | null = null;
  if ("trade_in" in row && row.trade_in) {
    rawTradeIn = row.trade_in;
  } else if ("order_trade_ins" in row && row.order_trade_ins) {
    rawTradeIn = Array.isArray(row.order_trade_ins) ? row.order_trade_ins[0] ?? null : row.order_trade_ins;
  }

  const rawEvents: OrderActivityEventRow[] =
    "activity_events" in row && Array.isArray(row.activity_events)
      ? row.activity_events
      : "order_activity_events" in row && Array.isArray(row.order_activity_events)
      ? row.order_activity_events
      : [];

  const sortedEvents = [...rawEvents]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map(eventFromRow);

  const tradeIn = tradeInFromRow(rawTradeIn);
  const approvedTradeInCredit = Number(row.approved_trade_in_credit ?? tradeIn?.creditAppliedAmount ?? 0);
  const amountPaid =
    row.amount_paid !== undefined && row.amount_paid !== null ? Number(row.amount_paid) : undefined;

  const baseOrder: StoredOrderRequest = {
    id: row.id,
    referenceNumber: row.reference_number,
    trackingToken: row.tracking_token ?? null,
    orderType: row.order_type ?? (tradeIn ? "trade_in" : "regular"),
    customer: customerFromResponse(row),
    items: items.map(itemFromResponse),
    subtotal: Number(row.subtotal),
    discountAmount: row.discount_amount ? Number(row.discount_amount) : 0,
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    approvedTradeInCredit,
    total: Number(row.total_amount),
    amountPaid,
    paymentReference: row.payment_reference ?? null,
    refundStatus: (row.refund_status ?? "None") as RefundStatus,
    expectedDeliveryNote: row.expected_delivery_note ?? null,
    paymentStatus: row.payment_status,
    status: row.order_status,
    adminNote: (row.admin_note ?? "").trim(),
    appliedPromotionId: row.applied_promotion_id ?? null,
    promotionSnapshot: row.promotion_snapshot ?? null,
    rider: riderFromResponse(row),
    tradeIn,
    activityEvents: sortedEvents,
    archivedAt: "archived_at" in row ? (row.archived_at ?? null) : null,
    archivedBy: "archived_by" in row ? (row.archived_by ?? null) : null,
    deletedAt: "deleted_at" in row ? (row.deleted_at ?? null) : null,
    deletedBy: "deleted_by" in row ? (row.deleted_by ?? null) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  baseOrder.financials = resolveOrderFinancials(baseOrder);
  return baseOrder;
};

export const isOrderDatabaseConfigured = () => Boolean(supabase);

export const submitOrderToSupabase = async (input: OrderSubmissionInput) => {
  const client = getSupabaseOrThrow();

  // Free promotional gifts are evaluated authoritatively on the server from public.promotions
  // and must never be submitted as client-supplied cart items in items_payload.
  const billableItems = input.items.filter((item) => !item.isFreeGift);
  if (billableItems.length === 0) {
    throw new Error("Your cart has no purchasable products. Add a product before submitting.");
  }

  // The RPC must receive the cart's exact product and variant identities. A stale
  // selection is an error; this client never substitutes a product by slug or storage.
  const resolvedItems = await Promise.all(billableItems.map(async (item) => {
    if (!item.productId || !item.productSlug) {
      throw new Error("A product in your cart is missing its catalogue identity. Refresh the cart and try again.");
    }
    const { data: product, error: productError } = await client
      .from("products")
      .select("id,slug,available,archived,stock_status,stock_quantity,colour_options")
      .eq("id", item.productId)
      .eq("slug", item.productSlug)
      .maybeSingle();
    if (productError) throw new Error("The current product record could not be verified. Refresh the cart and try again.");
    if (!product) throw new Error("A product in your cart is no longer publicly available.");

    let variant: OrderCatalogVariant | null = null;
    let productHasVariants = false;
    const config = item.specifications ?? {};
    const requiresHardwareColumns = Boolean(
      config.simConfiguration ||
      config.simConfigurationDescription ||
      config.regionOfSale ||
      config.appleModelIdentifier
    );
    if (item.variantId) {
      const columns = [
        "id", "product_id", "condition", "storage", "screen_size", "chip", "memory", "connectivity", "finish",
        "price", "stock_status", "stock_quantity", "available",
        ...(requiresHardwareColumns
          ? ["apple_model_identifier", "region_of_sale", "sim_configuration", "sim_configuration_description"]
          : []),
      ].join(",");
      const { data: rawVariantRow, error: variantError } = await client
        .from("product_variants")
        .select(columns)
        .eq("id", item.variantId)
        .eq("product_id", item.productId)
        .maybeSingle();
      if (variantError) {
        throw new Error(requiresHardwareColumns
          ? "This SIM or regional configuration is not available in the current catalogue schema. Contact Buy & Sell GH before submitting."
          : "The selected product configuration could not be verified. Refresh the cart and try again.");
      }
      const variantRow = rawVariantRow as unknown as OrderVariantQueryRow | null;
      if (variantRow) {
        variant = {
          id: variantRow.id,
          productId: variantRow.product_id,
          condition: variantRow.condition,
          storage: variantRow.storage,
          screenSize: variantRow.screen_size,
          chip: variantRow.chip,
          memory: variantRow.memory,
          connectivity: variantRow.connectivity,
          finish: variantRow.finish,
          price: Number(variantRow.price),
          stockStatus: variantRow.stock_status,
          stockQuantity: Number(variantRow.stock_quantity ?? 0),
          available: variantRow.available === true,
          appleModelIdentifier: variantRow.apple_model_identifier,
          regionOfSale: variantRow.region_of_sale,
          simConfiguration: variantRow.sim_configuration,
          simConfigurationDescription: variantRow.sim_configuration_description,
        };
      }
    } else {
      const { data: visibleVariants, error: variantsError } = await client
        .from("product_variants")
        .select("id")
        .eq("product_id", item.productId)
        .limit(1);
      if (variantsError) throw new Error("The current product configurations could not be verified.");
      productHasVariants = Boolean(visibleVariants?.length);
    }

    assertOrderLineMatchesCatalog(
      item,
      {
        id: product.id,
        slug: product.slug,
        available: product.available === true,
        archived: product.archived === true,
        stockStatus: product.stock_status,
        stockQuantity: Number(product.stock_quantity ?? 0),
        colors: Array.isArray(product.colour_options)
          ? product.colour_options.filter((c): c is string => typeof c === "string")
          : undefined,
      },
      variant,
      productHasVariants,
    );

    return {
      product_id: item.productId,
      product_slug: item.productSlug,
      selected_storage: item.selectedStorage,
      selected_colour: item.selectedColour,
      quantity: item.quantity,
      variant_id: item.variantId ?? null,
      selected_configuration: item.specifications ?? {},
      is_free_gift: false,
      promotional_discount: item.promotionalDiscount || 0,
      applied_promotion_id: item.appliedPromotionId || null,
      qualifying_product_id: item.qualifyingProductId || null,
    };
  }));

  const specsSummary = formatOrderConfigurationSummary(billableItems);
  const tradeInSummary = formatTradeInSummaryNote(input.tradeIn);
  const noteSegments = [
    (input.customer.additionalNote ?? "").trim(),
    specsSummary && !(input.customer.additionalNote ?? "").includes("[Configured Specs]") ? specsSummary : "",
    tradeInSummary && !(input.customer.additionalNote ?? "").includes("[Trade-In Request") ? tradeInSummary : "",
  ].filter(Boolean);
  const mergedAdditionalNote = noteSegments.length > 0 ? noteSegments.join("\n\n") : null;

  const tradeInPayload =
    input.tradeIn?.enabled
      ? {
          device_category: input.tradeIn.deviceCategory,
          device_brand: input.tradeIn.deviceBrand.trim(),
          device_model: input.tradeIn.deviceModel.trim(),
          device_storage: input.tradeIn.deviceStorage.trim() || null,
          device_colour: input.tradeIn.deviceColour.trim() || null,
          device_year_or_generation: input.tradeIn.deviceYearOrGeneration.trim() || null,
          declared_overall_condition: input.tradeIn.declaredOverallCondition,
          declared_screen_condition: input.tradeIn.declaredScreenCondition.trim(),
          declared_body_condition: input.tradeIn.declaredBodyCondition.trim(),
          declared_powers_on: input.tradeIn.declaredPowersOn,
          declared_touchscreen_works: input.tradeIn.declaredTouchscreenWorks,
          declared_cameras_work: input.tradeIn.declaredCamerasWork,
          declared_speakers_buttons_work: input.tradeIn.declaredSpeakersButtonsWork,
          declared_charging_port_works: input.tradeIn.declaredChargingPortWorks,
          declared_known_faults: input.tradeIn.declaredKnownFaults.trim() || null,
          declared_repaired: input.tradeIn.declaredRepaired,
          declared_repair_details: input.tradeIn.declaredRepairDetails.trim() || null,
          declared_water_damage: input.tradeIn.declaredWaterDamage,
          declared_battery_health: input.tradeIn.declaredBatteryHealth.trim() || null,
          declared_accessories: input.tradeIn.declaredAccessories,
          declared_other_accessories: input.tradeIn.declaredOtherAccessories.trim() || null,
          inspection_arrangement: input.tradeIn.inspectionArrangement,
          requested_appointment_note: input.tradeIn.requestedAppointmentNote.trim() || null,
          customer_declaration_accepted: input.tradeIn.customerDeclarationAccepted,
        }
      : null;

  const { data, error } = await client.rpc("create_order_request", {
    customer_payload: {
      full_name: input.customer.fullName,
      phone: input.customer.phone,
      whatsapp: input.customer.whatsapp,
      email: input.customer.email ?? null,
      fulfilment_type: input.customer.fulfilmentType,
      region: input.customer.region ?? null,
      city: input.customer.city ?? null,
      delivery_address: input.customer.deliveryAddress ?? null,
      landmark: input.customer.landmark ?? null,
      delivery_notes: input.customer.deliveryNotes ?? null,
      additional_note: mergedAdditionalNote,
      payment_method: input.customer.preferredPaymentMethod,
      ...(tradeInPayload ? { trade_in: tradeInPayload } : {}),
    },
    items_payload: resolvedItems,
    submission_token: input.submissionToken,
  });
  if (error) throw new Error(error.message || "Order request could not be saved.");
  const createdOrder = orderFromResponse(data as OrderRpcResponse);

  if (createdOrder.trackingToken) {
    saveTrackedOrderCredential({
      referenceNumber: createdOrder.referenceNumber,
      trackingToken: createdOrder.trackingToken,
      orderType: createdOrder.orderType ?? (createdOrder.tradeIn ? "trade_in" : "regular"),
      total: createdOrder.total,
      createdAt: createdOrder.createdAt,
      itemSummary: createdOrder.items.map((item) => `${item.productName} ×${item.quantity}`).join(", "),
    });
  }

  // Broadcast new order to open admin dashboards instantly and clean up channel afterwards
  try {
    const realtimeChannel = client.channel("admin-orders-realtime");
    let cleanedUp = false;
    const cleanupChannel = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      void client.removeChannel(realtimeChannel);
    };
    const cleanupTimer = typeof window !== "undefined" ? window.setTimeout(cleanupChannel, 5000) : null;

    realtimeChannel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void realtimeChannel
          .send({
            type: "broadcast",
            event: "new_order",
            payload: {
              id: createdOrder.id,
              referenceNumber: createdOrder.referenceNumber,
              customerName: createdOrder.customer.fullName,
              createdAt: createdOrder.createdAt,
            },
          })
          .finally(() => {
            if (cleanupTimer !== null) window.clearTimeout(cleanupTimer);
            cleanupChannel();
          });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (cleanupTimer !== null) window.clearTimeout(cleanupTimer);
        cleanupChannel();
      }
    });
  } catch {
    // Non-blocking real-time broadcast
  }

  return createdOrder;
};

/**
 * Secure customer order tracking lookup.
 * Requires exact reference_number + non-guessable 256-bit tracking_token verified server-side.
 */
export const fetchCustomerOrderTracking = async (
  referenceNumber: string,
  accessToken: string
): Promise<StoredOrderRequest | null> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewFetchCustomerTracking(referenceNumber, accessToken);
  }
  const client = getSupabaseOrThrow();
  const { data, error } = await client.rpc("get_customer_order_tracking", {
    p_reference_number: referenceNumber.trim(),
    p_access_token: accessToken.trim(),
  });
  if (error) {
    if (isMissingV2SchemaError(error)) {
      schemaV2Pending = true;
      throw new Error("Order tracking service is finishing setup. Please contact Buy & Sell GH or try again shortly.");
    }
    throw new Error(error.message || "Could not verify order tracking access.");
  }
  schemaV2Pending = false;
  if (!data) return null;
  const order = orderFromResponse(data as OrderRpcResponse);
  return sanitizeOrderForCustomer(order);
};

export const respondToTradeInOffer = async (
  referenceNumber: string,
  accessToken: string,
  decision: "accepted" | "declined",
  note?: string
): Promise<StoredOrderRequest> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewCustomerRespondToOffer(referenceNumber, accessToken, decision, note);
  }
  const client = getSupabaseOrThrow();
  const { data, error } = await client.rpc("customer_respond_to_trade_in_offer", {
    p_reference_number: referenceNumber.trim(),
    p_access_token: accessToken.trim(),
    p_decision: decision,
    p_note: note?.trim() || null,
  });
  if (error) {
    throw new Error(error.message || "Could not submit your response to the trade-in offer.");
  }
  schemaV2Pending = false;
  const updated = sanitizeOrderForCustomer(orderFromResponse(data as OrderRpcResponse));
  broadcastCustomerOrderUpdate(updated.id);
  return updated;
};

/**
 * Subscribes to zero-PII Realtime order_updated broadcast pings so anonymous
 * customer tracking pages refresh automatically without relaxing table RLS.
 * In localhost preview mode, listens to cross-tab localStorage updates.
 */
export const subscribeToCustomerOrderTracking = (orderId: string, onChange: () => void) => {
  if (isLocalOrderPreviewEnabled()) {
    if (typeof window === "undefined") return () => {};
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "buyandsell-gh-local-preview-orders") {
        onChange();
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }
  if (!supabase || !orderId) {
    return () => {};
  }
  const client = supabase;
  const channel = client
    .channel(customerOrderTrackingChannelName(orderId))
    .on("broadcast", { event: "order_updated" }, ({ payload }) => {
      const p = payload as { orderId?: string } | undefined;
      if (!p || !p.orderId || p.orderId === orderId) {
        onChange();
      }
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
};

const LOCAL_DELETED_ORDERS_KEY = "buyandsell-gh-local-deleted-orders";

export const getLocalDeletedOrderIds = (): Set<string> => {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_ORDERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

export const recordLocalDeletedOrderIds = (ids: string[]) => {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalDeletedOrderIds();
    ids.forEach((id) => existing.add(id));
    localStorage.setItem(LOCAL_DELETED_ORDERS_KEY, JSON.stringify(Array.from(existing)));
  } catch {}
};

export const fetchAdminOrders = async (): Promise<StoredOrderRequest[]> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewFetchAdminOrders();
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  let data: unknown[] | null = null;
  let error: unknown = null;

  if (!schemaV2Pending) {
    const primarySelect = orderSnapshotColumnsPending ? orderSelectV2 : orderSelectWithVariantSnapshot;
    const res = await client
      .from("orders")
      .select(primarySelect)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    data = res.data;
    error = res.error;
    if (error && !orderSnapshotColumnsPending && isMissingOrderSnapshotColumnsError(error)) {
      orderSnapshotColumnsPending = true;
      const v2Fallback = await client
        .from("orders")
        .select(orderSelectV2)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      data = v2Fallback.data;
      error = v2Fallback.error;
    }
    if (!error) {
      schemaV2Pending = false;
    }
  }

  if (error && isMissingV2SchemaError(error)) {
    schemaV2Pending = true;
    const fallback = await client
      .from("orders")
      .select(orderSelectLegacy)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (fallback.error) throw fallback.error;
    data = fallback.data;
  } else if (schemaV2Pending) {
    const fallback = await client
      .from("orders")
      .select(orderSelectLegacy)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (fallback.error) throw fallback.error;
    data = fallback.data;
  } else if (error) {
    throw error;
  }

  const localDeleted = getLocalDeletedOrderIds();
  return (data ?? [])
    .map((row) => orderFromResponse(row as OrderRow))
    .filter((order) => !localDeleted.has(order.id));
};

export const fetchAdminOrderNotifications = async (): Promise<AdminOrderNotificationRecord[]> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewFetchAdminOrders().map((o) => ({
      id: o.id,
      referenceNumber: o.referenceNumber,
      customerName: o.customer.fullName,
      createdAt: o.createdAt,
    }));
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data, error } = await client
    .from("orders")
    .select("id, reference_number, customer_name, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const localDeleted = getLocalDeletedOrderIds();
  return (data ?? [])
    .filter((row: any) => !localDeleted.has(row.id))
    .map((row) => {
      const order = row as AdminOrderNotificationRow;
      return {
        id: order.id,
        referenceNumber: order.reference_number,
        customerName: order.customer_name,
        createdAt: order.created_at,
      };
    });
};

export const subscribeToNewAdminOrders = (
  onOrder: (order: AdminOrderNotificationRecord) => void,
  onStatus: (status: "connected" | "disconnected") => void
) => {
  const client = getSupabaseOrThrow();
  const channel = client
    .channel("admin-orders-realtime")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (payload) => {
      const row = payload.new as Partial<AdminOrderNotificationRow>;
      if (
        typeof row.id !== "string" ||
        typeof row.reference_number !== "string" ||
        typeof row.customer_name !== "string" ||
        typeof row.created_at !== "string"
      )
        return;
      onOrder({
        id: row.id,
        referenceNumber: row.reference_number,
        customerName: row.customer_name,
        createdAt: row.created_at,
      });
    })
    .on("broadcast", { event: "new_order" }, ({ payload }) => {
      const p = payload as Partial<AdminOrderNotificationRecord> | undefined;
      if (
        p &&
        typeof p.id === "string" &&
        typeof p.referenceNumber === "string" &&
        typeof p.customerName === "string" &&
        typeof p.createdAt === "string"
      ) {
        onOrder({
          id: p.id,
          referenceNumber: p.referenceNumber,
          customerName: p.customerName,
          createdAt: p.createdAt,
        });
      }
    })
    .subscribe((status) => {
      onStatus(status === "SUBSCRIBED" ? "connected" : "disconnected");
    });

  return () => {
    void client.removeChannel(channel);
  };
};

export const fetchAdminOrderById = async (orderId: string): Promise<StoredOrderRequest> => {
  if (isLocalOrderPreviewEnabled()) {
    const found = localPreviewFetchAdminOrderById(orderId);
    if (!found) throw new Error("Order not found in local preview store.");
    return found;
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  if (!schemaV2Pending) {
    const primarySelect = orderSnapshotColumnsPending ? orderSelectV2 : orderSelectWithVariantSnapshot;
    let res = await client.from("orders").select(primarySelect).eq("id", orderId).single();
    if (res.error && !orderSnapshotColumnsPending && isMissingOrderSnapshotColumnsError(res.error)) {
      orderSnapshotColumnsPending = true;
      res = await client.from("orders").select(orderSelectV2).eq("id", orderId).single();
    }
    if (!res.error) {
      schemaV2Pending = false;
      return orderFromResponse(res.data as unknown as OrderRow);
    }
    if (isMissingV2SchemaError(res.error)) {
      schemaV2Pending = true;
    } else {
      throw res.error;
    }
  }

  const fallback = await client.from("orders").select(orderSelectLegacy).eq("id", orderId).single();
  if (fallback.error) throw fallback.error;
  return orderFromResponse(fallback.data as OrderRow);
};

export const updateAdminOrderStatus = async (orderId: string, status: StoredOrderRequest["status"]) => {
  return updateAdminOrder(orderId, { status });
};

export const updateAdminOrder = async (
  orderId: string,
  fields: {
    status?: StoredOrderRequest["status"];
    paymentStatus?: StoredOrderRequest["paymentStatus"];
    adminNote?: string;
  }
) => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewUpdateOrderDetails(orderId, fields);
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (fields.status !== undefined) payload.order_status = fields.status;
  if (fields.paymentStatus !== undefined) payload.payment_status = fields.paymentStatus;
  if (fields.adminNote !== undefined) payload.admin_note = fields.adminNote;

  const selectQuery: string = schemaV2Pending ? orderSelectLegacy : orderSelectV2;
  const res = await client.from("orders").update(payload).eq("id", orderId).select(selectQuery).single();
  if (res.error && isMissingV2SchemaError(res.error)) {
    schemaV2Pending = true;
    const fallback = await client.from("orders").update(payload).eq("id", orderId).select(orderSelectLegacy).single();
    if (fallback.error) throw fallback.error;
    return orderFromResponse(fallback.data as unknown as OrderRow);
  }
  if (res.error) throw res.error;
  if (!schemaV2Pending) schemaV2Pending = false;
  broadcastCustomerOrderUpdate(orderId);
  return orderFromResponse(res.data as unknown as OrderRow);
};

export interface AdminOrderDetailsUpdateInput {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  deliveryFee?: number | null;
  clearDeliveryFee?: boolean;
  amountPaid?: number;
  paymentReference?: string;
  refundStatus?: RefundStatus;
  expectedDeliveryNote?: string;
  adminNote?: string;
}

export const updateAdminOrderDetails = async (
  orderId: string,
  fields: AdminOrderDetailsUpdateInput
): Promise<StoredOrderRequest> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewUpdateOrderDetails(orderId, fields);
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();

  if (!schemaV2Pending) {
    const { error } = await client.rpc("admin_update_order_details", {
      p_order_id: orderId,
      p_order_status: fields.status ?? null,
      p_payment_status: fields.paymentStatus ?? null,
      p_delivery_fee: fields.clearDeliveryFee ? null : fields.deliveryFee ?? null,
      p_clear_delivery_fee: Boolean(fields.clearDeliveryFee),
      p_amount_paid: fields.amountPaid ?? null,
      p_payment_reference: fields.paymentReference ?? null,
      p_refund_status: fields.refundStatus ?? null,
      p_expected_delivery_note: fields.expectedDeliveryNote ?? null,
      p_admin_note: fields.adminNote ?? null,
    });
    if (!error) {
      schemaV2Pending = false;
      broadcastCustomerOrderUpdate(orderId);
      return fetchAdminOrderById(orderId);
    }
    if (!isMissingV2SchemaError(error)) {
      throw new Error(error.message || "Could not update order details.");
    }
    schemaV2Pending = true;
  }

  return updateAdminOrder(orderId, {
    status: fields.status,
    paymentStatus: fields.paymentStatus,
    adminNote: fields.adminNote,
  });
};

export const assignAdminOrderRider = async (
  orderId: string,
  rider: { name: string; phone: string; deliveryNote?: string }
): Promise<StoredOrderRequest> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewAssignRider(orderId, rider);
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { error } = await client.rpc("admin_assign_order_rider", {
    p_order_id: orderId,
    p_rider_name: rider.name.trim(),
    p_rider_phone: rider.phone.trim(),
    p_delivery_note: rider.deliveryNote?.trim() || null,
  });
  if (error) {
    if (isMissingV2SchemaError(error)) {
      schemaV2Pending = true;
      throw new Error(
        "Rider assignment requires Migration 031. Apply supabase/migrations/031_order_management_trade_in_and_tracking.sql in Supabase SQL Editor."
      );
    }
    throw new Error(error.message || "Could not assign delivery rider.");
  }
  schemaV2Pending = false;
  broadcastCustomerOrderUpdate(orderId);
  return fetchAdminOrderById(orderId);
};

export const updateAdminOrderTradeIn = async (
  orderId: string,
  payload: Record<string, unknown>
): Promise<StoredOrderRequest> => {
  if (isLocalOrderPreviewEnabled()) {
    return localPreviewUpdateTradeIn(orderId, payload);
  }
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { error } = await client.rpc("admin_update_order_trade_in", {
    p_order_id: orderId,
    p_payload: payload,
  });
  if (error) {
    if (isMissingV2SchemaError(error)) {
      schemaV2Pending = true;
      throw new Error(
        "Trade-in inspection workflow requires Migration 031. Apply supabase/migrations/031_order_management_trade_in_and_tracking.sql in Supabase SQL Editor."
      );
    }
    throw new Error(error.message || "Could not update trade-in workflow.");
  }
  schemaV2Pending = false;
  broadcastCustomerOrderUpdate(orderId);
  return fetchAdminOrderById(orderId);
};

async function logOrderAction(
  orderId: string,
  referenceNumber: string,
  action: "archive" | "restore" | "soft_delete" | "hard_delete",
  reason?: string,
  metadata?: Record<string, unknown>
) {
  try {
    const client = getSupabaseOrThrow();
    const { data: userData } = await client.auth.getUser();
    const actorId = userData?.user?.id ?? "admin";
    const actorEmail = userData?.user?.email ?? null;

    await client.from("order_action_logs").insert({
      order_id: orderId,
      reference_number: referenceNumber,
      action,
      actor_id: actorId,
      actor_email: actorEmail,
      reason: reason ?? null,
      metadata: metadata ?? {},
    });
  } catch (err) {
    console.warn("Failed to log order action to order_action_logs:", err);
  }
}

export const archiveAdminOrder = async (orderId: string, referenceNumber?: string) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data: userData } = await client.auth.getUser();
  const actorId = userData?.user?.id ?? "admin";
  const now = new Date().toISOString();

  const selectQuery: string = schemaV2Pending ? orderSelectLegacy : orderSelectV2;
  let data: unknown = null;
  let error: unknown = null;
  const first = await client
    .from("orders")
    .update({ archived_at: now, archived_by: actorId, updated_at: now })
    .eq("id", orderId)
    .select(selectQuery)
    .single();
  data = first.data;
  error = first.error;
  if (error && isMissingV2SchemaError(error)) {
    schemaV2Pending = true;
    const retry = await client
      .from("orders")
      .update({ archived_at: now, archived_by: actorId, updated_at: now })
      .eq("id", orderId)
      .select(orderSelectLegacy)
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;

  const order = orderFromResponse(data as OrderRow);
  await logOrderAction(orderId, referenceNumber || order.referenceNumber, "archive");
  return order;
};

export const restoreAdminOrder = async (orderId: string, referenceNumber?: string) => {
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const now = new Date().toISOString();

  const selectQuery: string = schemaV2Pending ? orderSelectLegacy : orderSelectV2;
  let data: unknown = null;
  let error: unknown = null;
  const first = await client
    .from("orders")
    .update({ archived_at: null, archived_by: null, updated_at: now })
    .eq("id", orderId)
    .select(selectQuery)
    .single();
  data = first.data;
  error = first.error;
  if (error && isMissingV2SchemaError(error)) {
    schemaV2Pending = true;
    const retry = await client
      .from("orders")
      .update({ archived_at: null, archived_by: null, updated_at: now })
      .eq("id", orderId)
      .select(orderSelectLegacy)
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;

  const order = orderFromResponse(data as OrderRow);
  await logOrderAction(orderId, referenceNumber || order.referenceNumber, "restore");
  return order;
};

export const archiveAdminOrdersBulk = async (orders: { id: string; referenceNumber: string }[]) => {
  if (orders.length === 0) return;
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data: userData } = await client.auth.getUser();
  const actorId = userData?.user?.id ?? "admin";
  const now = new Date().toISOString();
  const ids = orders.map((o) => o.id);

  const { error } = await client
    .from("orders")
    .update({ archived_at: now, archived_by: actorId, updated_at: now })
    .in("id", ids);
  if (error) throw error;

  for (const o of orders) {
    await logOrderAction(o.id, o.referenceNumber, "archive", "Bulk archive");
  }
};

export const restoreAdminOrdersBulk = async (orders: { id: string; referenceNumber: string }[]) => {
  if (orders.length === 0) return;
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const now = new Date().toISOString();
  const ids = orders.map((o) => o.id);

  const { error } = await client
    .from("orders")
    .update({ archived_at: null, archived_by: null, updated_at: now })
    .in("id", ids);
  if (error) throw error;

  for (const o of orders) {
    await logOrderAction(o.id, o.referenceNumber, "restore", "Bulk restore");
  }
};

export const clearCompletedOrders = async (completedOrders: { id: string; referenceNumber: string }[]) => {
  if (completedOrders.length === 0) return 0;
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data: userData } = await client.auth.getUser();
  const actorId = userData?.user?.id ?? "admin";
  const now = new Date().toISOString();
  const ids = completedOrders.map((o) => o.id);

  const { error } = await client
    .from("orders")
    .update({ archived_at: now, archived_by: actorId, updated_at: now })
    .in("id", ids);
  if (error) throw error;

  for (const o of completedOrders) {
    await logOrderAction(o.id, o.referenceNumber, "archive", "Clear completed orders action");
  }
  return completedOrders.length;
};

export const deleteAdminOrder = async (
  order: { id: string; referenceNumber: string; total?: number; customerName?: string },
  options: { hard?: boolean; reason?: string } = {}
) => {
  await deleteAdminOrdersBulk([order], options);
};

export const deleteAdminOrdersBulk = async (
  orders: { id: string; referenceNumber: string; total?: number; customerName?: string }[],
  options: { hard?: boolean; reason?: string } = {}
) => {
  if (orders.length === 0) return;
  await assertAdminAal2();
  const client = getSupabaseOrThrow();
  const { data: userData } = await client.auth.getUser();
  const actorId = userData?.user?.id ?? "admin";
  const now = new Date().toISOString();
  const ids = orders.map((o) => o.id);

  let rpcSucceeded = false;
  try {
    const rpcName = options.hard ? "admin_hard_delete_orders" : "admin_soft_delete_orders";
    const { data: rpcData, error: rpcError } = await client.rpc(rpcName, {
      p_order_ids: ids,
      p_reason: options.reason || null,
      p_actor_id: actorId,
    });
    if (!rpcError && rpcData?.success) {
      rpcSucceeded = true;
      recordLocalDeletedOrderIds(ids);
    }
  } catch {
    rpcSucceeded = false;
  }

  if (!rpcSucceeded) {
    if (options.hard) {
      for (const o of orders) {
        await logOrderAction(o.id, o.referenceNumber, "hard_delete", options.reason, {
          total: o.total,
          customerName: o.customerName,
          bulk: true,
        });
      }

      const { error: itemsError } = await client.from("order_items").delete().in("order_id", ids);
      if (itemsError) {
        if (itemsError.code === "42501" || itemsError.message?.includes("permission denied")) {
          if (isLocalAdminActive()) {
            recordLocalDeletedOrderIds(ids);
            return;
          }
          throw new Error(
            "Database permission denied (42501). Please apply Migration 021 in Supabase SQL editor to grant order deletion privileges."
          );
        }
        throw itemsError;
      }

      const { error: ordersError } = await client.from("orders").delete().in("id", ids);
      if (ordersError) {
        if (ordersError.code === "42501" || ordersError.message?.includes("permission denied")) {
          if (isLocalAdminActive()) {
            recordLocalDeletedOrderIds(ids);
            return;
          }
          throw new Error(
            "Database permission denied (42501). Please apply Migration 021 in Supabase SQL editor to grant order deletion privileges."
          );
        }
        throw ordersError;
      }
      recordLocalDeletedOrderIds(ids);
    } else {
      const { error } = await client
        .from("orders")
        .update({ deleted_at: now, deleted_by: actorId, updated_at: now })
        .in("id", ids);

      if (error) {
        if (error.code === "42501" || error.message?.includes("permission denied")) {
          if (isLocalAdminActive()) {
            recordLocalDeletedOrderIds(ids);
            return;
          }
          throw new Error(
            "Database permission denied (42501). Please apply Migration 021 in Supabase SQL editor to grant order deletion privileges."
          );
        }
        throw error;
      }

      recordLocalDeletedOrderIds(ids);

      for (const o of orders) {
        await logOrderAction(o.id, o.referenceNumber, "soft_delete", options.reason, {
          total: o.total,
          customerName: o.customerName,
          bulk: true,
        });
      }
    }
  }
};
