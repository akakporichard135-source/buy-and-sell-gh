import { submitOrderToSupabase } from "../orders/supabaseOrderRepository";
import { computeOrderFinancials } from "../orders/orderWorkflow";
import { isLocalOrderPreviewEnabled, localPreviewSubmitOrder } from "../orders/localOrderPreviewStore";
import type {
  CheckoutTradeInDraft,
  OrderCustomerDetails,
  OrderRequestPayload,
  OrderSubmissionInput,
  StoredOrderRequest,
} from "../types/order";
import { cartItemsToOrderItems, formatOrderConfigurationSummary } from "../types/order";
import type { CartItem } from "../types/product";

export { formatOrderConfigurationSummary };

export type OrderSubmissionResult =
  | { status: "saved"; order: StoredOrderRequest }
  | { status: "failed"; message: string; order: OrderRequestPayload };

export const generateOrderReference = (date = new Date()) => {
  const stamp = date.toISOString().slice(2, 10).replace(/-/g, "");
  const random = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `BSG-${stamp}-${random}`;
};

export const generateSubmissionToken = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `submission-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export const buildOrderRequestPayload = (
  items: CartItem[],
  customer: OrderCustomerDetails,
  referenceNumber = generateOrderReference(),
  discountAmount = 0,
  promotionSnapshot: OrderRequestPayload["promotionSnapshot"] = null,
  tradeIn: CheckoutTradeInDraft | null = null,
): OrderRequestPayload => {
  const orderItems = cartItemsToOrderItems(items);
  const rawSubtotal = orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const financials = computeOrderFinancials({
    subtotal: rawSubtotal,
    discountAmount,
    deliveryFee: null,
    approvedTradeInCredit: 0,
    amountPaid: 0,
  });

  return {
    referenceNumber,
    orderType: tradeIn?.enabled ? "trade_in" : "regular",
    customer,
    items: orderItems,
    subtotal: financials.productSubtotal,
    discountAmount: financials.discountAmount,
    deliveryFee: null,
    approvedTradeInCredit: 0,
    total: financials.finalOrderAmount,
    amountPaid: 0,
    paymentReference: null,
    refundStatus: "None",
    paymentStatus: "Unpaid",
    status: "Pending",
    adminNote: "",
    appliedPromotionId: promotionSnapshot?.id ?? null,
    promotionSnapshot,
    financials,
    createdAt: new Date().toISOString(),
  };
};

export const buildOrderSubmissionInput = (
  items: CartItem[],
  customer: OrderCustomerDetails,
  submissionToken: string,
  promotionId?: string,
  tradeIn: CheckoutTradeInDraft | null = null,
): OrderSubmissionInput => ({
  submissionToken,
  customer,
  promotionId,
  tradeIn: tradeIn?.enabled ? tradeIn : null,
  items: items.map((item) => ({
    productId: item.product.id,
    productSlug: item.product.slug,
    productName: item.variantTitle ?? item.product.name,
    selectedStorage: item.storage,
    selectedColour: item.color,
    quantity: item.quantity,
    variantId: item.variantId,
    specifications: item.options,
    isFreeGift: Boolean((item as any).isFreeGift),
    promotionalDiscount: (item as any).promotionalDiscount || 0,
    appliedPromotionId: (item as any).appliedPromotionId,
    qualifyingProductId: (item as any).qualifyingProductId,
  })),
});

const orderConfigurationFingerprint = (configuration?: Record<string, string>) =>
  JSON.stringify(Object.entries(configuration ?? {}).sort(([left], [right]) => left.localeCompare(right)));

export const submitOrderRequest = async (
  order: OrderRequestPayload,
  input: OrderSubmissionInput,
): Promise<OrderSubmissionResult> => {
  try {
    const saved = isLocalOrderPreviewEnabled()
      ? localPreviewSubmitOrder(input, order.items, order.subtotal, order.discountAmount ?? 0)
      : await submitOrderToSupabase(input);

    const usedPayloadIndices = new Set<number>();
    const enrichedItems = saved.items.map((savedItem, index) => {
      let matchedIndex = savedItem.variantId
        ? order.items.findIndex(
            (candidate, candidateIndex) =>
              !usedPayloadIndices.has(candidateIndex) &&
              candidate.variantId === savedItem.variantId &&
              Boolean(candidate.isFreeGift) === Boolean(savedItem.isFreeGift),
          )
        : -1;
      if (matchedIndex === -1) {
        matchedIndex = order.items.findIndex(
          (candidate, candidateIndex) =>
            !usedPayloadIndices.has(candidateIndex) &&
            (candidate.productId === savedItem.productId || candidate.productSlug === savedItem.productSlug) &&
            candidate.storage === savedItem.storage &&
            candidate.colour === savedItem.colour &&
            orderConfigurationFingerprint(candidate.specifications) === orderConfigurationFingerprint(savedItem.specifications) &&
            Boolean(candidate.isFreeGift) === Boolean(savedItem.isFreeGift),
        );
      }
      if (matchedIndex === -1 && index < order.items.length && !usedPayloadIndices.has(index)) {
        matchedIndex = index;
      }
      if (matchedIndex === -1) {
        matchedIndex = order.items.findIndex(
          (candidate, candidateIndex) =>
            !usedPayloadIndices.has(candidateIndex) &&
            (candidate.productId === savedItem.productId || candidate.productSlug === savedItem.productSlug),
        );
      }
      if (matchedIndex >= 0) {
        usedPayloadIndices.add(matchedIndex);
      }
      const matchingPayloadItem = matchedIndex >= 0 ? order.items[matchedIndex] : undefined;
      const quantity = savedItem.quantity || matchingPayloadItem?.quantity || 1;
      const isFreeGift = Boolean(savedItem.isFreeGift || matchingPayloadItem?.isFreeGift);
      const unitPrice = isFreeGift ? 0 : savedItem.unitPrice;
      return {
        ...savedItem,
        variantId: savedItem.variantId ?? matchingPayloadItem?.variantId,
        productSlug: matchingPayloadItem?.productSlug || savedItem.productSlug,
        productName: matchingPayloadItem?.productName || savedItem.productName,
        productImage: matchingPayloadItem?.productImage || savedItem.productImage || "",
        condition: matchingPayloadItem?.condition || savedItem.condition,
        specifications: savedItem.specifications ?? matchingPayloadItem?.specifications,
        includedItems: matchingPayloadItem?.includedItems ?? savedItem.includedItems,
        isFreeGift,
        promotionalDiscount: savedItem.promotionalDiscount ?? matchingPayloadItem?.promotionalDiscount,
        appliedPromotionId: savedItem.appliedPromotionId ?? matchingPayloadItem?.appliedPromotionId,
        qualifyingProductId: savedItem.qualifyingProductId ?? matchingPayloadItem?.qualifyingProductId,
        unitPrice,
        lineTotal: isFreeGift ? 0 : unitPrice * quantity,
      };
    });
    const rawSubtotal = enrichedItems.reduce(
      (sum, item) => sum + (item.isFreeGift ? 0 : item.lineTotal),
      0
    );
    const discountAmount = Math.max(
      0,
      Number.isFinite(saved.discountAmount) && (saved.discountAmount ?? 0) > 0
        ? saved.discountAmount!
        : order.discountAmount ?? 0
    );
    const financials = computeOrderFinancials({
      subtotal: Number.isFinite(saved.subtotal) && saved.subtotal > 0 ? saved.subtotal : rawSubtotal,
      discountAmount,
      deliveryFee: saved.deliveryFee,
      approvedTradeInCredit: saved.approvedTradeInCredit ?? 0,
      amountPaid: saved.amountPaid ?? 0,
    });
    return {
      status: "saved",
      order: {
        ...saved,
        orderType: input.tradeIn?.enabled ? "trade_in" : saved.orderType ?? "regular",
        items: enrichedItems,
        discountAmount: financials.discountAmount,
        appliedPromotionId: saved.appliedPromotionId ?? order.appliedPromotionId ?? null,
        promotionSnapshot: saved.promotionSnapshot ?? order.promotionSnapshot ?? null,
        subtotal: financials.productSubtotal,
        approvedTradeInCredit: financials.approvedTradeInCredit,
        amountPaid: financials.amountPaid,
        total: financials.finalOrderAmount,
        financials,
      },
    };
  } catch (failure) {
    return {
      status: "failed",
      order,
      message: orderSubmissionMessage(failure),
    };
  }
};

function orderSubmissionMessage(failure: unknown) {
  const message = failure instanceof Error ? failure.message.toLowerCase() : "";
  if (message.includes("stock") || message.includes("sold") || message.includes("available")) {
    return "One or more products are no longer available in the selected quantity. Review your cart or contact Buy & Sell GH.";
  }
  if (message.includes("storage") || message.includes("colour") || message.includes("color") || message.includes("variant")) {
    return "A selected product option is no longer available. Return to the product page and choose an available option.";
  }
  if (message.includes("trade-in") || message.includes("inspection") || message.includes("declaration")) {
    return failure instanceof Error ? failure.message : "Please review your trade-in details and try again.";
  }
  return "Your order request could not be submitted right now. Check your connection and try again. Your cart has not been cleared.";
}
