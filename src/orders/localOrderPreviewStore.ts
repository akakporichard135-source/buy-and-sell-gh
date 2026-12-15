import { business } from "../config/business";
import {
  canApplyTradeInCredit,
  canCustomerRespondToOffer,
  canMutateTradeInAction,
  canRecordHandover,
  canSendTradeInOffer,
  computeOrderFinancials,
  reconcilePaymentStatusAfterAmountChange,
  sanitizeOrderForCustomer,
  saveTrackedOrderCredential,
  validatePaymentStatusTransition,
  type TradeInAdminAction,
} from "./orderWorkflow";
import type {
  OrderActivityEvent,
  OrderRiderDetails,
  OrderStatus,
  OrderSubmissionInput,
  OrderTradeInRecord,
  PaymentStatus,
  RefundStatus,
  StoredOrderRequest,
} from "../types/order";

const LOCAL_PREVIEW_FLAG_KEY = "buyandsell-gh-local-order-preview";
const LOCAL_PREVIEW_ORDERS_KEY = "buyandsell-gh-local-preview-orders";

function isLocalHostname(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function syncLocalOrderPreviewFlagFromUrl(): boolean {
  if (!isLocalHostname()) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("order_preview") === "1") {
      window.localStorage.setItem(LOCAL_PREVIEW_FLAG_KEY, "1");
      return true;
    }
    if (params.get("order_preview") === "0") {
      window.localStorage.removeItem(LOCAL_PREVIEW_FLAG_KEY);
      return false;
    }
    return window.localStorage.getItem(LOCAL_PREVIEW_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function isLocalOrderPreviewEnabled(): boolean {
  return syncLocalOrderPreviewFlagFromUrl();
}

// Immediately capture ?order_preview=1 / ?order_preview=0 on localhost page entry
syncLocalOrderPreviewFlagFromUrl();

function readLocalOrders(): StoredOrderRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_PREVIEW_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalOrders(orders: StoredOrderRequest[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_PREVIEW_ORDERS_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage quota errors
  }
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function makeEvent(
  orderId: string,
  referenceNumber: string,
  eventType: string,
  title: string,
  description: string,
  actorType: OrderActivityEvent["actorType"],
  actorName: string,
  visibleToCustomer = true
): OrderActivityEvent {
  return {
    id: `ev-${randomHex(8)}`,
    orderId,
    referenceNumber,
    eventType,
    title,
    description,
    actorType,
    actorName,
    visibleToCustomer,
    createdAt: new Date().toISOString(),
  };
}

export function localPreviewSubmitOrder(
  input: OrderSubmissionInput,
  fallbackItems: StoredOrderRequest["items"],
  fallbackSubtotal: number,
  fallbackDiscount = 0
): StoredOrderRequest {
  const existing = readLocalOrders();
  const idempotent = existing.find((o) => (o as StoredOrderRequest & { submissionToken?: string }).submissionToken === input.submissionToken);
  if (idempotent) return idempotent;

  const now = new Date().toISOString();
  const stamp = now.slice(2, 10).replace(/-/g, "");
  const id = `local-ord-${randomHex(8)}`;
  const referenceNumber = `BSG-${stamp}-${randomHex(2).toUpperCase()}`;
  const trackingToken = randomHex(32);
  const hasTradeIn = Boolean(input.tradeIn?.enabled);
  const tradeInRef = hasTradeIn ? `BSG-TI-${stamp}-${randomHex(2).toUpperCase()}` : "";

  const events: OrderActivityEvent[] = [
    makeEvent(
      id,
      referenceNumber,
      "order_created",
      "Order Received",
      hasTradeIn
        ? "Order submitted with a physical trade-in request pending inspection at Buy & Sell GH."
        : "Order request received and queued for review by Buy & Sell GH.",
      "customer",
      input.customer.fullName,
      true
    ),
  ];

  const tradeIn: OrderTradeInRecord | null =
    hasTradeIn && input.tradeIn
      ? {
          id: `local-ti-${randomHex(6)}`,
          orderId: id,
          tradeInReference: tradeInRef,
          status: "Submitted",
          deviceCategory: input.tradeIn.deviceCategory,
          deviceBrand: input.tradeIn.deviceBrand.trim(),
          deviceModel: input.tradeIn.deviceModel.trim(),
          deviceStorage: input.tradeIn.deviceStorage.trim() || null,
          deviceColour: input.tradeIn.deviceColour.trim() || null,
          deviceYearOrGeneration: input.tradeIn.deviceYearOrGeneration.trim() || null,
          declaredOverallCondition: input.tradeIn.declaredOverallCondition,
          declaredScreenCondition: input.tradeIn.declaredScreenCondition.trim(),
          declaredBodyCondition: input.tradeIn.declaredBodyCondition.trim(),
          declaredPowersOn: input.tradeIn.declaredPowersOn,
          declaredTouchscreenWorks: input.tradeIn.declaredTouchscreenWorks,
          declaredCamerasWork: input.tradeIn.declaredCamerasWork,
          declaredSpeakersButtonsWork: input.tradeIn.declaredSpeakersButtonsWork,
          declaredChargingPortWorks: input.tradeIn.declaredChargingPortWorks,
          declaredKnownFaults: input.tradeIn.declaredKnownFaults.trim() || null,
          declaredRepaired: input.tradeIn.declaredRepaired,
          declaredRepairDetails: input.tradeIn.declaredRepairDetails.trim() || null,
          declaredWaterDamage: input.tradeIn.declaredWaterDamage,
          declaredBatteryHealth: input.tradeIn.declaredBatteryHealth.trim() || null,
          declaredAccessories: [...input.tradeIn.declaredAccessories],
          declaredOtherAccessories: input.tradeIn.declaredOtherAccessories.trim() || null,
          inspectionArrangement: input.tradeIn.inspectionArrangement,
          requestedAppointmentNote: input.tradeIn.requestedAppointmentNote.trim() || null,
          customerDeclarationAccepted: true,
          customerDeclaredAt: now,
          inspectionLocation: business.address,
          verifiedAccessories: [],
          creditAppliedAmount: 0,
          createdAt: now,
          updatedAt: now,
        }
      : null;

  if (tradeIn) {
    events.push(
      makeEvent(
        id,
        referenceNumber,
        "trade_in_submitted",
        "Trade-In Request Submitted",
        `Customer declared ${tradeIn.deviceBrand} ${tradeIn.deviceModel} (${tradeIn.deviceStorage || "Storage TBC"}) — ${tradeIn.declaredOverallCondition} condition. Pending physical inspection.`,
        "customer",
        input.customer.fullName,
        true
      )
    );
  }

  const financials = computeOrderFinancials({
    subtotal: fallbackSubtotal,
    discountAmount: fallbackDiscount,
    deliveryFee: null,
    approvedTradeInCredit: 0,
    amountPaid: 0,
  });

  const order: StoredOrderRequest & { submissionToken?: string } = {
    id,
    submissionToken: input.submissionToken,
    referenceNumber,
    trackingToken,
    orderType: hasTradeIn ? "trade_in" : "regular",
    customer: { ...input.customer },
    items: fallbackItems,
    subtotal: financials.productSubtotal,
    discountAmount: financials.discountAmount,
    deliveryFee: null,
    approvedTradeInCredit: 0,
    total: financials.finalOrderAmount,
    amountPaid: 0,
    paymentReference: null,
    refundStatus: "None",
    expectedDeliveryNote: null,
    paymentStatus: "Unpaid",
    status: "Pending",
    adminNote: "",
    rider: null,
    tradeIn,
    activityEvents: events,
    financials,
    createdAt: now,
    updatedAt: now,
  };

  writeLocalOrders([order, ...existing]);
  saveTrackedOrderCredential({
    referenceNumber,
    trackingToken,
    orderType: hasTradeIn ? "trade_in" : "regular",
    total: order.total,
    createdAt: now,
    itemSummary: fallbackItems.map((i) => `${i.productName} ×${i.quantity}`).join(", "),
  });

  return order;
}

export function localPreviewFetchAdminOrders(): StoredOrderRequest[] {
  return readLocalOrders().filter((o) => !o.deletedAt);
}

export function localPreviewFetchAdminOrderById(orderId: string): StoredOrderRequest | null {
  return readLocalOrders().find((o) => o.id === orderId && !o.deletedAt) ?? null;
}

export function localPreviewFetchCustomerTracking(referenceNumber: string, accessToken: string): StoredOrderRequest | null {
  const ref = referenceNumber.trim().toUpperCase();
  const tok = accessToken.trim();
  if (!ref || tok.length < 16) return null;
  const found = readLocalOrders().find(
    (o) => !o.deletedAt && o.referenceNumber.toUpperCase() === ref && o.trackingToken === tok
  );
  if (!found) return null;
  return sanitizeOrderForCustomer(found);
}

export function localPreviewCustomerRespondToOffer(
  referenceNumber: string,
  accessToken: string,
  decision: "accepted" | "declined",
  note?: string
): StoredOrderRequest {
  const orders = readLocalOrders();
  const idx = orders.findIndex(
    (o) => !o.deletedAt && o.referenceNumber.toUpperCase() === referenceNumber.trim().toUpperCase() && o.trackingToken === accessToken.trim()
  );
  if (idx < 0) throw new Error("Order access denied. Verify your order reference and access key.");
  const order = orders[idx];
  if (!order.tradeIn || !canCustomerRespondToOffer(order.tradeIn)) {
    throw new Error("This trade-in does not currently have an open final offer waiting for a response.");
  }

  const now = new Date().toISOString();
  const cleanNote = note?.trim() || null;
  const updatedTradeIn: OrderTradeInRecord =
    decision === "accepted"
      ? {
          ...order.tradeIn,
          status: "Awaiting Device Handover",
          customerDecision: "accepted",
          customerDecisionAt: now,
          customerDecisionNote: cleanNote,
          updatedAt: now,
        }
      : {
          ...order.tradeIn,
          status: "Declined",
          customerDecision: "declined",
          customerDecisionAt: now,
          customerDecisionNote: cleanNote,
          updatedAt: now,
        };

  const ev = makeEvent(
    order.id,
    order.referenceNumber,
    decision === "accepted" ? "offer_accepted" : "offer_declined",
    decision === "accepted" ? "Trade-In Offer Accepted" : "Trade-In Offer Declined",
    decision === "accepted"
      ? `Customer accepted the final trade-in offer of GHS ${(order.tradeIn.finalOfferAmount ?? 0).toLocaleString()}. Awaiting physical device handover.`
      : "Customer declined the trade-in offer. The original order price remains available without trade-in.",
    "customer",
    order.customer.fullName,
    true
  );

  const nextOrder: StoredOrderRequest = {
    ...order,
    tradeIn: updatedTradeIn,
    activityEvents: [...(order.activityEvents ?? []), ev],
    updatedAt: now,
  };
  orders[idx] = nextOrder;
  writeLocalOrders(orders);
  return sanitizeOrderForCustomer(nextOrder);
}

export function localPreviewUpdateOrderDetails(
  orderId: string,
  fields: {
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
): StoredOrderRequest {
  const orders = readLocalOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error("Order not found.");
  const order = orders[idx];
  const now = new Date().toISOString();
  const nextDelivery = fields.clearDeliveryFee ? null : fields.deliveryFee !== undefined ? fields.deliveryFee : order.deliveryFee;
  const nextPaid = fields.amountPaid !== undefined ? Math.max(0, fields.amountPaid) : order.amountPaid ?? 0;

  const financials = computeOrderFinancials({
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    deliveryFee: nextDelivery,
    approvedTradeInCredit: order.approvedTradeInCredit ?? 0,
    amountPaid: nextPaid,
  });

  if (fields.paymentStatus) {
    const payGuard = validatePaymentStatusTransition({
      nextStatus: fields.paymentStatus,
      finalOrderAmount: financials.finalOrderAmount,
      amountPaid: financials.amountPaid,
    });
    if (!payGuard.allowed) {
      throw new Error(payGuard.reason);
    }
  }

  const nextPaymentStatus =
    fields.paymentStatus ??
    reconcilePaymentStatusAfterAmountChange({
      currentStatus: order.paymentStatus,
      finalOrderAmount: financials.finalOrderAmount,
      amountPaid: financials.amountPaid,
    });

  const events = [...(order.activityEvents ?? [])];
  if (fields.status && fields.status !== order.status) {
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        "order_status_updated",
        `Order Status: ${fields.status}`,
        `Fulfilment status updated from ${order.status} to ${fields.status}.`,
        "admin",
        "Local Preview Admin",
        true
      )
    );
  }
  if (
    nextPaymentStatus !== order.paymentStatus ||
    (fields.amountPaid !== undefined && fields.amountPaid !== (order.amountPaid ?? 0)) ||
    (fields.refundStatus && fields.refundStatus !== (order.refundStatus ?? "None"))
  ) {
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        "payment_updated",
        `Payment Status: ${nextPaymentStatus}`,
        `Payment status: ${nextPaymentStatus}. Verified paid: GHS ${financials.amountPaid.toLocaleString()}. Outstanding balance: GHS ${financials.outstandingBalance.toLocaleString()}.`,
        "admin",
        "Local Preview Admin",
        true
      )
    );
  }
  if (fields.adminNote !== undefined && fields.adminNote !== order.adminNote) {
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        "admin_note_updated",
        "Internal Staff Note Updated",
        "Internal note saved (admin-only).",
        "admin",
        "Local Preview Admin",
        false
      )
    );
  }

  const nextOrder: StoredOrderRequest = {
    ...order,
    status: fields.status ?? order.status,
    paymentStatus: nextPaymentStatus,
    deliveryFee: nextDelivery,
    amountPaid: financials.amountPaid,
    total: financials.finalOrderAmount,
    paymentReference: fields.paymentReference !== undefined ? fields.paymentReference.trim() || null : order.paymentReference,
    refundStatus: fields.refundStatus ?? order.refundStatus ?? "None",
    expectedDeliveryNote: fields.expectedDeliveryNote !== undefined ? fields.expectedDeliveryNote.trim() || null : order.expectedDeliveryNote,
    adminNote: fields.adminNote !== undefined ? fields.adminNote : order.adminNote,
    financials,
    activityEvents: events,
    updatedAt: now,
  };
  orders[idx] = nextOrder;
  writeLocalOrders(orders);
  return nextOrder;
}

