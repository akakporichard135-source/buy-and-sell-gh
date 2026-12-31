import { Link } from "react-router-dom";
import {
  ArrowLeftRight,
  Banknote,
  ChevronLeft,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Truck,
} from "lucide-react";
import { useCart } from "../../context/CartContext";
import { useBuyJourney, type GhanaPaymentPreference } from "../../context/BuyJourneyContext";
import { cartItemKey, getItemEffectivePrice } from "../../context/cartOperations";
import { getEffectiveCondition, isUkUsedProduct } from "../../catalog/shopClassification";
import { formatRegionOfSaleLabel, formatSimConfigurationShortLabel } from "../../catalog/variantHardwareMetadata";
import { formatGhs } from "../../utils/format";
import { normalizeDisplayColorName } from "../../utils/productColors";
import { resolveCartItemThumbnail } from "../../utils/cartThumbnail";
import type { CartItem } from "../../types/product";
import { CheckoutTradeInSection } from "./CheckoutTradeInSection";
import "../../styles/apple-bag-checkout.css";

const GHANA_REGIONS = [
  "Greater Accra",
  "Ashanti",
  "Western",
  "Central",
  "Eastern",
  "Volta",
  "Northern",
  "Upper East",
  "Upper West",
  "Bono",
  "Bono East",
  "Ahafo",
  "Oti",
  "Savannah",
  "North East",
  "Western North",
];

function itemImage(item: CartItem): string {
  return resolveCartItemThumbnail(item);
}

const CHECKOUT_SPEC_LABELS: Record<string, string> = {
  screenSize: "Display",
  caseSize: "Case",
  chip: "Chip",
  memory: "RAM",
  connectivity: "Network",
  simConfiguration: "SIM",
  regionOfSale: "Region",
  appleModelIdentifier: "Model",
  bandStyle: "Band",
  bandColor: "Band Colour",
  bandSize: "Size",
};

function formatCheckoutSpecs(item: CartItem): string[] {
  const skip = new Set([
    "storage",
    "color",
    "finish",
    "model",
    "condition",
    "conditionlane",
    "selectedcondition",
    "simconfigurationdescription",
    "tradein",
  ]);
  const simDesc = item.options?.simConfigurationDescription;
  return Object.entries(item.options ?? {})
    .filter(([key, value]) => Boolean(value?.trim()) && !skip.has(key.toLowerCase()))
    .map(([key, value]) => {
      const displayVal =
        key === "simConfiguration"
          ? formatSimConfigurationShortLabel(value, simDesc)
          : key === "regionOfSale"
            ? formatRegionOfSaleLabel(value)
            : value;
      return `${CHECKOUT_SPEC_LABELS[key] || key}: ${displayVal}`;
    });
}

function paymentArrangementLabel(pref: GhanaPaymentPreference, fulfilment: "pickup" | "delivery"): string {
  if (pref === "momo") return "Mobile Money (MTN / Telecel / AT)";
  if (pref === "delivery" && fulfilment === "delivery") return "Pay on Delivery (Inspection First)";
  return "Payment on Pickup (Dome Pillar 2)";
}

