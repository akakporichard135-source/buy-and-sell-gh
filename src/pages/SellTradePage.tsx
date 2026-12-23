import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  Check,
  CheckCircle2,
  Lock,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { getEffectiveCondition, isUkUsedProduct } from "../catalog/shopClassification";
import { useCms } from "../cms/CmsContext";
import { SEO } from "../components/SEO";
import {
  MasterTradeInFormFields,
  TRADE_IN_FUNCTIONALITY_CHECKS,
} from "../components/tradein/MasterTradeInFormFields";
import { business } from "../config/business";
import { useBuyJourney } from "../context/BuyJourneyContext";
import { useCart } from "../context/CartContext";
import { cartItemKey, getItemEffectivePrice } from "../context/cartOperations";
import {
  createDefaultTradeInDraft,
  validateCheckoutTradeInDraft,
  type TradeInValidationErrors,
} from "../orders/orderWorkflow";
import { submitServiceRequest } from "../services/serviceRequestRepository";
import type { CheckoutTradeInDraft, TradeInAccessory } from "../types/order";
import { resolveCartItemThumbnail } from "../utils/cartThumbnail";
import { formatGhs } from "../utils/format";
import { normalizeDisplayColorName } from "../utils/productColors";
import { resolveCatalogueProductImage, resolveProductImage } from "../utils/productImages";
import { resolveConfiguredPrice, resolveStorefrontCardPrice } from "../utils/productPricing";
import {
  parseTradeInContext,
  type TradeInDesiredAction,
} from "../utils/tradeInLinks";
import { whatsappUrl } from "../utils/whatsapp";
import "../styles/apple-bag-checkout.css";
import "../styles/service-booking.css";

const PHONE_REGEX = /^\+?[0-9]{9,15}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/[\s()-]/g, "").trim();
}

function cleanText(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ").trim();
}

interface ContactErrors {
  fullName?: string;
  phone?: string;
  email?: string;
}

interface SubmittedTradeInReceipt {
  reference: string;
  customerName: string;
  phone: string;
  action: TradeInDesiredAction;
  deviceSummary: string;
  condition: string;
  inspectionSummary: string;
  targetProduct?: string;
  selectedPhotos?: string;
}