export function localPreviewAssignRider(
  orderId: string,
  rider: { name: string; phone: string; deliveryNote?: string }
): StoredOrderRequest {
  const orders = readLocalOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error("Order not found.");
  const order = orders[idx];
  if (order.customer.fulfilmentType !== "delivery") {
    throw new Error("Rider assignment is only available for doorstep delivery orders, not store pickup orders.");
  }
  if (!rider.name.trim() || !rider.phone.trim()) {
    throw new Error("Enter both the rider full name and phone number.");
  }
  const now = new Date().toISOString();
  const isReplacement = Boolean(order.rider?.name);
  const nextRider: OrderRiderDetails = {
    name: rider.name.trim(),
    phone: rider.phone.trim(),
    deliveryNote: rider.deliveryNote?.trim() || null,
    assignedAt: now,
    assignedBy: "Local Preview Admin",
  };
  const ev = makeEvent(
    order.id,
    order.referenceNumber,
    isReplacement ? "rider_updated" : "rider_assigned",
    isReplacement ? "Delivery Rider Updated" : "Delivery Rider Assigned",
    `Assigned delivery rider: ${nextRider.name} (${nextRider.phone}).`,
    "admin",
    "Local Preview Admin",
    true
  );
  const nextOrder: StoredOrderRequest = {
    ...order,
    rider: nextRider,
    activityEvents: [...(order.activityEvents ?? []), ev],
    updatedAt: now,
  };
  orders[idx] = nextOrder;
  writeLocalOrders(orders);
  return nextOrder;
}

