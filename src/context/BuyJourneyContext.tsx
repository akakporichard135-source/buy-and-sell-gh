import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isOthersProduct } from "../catalog/catalogueDiscovery";
import { familyMatchesProduct, productBuyPath, type ProductFamilyKey } from "../catalog/productExperience";
import {
  createDefaultTradeInDraft,
  saveTrackedOrderCredential,
  validateCheckoutTradeInDraft,
  type TradeInValidationErrors,
} from "../orders/orderWorkflow";
import {
  ORDER_SUCCESS_STORAGE_KEY,
  type CheckoutTradeInDraft,
  type FulfilmentType,
  type OrderCustomerDetails,
  type StoredOrderRequest,
  type TradeInAccessory,
} from "../types/order";
import type { CartItem, Product, ProductVariant } from "../types/product";
import { buildOrderRequestPayload, buildOrderSubmissionInput, generateSubmissionToken, submitOrderRequest } from "../utils/orders";
import { cartItemKey } from "./cartOperations";
import { useCart } from "./CartContext";

export type GhanaPaymentPreference = "momo" | "pickup" | "delivery";

export interface CustomerDraft {
  fullName: string;
  whatsapp: string;
  email: string;
  fulfilmentType: FulfilmentType;
  paymentPreference: GhanaPaymentPreference;
  region: string;
  city: string;
  deliveryAddress: string;
  additionalNote: string;
}

type CustomerField = keyof CustomerDraft;
type CustomerErrors = Partial<Record<CustomerField | "quantity", string>>;

interface BuyJourneyValue {
  customer: CustomerDraft;
  errors: CustomerErrors;
  tradeIn: CheckoutTradeInDraft;
  tradeInErrors: TradeInValidationErrors;
  toggleTradeIn: (enabled: boolean) => void;
  updateTradeIn: <K extends keyof CheckoutTradeInDraft>(field: K, value: CheckoutTradeInDraft[K]) => void;
  toggleTradeInAccessory: (accessory: TradeInAccessory) => void;
  syncTradeInDraft: (patch: Partial<CheckoutTradeInDraft>) => void;
  resetTradeIn: () => void;
  quantity: number;
  setQuantity: (quantity: number) => void;
  updateCustomer: <K extends CustomerField>(field: K, value: CustomerDraft[K]) => void;
  bagOpen: boolean;
  openBag: () => void;
  closeBag: () => void;
  editingItem: CartItem | null;
  beginEdit: (item: CartItem) => void;
  addConfiguredItem: (product: Product, storage: string, color: string, variant?: ProductVariant, imageSrc?: string, options?: Record<string, string>) => boolean;
  placingOrder: boolean;
  orderError: string;
  placeOrder: () => Promise<void>;
}

const DRAFT_KEY = "buyandsell-gh-customer-draft";
const TRADE_IN_DRAFT_KEY = "buyandsell-gh-tradein-draft";
const DEFAULT_GHANA_REGION = "Greater Accra";
const initialCustomer: CustomerDraft = {
  fullName: "",
  whatsapp: "",
  email: "",
  fulfilmentType: "pickup",
  paymentPreference: "pickup",
  region: DEFAULT_GHANA_REGION,
  city: "",
  deliveryAddress: "",
  additionalNote: "",
};
const phonePattern = /^(?:\+?233|0)[25]\d{8}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const BuyJourneyContext = createContext<BuyJourneyValue | null>(null);

function resolvePaymentPreference(
  raw: unknown,
  fulfilment: FulfilmentType
): GhanaPaymentPreference {
  if (raw === "momo") return "momo";
  if (raw === "pickup" && fulfilment === "pickup") return "pickup";
  if (raw === "delivery" && fulfilment === "delivery") return "delivery";
  return fulfilment === "pickup" ? "pickup" : "momo";
}

function readCustomerDraft(): CustomerDraft {
  try {
    const stored = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (!stored || typeof stored !== "object") return initialCustomer;
    const fulfilmentType: FulfilmentType = stored.fulfilmentType === "delivery" ? "delivery" : "pickup";
    return {
      fullName: typeof stored.fullName === "string" ? stored.fullName : "",
      whatsapp: typeof stored.whatsapp === "string" ? stored.whatsapp : "",
      email: typeof stored.email === "string" ? stored.email : "",
      fulfilmentType,
      paymentPreference: resolvePaymentPreference(stored.paymentPreference, fulfilmentType),
      region:
        typeof stored.region === "string" && stored.region.trim()
          ? stored.region
          : DEFAULT_GHANA_REGION,
      city: typeof stored.city === "string" ? stored.city : "",
      deliveryAddress: typeof stored.deliveryAddress === "string" ? stored.deliveryAddress : "",
      additionalNote: typeof stored.additionalNote === "string" ? stored.additionalNote : "",
    };
  } catch {
    return initialCustomer;
  }
}

