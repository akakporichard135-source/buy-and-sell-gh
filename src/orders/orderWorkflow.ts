import { business } from "../config/business";
import {
  TRACKED_ORDERS_STORAGE_KEY,
  isTestOrder,
  type CheckoutTradeInDraft,
  type OrderActivityEvent,
  type OrderFinancialSummary,
  type OrderRequestPayload,
  type OrderStatus,
  type OrderTradeInRecord,
  type PaymentStatus,
  type StoredOrderRequest,
  type TradeInDeviceCategory,
  type TradeInStatus,
} from "../types/order";

export const TRADE_IN_BRAND_SUGGESTIONS: Record<TradeInDeviceCategory, string> = {
  iPhone: "Apple",
  "Samsung Phone": "Samsung",
  "Other Android Phone": "",
  MacBook: "Apple",
  iPad: "Apple",
  "Apple Watch": "Apple",
  "Other Electronics": "",
};

export const RIDER_VISIBLE_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "Preparing for Dispatch",
  "Out for Delivery",
  "Delivered",
]);

export const VALID_TRADE_IN_TRANSITIONS: Record<TradeInStatus, TradeInStatus[]> = {
  Submitted: ["Pending Review", "Inspection Scheduled", "Inspection in Progress", "Additional Information Required", "Rejected", "Cancelled"],
  "Pending Review": ["Inspection Scheduled", "Inspection in Progress", "Additional Information Required", "Rejected", "Cancelled"],
  "Inspection Scheduled": ["Inspection in Progress", "Additional Information Required", "Inspection Completed", "Rejected", "Cancelled"],
  "Additional Information Required": ["Pending Review", "Inspection Scheduled", "Inspection in Progress", "Rejected", "Cancelled"],
  "Inspection in Progress": ["Additional Information Required", "Inspection Completed", "Rejected", "Cancelled"],
  "Inspection Completed": ["Offer Sent", "Inspection in Progress", "Rejected", "Cancelled"],
  "Offer Sent": ["Accepted", "Awaiting Device Handover", "Declined", "Offer Sent", "Cancelled"],
  Accepted: ["Awaiting Device Handover", "Device Received", "Cancelled"],
  Declined: ["Offer Sent", "Cancelled"],
  "Awaiting Device Handover": ["Device Received", "Cancelled"],
  "Device Received": ["Credit Applied"],
  "Credit Applied": ["Completed"],
  Completed: [],
  Rejected: [],
  Cancelled: [],
};

export function createDefaultTradeInDraft(): CheckoutTradeInDraft {
  return {
    enabled: false,
    deviceCategory: "iPhone",
    deviceBrand: "Apple",
    deviceModel: "",
    deviceStorage: "",
    deviceColour: "",
    deviceYearOrGeneration: "",
    declaredOverallCondition: "Good",
    declaredScreenCondition: "Clean, no cracks",
    declaredBodyCondition: "Light normal wear",
    declaredPowersOn: true,
    declaredTouchscreenWorks: true,
    declaredCamerasWork: true,
    declaredSpeakersButtonsWork: true,
    declaredChargingPortWorks: true,
    declaredKnownFaults: "",
    declaredRepaired: false,
    declaredRepairDetails: "",
    declaredWaterDamage: false,
    declaredBatteryHealth: "",
    declaredAccessories: [],
    declaredOtherAccessories: "",
    inspectionArrangement: "store_visit",
    requestedAppointmentNote: "",
    customerDeclarationAccepted: false,
  };
}

export type TradeInValidationErrors = Partial<Record<keyof CheckoutTradeInDraft, string>>;

const PASSWORD_PATTERN = /\b(apple\s*id\s*pass|icloud\s*pass|google\s*pass|passcode\s*is|password\s*[:=])/i;

export function validateCheckoutTradeInDraft(draft: CheckoutTradeInDraft | null | undefined): TradeInValidationErrors {
  if (!draft || !draft.enabled) return {};
  const errors: TradeInValidationErrors = {};

  if (!draft.deviceCategory) {
    errors.deviceCategory = "Select the category of the device you want to trade in.";
  }
  if (!draft.deviceBrand.trim()) {
    errors.deviceBrand = "Enter the brand of your trade-in device.";
  }
  if (!draft.deviceModel.trim()) {
    errors.deviceModel = "Enter the exact model name (e.g. iPhone 15 Pro, Galaxy S24 Ultra, MacBook Air M2).";
  }
  if (!draft.declaredOverallCondition) {
    errors.declaredOverallCondition = "Select the overall condition of your device.";
  }
  if (!draft.declaredScreenCondition.trim()) {
    errors.declaredScreenCondition = "Describe the screen condition.";
  }
  if (!draft.declaredBodyCondition.trim()) {
    errors.declaredBodyCondition = "Describe the body and frame condition.";
  }
  if (draft.inspectionArrangement !== "store_visit" && draft.inspectionArrangement !== "appointment_request") {
    errors.inspectionArrangement = "Choose how you will bring the device for physical inspection.";
  }
  if (draft.inspectionArrangement === "appointment_request" && !draft.requestedAppointmentNote.trim()) {
    errors.requestedAppointmentNote = "Share your preferred day or time window so our team can confirm your inspection appointment.";
  }
  if (!draft.customerDeclarationAccepted) {
    errors.customerDeclarationAccepted = "Please confirm the physical inspection and ownership declaration before submitting.";
  }

  const textFieldsToScan: Array<keyof CheckoutTradeInDraft> = [
    "declaredKnownFaults",
    "declaredRepairDetails",
    "requestedAppointmentNote",
  ];
  for (const field of textFieldsToScan) {
    const val = String(draft[field] ?? "");
    if (PASSWORD_PATTERN.test(val)) {
      errors[field] = "Never share your Apple ID, Google account, or device passcode in this form.";
    }
  }

  return errors;
}

