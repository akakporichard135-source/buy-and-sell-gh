import type { CartItem } from "./product";
import { resolveCartItemThumbnail } from "../utils/cartThumbnail";
import { formatRegionOfSaleLabel, formatSimConfigurationLabel } from "../catalog/variantHardwareMetadata";

export const ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Preparing for Dispatch",
  "Ready for Pickup",
  "Out for Delivery",
  "Delivered",
  "Collected",
  "Cancelled",
] as const;

export const PAYMENT_STATUSES = ["Unpaid", "Pending", "Paid", "Failed", "Refunded"] as const;

export const REFUND_STATUSES = ["None", "Pending Refund", "Partially Refunded", "Refunded"] as const;

export const PAYMENT_METHODS = ["Pay on Pickup", "Mobile Money on Confirmation", "Bank Transfer on Confirmation"] as const;

export const ORDER_TYPES = ["regular", "trade_in"] as const;

export const TRADE_IN_STATUSES = [
  "Submitted",
  "Pending Review",
  "Inspection Scheduled",
  "Inspection in Progress",
  "Additional Information Required",
  "Inspection Completed",
  "Offer Sent",
  "Accepted",
  "Declined",
  "Awaiting Device Handover",
  "Device Received",
  "Credit Applied",
  "Completed",
  "Rejected",
  "Cancelled",
] as const;

export const TRADE_IN_DEVICE_CATEGORIES = [
  "iPhone",
  "Samsung Phone",
  "Other Android Phone",
  "MacBook",
  "iPad",
  "Apple Watch",
  "Other Electronics",
] as const;

export const TRADE_IN_OVERALL_CONDITIONS = ["Excellent", "Good", "Fair", "Damaged"] as const;

export const TRADE_IN_ACCESSORIES = ["Original Box", "Charger", "Cable", "Other"] as const;