function readTradeInDraft(): CheckoutTradeInDraft {
  const base = createDefaultTradeInDraft();
  try {
    const stored = JSON.parse(sessionStorage.getItem(TRADE_IN_DRAFT_KEY) || "null");
    if (!stored || typeof stored !== "object") return base;
    return {
      ...base,
      ...stored,
      enabled: Boolean(stored.enabled),
      declaredAccessories: Array.isArray(stored.declaredAccessories) ? stored.declaredAccessories : [],
      customerDeclarationAccepted: Boolean(stored.customerDeclarationAccepted),
    };
  } catch {
    return base;
  }
}

export function cleanCustomerPhone(value: string): string {
  return value.replace(/[\s-]/g, "").trim();
}

export function validateCustomerDraft(customer: CustomerDraft, quantity: number): CustomerErrors {
  const errors: CustomerErrors = {};
  if (!(customer.fullName ?? "").trim()) errors.fullName = "Enter your full name.";
  else if ((customer.fullName ?? "").trim().length > 120) errors.fullName = "Keep your name under 120 characters.";
  if (!phonePattern.test(cleanCustomerPhone(customer.whatsapp ?? ""))) errors.whatsapp = "Enter a valid Ghana WhatsApp number.";
  const trimmedEmail = (customer.email ?? "").trim();
  if (trimmedEmail && (trimmedEmail.length > 160 || !emailPattern.test(trimmedEmail))) {
    errors.email = "Enter a valid email address or leave this field blank.";
  }
  if (customer.fulfilmentType === "delivery") {
    if (!(customer.region || DEFAULT_GHANA_REGION).trim()) errors.region = "Enter your region.";
    if (!(customer.city ?? "").trim()) errors.city = "Enter your city or area.";
    if (!(customer.deliveryAddress ?? "").trim()) errors.deliveryAddress = "Enter your delivery address.";
  }
  if ((customer.additionalNote ?? "").trim().length > 2000) errors.additionalNote = "Keep notes under 2,000 characters.";
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) errors.quantity = "Choose a quantity from 1 to 999.";
  return errors;
}

export function customerDraftToOrderDetails(customer: CustomerDraft): OrderCustomerDetails {
  const whatsapp = cleanCustomerPhone(customer.whatsapp ?? "");
  const resolvedRegion = (customer.region || DEFAULT_GHANA_REGION).trim();
  const paymentPref = resolvePaymentPreference(customer.paymentPreference, customer.fulfilmentType);
  const preferredPaymentMethod: OrderCustomerDetails["preferredPaymentMethod"] =
    paymentPref === "pickup" ? "Pay on Pickup" : "Mobile Money on Confirmation";

  const baseNote = (customer.additionalNote ?? "").trim();
  const podTag = "[Payment Arrangement: Pay on Delivery — Cash or Mobile Money upon inspection]";
  const finalNote =
    paymentPref === "delivery"
      ? baseNote
        ? baseNote.includes("Pay on Delivery")
          ? baseNote
          : `${baseNote}\n${podTag}`
        : podTag
      : baseNote || undefined;

  return {
    fullName: (customer.fullName ?? "").trim(),
    phone: whatsapp,
    whatsapp,
    email: (customer.email ?? "").trim() || undefined,
    fulfilmentType: customer.fulfilmentType,
    region: customer.fulfilmentType === "delivery" ? resolvedRegion : undefined,
    city: customer.fulfilmentType === "delivery" ? (customer.city ?? "").trim() : undefined,
    deliveryAddress: customer.fulfilmentType === "delivery" ? (customer.deliveryAddress ?? "").trim() : undefined,
    preferredPaymentMethod,
    additionalNote: finalNote,
  };
}

function buyPathForProduct(product: Product): string {
  if (isOthersProduct(product)) {
    return `/product/${product.slug}`;
  }
  const families: ProductFamilyKey[] = ["iphone", "mac", "ipad", "watch", "airpods", "accessories"];
  const family = families.find((candidate) => familyMatchesProduct(product, candidate)) ?? "accessories";
  return productBuyPath(family, product.slug);
}