export function SellTradePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const entryContext = useMemo(() => parseTradeInContext(searchParams), [searchParams]);
  const { pages } = useCms();
  const { products } = useProductCatalog();
  const { effectiveItems, subtotal, rawSubtotal, discountAmount } = useCart();
  const { customer, updateCustomer, syncTradeInDraft } = useBuyJourney();
  const tradeInCms = pages?.tradeIn;

  // Customer contact details (pre-seeded from BuyJourneyContext if already entered)
  const [fullName, setFullName] = useState<string>(() => customer.fullName || "");
  const [phone, setPhone] = useState<string>(() => customer.whatsapp || "");
  const [email, setEmail] = useState<string>(() => customer.email || "");
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});

  // Trade-In purpose & target upgrade device
  const hasCartItems = effectiveItems.length > 0;
  const [desiredAction, setDesiredAction] = useState<TradeInDesiredAction>(() =>
    entryContext.hasProductContext || hasCartItems ? "Trade-In" : entryContext.desiredAction
  );
  const [replacementDevice, setReplacementDevice] = useState<string>(() => {
    if (entryContext.formattedTargetProduct) return entryContext.formattedTargetProduct;
    if (effectiveItems.length > 0) {
      return effectiveItems
        .map((item) => {
          const specs = [item.storage, normalizeDisplayColorName(item.color) || item.color]
            .filter(Boolean)
            .join(" · ");
          return specs ? `${item.product.name} (${specs})` : item.product.name;
        })
        .join(", ");
    }
    return "";
  });

  // Shared Master Physical Trade-In Draft (Sections A–F)
  const [tradeIn, setTradeIn] = useState<CheckoutTradeInDraft>(() => ({
    ...createDefaultTradeInDraft(),
    enabled: true,
  }));
  const [tradeInErrors, setTradeInErrors] = useState<TradeInValidationErrors>({});
  const [photosSummary, setPhotosSummary] = useState<string>("");
  const [photosCount, setPhotosCount] = useState<number>(0);
  const [photoResetSignal, setPhotoResetSignal] = useState<number>(0);

  // Submission state + anti-duplicate guard
  const [honeypot, setHoneypot] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>("");
  const [receipt, setReceipt] = useState<SubmittedTradeInReceipt | null>(null);
  const inFlight = useRef(false);
  const attempt = useRef({ signature: "", key: "" });

  // Synchronize incoming URL product/action context when navigating from a product page or CTA
  useEffect(() => {
    if (entryContext.hasProductContext) {
      setDesiredAction("Trade-In");
      setReplacementDevice(entryContext.formattedTargetProduct);
    } else if (searchParams.get("action") || searchParams.get("mode") || searchParams.get("intent")) {
      setDesiredAction(entryContext.desiredAction);
    }
  }, [entryContext.desiredAction, entryContext.formattedTargetProduct, entryContext.hasProductContext, searchParams]);

  // Match real catalogue product when started from a product detail page or configurator
  const targetCatalogProduct = useMemo(() => {
    if (!entryContext.targetProductSlug && !entryContext.targetProductName) return undefined;
    const slugLower = entryContext.targetProductSlug.toLowerCase();
    const nameLower = entryContext.targetProductName.toLowerCase();
    return products.find(
      (p) =>
        !p.archived &&
        ((slugLower && p.slug.toLowerCase() === slugLower) ||
          (nameLower && p.name.toLowerCase() === nameLower))
    );
  }, [products, entryContext.targetProductSlug, entryContext.targetProductName]);

  const targetProductVisual = useMemo(() => {
    if (!targetCatalogProduct) return undefined;
    return resolveCatalogueProductImage(targetCatalogProduct) || resolveProductImage(targetCatalogProduct);
  }, [targetCatalogProduct]);

  const targetProductPricing = useMemo(() => {
    if (!targetCatalogProduct) return null;
    if (entryContext.targetStorage || entryContext.targetColor) {
      const configured = resolveConfiguredPrice(targetCatalogProduct, {
        storage: entryContext.targetStorage || undefined,
        color: entryContext.targetColor || undefined,
      });
      if (configured.purchasable && !configured.isEnquiry) {
        return {
          priceText: configured.formattedPrice,
          isUnavailable: false,
        };
      }
    }
    const cardPrice = resolveStorefrontCardPrice(targetCatalogProduct);
    return {
      priceText: cardPrice.isOutOfStock ? cardPrice.statusWithPrice : cardPrice.priceText,
      isUnavailable: cardPrice.isOutOfStock || cardPrice.isEnquiry,
    };
  }, [targetCatalogProduct, entryContext.targetStorage, entryContext.targetColor]);

  const handleUpdateTradeIn = useCallback(
    <K extends keyof CheckoutTradeInDraft>(field: K, value: CheckoutTradeInDraft[K]) => {
      setTradeIn((current) => ({ ...current, [field]: value }));
      setTradeInErrors((current) => ({ ...current, [field]: undefined }));
      setSubmitError("");
    },
    []
  );

  const handleToggleAccessory = useCallback((accessory: TradeInAccessory) => {
    setTradeIn((current) => {
      const exists = current.declaredAccessories.includes(accessory);
      return {
        ...current,
        declaredAccessories: exists
          ? current.declaredAccessories.filter((item) => item !== accessory)
          : [...current.declaredAccessories, accessory],
      };
    });
  }, []);

  const handlePhotosSummaryChange = useCallback((summary: string, count: number) => {
    setPhotosSummary(summary);
    setPhotosCount(count);
  }, []);

  const handleContinueToCheckout = () => {
    if (fullName.trim()) updateCustomer("fullName", fullName.trim());
    if (phone.trim()) updateCustomer("whatsapp", phone.trim());
    if (email.trim()) updateCustomer("email", email.trim());
    syncTradeInDraft({ ...tradeIn, enabled: true });
    navigate("/checkout");
  };

  const handleResetForm = () => {
    setReceipt(null);
    setSubmitError("");
    setContactErrors({});
    setTradeInErrors({});
    setTradeIn({ ...createDefaultTradeInDraft(), enabled: true });
    setPhotoResetSignal((n) => n + 1);
    setPhotosSummary("");
    setPhotosCount(0);
    attempt.current = { signature: "", key: "" };
  };

  const passingChecksCount = TRADE_IN_FUNCTIONALITY_CHECKS.filter((c) => tradeIn[c.field]).length;
  const faultyChecksLabels = TRADE_IN_FUNCTIONALITY_CHECKS.filter((c) => !tradeIn[c.field]).map(
    (c) => c.label
  );
  const declaredDeviceSummary =
    [tradeIn.deviceBrand, tradeIn.deviceModel, tradeIn.deviceStorage]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" ") || tradeIn.deviceCategory;

  const inspectionSummaryLabel =
    tradeIn.inspectionArrangement === "appointment_request"
      ? tradeIn.requestedAppointmentNote.trim()
        ? `Inspection Appointment (${tradeIn.requestedAppointmentNote.trim()})`
        : "Inspection Appointment Request"
      : `In-Store Visit (${business.address})`;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || receipt) return;

    // 1. Validate contact details
    const nextContactErrors: ContactErrors = {};
    const trimmedName = cleanText(fullName);
    const trimmedPhone = cleanText(phone);
    const normalizedPhone = normalizePhoneDigits(trimmedPhone);
    const trimmedEmail = cleanText(email);

    if (!trimmedName || trimmedName.length < 2) {
      nextContactErrors.fullName = "Enter your full name (at least 2 characters).";
    } else if (trimmedName.length > 120) {
      nextContactErrors.fullName = "Keep your full name under 120 characters.";
    }
    if (!PHONE_REGEX.test(normalizedPhone)) {
      nextContactErrors.phone = "Enter a valid phone or WhatsApp number (9 to 15 digits, e.g. 055 197 5451).";
    }
    if (trimmedEmail && (trimmedEmail.length > 160 || !EMAIL_REGEX.test(trimmedEmail))) {
      nextContactErrors.email = "Enter a valid email address or leave this field blank.";
    }
    setContactErrors(nextContactErrors);

    // 2. Validate full master Trade-In draft (Sections A–F)
    const nextTradeInErrors = validateCheckoutTradeInDraft({ ...tradeIn, enabled: true });
    setTradeInErrors(nextTradeInErrors);

    if (Object.keys(nextContactErrors).length > 0) {
      setSubmitError("Please complete your contact details before submitting.");
      document.getElementById("tradein-contact-details")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    if (Object.keys(nextTradeInErrors).length > 0) {
      setSubmitError("Please complete all required trade-in device details, inspection arrangement, and declaration.");
      document.getElementById("tradein-device-details")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    // 3. Build strictly RPC-compliant alphanumeric camelCase details payload
    const accessoriesList = [
      ...tradeIn.declaredAccessories.filter((acc) => acc !== "Other"),
      ...(tradeIn.declaredAccessories.includes("Other")
        ? [cleanText(tradeIn.declaredOtherAccessories) || "Other"]
        : []),
    ];

    const functionChecksSummary =
      faultyChecksLabels.length === 0
        ? `${passingChecksCount}/${TRADE_IN_FUNCTIONALITY_CHECKS.length} passed (All basic checks working)`
        : `${passingChecksCount}/${TRADE_IN_FUNCTIONALITY_CHECKS.length} passed — Issues: ${faultyChecksLabels.join(", ")}`;

    const rawDetails: Record<string, string> = {
      action: desiredAction,
      deviceType: cleanText(tradeIn.deviceCategory),
      brand: cleanText(tradeIn.deviceBrand),
      model: cleanText(tradeIn.deviceModel),
      storage: cleanText(tradeIn.deviceStorage),
      color: cleanText(tradeIn.deviceColour),
      yearOrGeneration: cleanText(tradeIn.deviceYearOrGeneration),
      condition: cleanText(tradeIn.declaredOverallCondition),
      screen: cleanText(tradeIn.declaredScreenCondition),
      bodyCondition: cleanText(tradeIn.declaredBodyCondition),
      battery: cleanText(tradeIn.declaredBatteryHealth),
      repaired: tradeIn.declaredRepaired ? "Yes" : "No",
      repairDetails: tradeIn.declaredRepaired ? cleanText(tradeIn.declaredRepairDetails) : "",
      waterDamage: tradeIn.declaredWaterDamage ? "Yes" : "No",
      functionChecks: functionChecksSummary,
      issues: cleanText(tradeIn.declaredKnownFaults),
      accessories: accessoriesList.join(", "),
      inspectionArrangement:
        tradeIn.inspectionArrangement === "appointment_request"
          ? "Request an inspection appointment"
          : "Visit our store (Dome Pillar 2)",
      appointmentNote:
        tradeIn.inspectionArrangement === "appointment_request"
          ? cleanText(tradeIn.requestedAppointmentNote)
          : "",
      declarationAccepted: "Confirmed (Ownership and physical inspection accepted)",
      selectedPhotos: cleanText(photosSummary),
      replacement: desiredAction === "Trade-In" ? cleanText(replacementDevice) : "",
      targetProductSlug: cleanText(entryContext.targetProductSlug),
      entrySource: cleanText(entryContext.entrySource || (hasCartItems ? "cart-bag" : "direct")),
      email: trimmedEmail,
    };

    const details: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawDetails)) {
      if (value) details[key] = value;
    }

    const serviceType = desiredAction === "Trade-In" ? "upgrade" : "trade-in";
    const signature = JSON.stringify({
      type: serviceType,
      name: trimmedName,
      phone: trimmedPhone,
      details,
    });
    if (attempt.current.signature !== signature) {
      attempt.current = { signature, key: crypto.randomUUID() };
    }

    inFlight.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      const savedReference = await submitServiceRequest({
        type: serviceType,
        name: trimmedName,
        phone: trimmedPhone,
        details,
        idempotencyKey: attempt.current.key,
        honeypot: cleanText(honeypot),
      });
      setReceipt({
        reference: savedReference,
        customerName: trimmedName,
        phone: trimmedPhone,
        action: desiredAction,
        deviceSummary: declaredDeviceSummary,
        condition: tradeIn.declaredOverallCondition,
        inspectionSummary: inspectionSummaryLabel,
        targetProduct: desiredAction === "Trade-In" ? cleanText(replacementDevice) || undefined : undefined,
        selectedPhotos: cleanText(photosSummary) || undefined,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (failure) {
      setSubmitError(
        failure instanceof Error
          ? failure.message
          : "Your request could not be saved right now. Your details are still filled in — please try again."
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const title = tradeInCms?.title || "Sell or Trade In Your Device";
  const description =
    tradeInCms?.description ||
    "Submit your device details for physical inspection at Buy & Sell GH in Accra — trade in toward a new Apple device or request a direct sell valuation.";

  const whatsappReceiptHref = receipt
    ? whatsappUrl(
        `Hello Buy & Sell GH, I submitted a ${receipt.action} request (${receipt.reference}) for ${receipt.customerName}. Device: ${receipt.deviceSummary} (${receipt.condition}). Inspection: ${receipt.inspectionSummary}.${
          receipt.targetProduct ? ` Upgrade target: ${receipt.targetProduct}.` : ""
        }${receipt.selectedPhotos ? ` (${receipt.selectedPhotos})` : ""}`
      )
    : "";

  return (
    <>
      <SEO title={`${title} | Buy & Sell GH`} description={description} />
      <div className="apple-checkout-page" data-testid="unified-trade-in-workspace">
        <div className="apple-checkout-shell">
          {/* Header matching Checkout */}
          <div
            className="apple-bag-header"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 8, flexWrap: "wrap" }}>
                {entryContext.targetProductSlug ? (
                  <Link to={`/product/${entryContext.targetProductSlug}`} className="apple-bag-action-btn">
                    <ArrowLeft size={16} /> Back to Product
                  </Link>
                ) : (
                  <Link to="/store" className="apple-bag-action-btn">
                    <ArrowLeft size={16} /> Explore Store
                  </Link>
                )}
                {hasCartItems && (
                  <>
                    <span style={{ color: "#d2d2d7" }}>·</span>
                    <Link to="/checkout" className="apple-bag-action-btn">
                      Go to Checkout ({effectiveItems.length})
                    </Link>
                  </>
                )}
              </div>
              <p className="apple-bag-eyebrow">Buy &amp; Sell GH · Physical Trade-In &amp; Valuation</p>
              <h1 className="apple-bag-heading">{title}</h1>
              <p className="apple-bag-subtitle">{description}</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#2e7d32", fontSize: "0.85rem", fontWeight: 600 }}>
              <Lock size={15} /> Physical Inspection First · GH₵ 0 Deducted Today
            </div>
          </div>

          {/* Product Context Banner when started from a product or configurator */}
          {entryContext.hasProductContext && !receipt && (
            <div
              className="service-context-banner"
              data-testid="trade-in-product-context"
              style={{ marginBottom: 24 }}
            >
              <div className="service-context-banner-copy">
                <span className="service-context-badge">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>Product Trade-In Context Preserved</span>
                </span>
                <p>
                  Trading in toward: <strong>{entryContext.formattedTargetProduct}</strong>
                </p>
              </div>
              {entryContext.targetProductSlug && (
                <Link
                  to={`/product/${entryContext.targetProductSlug}`}
                  className="service-context-back-link"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Back to product</span>
                </Link>
              )}
            </div>
          )}

          {receipt ? (
            /* Confirmation View */
            <div
              data-testid="service-request-confirmation"
              role="status"
              aria-live="polite"
              style={{
                maxWidth: 740,
                margin: "0 auto",
                background: "#ffffff",
                border: "1.5px solid #bbf7d0",
                borderRadius: 20,
                padding: "32px 28px",
                boxShadow: "0 12px 32px rgba(0, 0, 0, 0.05)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    background: "#dcfce7",
                    color: "#15803d",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <CheckCircle2 size={24} />
                </span>
                <div>
                  <p style={{ margin: 0, fontSize: "0.82rem", fontWeight: 700, color: "#15803d", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    Request Confirmed
                  </p>
                  <h2 style={{ margin: "2px 0 0", fontSize: "1.5rem", fontWeight: 700, color: "#1d1d1f" }}>
                    Reference: {receipt.reference}
                  </h2>
                </div>
              </div>

              <p style={{ margin: "0 0 18px", fontSize: "0.95rem", color: "#424245", lineHeight: 1.55 }}>
                Thank you, <strong>{receipt.customerName}</strong>. Your {receipt.action.toLowerCase()} details have been saved with our Accra team. Final valuation is confirmed only after physical inspection at Buy &amp; Sell GH.
              </p>

              <div
                style={{
                  background: "#fbfbfd",
                  border: "1px solid #e5e5ea",
                  borderRadius: 14,
                  padding: "16px 18px",
                  display: "grid",
                  gap: 8,
                  fontSize: "0.88rem",
                  color: "#1d1d1f",
                  marginBottom: 20,
                }}
              >
                <div><strong>Device:</strong> {receipt.deviceSummary} ({receipt.condition})</div>
                <div><strong>Inspection:</strong> {receipt.inspectionSummary}</div>
                {receipt.targetProduct && (
                  <div><strong>Target Upgrade Device:</strong> {receipt.targetProduct}</div>
                )}
                {receipt.selectedPhotos && (
                  <div><strong>Photos:</strong> {receipt.selectedPhotos}</div>
                )}
                <div style={{ color: "#92400e", fontWeight: 600 }}>
                  GH₵ 0 deducted online — credit or payout is confirmed only after physical inspection, your acceptance, and device handover.
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <a
                  href={whatsappReceiptHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-checkout-btn-primary is-gold"
                  style={{ width: "auto", padding: "0 22px", textDecoration: "none" }}
                >
                  <MessageCircle size={18} />
                  <span>Send Photos / Follow Up on WhatsApp</span>
                </a>
                {hasCartItems && (
                  <button
                    type="button"
                    onClick={handleContinueToCheckout}
                    className="apple-checkout-btn-primary"
                    style={{ width: "auto", padding: "0 22px" }}
                  >
                    <ShoppingBag size={18} />
                    <span>Continue to Checkout</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetForm}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 18px",
                    borderRadius: 999,
                    border: "1px solid #d2d2d7",
                    background: "#ffffff",
                    color: "#1d1d1f",
                    fontSize: "0.88rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <RotateCcw size={15} />
                  <span>Submit another device</span>
                </button>
              </div>
            </div>
          ) : (
            /* Master 2-Column Trade-In Workspace matching AppleCheckout */
            <form
              noValidate
              onSubmit={handleSubmit}
              className="apple-checkout-container"
              data-testid="trade-in-master-form"
            >
              {/* Hidden honeypot */}
              <input
                name="website"
                type="text"
                autoComplete="off"
                tabIndex={-1}
                aria-hidden="true"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                style={{
                  position: "absolute",
                  width: 1,
                  height: 1,
                  padding: 0,
                  margin: -1,
                  overflow: "hidden",
                  clip: "rect(0, 0, 0, 0)",
                  border: 0,
                }}
              />

              {/* Left Column: Contact + Intent + Full Master Physical Trade-In Form (Sections A–F) */}
              <div className="apple-checkout-steps">
                {/* Step 1: Contact Information */}
                <section className="apple-checkout-step" id="tradein-contact-details">
                  <div className="apple-checkout-step-header">
                    <span className="apple-checkout-step-num">1.</span>
                    <h2 className="apple-checkout-step-title">Contact Information</h2>
                  </div>

                  <div className="apple-checkout-form-grid">
                    <div className={`apple-checkout-field ${contactErrors.fullName ? "has-error" : ""}`}>
                      <label htmlFor="ti-customer-name">Full Name *</label>
                      <input
                        id="ti-customer-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        placeholder="e.g. Kwame Mensah"
                        className="apple-checkout-input"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setContactErrors((prev) => ({ ...prev, fullName: undefined }));
                          setSubmitError("");
                        }}
                      />
                      {contactErrors.fullName && (
                        <span className="apple-checkout-error-text">{contactErrors.fullName}</span>
                      )}
                    </div>

                    <div className={`apple-checkout-field ${contactErrors.phone ? "has-error" : ""}`}>
                      <label htmlFor="ti-customer-phone">WhatsApp / Phone Number *</label>
                      <input
                        id="ti-customer-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="e.g. 055 197 5451"
                        className="apple-checkout-input"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setContactErrors((prev) => ({ ...prev, phone: undefined }));
                          setSubmitError("");
                        }}
                      />
                      {contactErrors.phone && (
                        <span className="apple-checkout-error-text">{contactErrors.phone}</span>
                      )}
                    </div>

                    <div className={`apple-checkout-field is-full ${contactErrors.email ? "has-error" : ""}`}>
                      <label htmlFor="ti-customer-email">
                        Email Address <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional)</span>
                      </label>
                      <input
                        id="ti-customer-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="e.g. kwame@example.com"
                        className="apple-checkout-input"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setContactErrors((prev) => ({ ...prev, email: undefined }));
                          setSubmitError("");
                        }}
                      />
                      {contactErrors.email && (
                        <span className="apple-checkout-error-text">{contactErrors.email}</span>
                      )}
                    </div>
                  </div>
                </section>

                {/* Step 2: Desired Action (Trade-In vs Sell) */}
                <section className="apple-checkout-step">
                  <div className="apple-checkout-step-header">
                    <span className="apple-checkout-step-num">2.</span>
                    <h2 className="apple-checkout-step-title">How would you like to use your device value?</h2>
                  </div>

                  <div className="apple-checkout-option-cards" role="radiogroup" aria-label="Trade-In or Sell choice">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={desiredAction === "Trade-In"}
                      data-testid="trade-action-tradein"
                      className={`apple-checkout-option-card ${desiredAction === "Trade-In" ? "is-selected" : ""}`}
                      onClick={() => setDesiredAction("Trade-In")}
                    >
                      <div className="apple-checkout-card-header">
                        <span className="apple-checkout-card-title">Trade-In toward a Purchase</span>
                        {desiredAction === "Trade-In" ? (
                          <Check size={18} color="#9a6f08" />
                        ) : (
                          <ArrowLeftRight size={18} color="#9a6f08" />
                        )}
                      </div>
                      <p className="apple-checkout-card-desc">
                        Apply your verified physical inspection credit toward an Apple upgrade from Buy &amp; Sell GH.
                      </p>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={desiredAction === "Sell"}
                      data-testid="trade-action-sell"
                      className={`apple-checkout-option-card ${desiredAction === "Sell" ? "is-selected" : ""}`}
                      onClick={() => setDesiredAction("Sell")}
                    >
                      <div className="apple-checkout-card-header">
                        <span className="apple-checkout-card-title">Sell Your Device Outright</span>
                        {desiredAction === "Sell" ? (
                          <Check size={18} color="#9a6f08" />
                        ) : (
                          <Banknote size={18} color="#9a6f08" />
                        )}
                      </div>
                      <p className="apple-checkout-card-desc">
                        Receive a direct Cash or Mobile Money valuation offer after physical inspection in Accra.
                      </p>
                    </button>
                  </div>

                  {desiredAction === "Trade-In" && (
                    <div
                      className="apple-checkout-field is-full"
                      data-testid="trade-in-replacement-field"
                    >
                      <label htmlFor="ti-replacement-device">
                        Device You Want to Upgrade To{" "}
                        <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional — auto-filled from product/bag)</span>
                      </label>
                      <input
                        id="ti-replacement-device"
                        type="text"
                        className="apple-checkout-input"
                        placeholder="e.g. iPhone 18 Pro Max (512GB) or MacBook Air M4"
                        value={replacementDevice}
                        onChange={(e) => setReplacementDevice(e.target.value)}
                      />
                    </div>
                  )}
                </section>

                {/* Step 3: Shared Master Physical Trade-In Form (Sections A–F) */}
                <section className="apple-checkout-step" id="tradein-device-details">
                  <div className="apple-checkout-step-header">
                    <span className="apple-checkout-step-num">3.</span>
                    <h2 className="apple-checkout-step-title">
                      {desiredAction === "Sell"
                        ? "Tell us about the device you are selling"
                        : "Tell us about your trade-in device"}
                    </h2>
                  </div>

                  <MasterTradeInFormFields
                    tradeIn={tradeIn}
                    errors={tradeInErrors}
                    onUpdateField={handleUpdateTradeIn}
                    onToggleAccessory={handleToggleAccessory}
                    onPhotosSummaryChange={handlePhotosSummaryChange}
                    photoResetSignal={photoResetSignal}
                    intent={desiredAction === "Sell" ? "sell" : "trade-in"}
                  />
                </section>
              </div>

              {/* Right Column: Sticky Order / Trade-In Review Sidebar */}
              <aside className="apple-checkout-review-sidebar" data-testid="trade-in-order-review">
                <div className="apple-checkout-review-card">
                  <h3 className="apple-bag-summary-title">
                    {hasCartItems
                      ? `Order Review (${effectiveItems.length} ${effectiveItems.length === 1 ? "item" : "items"})`
                      : targetCatalogProduct || entryContext.hasProductContext
                        ? "Order Review (Selected Device)"
                        : "Trade-In Review"}
                  </h3>

                  {/* Attached Cart Items (when customer already has items in bag) */}
                  {hasCartItems && (
                    <div className="apple-checkout-items-list">
                      {effectiveItems.map((item) => {
                        const key = cartItemKey(item);
                        const img = resolveCartItemThumbnail(item);
                        const isGift = Boolean((item as any).isFreeGift);
                        const effectivePrice = isGift ? 0 : getItemEffectivePrice(item);
                        const itemCondition = item.options?.condition || getEffectiveCondition(item.product);
                        const itemIsUkUsed =
                          isUkUsedProduct(item.product) ||
                          /uk used|used|excellent|very good/i.test(itemCondition);

                        return (
                          <div key={key} className="apple-checkout-mini-item">
                            <div className="apple-checkout-mini-thumb">
                              {img ? (
                                <img key={img} src={img} alt={item.product.name} />
                              ) : (
                                <ShoppingBag size={20} color="#86868b" />
                              )}
                            </div>
                            <div className="apple-checkout-mini-details">
                              <span
                                className={`apple-bag-condition-pill is-xs ${
                                  itemIsUkUsed ? "is-uk-used" : "is-brand-new"
                                }`}
                              >
                                {itemIsUkUsed ? "UK Used" : "Brand New"}
                              </span>
                              <h4 className="apple-checkout-mini-title">{item.product.name}</h4>
                              <p className="apple-checkout-mini-specs">
                                {item.quantity} ×{" "}
                                {[item.storage, normalizeDisplayColorName(item.color) || item.color]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="apple-checkout-mini-price">
                              {isGift ? "GH₵ 0" : formatGhs(effectivePrice * item.quantity)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Selected Target Product Preview (when started from Product Page or Configurator without bag items) */}
                  {!hasCartItems && (targetCatalogProduct || entryContext.hasProductContext) && (
                    <div className="apple-checkout-items-list">
                      <div className="apple-checkout-mini-item" data-testid="sidebar-target-product">
                        <div className="apple-checkout-mini-thumb">
                          {targetProductVisual?.src ? (
                            <img
                              src={targetProductVisual.src}
                              alt={targetCatalogProduct?.name || entryContext.targetProductName}
                            />
                          ) : (
                            <ShoppingBag size={20} color="#86868b" />
                          )}
                        </div>
                        <div className="apple-checkout-mini-details">
                          {targetCatalogProduct && (
                            <span
                              className={`apple-bag-condition-pill is-xs ${
                                isUkUsedProduct(targetCatalogProduct) ? "is-uk-used" : "is-brand-new"
                              }`}
                            >
                              {isUkUsedProduct(targetCatalogProduct) ? "UK Used" : "Brand New"}
                            </span>
                          )}
                          <h4 className="apple-checkout-mini-title">
                            {targetCatalogProduct?.name || entryContext.targetProductName}
                          </h4>
                          {(entryContext.targetStorage || entryContext.targetColor) && (
                            <p className="apple-checkout-mini-specs">
                              {[entryContext.targetStorage, entryContext.targetColor]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                        {targetProductPricing && (
                          <div className="apple-checkout-mini-price">
                            {targetProductPricing.priceText}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="apple-bag-summary-rows">
                    {hasCartItems && (
                      <>
                        <div className="apple-bag-summary-row">
                          <span>Subtotal</span>
                          <span>{formatGhs(rawSubtotal)}</span>
                        </div>
                        {discountAmount > 0 && (
                          <div className="apple-bag-summary-row" style={{ color: "#16a34a", fontWeight: 600 }}>
                            <span>Promotional Savings</span>
                            <span>-{formatGhs(discountAmount)}</span>
                          </div>
                        )}
                      </>
                    )}

                    <div className="apple-bag-summary-row">
                      <span>Request Type</span>
                      <span>{desiredAction === "Sell" ? "Sell Your Device" : "Trade-In toward Purchase"}</span>
                    </div>

                    <div className="apple-bag-summary-row">
                      <span>Physical Inspection</span>
                      <span>
                        {tradeIn.inspectionArrangement === "appointment_request"
                          ? "Appointment Request"
                          : "Dome Pillar 2 Showroom"}
                      </span>
                    </div>

                    <div className="apple-bag-summary-row">
                      <span>Valuation Policy</span>
                      <span>Confirmed after physical check</span>
                    </div>

                    {/* Gold Physical Trade-In Attached Summary Box (Identical to Checkout) */}
                    <div
                      className="apple-bag-summary-row"
                      data-testid="sidebar-trade-in-summary"
                      style={{
                        background: "#fffbeb",
                        border: "1px solid #fde68a",
                        borderRadius: 10,
                        padding: "10px 12px",
                        flexDirection: "column",
                        gap: 4,
                        alignItems: "flex-start",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontWeight: 700,
                          color: "#92400e",
                          fontSize: "0.84rem",
                        }}
                      >
                        <ArrowLeftRight size={14} /> Physical Trade-In Attached
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#78350f", lineHeight: 1.4 }}>
                        {declaredDeviceSummary} ({tradeIn.declaredOverallCondition})
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "#78350f" }}>
                        Function checks: {passingChecksCount}/{TRADE_IN_FUNCTIONALITY_CHECKS.length} passing
                        {tradeIn.declaredAccessories.length > 0
                          ? ` · ${tradeIn.declaredAccessories.length} accessor${
                              tradeIn.declaredAccessories.length === 1 ? "y" : "ies"
                            }`
                          : ""}
                        {photosCount > 0
                          ? ` · ${photosCount} photo${photosCount === 1 ? "" : "s"} previewed`
                          : ""}
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "#92400e", fontWeight: 600 }}>
                        GH₵ 0 deducted today — credit applies only after physical inspection, acceptance &amp; handover.
                      </div>
                    </div>

                    {hasCartItems && (
                      <div className="apple-bag-summary-row is-total">
                        <span>Current Bag Total</span>
                        <span>{formatGhs(subtotal)}</span>
                      </div>
                    )}
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      style={{
                        padding: "10px 14px",
                        background: "#fdeded",
                        color: "#c93434",
                        borderRadius: 10,
                        fontSize: "0.86rem",
                        fontWeight: 600,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 8,
                      }}
                    >
                      <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    data-testid="submit-trade-in-request-btn"
                    className="apple-checkout-btn-primary is-gold"
                    disabled={submitting}
                  >
                    <ShieldCheck size={19} />
                    {submitting
                      ? "Submitting Trade-In Request..."
                      : desiredAction === "Sell"
                        ? "Submit Sell & Inspection Request"
                        : "Submit Trade-In Request"}
                  </button>

                  {hasCartItems && (
                    <button
                      type="button"
                      data-testid="continue-to-checkout-with-tradein-btn"
                      onClick={handleContinueToCheckout}
                      className="apple-checkout-btn-primary"
                      style={{ marginTop: 2 }}
                    >
                      <ShoppingBag size={17} />
                      <span>Continue to Checkout with this Trade-In</span>
                    </button>
                  )}

                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.8rem",
                      color: "#86868b",
                      textAlign: "center",
                      lineHeight: 1.4,
                    }}
                  >
                    You stay right here on Buy &amp; Sell GH — your trade-in request is saved directly to our Accra inspection desk with an instant reference number.
                  </p>

                  <ul className="apple-bag-assurances">
                    <li>
                      <ShieldCheck size={16} /> 100% Genuine Apple device guarantee
                    </li>
                    <li>
                      <Store size={16} /> Physical inspection before valuation at Dome Pillar 2
                    </li>
                    <li>
                      <Truck size={16} /> Zero obligation if you decline our final offer
                    </li>
                  </ul>
                </div>
              </aside>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