export function AppleCheckout() {
  const { effectiveItems, subtotal, rawSubtotal, discountAmount, promotionResult } = useCart();
  const {
    customer,
    updateCustomer,
    errors,
    tradeIn,
    tradeInErrors,
    toggleTradeIn,
    updateTradeIn,
    toggleTradeInAccessory,
    placingOrder,
    orderError,
    placeOrder,
  } = useBuyJourney();

  if (effectiveItems.length === 0) {
    return (
      <div className="apple-checkout-page">
        <div className="apple-checkout-shell">
          <div className="apple-bag-empty-state">
            <div className="apple-bag-empty-icon">
              <ShoppingBag size={32} />
            </div>
            <h2>Your Bag is empty</h2>
            <p>Add original Apple devices to your bag before checking out.</p>
            <Link to="/store" className="apple-checkout-btn-primary is-gold" style={{ maxWidth: 260 }}>
              Explore Products
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="apple-checkout-page">
      <div className="apple-checkout-shell">
        {/* Minimalist Apple Checkout Header */}
        <div
          className="apple-bag-header"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 8, flexWrap: "wrap" }}>
              <Link to="/cart" className="apple-bag-action-btn">
                <ChevronLeft size={16} /> Return to Bag
              </Link>
              <span style={{ color: "#d2d2d7" }}>·</span>
              <Link to="/store" className="apple-bag-action-btn">
                Continue Shopping
              </Link>
            </div>
            <h1 className="apple-bag-heading">Checkout</h1>
            <p className="apple-bag-subtitle">Review your details and submit your order request directly to Buy &amp; Sell GH.</p>
          </div>
          <div className="apple-checkout-secure-badge">
            <Lock size={15} /> Secure Offline Request
          </div>
        </div>

        <div className="apple-checkout-container" id="checkout-customer-details">
          {/* Left Column: Progressive Apple Checkout Steps */}
          <div className="apple-checkout-steps">
            {/* Step 1: Contact Information */}
            <section className="apple-checkout-step">
              <div className="apple-checkout-step-header">
                <span className="apple-checkout-step-num">1.</span>
                <h3 className="apple-checkout-step-title">Contact Information</h3>
              </div>

              <div className="apple-checkout-form-grid">
                <div className={`apple-checkout-field ${errors.fullName ? "has-error" : ""}`}>
                  <label htmlFor="chk-name">Full Name *</label>
                  <input
                    id="chk-name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Kwame Mensah"
                    className="apple-checkout-input"
                    value={customer.fullName}
                    onChange={(e) => updateCustomer("fullName", e.target.value)}
                  />
                  {errors.fullName && <span className="apple-checkout-error-text">{errors.fullName}</span>}
                </div>

                <div className={`apple-checkout-field ${errors.whatsapp ? "has-error" : ""}`}>
                  <label htmlFor="chk-phone">WhatsApp / Phone Number *</label>
                  <input
                    id="chk-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="e.g. 024 123 4567"
                    className="apple-checkout-input"
                    value={customer.whatsapp}
                    onChange={(e) => updateCustomer("whatsapp", e.target.value)}
                  />
                  {errors.whatsapp && <span className="apple-checkout-error-text">{errors.whatsapp}</span>}
                </div>

                <div className={`apple-checkout-field is-full ${errors.email ? "has-error" : ""}`}>
                  <label htmlFor="chk-email">Email Address <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional, for receipt copy)</span></label>
                  <input
                    id="chk-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="apple-checkout-input"
                    value={customer.email}
                    onChange={(e) => updateCustomer("email", e.target.value)}
                  />
                  {errors.email && <span className="apple-checkout-error-text">{errors.email}</span>}
                </div>
              </div>
            </section>

            {/* Step 2: Fulfilment (Store Pickup vs Delivery) */}
            <section className="apple-checkout-step" data-testid="checkout-fulfilment-step">
              <div className="apple-checkout-step-header">
                <span className="apple-checkout-step-num">2.</span>
                <h3 className="apple-checkout-step-title">Fulfilment Method</h3>
              </div>

              <div className="apple-checkout-option-cards">
                <button
                  type="button"
                  data-testid="fulfilment-pickup"
                  className={`apple-checkout-option-card ${customer.fulfilmentType === "pickup" ? "is-selected" : ""}`}
                  onClick={() => updateCustomer("fulfilmentType", "pickup")}
                >
                  <div className="apple-checkout-card-header">
                    <span className="apple-checkout-card-title">In-Store Pickup</span>
                    <span className="apple-checkout-card-badge">FREE</span>
                  </div>
                  <p className="apple-checkout-card-desc">
                    Pick up and inspect your genuine Apple device in Dome Pillar 2, Accra (Near No Visa).
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="fulfilment-delivery"
                  className={`apple-checkout-option-card ${customer.fulfilmentType === "delivery" ? "is-selected" : ""}`}
                  onClick={() => updateCustomer("fulfilmentType", "delivery")}
                >
                  <div className="apple-checkout-card-header">
                    <span className="apple-checkout-card-title">Doorstep Delivery</span>
                    <Truck size={18} color="#9a6f08" />
                  </div>
                  <p className="apple-checkout-card-desc">
                    Safe rider delivery across Greater Accra &amp; express dispatch across Ghana.
                  </p>
                </button>
              </div>

              {customer.fulfilmentType === "delivery" && (
                <div className="apple-checkout-form-grid" style={{ marginTop: 8 }}>
                  <div className={`apple-checkout-field ${errors.region ? "has-error" : ""}`}>
                    <label htmlFor="chk-region">Region *</label>
                    <select
                      id="chk-region"
                      className="apple-checkout-select"
                      value={customer.region || "Greater Accra"}
                      onChange={(e) => updateCustomer("region", e.target.value)}
                    >
                      {GHANA_REGIONS.map((reg) => (
                        <option key={reg} value={reg}>
                          {reg}
                        </option>
                      ))}
                    </select>
                    {errors.region && <span className="apple-checkout-error-text">{errors.region}</span>}
                  </div>

                  <div className={`apple-checkout-field ${errors.city ? "has-error" : ""}`}>
                    <label htmlFor="chk-city">City or Area *</label>
                    <input
                      id="chk-city"
                      type="text"
                      placeholder="e.g. East Legon, Spintex, Kumasi"
                      className="apple-checkout-input"
                      value={customer.city}
                      onChange={(e) => updateCustomer("city", e.target.value)}
                    />
                    {errors.city && <span className="apple-checkout-error-text">{errors.city}</span>}
                  </div>

                  <div className={`apple-checkout-field is-full ${errors.deliveryAddress ? "has-error" : ""}`}>
                    <label htmlFor="chk-address">Street Address, Landmark or Digital Address *</label>
                    <input
                      id="chk-address"
                      type="text"
                      autoComplete="street-address"
                      placeholder="e.g. House No. 14, Near Shell Station / GA-123-4567"
                      className="apple-checkout-input"
                      value={customer.deliveryAddress}
                      onChange={(e) => updateCustomer("deliveryAddress", e.target.value)}
                    />
                    {errors.deliveryAddress && <span className="apple-checkout-error-text">{errors.deliveryAddress}</span>}
                  </div>
                </div>
              )}

              <div className="apple-checkout-field is-full">
                <label htmlFor="chk-note">Special Order Instructions <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional)</span></label>
                <textarea
                  id="chk-note"
                  rows={2}
                  placeholder="e.g. Please call before arrival, or I will come around 3 PM"
                  className="apple-checkout-textarea"
                  value={customer.additionalNote}
                  onChange={(e) => updateCustomer("additionalNote", e.target.value)}
                />
              </div>
            </section>

            {/* Step 3: Physical Trade-In (Optional, Physical Inspection Required) */}
            <CheckoutTradeInSection
              tradeIn={tradeIn}
              errors={tradeInErrors}
              onToggleEnabled={toggleTradeIn}
              onUpdateField={updateTradeIn}
              onToggleAccessory={toggleTradeInAccessory}
            />

            {/* Step 4: Ghanaian Payment Arrangement (Strictly separated from Fulfilment) */}
            <section className="apple-checkout-step" data-testid="checkout-payment-step">
              <div className="apple-checkout-step-header">
                <span className="apple-checkout-step-num">4.</span>
                <h3 className="apple-checkout-step-title">Ghanaian Payment Arrangement</h3>
              </div>

              <div className="apple-checkout-option-cards">
                <button
                  type="button"
                  data-testid="payment-momo"
                  className={`apple-checkout-option-card ${customer.paymentPreference === "momo" ? "is-selected" : ""}`}
                  onClick={() => updateCustomer("paymentPreference", "momo")}
                >
                  <div className="apple-checkout-card-header">
                    <span className="apple-checkout-card-title">Mobile Money</span>
                    <Smartphone size={18} color="#9a6f08" />
                  </div>
                  <p className="apple-checkout-card-desc">
                    MTN MoMo, Telecel Cash, or AT Money after our Dome team confirms stock and shares your order reference.
                  </p>
                </button>

                {customer.fulfilmentType === "pickup" ? (
                  <button
                    type="button"
                    data-testid="payment-pickup"
                    className={`apple-checkout-option-card ${customer.paymentPreference === "pickup" ? "is-selected" : ""}`}
                    onClick={() => updateCustomer("paymentPreference", "pickup")}
                  >
                    <div className="apple-checkout-card-header">
                      <span className="apple-checkout-card-title">Payment on Pickup</span>
                      <Store size={18} color="#9a6f08" />
                    </div>
                    <p className="apple-checkout-card-desc">
                      Inspect and verify your genuine Apple device in person at Dome Pillar 2 before paying via Cash or Mobile Money.
                    </p>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="payment-delivery"
                    className={`apple-checkout-option-card ${customer.paymentPreference === "delivery" ? "is-selected" : ""}`}
                    onClick={() => updateCustomer("paymentPreference", "delivery")}
                  >
                    <div className="apple-checkout-card-header">
                      <span className="apple-checkout-card-title">Pay on Delivery</span>
                      <Banknote size={18} color="#9a6f08" />
                    </div>
                    <p className="apple-checkout-card-desc">
                      Inspect your sealed or verified UK Used device upon doorstep arrival in Greater Accra before paying via Cash or Mobile Money.
                    </p>
                  </button>
                )}
              </div>

              <div className="apple-checkout-notice-callout">
                <div className="apple-checkout-notice-icon">
                  <ShieldCheck size={22} />
                </div>
                <div className="apple-checkout-notice-body">
                  <h4>No online card charge — verify before you pay</h4>
                  <p>
                    Buy &amp; Sell GH does not ask for credit/debit cards or process automated charges on this page. Submitting creates an authentic order request; our Dome Pillar 2 team confirms availability and coordinates your selected Ghanaian payment arrangement.
                  </p>
                  <p style={{ marginTop: 6, fontWeight: 600, color: "#1d1d1f" }}>
                    You inspect and verify the physical device before completing payment.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Sticky Order Summary & Submit Button */}
          <aside className="apple-checkout-review-sidebar">
            <div className="apple-checkout-review-card">
              <h3 className="apple-bag-summary-title">Order Review ({effectiveItems.length} {effectiveItems.length === 1 ? "item" : "items"})</h3>

              {promotionResult.savingsExplanation.length > 0 && (
                <div style={{ padding: "10px 14px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, marginBottom: 16 }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#166534", textTransform: "uppercase" }}>
                    Special Offers Active
                  </div>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: "0.82rem", color: "#15803d" }}>
                    {promotionResult.savingsExplanation.map((expl, idx) => (
                      <li key={idx}>{expl}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="apple-checkout-items-list">
                {effectiveItems.map((item) => {
                  const key = cartItemKey(item);
                  const img = itemImage(item);
                  const isGift = Boolean((item as any).isFreeGift);
                  const promoDiscount = (item as any).promotionalDiscount || 0;
                  const effectivePrice = isGift ? 0 : getItemEffectivePrice(item);
                  const extraSpecs = formatCheckoutSpecs(item);
                  const itemCondition = item.options?.condition || getEffectiveCondition(item.product);
                  const itemIsUkUsed = isUkUsedProduct(item.product) || /uk used|used|excellent|very good/i.test(itemCondition);

                  return (
                    <div key={key} className={`apple-checkout-mini-item ${isGift ? "is-free-gift-mini" : ""}`}>
                      <div className="apple-checkout-mini-thumb">
                        {img ? <img key={img} src={img} alt={item.product.name} /> : <ShoppingBag size={20} color="#86868b" />}
                      </div>
                      <div className="apple-checkout-mini-details">
                        {isGift ? (
                          <span style={{ display: "inline-block", background: "#fef3c7", color: "#92400e", fontSize: "0.7rem", fontWeight: 700, padding: "1px 6px", borderRadius: 999, marginBottom: 2, width: "fit-content" }}>
                            Free Gift
                          </span>
                        ) : (
                          <span className={`apple-bag-condition-pill is-xs ${itemIsUkUsed ? "is-uk-used" : "is-brand-new"}`}>
                            {itemIsUkUsed
                              ? itemCondition.toLowerCase() === "uk used"
                                ? "UK Used"
                                : `UK Used · ${itemCondition}`
                              : "Brand New"}
                          </span>
                        )}
                        <h4 className="apple-checkout-mini-title">{item.product.name}</h4>
                        <p className="apple-checkout-mini-specs">
                          {item.quantity} × {[item.storage, normalizeDisplayColorName(item.color) || item.color].filter(Boolean).join(" · ")}
                        </p>
                        {extraSpecs.length > 0 && (
                          <p className="apple-checkout-mini-specs" style={{ color: "#424245" }}>
                            {extraSpecs.join(" · ")}
                          </p>
                        )}
                        {item.product.includedItems && item.product.includedItems.length > 0 && (
                          <div style={{ marginTop: 4, fontSize: "0.74rem", color: "#64748b", lineHeight: 1.3 }}>
                            <strong style={{ color: "#334155" }}>Includes:</strong> {item.product.includedItems.join(" • ")}
                          </div>
                        )}
                      </div>
                      <div className="apple-checkout-mini-price">
                        {isGift ? (
                          <span style={{ color: "#16a34a", fontWeight: 700 }}>GH₵ 0</span>
                        ) : promoDiscount > 0 ? (
                          <div>
                            <span>{formatGhs(effectivePrice * item.quantity)}</span>
                            <div style={{ fontSize: "0.74rem", color: "#16a34a", fontWeight: 600 }}>
                              Save {formatGhs(promoDiscount)}
                            </div>
                          </div>
                        ) : (
                          formatGhs(effectivePrice * item.quantity)
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="apple-bag-summary-rows">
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
                <div className="apple-bag-summary-row">
                  <span>Fulfilment</span>
                  <span>{customer.fulfilmentType === "pickup" ? "Free In-Store Pickup (Dome Pillar 2)" : "Doorstep Delivery"}</span>
                </div>
                <div className="apple-bag-summary-row">
                  <span>Payment</span>
                  <span>{paymentArrangementLabel(customer.paymentPreference, customer.fulfilmentType)}</span>
                </div>
                {tradeIn.enabled && (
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
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: "#92400e", fontSize: "0.84rem" }}>
                      <ArrowLeftRight size={14} /> Physical Trade-In Attached
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "#78350f", lineHeight: 1.4 }}>
                      {[tradeIn.deviceBrand, tradeIn.deviceModel, tradeIn.deviceStorage].filter(Boolean).join(" ") || tradeIn.deviceCategory} ({tradeIn.declaredOverallCondition})
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "#92400e", fontWeight: 600 }}>
                      GH₵ 0 deducted today — credit applies only after physical inspection, acceptance &amp; handover.
                    </div>
                  </div>
                )}
                <div className="apple-bag-summary-row is-total">
                  <span>Total</span>
                  <span>{formatGhs(subtotal)}</span>
                </div>
              </div>

              {orderError && (
                <div style={{ padding: "10px 14px", background: "#fdeded", color: "#c93434", borderRadius: 10, fontSize: "0.88rem", fontWeight: 600 }}>
                  {orderError}
                </div>
              )}

              <button
                type="button"
                id="submit-order-request-btn"
                className="apple-checkout-btn-primary is-gold"
                disabled={placingOrder}
                onClick={() => void placeOrder()}
              >
                <ShieldCheck size={19} />
                {placingOrder ? "Submitting Order Request..." : "Submit Order Request"}
              </button>

              <div style={{ textAlign: "center", marginTop: 4 }}>
                <Link to="/store" className="apple-bag-action-btn">
                  Continue Shopping
                </Link>
              </div>

              <p style={{ margin: 0, fontSize: "0.8rem", color: "#86868b", textAlign: "center", lineHeight: 1.4 }}>
                You stay right here on Buy &amp; Sell GH — no automatic external redirects. You will receive your confirmed order reference and live order tracker immediately.
              </p>

              <ul className="apple-bag-assurances">
                <li><ShieldCheck size={16} /> 100% Genuine Apple device guarantee</li>
                <li><Store size={16} /> Physical inspection before payment in Dome Pillar 2</li>
                <li><Truck size={16} /> Safe doorstep delivery across Accra and Ghana</li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