function cartEditKey(item: CartItem): string {
  return JSON.stringify([item.product.slug, item.storage, item.color, item.variantId ?? ""]);
}

export function BuyJourneyProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { items, effectiveItems, discountAmount, promotionResult, addItem, replaceItem, clearCart, dismissToast } = useCart();
  const [customer, setCustomer] = useState<CustomerDraft>(readCustomerDraft);
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [tradeIn, setTradeIn] = useState<CheckoutTradeInDraft>(readTradeInDraft);
  const [tradeInErrors, setTradeInErrors] = useState<TradeInValidationErrors>({});
  const [quantity, setQuantity] = useState(1);
  const [bagOpen, setBagOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const submissionToken = useRef(generateSubmissionToken());
  const submissionInFlight = useRef(false);
  const openBag = useCallback(() => setBagOpen(true), []);
  const closeBag = useCallback(() => setBagOpen(false), []);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(customer));
    } catch {
      // The draft remains available in memory when session storage is unavailable.
    }
  }, [customer]);

  useEffect(() => {
    try {
      sessionStorage.setItem(TRADE_IN_DRAFT_KEY, JSON.stringify(tradeIn));
    } catch {
      // Trade-in draft remains in memory.
    }
  }, [tradeIn]);

  const editingItem = useMemo(() => items.find((item) => cartEditKey(item) === editingKey || cartItemKey(item) === editingKey) ?? null, [editingKey, items]);

  const updateCustomer: BuyJourneyValue["updateCustomer"] = (field, value) => {
    setCustomer((current) => {
      const next: CustomerDraft = {
        ...current,
        [field]: value,
        ...(field === "fulfilmentType" && value === "delivery" && !current.region.trim()
          ? { region: DEFAULT_GHANA_REGION }
          : {}),
      };
      if (field === "fulfilmentType") {
        const nextFulfilment = value as FulfilmentType;
        next.paymentPreference = resolvePaymentPreference(current.paymentPreference, nextFulfilment);
      }
      return next;
    });
    setErrors((current) => ({ ...current, [field]: undefined }));
    setOrderError("");
  };

  const toggleTradeIn = useCallback((enabled: boolean) => {
    setTradeIn((current) => ({ ...current, enabled }));
    if (!enabled) setTradeInErrors({});
    setOrderError("");
  }, []);

  const updateTradeIn: BuyJourneyValue["updateTradeIn"] = (field, value) => {
    setTradeIn((current) => ({ ...current, [field]: value }));
    setTradeInErrors((current) => ({ ...current, [field]: undefined }));
    setOrderError("");
  };

  const toggleTradeInAccessory = useCallback((accessory: TradeInAccessory) => {
    setTradeIn((current) => {
      const exists = current.declaredAccessories.includes(accessory);
      const nextAccessories = exists
        ? current.declaredAccessories.filter((item) => item !== accessory)
        : [...current.declaredAccessories, accessory];
      return { ...current, declaredAccessories: nextAccessories };
    });
  }, []);

  const syncTradeInDraft = useCallback((patch: Partial<CheckoutTradeInDraft>) => {
    setTradeIn((current) => ({ ...current, ...patch }));
    setTradeInErrors({});
    setOrderError("");
  }, []);

  const resetTradeIn = useCallback(() => {
    setTradeIn(createDefaultTradeInDraft());
    setTradeInErrors({});
  }, []);

  const requireCustomer = (requestedQuantity: number) => {
    const nextErrors = validateCustomerDraft(customer, requestedQuantity);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) return true;
    const errorTarget = document.getElementById("checkout-customer-details") || document.getElementById("buy-customer-details");
    errorTarget?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center",
    });
    return false;
  };

  const requireTradeIn = () => {
    if (!tradeIn.enabled) {
      setTradeInErrors({});
      return true;
    }
    const nextErrors = validateCheckoutTradeInDraft(tradeIn);
    setTradeInErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) return true;
    const errorTarget = document.getElementById("checkout-trade-in-section");
    errorTarget?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center",
    });
    return false;
  };

  const addConfiguredItem: BuyJourneyValue["addConfiguredItem"] = (product, storage, color, variant, imageSrc, options) => {
    let added = false;
    if (editingItem && editingKey) {
      added = replaceItem(cartItemKey(editingItem), product, storage, color, quantity, variant, imageSrc, options);
      if (!added) {
        added = addItem(product, storage, color, quantity, variant, imageSrc, options);
      }
    } else {
      added = addItem(product, storage, color, quantity, variant, imageSrc, options);
    }
    if (added) {
      if (options?.tradeIn === "Yes") {
        setTradeIn((current) => ({ ...current, enabled: true }));
      }
      dismissToast();
      setEditingKey(null);
      setQuantity(1);
      setOrderError("");
      setBagOpen(true);
    }
    return added;
  };

  const beginEdit = (item: CartItem) => {
    dismissToast();
    setEditingKey(cartEditKey(item));
    setQuantity(item.quantity);
    setBagOpen(false);
    navigate(buyPathForProduct(item.product));
  };

  const placeOrder = async () => {
    if (submissionInFlight.current || items.length === 0) return;
    const customerValid = requireCustomer(1);
    const tradeInValid = requireTradeIn();
    if (!customerValid) {
      setOrderError("Please provide your contact and delivery details to submit your order request.");
      return;
    }
    if (!tradeInValid) {
      setOrderError("Please complete the required trade-in device details and inspection declaration.");
      return;
    }
    submissionInFlight.current = true;
    setPlacingOrder(true);
    setOrderError("");
    const details = customerDraftToOrderDetails(customer);
    const primaryPromo = promotionResult.appliedCampaigns[0] ?? null;
    const promoSnapshot = primaryPromo
      ? {
          id: primaryPromo.id,
          title: primaryPromo.title,
          type: primaryPromo.promotionType,
          discount: discountAmount,
          giftProductName: primaryPromo.giftProductName ?? undefined,
          giftQuantity: promotionResult.freeGifts[0]?.quantity ?? undefined,
        }
      : null;

    const activeTradeIn = tradeIn.enabled ? tradeIn : null;

    const preview = buildOrderRequestPayload(
      effectiveItems,
      details,
      undefined,
      discountAmount,
      promoSnapshot,
      activeTradeIn
    );
    const input = buildOrderSubmissionInput(
      effectiveItems,
      details,
      submissionToken.current,
      primaryPromo?.id,
      activeTradeIn
    );
    const result = await submitOrderRequest(preview, input);
    setPlacingOrder(false);
    submissionInFlight.current = false;
    if (result.status === "failed") {
      setOrderError(result.message);
      return;
    }
    const order: StoredOrderRequest = result.order;
    try {
      sessionStorage.setItem(ORDER_SUCCESS_STORAGE_KEY, JSON.stringify(order));
      sessionStorage.removeItem(DRAFT_KEY);
      sessionStorage.removeItem(TRADE_IN_DRAFT_KEY);
    } catch {
      // Router state still carries the saved order confirmation.
    }
    if (order.trackingToken) {
      saveTrackedOrderCredential({
        referenceNumber: order.referenceNumber,
        trackingToken: order.trackingToken,
        orderType: order.orderType ?? (order.tradeIn ? "trade_in" : "regular"),
        total: order.total,
        createdAt: order.createdAt,
        itemSummary: order.items.map((item) => `${item.productName} ×${item.quantity}`).join(", "),
      });
    }
    clearCart();
    setCustomer(initialCustomer);
    setTradeIn(createDefaultTradeInDraft());
    setTradeInErrors({});
    setBagOpen(false);
    submissionToken.current = generateSubmissionToken();
    // Customer stays cleanly on Buy & Sell GH — NO automatic WhatsApp popup or redirect!
    navigate(`/order-success/${order.referenceNumber}`, { replace: true, state: { order } });
  };

  return (
    <BuyJourneyContext.Provider
      value={{
        customer,
        errors,
        tradeIn,
        tradeInErrors,
        toggleTradeIn,
        updateTradeIn,
        toggleTradeInAccessory,
        syncTradeInDraft,
        resetTradeIn,
        quantity,
        setQuantity,
        updateCustomer,
        bagOpen,
        openBag,
        closeBag,
        editingItem,
        beginEdit,
        addConfiguredItem,
        placingOrder,
        orderError,
        placeOrder,
      }}
    >
      {children}
    </BuyJourneyContext.Provider>
  );
}

export function useBuyJourney(): BuyJourneyValue {
  const value = useContext(BuyJourneyContext);
  if (!value) throw new Error("useBuyJourney must be used inside BuyJourneyProvider");
  return value;
}
