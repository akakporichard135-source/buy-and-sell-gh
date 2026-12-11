import type { CartItem } from "./product";
import { resolveCartItemThumbnail } from "../utils/cartThumbnail";

export const ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Ready for Pickup",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
] as const;

export const PAYMENT_STATUSES = ["Unpaid", "Pending", "Paid", "Failed", "Refunded"] as const;

export const PAYMENT_METHODS = ["Pay on Pickup", "Mobile Money on Confirmation", "Bank Transfer on Confirmation"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type FulfilmentType = "pickup" | "delivery";
export const ORDER_SUCCESS_STORAGE_KEY = "buyandsell-gh-last-order";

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
  customer: OrderCustomerDetails;
  items: OrderRequestItem[];
  subtotal: number;
  discountAmount?: number;
  deliveryFee: number | null;
  total: number;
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
      condition: item.product.condition,
      specifications: item.options,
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
  bandStyle: "Band",
  bandColor: "Band Colour",
  bandSize: "Band Size",
  tradeIn: "Trade-In",
};

const ORDER_SPEC_SKIP = new Set(["storage", "color", "finish", "model", "condition"]);

/**
 * Formats rich configured hardware specs (chip, RAM, display/case size, connectivity,
 * watch band, trade-in) into a clean human-readable block persisted alongside the order
 * without requiring destructive database schema changes.
 */
export function formatOrderConfigurationSummary(
  items: OrderSubmissionInput["items"]
): string {
  const lines: string[] = [];
  items.forEach((item, index) => {
    const entries = Object.entries(item.specifications ?? {}).filter(([key, val]) => {
      if (!val || !val.trim()) return false;
      const lower = key.toLowerCase();
      if (ORDER_SPEC_SKIP.has(lower)) return false;
      if (lower === "tradein" && val.trim().toLowerCase() === "no") return false;
      return true;
    });
    if (entries.length === 0) return;
    const formatted = entries
      .map(([k, v]) => `${ORDER_SPEC_LABELS[k] || k}: ${v.trim()}`)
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