export const TRADE_IN_INSPECTION_ARRANGEMENTS = ["store_visit", "appointment_request"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type OrderType = (typeof ORDER_TYPES)[number];
export type TradeInStatus = (typeof TRADE_IN_STATUSES)[number];
export type TradeInDeviceCategory = (typeof TRADE_IN_DEVICE_CATEGORIES)[number];
export type TradeInOverallCondition = (typeof TRADE_IN_OVERALL_CONDITIONS)[number];
export type TradeInAccessory = (typeof TRADE_IN_ACCESSORIES)[number];
export type TradeInInspectionArrangement = (typeof TRADE_IN_INSPECTION_ARRANGEMENTS)[number];
export type FulfilmentType = "pickup" | "delivery";
export const ORDER_SUCCESS_STORAGE_KEY = "buyandsell-gh-last-order";
export const TRACKED_ORDERS_STORAGE_KEY = "buyandsell-gh-tracked-orders";

export interface CheckoutTradeInDraft {
  enabled: boolean;
  deviceCategory: TradeInDeviceCategory;
  deviceBrand: string;
  deviceModel: string;
  deviceStorage: string;
  deviceColour: string;
  deviceYearOrGeneration: string;
  declaredOverallCondition: TradeInOverallCondition;
  declaredScreenCondition: string;
  declaredBodyCondition: string;
  declaredPowersOn: boolean;
  declaredTouchscreenWorks: boolean;
  declaredCamerasWork: boolean;
  declaredSpeakersButtonsWork: boolean;
  declaredChargingPortWorks: boolean;
  declaredKnownFaults: string;
  declaredRepaired: boolean;
  declaredRepairDetails: string;
  declaredWaterDamage: boolean;
  declaredBatteryHealth: string;
  declaredAccessories: TradeInAccessory[];
  declaredOtherAccessories: string;
  inspectionArrangement: TradeInInspectionArrangement;
  requestedAppointmentNote: string;
  customerDeclarationAccepted: boolean;
}

export interface OrderTradeInRecord {
  id: string;
  orderId?: string;
  tradeInReference: string;
  status: TradeInStatus;
  deviceCategory: TradeInDeviceCategory;
  deviceBrand: string;
  deviceModel: string;
  deviceStorage?: string | null;
  deviceColour?: string | null;
  deviceYearOrGeneration?: string | null;
  declaredOverallCondition: TradeInOverallCondition;
  declaredScreenCondition: string;
  declaredBodyCondition: string;
  declaredPowersOn: boolean;
  declaredTouchscreenWorks: boolean;
  declaredCamerasWork: boolean;
  declaredSpeakersButtonsWork: boolean;
  declaredChargingPortWorks: boolean;
  declaredKnownFaults?: string | null;
  declaredRepaired: boolean;
  declaredRepairDetails?: string | null;
  declaredWaterDamage: boolean;
  declaredBatteryHealth?: string | null;
  declaredAccessories: string[];
  declaredOtherAccessories?: string | null;
  inspectionArrangement: TradeInInspectionArrangement;
  requestedAppointmentNote?: string | null;
  customerDeclarationAccepted?: boolean;
  customerDeclaredAt?: string | null;
  inspectionLocation: string;
  inspectionScheduledAt?: string | null;
  clarificationRequestNote?: string | null;
  verifiedModel?: string | null;
  verifiedStorage?: string | null;
  verifiedOverallCondition?: TradeInOverallCondition | null;
  verifiedScreenCondition?: string | null;
  verifiedBodyCondition?: string | null;
  verifiedBatteryHealth?: string | null;
  verifiedPowerAndFunctionality?: string | null;
  verifiedCameras?: string | null;
  verifiedSpeakers?: string | null;
  verifiedButtons?: string | null;
  verifiedCharging?: string | null;
  verifiedConnectivity?: string | null;
  verifiedRepairs?: string | null;
  verifiedWaterDamage?: string | null;
  verifiedOtherFaults?: string | null;
  verifiedAccessories?: string[];
  verifiedFindMyOff?: boolean | null;
  verifiedActivationLockClear?: boolean | null;
  conditionDiscrepancies?: string | null;
  inspectorName?: string | null;
  inspectorUserId?: string | null;
  inspectedAt?: string | null;
  internalInspectionNotes?: string | null;
  preliminaryEstimate?: number | null;
  finalOfferAmount?: number | null;
  offerNotes?: string | null;
  offerSentAt?: string | null;
  offerExpiresAt?: string | null;
  customerDecision?: "accepted" | "declined" | null;
  customerDecisionAt?: string | null;
  customerDecisionNote?: string | null;
  handoverReceivedAt?: string | null;
  handoverReceivedBy?: string | null;
  handoverConditionAtReceipt?: string | null;
  handoverReference?: string | null;
  creditAppliedAmount: number;
  creditAppliedAt?: string | null;
  creditAppliedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderRiderDetails {
  name: string;
  phone: string;
  deliveryNote?: string | null;
  assignedAt?: string | null;
  assignedBy?: string | null;
}

export interface OrderActivityEvent {
  id: string;
  orderId?: string;
  referenceNumber?: string;
  eventType: string;
  title: string;
  description?: string | null;
  actorType: "customer" | "admin" | "system";
  actorName?: string | null;
  actorId?: string | null;
  visibleToCustomer: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface OrderFinancialSummary {
  productSubtotal: number;
  discountAmount: number;
  deliveryFee: number;
  deliveryFeePending: boolean;
  approvedTradeInCredit: number;
  finalOrderAmount: number;
  amountPaid: number;
  outstandingBalance: number;
}

export interface OrderCustomerDetails {
  fullName: string;
  phone: string;
  whatsapp: string;
  email?: string;
  fulfilmentType: FulfilmentType;
  region?: string;
  city?: string;
  deliveryAddress?: string;
  landmark?: string;
  deliveryNotes?: string;
  preferredPaymentMethod: PaymentMethod;
  additionalNote?: string;
}

export interface OrderRequestItem {
  productId: string;
  productSlug: string;
  productName: string;
  productImage: string;
  storage: string;
  colour: string;
  condition: string;
  variantId?: string;
  specifications?: Record<string, string>;
  includedItems?: string[];
  batteryHealth?: string;
  warranty?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  isFreeGift?: boolean;
  promotionalDiscount?: number;
  appliedPromotionId?: string;
  qualifyingProductId?: string;
}

export interface OrderRequestPayload {
  referenceNumber: string;
  trackingToken?: string | null;
  orderType?: OrderType;
  customer: OrderCustomerDetails;
  items: OrderRequestItem[];
  subtotal: number;
  discountAmount?: number;
  deliveryFee: number | null;
  approvedTradeInCredit?: number;
  total: number;
  amountPaid?: number;
  paymentReference?: string | null;
  refundStatus?: RefundStatus;
  expectedDeliveryNote?: string | null;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  adminNote: string;
  appliedPromotionId?: string | null;
  promotionSnapshot?: {
    id: string;
    title: string;
    type: string;
    discount?: number;
    giftProductName?: string;
    giftQuantity?: number;
  } | null;
  rider?: OrderRiderDetails | null;
  tradeIn?: OrderTradeInRecord | null;
  activityEvents?: OrderActivityEvent[];
  financials?: OrderFinancialSummary;
  createdAt: string;
}

export interface StoredOrderRequest extends OrderRequestPayload {
  id: string;
  updatedAt?: string;
  archivedAt?: string | null;
  archivedBy?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
}

export interface OrderSubmissionInput {
  submissionToken: string;
  customer: OrderCustomerDetails;
  promotionId?: string;
  tradeIn?: CheckoutTradeInDraft | null;
  items: Array<{
    productId: string;
    productSlug: string;
    productName?: string;
    selectedStorage: string;
    selectedColour: string;
    quantity: number;
    variantId?: string;
    specifications?: Record<string, string>;
    isFreeGift?: boolean;
    promotionalDiscount?: number;
    appliedPromotionId?: string;
    qualifyingProductId?: string;
  }>;
}

export const cartItemsToOrderItems = (items: CartItem[]): OrderRequestItem[] =>
  items.map((item) => {
    const resolvedImageSrc = resolveCartItemThumbnail(item);
    const unitPrice =
      (item as any).isFreeGift
        ? 0
        : typeof item.configuredPrice === "number" && item.configuredPrice > 0
        ? item.configuredPrice
        : item.product.price;
    const discount = (item as any).promotionalDiscount || 0;
    const effectiveUnitPrice = Math.max(0, unitPrice - discount);
    return {
      productId: item.product.id,
      productSlug: item.product.slug,
      productName: item.variantTitle ?? item.product.name,
      productImage: resolvedImageSrc,
      storage: item.storage,
      colour: item.color,
      condition: item.selectedCondition ?? item.product.condition,
      variantId: item.variantId,
      specifications: item.conditionLane
        ? {
            ...(item.options ?? {}),
            conditionLane: item.conditionLane,
            selectedCondition: item.selectedCondition ?? item.product.condition,
            condition: item.selectedCondition ?? item.product.condition,
          }
        : item.variantId
          ? { ...(item.options ?? {}), condition: item.selectedCondition ?? item.product.condition }
          : item.options,
      includedItems: item.product.includedItems,
      batteryHealth: item.product.batteryHealth,
      warranty: item.product.warranty ?? item.product.warrantyInfo,
      quantity: item.quantity,
      unitPrice,
      lineTotal: effectiveUnitPrice * item.quantity,
      isFreeGift: Boolean((item as any).isFreeGift),
      promotionalDiscount: discount,
      appliedPromotionId: (item as any).appliedPromotionId,
      qualifyingProductId: (item as any).qualifyingProductId,
    };
  });

export const ORDER_SPEC_LABELS: Record<string, string> = {
  screenSize: "Display",
  caseSize: "Case Size",
  chip: "Chip",
  memory: "Memory",
  connectivity: "Connectivity",
  appleModelIdentifier: "Apple model identifier",
  regionOfSale: "Region of sale",
  simConfiguration: "SIM configuration",
  simConfigurationDescription: "Verified SIM details",
  bandStyle: "Band",
  bandColor: "Band Colour",
  bandSize: "Band Size",
  tradeIn: "Trade-In",
};

const ORDER_SPEC_SKIP = new Set([
  "storage",
  "color",
  "finish",
  "model",
  "condition",
  "conditionlane",
  "selectedcondition",
  "simconfigurationdescription",
]);

/**
 * Formats rich configured hardware specs (chip, RAM, display/case size, connectivity,
 * SIM configuration, region, watch band, trade-in) into a clean human-readable block persisted alongside the order
 * without requiring destructive database schema changes.
 */
export function formatOrderConfigurationSummary(
  items: OrderSubmissionInput["items"]
): string {
  const lines: string[] = [];
  items.forEach((item, index) => {
    const simDesc = item.specifications?.simConfigurationDescription;
    const entries = Object.entries(item.specifications ?? {}).filter(([key, val]) => {
      if (!val || !val.trim()) return false;
      const lower = key.toLowerCase();
      if (ORDER_SPEC_SKIP.has(lower)) return false;
      if (lower === "tradein" && val.trim().toLowerCase() === "no") return false;
      return true;
    });
    if (entries.length === 0) return;
    const formatted = entries
      .map(([k, v]) => {
        const displayValue =
          k === "simConfiguration"
            ? formatSimConfigurationLabel(v, simDesc)
            : k === "regionOfSale"
              ? formatRegionOfSaleLabel(v)
              : v.trim();
        return `${ORDER_SPEC_LABELS[k] || k}: ${displayValue}`;
      })
      .join(", ");
    const label = item.productName || item.productSlug;
    lines.push(`${index + 1}. ${label} (${item.selectedColour}): ${formatted}`);
  });
  if (lines.length === 0) return "";
  return `[Configured Specs]\n${lines.join("\n")}`;
}

export function isTestOrder(order: StoredOrderRequest | OrderRequestPayload): boolean {
  const name = (order.customer.fullName || "").toLowerCase();
  const email = (order.customer.email || "").toLowerCase();
  const phone = (order.customer.phone || "").replace(/[^0-9]/g, "");
  const note = (order.customer.additionalNote || "").toLowerCase();

  return (
    name.includes("verification bot") ||
    name.includes("tamper test") ||
    name.includes("security test") ||
    name.includes("bsg test") ||
    name.includes("test customer") ||
    name.includes("do not process") ||
    email.includes("@test.local") ||
    email.includes("verify@") ||
    email.includes("tamper@") ||
    phone === "233240000000" ||
    phone === "233240001122" ||
    note.includes("test order") ||
    note.includes("do not process")
  );
}