const round2 = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

/**
 * Authoritative order financial calculation matching SQL compute_order_financials.
 * - Product Subtotal (- Promotional Discount) + Delivery Fee - Approved Trade-In Credit = Final Order Amount
 * - Final Order Amount - Amount Paid = Outstanding Balance
 * - Never produces a negative balance.
 * - Never counts preliminary estimates or unapplied trade-in offers as credit or money received.
 */
export function computeOrderFinancials(input: {
  subtotal: number;
  discountAmount?: number | null;
  deliveryFee?: number | null;
  approvedTradeInCredit?: number | null;
  amountPaid?: number | null;
}): OrderFinancialSummary {
  const productSubtotal = Math.max(0, round2(input.subtotal));
  const discountAmount = Math.max(0, round2(input.discountAmount ?? 0));
  const deliveryFeePending = input.deliveryFee === null || input.deliveryFee === undefined;
  const deliveryFee = deliveryFeePending ? 0 : Math.max(0, round2(input.deliveryFee ?? 0));

  const grossWithDelivery = Math.max(0, round2(productSubtotal - discountAmount)) + deliveryFee;
  const approvedTradeInCredit = Math.min(
    Math.max(0, round2(input.approvedTradeInCredit ?? 0)),
    grossWithDelivery
  );
  const finalOrderAmount = Math.max(0, round2(grossWithDelivery - approvedTradeInCredit));
  const amountPaid = Math.max(0, round2(input.amountPaid ?? 0));
  const outstandingBalance = Math.max(0, round2(finalOrderAmount - amountPaid));

  return {
    productSubtotal,
    discountAmount,
    deliveryFee,
    deliveryFeePending,
    approvedTradeInCredit,
    finalOrderAmount,
    amountPaid,
    outstandingBalance,
  };
}

export function resolveOrderFinancials(order: OrderRequestPayload | StoredOrderRequest): OrderFinancialSummary {
  const approvedCredit = order.approvedTradeInCredit ?? order.tradeIn?.creditAppliedAmount ?? 0;
  const baseCheck = computeOrderFinancials({
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    deliveryFee: order.deliveryFee,
    approvedTradeInCredit: approvedCredit,
    amountPaid: order.amountPaid ?? 0,
  });

  // Conservative legacy fallback: historical orders already marked Paid before Migration 031
  // had no amount_paid column (undefined); treat paid amount as finalOrderAmount only when amountPaid is undefined.
  const effectivePaid =
    order.amountPaid === undefined && order.paymentStatus === "Paid"
      ? baseCheck.finalOrderAmount
      : order.amountPaid ?? 0;

  return computeOrderFinancials({
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    deliveryFee: order.deliveryFee,
    approvedTradeInCredit: approvedCredit,
    amountPaid: effectivePaid,
  });
}

export type TradeInAdminAction =
  | "schedule_inspection"
  | "request_clarification"
  | "save_inspection"
  | "send_offer"
  | "record_handover"
  | "apply_credit"
  | "set_status"
  | "update_review";

export const CLOSED_TRADE_IN_STATUSES: ReadonlySet<TradeInStatus> = new Set([
  "Completed",
  "Rejected",
  "Cancelled",
]);

export const POST_INSPECTION_OFFER_ELIGIBLE_STATUSES: ReadonlySet<TradeInStatus> = new Set([
  "Inspection Completed",
  "Offer Sent",
  "Declined",
]);

/**
 * Mirrors Migration 032 SQL state-machine protection:
 * prevents invalid backward transitions once a trade-in reaches Device Received,
 * Credit Applied, Completed, Rejected, or Cancelled (or after customer acceptance).
 */