export function localPreviewUpdateTradeIn(orderId: string, payload: Record<string, unknown>): StoredOrderRequest {
  const orders = readLocalOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error("Order not found.");
  const order = orders[idx];
  if (!order.tradeIn) throw new Error("No trade-in request is attached to this order.");

  const now = new Date().toISOString();
  const action = String(payload.action || "update_review") as TradeInAdminAction;
  const targetStatus = payload.status ? String(payload.status) : undefined;
  const events = [...(order.activityEvents ?? [])];
  let ti: OrderTradeInRecord = { ...order.tradeIn };
  let approvedCredit = order.approvedTradeInCredit ?? 0;

  const stateGuard = canMutateTradeInAction(ti, action, targetStatus);
  if (!stateGuard.allowed) {
    throw new Error(stateGuard.reason);
  }

  if (action === "schedule_inspection") {
    ti = {
      ...ti,
      status: "Inspection Scheduled",
      inspectionLocation: String(payload.inspection_location || ti.inspectionLocation || business.address),
      inspectionScheduledAt: payload.inspection_scheduled_at ? String(payload.inspection_scheduled_at) : now,
      internalInspectionNotes:
        payload.internal_inspection_notes !== undefined ? String(payload.internal_inspection_notes) : ti.internalInspectionNotes,
      updatedAt: now,
    };
    events.push(
      makeEvent(order.id, order.referenceNumber, "inspection_scheduled", "Physical Inspection Scheduled", `Physical inspection scheduled at ${ti.inspectionLocation}.`, "admin", "Local Preview Admin", true)
    );
  } else if (action === "request_clarification") {
    ti = {
      ...ti,
      status: "Additional Information Required",
      clarificationRequestNote: String(payload.clarification_request_note || "").trim() || null,
      internalInspectionNotes:
        payload.internal_inspection_notes !== undefined ? String(payload.internal_inspection_notes) : ti.internalInspectionNotes,
      updatedAt: now,
    };
    events.push(
      makeEvent(order.id, order.referenceNumber, "clarification_requested", "Additional Trade-In Information Requested", ti.clarificationRequestNote || "Our team needs additional details about your trade-in device.", "admin", "Local Preview Admin", true)
    );
  } else if (action === "save_inspection") {
    const completed = Boolean(payload.mark_completed);
    ti = {
      ...ti,
      status: completed ? "Inspection Completed" : "Inspection in Progress",
      verifiedModel: String(payload.verified_model || "").trim() || null,
      verifiedStorage: String(payload.verified_storage || "").trim() || null,
      verifiedOverallCondition: (String(payload.verified_overall_condition || "").trim() || null) as OrderTradeInRecord["verifiedOverallCondition"],
      verifiedScreenCondition: String(payload.verified_screen_condition || "").trim() || null,
      verifiedBodyCondition: String(payload.verified_body_condition || "").trim() || null,
      verifiedBatteryHealth: String(payload.verified_battery_health || "").trim() || null,
      verifiedPowerAndFunctionality: String(payload.verified_power_and_functionality || "").trim() || null,
      verifiedCameras: String(payload.verified_cameras || "").trim() || null,
      verifiedSpeakers: String(payload.verified_speakers || "").trim() || null,
      verifiedButtons: String(payload.verified_buttons || "").trim() || null,
      verifiedCharging: String(payload.verified_charging || "").trim() || null,
      verifiedConnectivity: String(payload.verified_connectivity || "").trim() || null,
      verifiedRepairs: String(payload.verified_repairs || "").trim() || null,
      verifiedWaterDamage: String(payload.verified_water_damage || "").trim() || null,
      verifiedOtherFaults: String(payload.verified_other_faults || "").trim() || null,
      verifiedAccessories: Array.isArray(payload.verified_accessories) ? (payload.verified_accessories as string[]) : ti.verifiedAccessories ?? [],
      verifiedFindMyOff: payload.verified_find_my_off !== undefined ? Boolean(payload.verified_find_my_off) : ti.verifiedFindMyOff,
      verifiedActivationLockClear:
        payload.verified_activation_lock_clear !== undefined ? Boolean(payload.verified_activation_lock_clear) : ti.verifiedActivationLockClear,
      conditionDiscrepancies: String(payload.condition_discrepancies || "").trim() || null,
      preliminaryEstimate:
        payload.preliminary_estimate !== undefined && String(payload.preliminary_estimate).trim() !== ""
          ? Number(payload.preliminary_estimate)
          : ti.preliminaryEstimate,
      inspectorName: String(payload.inspector_name || "").trim() || "Local Preview Admin",
      inspectedAt: completed ? now : null,
      internalInspectionNotes:
        payload.internal_inspection_notes !== undefined ? String(payload.internal_inspection_notes) : ti.internalInspectionNotes,
      updatedAt: now,
    };
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        completed ? "inspection_completed" : "trade_in_status_updated",
        completed ? "Physical Inspection Completed" : "Inspection In Progress",
        `Physical inspection recorded by ${ti.inspectorName}. Verified condition: ${ti.verifiedOverallCondition || "Recorded"}.`,
        "admin",
        "Local Preview Admin",
        true
      )
    );
  } else if (action === "send_offer") {
    const offerAmount = Number(payload.final_offer_amount);
    const gross = Math.max(0, order.subtotal - (order.discountAmount ?? 0)) + (order.deliveryFee ?? 0);
    const check = canSendTradeInOffer(ti, offerAmount, gross);
    if (!check.allowed) throw new Error(check.reason);
    ti = {
      ...ti,
      status: "Offer Sent",
      finalOfferAmount: offerAmount,
      offerNotes: String(payload.offer_notes || "").trim() || null,
      offerSentAt: now,
      offerExpiresAt: payload.offer_expires_at ? String(payload.offer_expires_at) : null,
      customerDecision: null,
      customerDecisionAt: null,
      customerDecisionNote: null,
      updatedAt: now,
    };
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        "offer_sent",
        "Final Trade-In Offer Sent",
        `Final trade-in offer of GHS ${offerAmount.toLocaleString()} sent to customer for acceptance.`,
        "admin",
        "Local Preview Admin",
        true
      )
    );
  } else if (action === "record_handover") {
    const check = canRecordHandover(ti);
    if (!check.allowed) throw new Error(check.reason);
    const stamp = now.slice(2, 10).replace(/-/g, "");
    const handoverRef = ti.handoverReference || `BSG-HO-${stamp}-${randomHex(2).toUpperCase()}`;
    ti = {
      ...ti,
      status: "Device Received",
      handoverReceivedAt: now,
      handoverReceivedBy: String(payload.handover_received_by || "").trim() || "Local Preview Admin",
      handoverConditionAtReceipt: String(payload.handover_condition_at_receipt || "").trim() || ti.verifiedOverallCondition || "Verified at receipt",
      handoverReference: handoverRef,
      updatedAt: now,
    };
    events.push(
      makeEvent(order.id, order.referenceNumber, "device_received", "Trade-In Device Received", `Physical trade-in device received at Buy & Sell GH. Handover Receipt: ${handoverRef}.`, "admin", "Local Preview Admin", true)
    );
  } else if (action === "apply_credit") {
    const check = canApplyTradeInCredit(ti);
    if (!check.allowed) throw new Error(check.reason);
    const gross = Math.max(0, order.subtotal - (order.discountAmount ?? 0)) + (order.deliveryFee ?? 0);
    const credit = Math.min(ti.finalOfferAmount ?? 0, gross);
    approvedCredit = credit;
    ti = {
      ...ti,
      status: "Credit Applied",
      creditAppliedAmount: credit,
      creditAppliedAt: now,
      creditAppliedBy: "Local Preview Admin",
      updatedAt: now,
    };
    const nextFin = computeOrderFinancials({
      subtotal: order.subtotal,
      discountAmount: order.discountAmount ?? 0,
      deliveryFee: order.deliveryFee,
      approvedTradeInCredit: credit,
      amountPaid: order.amountPaid ?? 0,
    });
    events.push(
      makeEvent(
        order.id,
        order.referenceNumber,
        "credit_applied",
        "Trade-In Credit Applied",
        `Approved trade-in credit of GHS ${credit.toLocaleString()} applied to order. Remaining customer balance: GHS ${nextFin.outstandingBalance.toLocaleString()}.`,
        "admin",
        "Local Preview Admin",
        true
      )
    );
  } else if (action === "set_status") {
    const nextStatus = String(payload.status || "") as OrderTradeInRecord["status"];
    if (nextStatus === "Completed" && ti.status !== "Credit Applied") {
      throw new Error("Trade-in can only be marked Completed after credit has been applied.");
    }
    ti = {
      ...ti,
      status: nextStatus,
      internalInspectionNotes:
        payload.internal_inspection_notes !== undefined ? String(payload.internal_inspection_notes) : ti.internalInspectionNotes,
      updatedAt: now,
    };
    events.push(
      makeEvent(order.id, order.referenceNumber, "trade_in_status_updated", `Trade-In Status: ${nextStatus}`, `Trade-in status updated to ${nextStatus}.`, "admin", "Local Preview Admin", true)
    );
  }

  const financials = computeOrderFinancials({
    subtotal: order.subtotal,
    discountAmount: order.discountAmount ?? 0,
    deliveryFee: order.deliveryFee,
    approvedTradeInCredit: approvedCredit,
    amountPaid: order.amountPaid ?? 0,
  });

  // NEVER auto-mark paymentStatus as Paid when applying trade-in credit!
  const nextOrder: StoredOrderRequest = {
    ...order,
    approvedTradeInCredit: approvedCredit,
    total: financials.finalOrderAmount,
    financials,
    tradeIn: ti,
    activityEvents: events,
    updatedAt: now,
  };
  orders[idx] = nextOrder;
  writeLocalOrders(orders);
  return nextOrder;
}