export function canMutateTradeInAction(
  tradeIn: OrderTradeInRecord | null | undefined,
  action: TradeInAdminAction,
  targetStatus?: string
): { allowed: boolean; reason?: string } {
  if (!tradeIn) {
    return { allowed: false, reason: "No trade-in request is attached to this order." };
  }
  if (CLOSED_TRADE_IN_STATUSES.has(tradeIn.status)) {
    return {
      allowed: false,
      reason: `Trade-in ${tradeIn.tradeInReference} is closed (${tradeIn.status}) and cannot be reopened or modified.`,
    };
  }
  if (tradeIn.status === "Credit Applied") {
    if (action === "set_status" && targetStatus === "Completed") {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Trade-in credit has already been applied (${tradeIn.tradeInReference}). It can only be marked Completed and cannot be reopened.`,
    };
  }
  if (tradeIn.status === "Device Received") {
    if (action === "apply_credit") {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Physical trade-in device has already been received (${tradeIn.tradeInReference}). Only Apply Trade-In Credit is permitted next.`,
    };
  }
  if (tradeIn.status === "Accepted" || tradeIn.status === "Awaiting Device Handover") {
    if (action === "record_handover" || (action === "set_status" && targetStatus === "Cancelled")) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Customer has already accepted the trade-in offer (${tradeIn.tradeInReference}). Record physical device handover or cancel if handover does not occur.`,
    };
  }
  return { allowed: true };
}

export function canTransitionTradeInStatus(from: TradeInStatus, to: TradeInStatus): boolean {
  if (from === to) return true;
  return (VALID_TRADE_IN_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Explicit completed physical inspection gate (Migration 032):
 * Requires ALL THREE:
 * 1. Completed inspection timestamp (inspectedAt)
 * 2. Post-inspection status (Inspection Completed / Offer Sent / Declined — never Inspection in Progress)
 * 3. Recorded verified overall condition
 */
export function isPhysicalInspectionCompleted(tradeIn: OrderTradeInRecord | null | undefined): boolean {
  if (!tradeIn) return false;
  return Boolean(
    tradeIn.inspectedAt &&
      POST_INSPECTION_OFFER_ELIGIBLE_STATUSES.has(tradeIn.status) &&
      tradeIn.verifiedOverallCondition?.trim()
  );
}

export function canSendTradeInOffer(
  tradeIn: OrderTradeInRecord | null | undefined,
  offerAmount: number,
  grossOrderTotal: number
): { allowed: boolean; reason?: string } {
  const stateGuard = canMutateTradeInAction(tradeIn, "send_offer");
  if (!stateGuard.allowed) return stateGuard;

  if (!isPhysicalInspectionCompleted(tradeIn)) {
    return {
      allowed: false,
      reason:
        'Complete the physical inspection (with verified overall condition and completed timestamp) before sending a final offer. "Save In Progress" does not qualify.',
    };
  }
  if (!Number.isFinite(offerAmount) || offerAmount <= 0) {
    return { allowed: false, reason: "Enter a positive GHS amount for the final trade-in offer." };
  }
  if (offerAmount > grossOrderTotal) {
    return {
      allowed: false,
      reason: `Trade-in offer (GHS ${offerAmount.toLocaleString()}) exceeds the order total (GHS ${grossOrderTotal.toLocaleString()}). Automatic excess cash payouts are not supported in v1.`,
    };
  }
  return { allowed: true };
}

export function validatePaymentStatusTransition(input: {
  nextStatus: PaymentStatus;
  finalOrderAmount: number;
  amountPaid: number;
}): { allowed: boolean; shortfall: number; reason?: string } {
  const finalAmt = Math.max(0, round2(input.finalOrderAmount));
  const paidAmt = Math.max(0, round2(input.amountPaid));
  const shortfall = Math.max(0, round2(finalAmt - paidAmt));

  if (input.nextStatus === "Paid" && finalAmt > 0 && paidAmt < finalAmt) {
    return {
      allowed: false,
      shortfall,
      reason: `Cannot mark order Paid while verified Amount Paid (GHS ${paidAmt.toLocaleString()}) is below Final Order Amount (GHS ${finalAmt.toLocaleString()}). Record the verified payment first.`,
    };
  }
  return { allowed: true, shortfall };
}

export function reconcilePaymentStatusAfterAmountChange(input: {
  currentStatus: PaymentStatus;
  finalOrderAmount: number;
  amountPaid: number;
}): PaymentStatus {
  const finalAmt = Math.max(0, round2(input.finalOrderAmount));
  const paidAmt = Math.max(0, round2(input.amountPaid));
  if (input.currentStatus === "Paid" && finalAmt > 0 && paidAmt < finalAmt) {
    return paidAmt > 0 ? "Pending" : "Unpaid";
  }
  return input.currentStatus;
}

export const ACTIVE_PIPELINE_ORDER_STATUSES: ReadonlySet<string> = new Set([
  "Pending",
  "Confirmed",
  "Processing",
  "Preparing for Dispatch",
  "Ready for Pickup",
  "Out for Delivery",
]);

export const COMPLETED_ORDER_STATUSES: ReadonlySet<string> = new Set([
  "Delivered",
  "Collected",
  "Completed",
]);

export interface AdminDashboardOrderMetrics {
  pendingOrders: number;
  pipelineOrdersCount: number;
  orderPipelineValue: number;
  completedOrdersCount: number;
  completedRevenue: number;
  totalOrders: number;
  testOrdersCount: number;
}

/**
 * Authoritative Admin Dashboard KPI calculation:
 * - Active pipeline includes Pending, Confirmed, Processing, Preparing for Dispatch, Ready for Pickup, Out for Delivery.
 * - Completed orders include Delivered, Collected, and legacy Completed.
 * - Verified completed revenue counts ONLY verified paid cash/MoMo funds on Paid completed orders
 *   (never pending trade-in estimates, unaccepted offers, unreceived devices, trade-in credits, or unpaid balances).
 */
export function computeAdminDashboardOrderMetrics(orders: StoredOrderRequest[]): AdminDashboardOrderMetrics {
  const nonDeleted = orders.filter((o) => !o.deletedAt);
  const genuineOrders = nonDeleted.filter((o) => !isTestOrder(o));
  const testOrdersCount = nonDeleted.length - genuineOrders.length;

  const pendingOrders = genuineOrders.filter((o) => !o.archivedAt && o.status === "Pending").length;

  const pipelineOrders = genuineOrders.filter(
    (o) => !o.archivedAt && ACTIVE_PIPELINE_ORDER_STATUSES.has(o.status)
  );
  const orderPipelineValue = pipelineOrders.reduce(
    (sum, o) => sum + resolveOrderFinancials(o).finalOrderAmount,
    0
  );

  const completedOrders = genuineOrders.filter((o) => COMPLETED_ORDER_STATUSES.has(o.status));
  const completedRevenue = completedOrders.reduce((sum, o) => {
    if (o.paymentStatus !== "Paid") return sum;
    return sum + resolveOrderFinancials(o).amountPaid;
  }, 0);

  return {
    pendingOrders,
    pipelineOrdersCount: pipelineOrders.length,
    orderPipelineValue: round2(orderPipelineValue),
    completedOrdersCount: completedOrders.length,
    completedRevenue: round2(completedRevenue),
    totalOrders: genuineOrders.length,
    testOrdersCount,
  };
}

export function canCustomerRespondToOffer(tradeIn: OrderTradeInRecord | null | undefined): boolean {
  if (!tradeIn) return false;
  if (tradeIn.status !== "Offer Sent") return false;
  if (!tradeIn.finalOfferAmount || tradeIn.finalOfferAmount <= 0) return false;
  if (tradeIn.offerExpiresAt && new Date(tradeIn.offerExpiresAt).getTime() < Date.now()) return false;
  return true;
}

export function canRecordHandover(tradeIn: OrderTradeInRecord | null | undefined): { allowed: boolean; reason?: string } {
  if (!tradeIn) return { allowed: false, reason: "No trade-in attached." };
  if (tradeIn.customerDecision !== "accepted" || !["Accepted", "Awaiting Device Handover"].includes(tradeIn.status)) {
    return { allowed: false, reason: "The customer must accept the final trade-in offer before handover can be recorded." };
  }
  return { allowed: true };
}

export function canApplyTradeInCredit(tradeIn: OrderTradeInRecord | null | undefined): { allowed: boolean; reason?: string } {
  if (!tradeIn) return { allowed: false, reason: "No trade-in attached." };
  if (tradeIn.customerDecision !== "accepted" || !tradeIn.handoverReceivedAt || tradeIn.status !== "Device Received") {
    return {
      allowed: false,
      reason: "Trade-in credit can only be applied after customer acceptance AND confirmed physical handover.",
    };
  }
  if (!tradeIn.finalOfferAmount || tradeIn.finalOfferAmount <= 0) {
    return { allowed: false, reason: "No valid final trade-in offer amount is available." };
  }
  return { allowed: true };
}

/**
 * Rider details are ONLY exposed to customers on doorstep delivery orders
 * when a rider has been assigned AND the order has reached dispatch/delivery.
 * Pickup orders NEVER expose a rider.
 */
export function shouldExposeRiderToCustomer(order: Pick<OrderRequestPayload, "customer" | "status" | "rider">): boolean {
  if (order.customer.fulfilmentType !== "delivery") return false;
  if (!order.rider?.name?.trim() || !order.rider?.phone?.trim()) return false;
  return RIDER_VISIBLE_ORDER_STATUSES.has(order.status);
}

export function sanitizeOrderForCustomer<T extends OrderRequestPayload>(order: T): T {
  const safeRider = shouldExposeRiderToCustomer(order)
    ? {
        name: order.rider!.name,
        phone: order.rider!.phone,
        deliveryNote: order.rider!.deliveryNote ?? null,
        assignedAt: order.rider!.assignedAt ?? null,
      }
    : null;

  const safeTradeIn: OrderTradeInRecord | null = order.tradeIn
    ? {
        ...order.tradeIn,
        internalInspectionNotes: null,
        inspectorUserId: null,
        handoverReceivedBy: null,
        creditAppliedBy: null,
      }
    : null;

  const safeEvents: OrderActivityEvent[] = (order.activityEvents ?? [])
    .filter((ev) => ev.visibleToCustomer)
    .map((ev) => ({
      ...ev,
      actorId: null,
      actorName: ev.actorType === "customer" ? ev.actorName : "Buy & Sell GH",
    }));

  return {
    ...order,
    adminNote: "",
    rider: safeRider,
    tradeIn: safeTradeIn,
    activityEvents: safeEvents,
    financials: resolveOrderFinancials(order),
  };
}

export function normalizeGhanaPhoneDigits(phone: string): string {
  const digits = (phone || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("233")) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `233${digits.slice(1)}`;
  return digits;
}

export function riderCallHref(phone: string): string {
  const digits = normalizeGhanaPhoneDigits(phone);
  if (!digits) return "";
  return `tel:+${digits}`;
}

export function riderWhatsAppUrl(phone: string, referenceNumber: string, customerName?: string): string {
  const digits = normalizeGhanaPhoneDigits(phone);
  if (!digits) return "";
  const greeting = customerName ? `Hello, this is ${customerName} regarding` : "Hello, I am checking on";
  const text = `${greeting} Buy & Sell GH order ${referenceNumber}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export interface ProgressStepItem {
  key: string;
  label: string;
  description: string;
  state: "completed" | "current" | "upcoming" | "alert";
}

const DELIVERY_RANK: Record<OrderStatus, number> = {
  Pending: 0,
  Confirmed: 1,
  Processing: 2,
  "Preparing for Dispatch": 3,
  "Ready for Pickup": 3,
  "Out for Delivery": 4,
  Delivered: 5,
  Collected: 5,
  Cancelled: -1,
};

const PICKUP_RANK: Record<OrderStatus, number> = {
  Pending: 0,
  Confirmed: 1,
  Processing: 2,
  "Preparing for Dispatch": 2,
  "Ready for Pickup": 3,
  "Out for Delivery": 3,
  Delivered: 4,
  Collected: 4,
  Cancelled: -1,
};

export function getOrderFulfilmentProgressSteps(order: OrderRequestPayload): ProgressStepItem[] {
  const isDelivery = order.customer.fulfilmentType === "delivery";
  const isCancelled = order.status === "Cancelled";
  const paymentDone = order.paymentStatus === "Paid";

  if (isDelivery) {
    const rank = DELIVERY_RANK[order.status] ?? 0;
    const stages = [
      { key: "received", label: "Order Received", description: "Order request recorded with Buy & Sell GH." },
      {
        key: "payment",
        label: paymentDone ? "Payment Confirmed" : "Payment Pending",
        description: paymentDone
          ? "Payment has been verified."
          : `Preferred method: ${order.customer.preferredPaymentMethod}.`,
      },
      { key: "processing", label: "Processing", description: "Device verification and order preparation." },
      { key: "dispatch", label: "Preparing for Dispatch", description: "Packing order and assigning delivery rider." },
      { key: "out_for_delivery", label: "Out for Delivery", description: "Rider is on the way to your delivery address." },
      { key: "delivered", label: "Delivered", description: "Order delivered to customer." },
    ];

    return stages.map((stage, idx) => {
      if (isCancelled) {
        return { ...stage, state: idx === 0 ? "completed" : "upcoming" };
      }
      if (idx === 0) return { ...stage, state: "completed" };
      if (idx === 1) {
        if (paymentDone) return { ...stage, state: "completed" };
        if (order.paymentStatus === "Failed") return { ...stage, state: "alert" };
        return { ...stage, state: "current" };
      }
      if (rank > idx) return { ...stage, state: "completed" };
      if (rank === idx) return { ...stage, state: idx === stages.length - 1 ? "completed" : "current" };
      return { ...stage, state: "upcoming" };
    });
  }

  const rank = PICKUP_RANK[order.status] ?? 0;
  const stages = [
    { key: "received", label: "Order Received", description: "Order request recorded with Buy & Sell GH." },
    {
      key: "payment",
      label: paymentDone ? "Payment Confirmed" : "Payment Pending",
      description: paymentDone
        ? "Payment has been verified."
        : `Preferred method: ${order.customer.preferredPaymentMethod}.`,
    },
    { key: "processing", label: "Processing", description: "Reserving and checking your device for collection." },
    {
      key: "ready_pickup",
      label: "Ready for Pickup",
      description: `Ready for collection at ${business.address}.`,
    },
    { key: "collected", label: "Collected", description: "Order collected in store." },
  ];

  return stages.map((stage, idx) => {
    if (isCancelled) {
      return { ...stage, state: idx === 0 ? "completed" : "upcoming" };
    }
    if (idx === 0) return { ...stage, state: "completed" };
    if (idx === 1) {
      if (paymentDone) return { ...stage, state: "completed" };
      if (order.paymentStatus === "Failed") return { ...stage, state: "alert" };
      return { ...stage, state: "current" };
    }
    if (rank > idx) return { ...stage, state: "completed" };
    if (rank === idx) return { ...stage, state: idx === stages.length - 1 ? "completed" : "current" };
    return { ...stage, state: "upcoming" };
  });
}

const TRADE_IN_STAGE_INDEX: Record<TradeInStatus, number> = {
  Submitted: 0,
  "Pending Review": 0,
  "Additional Information Required": 0,
  "Inspection Scheduled": 1,
  "Inspection in Progress": 1,
  "Inspection Completed": 2,
  "Offer Sent": 3,
  Accepted: 4,
  "Awaiting Device Handover": 4,
  Declined: 4,
  "Device Received": 5,
  "Credit Applied": 6,
  Completed: 6,
  Rejected: 2,
  Cancelled: 0,
};

export function getTradeInProgressSteps(tradeIn: OrderTradeInRecord): ProgressStepItem[] {
  const isTerminalNegative = ["Declined", "Rejected", "Cancelled"].includes(tradeIn.status);
  const currentIdx = TRADE_IN_STAGE_INDEX[tradeIn.status] ?? 0;

  const stages = [
    { key: "submitted", label: "Submitted", description: "Trade-in details attached to your order." },
    {
      key: "scheduled",
      label: "Inspection Scheduled",
      description: `Physical check at ${tradeIn.inspectionLocation || business.address}.`,
    },
    { key: "inspected", label: "Inspection Completed", description: "Physical device condition verified by our team." },
    {
      key: "offer_sent",
      label: "Final Offer Sent",
      description: tradeIn.finalOfferAmount
        ? `Final offer: GHS ${tradeIn.finalOfferAmount.toLocaleString()}.`
        : "Confirmed valuation sent after inspection.",
    },
    {
      key: "decision",
      label:
        tradeIn.customerDecision === "accepted"
          ? "Offer Accepted"
          : tradeIn.customerDecision === "declined"
          ? "Offer Declined"
          : "Customer Decision",
      description:
        tradeIn.customerDecision === "accepted"
          ? "Offer accepted — bring device for handover."
          : tradeIn.customerDecision === "declined"
          ? "Offer declined — original order remains available."
          : "Accept or decline the final offer.",
    },
    {
      key: "handover",
      label: "Device Received",
      description: tradeIn.handoverReference
        ? `Handover receipt ${tradeIn.handoverReference}.`
        : "Physical trade-in device received at Buy & Sell GH.",
    },
    {
      key: "credit",
      label: "Credit Applied",
      description:
        tradeIn.creditAppliedAmount > 0
          ? `GHS ${tradeIn.creditAppliedAmount.toLocaleString()} credited to order.`
          : "Approved value deducted from remaining order balance.",
    },
  ];

  return stages.map((stage, idx) => {
    if (isTerminalNegative && idx === currentIdx) {
      return { ...stage, state: "alert" };
    }
    if (isTerminalNegative && idx > currentIdx) {
      return { ...stage, state: "upcoming" };
    }
    if (tradeIn.status === "Additional Information Required" && idx === 0) {
      return { ...stage, state: "alert" };
    }
    if (idx < currentIdx) return { ...stage, state: "completed" };
    if (idx === currentIdx) {
      const done = tradeIn.status === "Credit Applied" || tradeIn.status === "Completed";
      return { ...stage, state: done ? "completed" : "current" };
    }
    return { ...stage, state: "upcoming" };
  });
}

export type AdminOperationalFilterKey =
  | "all"
  | "new_orders"
  | "awaiting_payment"
  | "processing"
  | "trade_in_pending"
  | "inspection_scheduled"
  | "awaiting_customer_acceptance"
  | "awaiting_device_handover"
  | "ready_for_dispatch"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export const ADMIN_OPERATIONAL_FILTERS: Array<{ key: AdminOperationalFilterKey; label: string }> = [
  { key: "all", label: "All Orders" },
  { key: "new_orders", label: "New Orders" },
  { key: "awaiting_payment", label: "Awaiting Payment" },
  { key: "processing", label: "Processing" },
  { key: "trade_in_pending", label: "Trade-In Pending" },
  { key: "inspection_scheduled", label: "Inspection Scheduled" },
  { key: "awaiting_customer_acceptance", label: "Awaiting Customer Acceptance" },
  { key: "awaiting_device_handover", label: "Awaiting Device Handover" },
  { key: "ready_for_dispatch", label: "Ready for Dispatch" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
];

export function matchesAdminOrderFilter(order: StoredOrderRequest, filterKey: AdminOperationalFilterKey): boolean {
  const tradeStatus = order.tradeIn?.status;
  switch (filterKey) {
    case "all":
      return true;
    case "new_orders":
      return order.status === "Pending";
    case "awaiting_payment":
      return order.status !== "Cancelled" && (order.paymentStatus === "Unpaid" || order.paymentStatus === "Pending");
    case "processing":
      return order.status === "Confirmed" || order.status === "Processing";
    case "trade_in_pending":
      return Boolean(
        order.tradeIn &&
          ["Submitted", "Pending Review", "Additional Information Required", "Inspection in Progress", "Inspection Completed"].includes(
            tradeStatus ?? ""
          )
      );
    case "inspection_scheduled":
      return tradeStatus === "Inspection Scheduled";
    case "awaiting_customer_acceptance":
      return tradeStatus === "Offer Sent";
    case "awaiting_device_handover":
      return tradeStatus === "Accepted" || tradeStatus === "Awaiting Device Handover" || tradeStatus === "Device Received";
    case "ready_for_dispatch":
      return order.status === "Preparing for Dispatch" || order.status === "Ready for Pickup";
    case "out_for_delivery":
      return order.status === "Out for Delivery";
    case "delivered":
      return order.status === "Delivered" || order.status === "Collected";
    case "cancelled":
      return order.status === "Cancelled";
    default:
      return true;
  }
}

export interface OrderNextActionCue {
  label: string;
  detail: string;
  tone: "urgent" | "gold" | "info" | "success" | "muted";
}

export function getOrderNextAction(order: OrderRequestPayload | StoredOrderRequest): OrderNextActionCue {
  if (order.status === "Cancelled") {
    return { label: "Cancelled", detail: "Order is cancelled.", tone: "muted" };
  }
  if (order.status === "Delivered" || order.status === "Collected") {
    const fin = resolveOrderFinancials(order);
    if (fin.outstandingBalance > 0 && order.paymentStatus !== "Paid") {
      return {
        label: "Verify Final Payment",
        detail: `GHS ${fin.outstandingBalance.toLocaleString()} balance still unrecorded.`,
        tone: "urgent",
      };
    }
    return {
      label: order.status === "Collected" ? "Collected & Complete" : "Delivered & Complete",
      detail: "Fulfilment completed.",
      tone: "success",
    };
  }

  const ti = order.tradeIn;
  if (ti) {
    if (ti.status === "Submitted" || ti.status === "Pending Review") {
      return {
        label: "Schedule Physical Inspection",
        detail: `Review ${ti.deviceBrand} ${ti.deviceModel} & confirm inspection.`,
        tone: "gold",
      };
    }
    if (ti.status === "Additional Information Required") {
      return {
        label: "Follow Up on Trade-In Info",
        detail: "Waiting for customer clarification before inspection.",
        tone: "urgent",
      };
    }
    if (ti.status === "Inspection Scheduled" || ti.status === "Inspection in Progress") {
      return {
        label: "Complete Physical Inspection",
        detail: "Record physical device checklist & condition verification.",
        tone: "gold",
      };
    }
    if (ti.status === "Inspection Completed") {
      return {
        label: "Send Final Trade-In Offer",
        detail: "Enter verified valuation and send offer to customer.",
        tone: "urgent",
      };
    }
    if (ti.status === "Offer Sent") {
      return {
        label: "Awaiting Customer Acceptance",
        detail: ti.finalOfferAmount
          ? `Offer of GHS ${ti.finalOfferAmount.toLocaleString()} pending customer response.`
          : "Offer sent to customer.",
        tone: "info",
      };
    }
    if (ti.status === "Accepted" || ti.status === "Awaiting Device Handover") {
      return {
        label: "Record Device Handover",
        detail: "Confirm physical receipt of trade-in device before applying credit.",
        tone: "urgent",
      };
    }
    if (ti.status === "Device Received") {
      return {
        label: "Apply Trade-In Credit",
        detail: "Device received — apply approved credit to order balance.",
        tone: "gold",
      };
    }
  }

  const fin = resolveOrderFinancials(order);
  if (order.status === "Pending") {
    return {
      label: "Confirm Order & Payment",
      detail: `Review stock and confirm ${order.customer.preferredPaymentMethod}.`,
      tone: "gold",
    };
  }

  if (order.customer.fulfilmentType === "delivery") {
    if (order.status === "Out for Delivery") {
      return {
        label: "Confirm Delivery",
        detail: order.rider?.name ? `With rider ${order.rider.name}.` : "Out for delivery.",
        tone: "info",
      };
    }
    if (!order.rider?.name && (order.status === "Processing" || order.status === "Preparing for Dispatch")) {
      return {
        label: "Assign Delivery Rider",
        detail: "Assign rider details before marking Out for Delivery.",
        tone: "urgent",
      };
    }
    if (order.rider?.name && order.status === "Preparing for Dispatch") {
      return {
        label: "Dispatch with Rider",
        detail: `Mark Out for Delivery with ${order.rider.name}.`,
        tone: "gold",
      };
    }
  } else {
    if (order.status === "Ready for Pickup") {
      return {
        label: "Awaiting Store Collection",
        detail: `Ready at ${business.address}. Mark Collected on pickup.`,
        tone: "info",
      };
    }
  }

  if (fin.outstandingBalance > 0 && order.paymentStatus !== "Paid") {
    return {
      label: "Confirm Payment Balance",
      detail: `Remaining balance: GHS ${fin.outstandingBalance.toLocaleString()}.`,
      tone: "info",
    };
  }

  return {
    label: "Advance Fulfilment",
    detail: `Currently ${order.status}.`,
    tone: "info",
  };
}

export function formatTradeInSummaryNote(draft: CheckoutTradeInDraft | null | undefined): string {
  if (!draft || !draft.enabled) return "";
  const lines = [
    "[Trade-In Request — Pending Physical Inspection]",
    `Device: ${draft.deviceCategory} — ${draft.deviceBrand.trim()} ${draft.deviceModel.trim()}${draft.deviceStorage.trim() ? ` (${draft.deviceStorage.trim()})` : ""}${draft.deviceColour.trim() ? ` • ${draft.deviceColour.trim()}` : ""}`,
    `Declared Condition: ${draft.declaredOverallCondition} | Screen: ${draft.declaredScreenCondition.trim()} | Body: ${draft.declaredBodyCondition.trim()}`,
    `Checks: Powers On (${draft.declaredPowersOn ? "Yes" : "No"}), Touch (${draft.declaredTouchscreenWorks ? "Yes" : "No"}), Cameras (${draft.declaredCamerasWork ? "Yes" : "No"}), Speakers/Buttons (${draft.declaredSpeakersButtonsWork ? "Yes" : "No"}), Charging (${draft.declaredChargingPortWorks ? "Yes" : "No"})`,
    `History: Repaired (${draft.declaredRepaired ? "Yes" : "No"})${draft.declaredRepairDetails.trim() ? ` — ${draft.declaredRepairDetails.trim()}` : ""} | Water Damage (${draft.declaredWaterDamage ? "Yes" : "No"})${draft.declaredBatteryHealth.trim() ? ` | Battery: ${draft.declaredBatteryHealth.trim()}` : ""}`,
    draft.declaredKnownFaults.trim() ? `Known Faults: ${draft.declaredKnownFaults.trim()}` : null,
    draft.declaredAccessories.length > 0 || draft.declaredOtherAccessories.trim()
      ? `Accessories: ${[...draft.declaredAccessories, draft.declaredOtherAccessories.trim()].filter(Boolean).join(", ")}`
      : null,
    `Inspection Option: ${draft.inspectionArrangement === "appointment_request" ? `Appointment Request (${draft.requestedAppointmentNote.trim() || "Time TBC"})` : `Store Visit — ${business.address}`}`,
  ].filter(Boolean);
  return lines.join("\n");
}

export interface TrackedOrderCredential {
  referenceNumber: string;
  trackingToken: string;
  orderType: "regular" | "trade_in";
  total: number;
  createdAt: string;
  itemSummary?: string;
}

export function buildCustomerTrackingLink(
  referenceNumber: string,
  trackingToken?: string | null,
  origin?: string
): string {
  const basePath = `/track-order/${encodeURIComponent(referenceNumber.trim())}`;
  const fullPath = trackingToken ? `${basePath}#token=${encodeURIComponent(trackingToken.trim())}` : basePath;
  if (origin) return `${origin.replace(/\/$/, "")}${fullPath}`;
  return fullPath;
}

export function extractTrackingTokenFromHash(hash: string): string {
  if (!hash) return "";
  const clean = hash.replace(/^#/, "");
  const params = new URLSearchParams(clean);
  return (params.get("token") ?? "").trim();
}

export function listTrackedOrderCredentials(): TrackedOrderCredential[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TRACKED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is TrackedOrderCredential =>
        Boolean(entry && typeof entry.referenceNumber === "string" && typeof entry.trackingToken === "string")
    );
  } catch {
    return [];
  }
}

export function saveTrackedOrderCredential(entry: TrackedOrderCredential): void {
  if (typeof window === "undefined") return;
  if (!entry.referenceNumber?.trim() || !entry.trackingToken?.trim()) return;
  try {
    const existing = listTrackedOrderCredentials().filter(
      (item) => item.referenceNumber.toUpperCase() !== entry.referenceNumber.trim().toUpperCase()
    );
    const next = [
      {
        ...entry,
        referenceNumber: entry.referenceNumber.trim(),
        trackingToken: entry.trackingToken.trim(),
      },
      ...existing,
    ].slice(0, 20);
    window.localStorage.setItem(TRACKED_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function getTrackedOrderToken(referenceNumber: string): string {
  const target = referenceNumber.trim().toUpperCase();
  if (!target) return "";
  const found = listTrackedOrderCredentials().find((item) => item.referenceNumber.toUpperCase() === target);
  return found?.trackingToken ?? "";
}
