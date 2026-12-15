import { useState } from "react";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  MessageCircle,
  PackageSearch,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { SEO } from "../components/SEO";
import { business } from "../config/business";
import {
  buildCustomerTrackingLink,
  getTrackedOrderToken,
  resolveOrderFinancials,
} from "../orders/orderWorkflow";
import { ORDER_SUCCESS_STORAGE_KEY, type StoredOrderRequest } from "../types/order";
import { formatGhs } from "../utils/format";
import { orderRequestWhatsAppUrl, whatsappUrl } from "../utils/whatsapp";
import "../styles/apple-bag-checkout.css";

export function OrderSuccessPage() {
  const { reference } = useParams();
  const location = useLocation();
  const order = getOrderFromState(location.state) ?? getStoredOrder(reference);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!order) {
    const referenceLabel = reference ?? "Track Your Order";
    const savedToken = reference ? getTrackedOrderToken(reference) : "";
    const fallbackWhatsAppHref = reference
      ? whatsappUrl(`Hello Buy & Sell GH, I have an order reference ${reference} and would like to check its status.`)
      : whatsappUrl("Hello Buy & Sell GH, I would like to check the status of my order request.");

    return (
      <div className="apple-checkout-page">
        <SEO title="Order Verification" description="Buy & Sell GH order confirmation and tracking." />
        <div className="apple-checkout-shell" style={{ maxWidth: 680, textAlign: "center", padding: "60px 20px" }}>
          <p className="apple-bag-eyebrow">Order Status</p>
          <h1 className="apple-bag-heading" style={{ fontSize: "2rem" }}>{referenceLabel}</h1>
          <p style={{ color: "#6e6e73", fontSize: "1.02rem", lineHeight: 1.55, margin: "16px 0 28px" }}>
            For your security, full order details are only displayed in your private order tracker using your order reference and private access key.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link
              className="apple-checkout-btn-primary is-gold"
              to={
                reference
                  ? buildCustomerTrackingLink(reference, savedToken || undefined)
                  : "/track-order"
              }
              style={{ maxWidth: 280, textDecoration: "none" }}
            >
              <PackageSearch size={18} /> Open Order Tracker
            </Link>
            <a
              className="apple-bag-action-btn"
              href={fallbackWhatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ padding: "12px 20px", border: "1px solid #d2d2d7", borderRadius: 980 }}
            >
              <MessageCircle size={16} /> Message on WhatsApp (Optional)
            </a>
            <Link className="apple-bag-action-btn" to="/store" style={{ padding: "12px 20px" }}>
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const financials = resolveOrderFinancials(order);
  const trackingToken = order.trackingToken || getTrackedOrderToken(order.referenceNumber) || "";
  const trackRoute = buildCustomerTrackingLink(order.referenceNumber, trackingToken || undefined);
  const shareableTrackUrl =
    typeof window !== "undefined"
      ? buildCustomerTrackingLink(order.referenceNumber, trackingToken || undefined, window.location.origin)
      : trackRoute;

  const whatsappHref = orderRequestWhatsAppUrl(order);
  const fulfilment =
    order.customer.fulfilmentType === "delivery"
      ? [order.customer.region, order.customer.city, order.customer.deliveryAddress].filter(Boolean).join(", ")
      : `Free Store Pickup — ${business.address}`;

  const copyText = async (text: string, which: "key" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "key") {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2400);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2400);
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="apple-checkout-page" data-testid="order-confirmation-page">
      <SEO
        title={`Order Confirmed — ${order.referenceNumber}`}
        description="Your Buy & Sell GH order request has been saved."
      />
      <div className="apple-checkout-shell">
        <div className="apple-bag-header" style={{ textAlign: "center", borderBottom: "none", paddingBottom: 0 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "#e8f5e9",
              color: "#2e7d32",
              marginBottom: 16,
            }}
          >
            <CheckCircle2 size={36} />
          </div>
          <p className="apple-bag-eyebrow" style={{ color: "#2e7d32" }}>
            Order Saved Successfully
          </p>
          <h1 className="apple-bag-heading" data-testid="order-confirmation-reference">
            Order {order.referenceNumber}
          </h1>
          <p className="apple-bag-subtitle" style={{ maxWidth: 640, margin: "0 auto" }}>
            {order.tradeIn || order.orderType === "trade_in"
              ? "Your order and physical trade-in request have been recorded in Buy & Sell GH's system. Track live inspection updates, offers, and delivery directly from your private order page."
              : "Your order request has been recorded in Buy & Sell GH's system. Track live order progress, payment confirmation, and pickup or rider delivery directly on Buy & Sell GH."}
          </p>
        </div>

        {/* Primary Action Strip */}
        <div
          style={{
            margin: "28px 0 32px",
            display: "flex",
            justifyContent: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <Link
            to={trackRoute}
            state={{ order, trackingToken }}
            data-testid="view-my-order-btn"
            className="apple-checkout-btn-primary is-gold"
            style={{ width: "auto", padding: "0 28px", textDecoration: "none" }}
          >
            <PackageSearch size={19} /> View My Order &amp; Track Status
          </Link>
          <Link
            to="/store"
            style={{
              minHeight: 52,
              padding: "0 24px",
              borderRadius: 980,
              border: "1.5px solid #d2d2d7",
              background: "#ffffff",
              color: "#1d1d1f",
              fontWeight: 600,
              fontSize: "0.96rem",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
            }}
          >
            Continue Shopping
          </Link>
        </div>

        {/* Private Tracking Access Key Panel */}
        {trackingToken && (
          <div
            data-testid="order-tracking-key-card"
            style={{
              margin: "0 0 28px",
              padding: "18px 22px",
              background: "#fbfbfd",
              border: "1.5px solid #e5e5ea",
              borderRadius: 16,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 240, flex: "1 1 320px" }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: "rgba(216, 167, 45, 0.14)",
                  color: "#9a6f08",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <KeyRound size={19} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#1d1d1f" }}>
                  Private Order Access Key Saved on This Device
                </div>
                <p style={{ margin: "3px 0 0", fontSize: "0.82rem", color: "#6e6e73", lineHeight: 1.4 }}>
                  Keep your private tracking link or access key to check this order from any other device. Only someone with both your order reference and access key can view this order.
                </p>
                <code
                  style={{
                    display: "inline-block",
                    marginTop: 6,
                    padding: "4px 8px",
                    background: "#ffffff",
                    border: "1px solid #e5e5ea",
                    borderRadius: 6,
                    fontSize: "0.75rem",
                    color: "#3a3a3c",
                    wordBreak: "break-all",
                  }}
                >
                  {trackingToken}
                </code>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => void copyText(shareableTrackUrl, "link")}
                style={{
                  padding: "9px 14px",
                  borderRadius: 10,
                  border: "1px solid #d2d2d7",
                  background: "#ffffff",
                  color: "#1d1d1f",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {copiedLink ? <Check size={15} color="#16a34a" /> : <ClipboardCopy size={15} />}
                {copiedLink ? "Tracking Link Copied" : "Copy Tracking Link"}
              </button>
              <button
                type="button"
                onClick={() => void copyText(trackingToken, "key")}
                style={{
                  padding: "9px 14px",
                  borderRadius: 10,
                  border: "1px solid #d2d2d7",
                  background: "#ffffff",
                  color: "#1d1d1f",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {copiedKey ? <Check size={15} color="#16a34a" /> : <KeyRound size={15} />}
                {copiedKey ? "Access Key Copied" : "Copy Access Key"}
              </button>
            </div>
          </div>
        )}

        {/* Trade-In Pending Physical Inspection Card (when attached) */}
        {(order.tradeIn || order.orderType === "trade_in") && (
          <div
            data-testid="order-confirmation-trade-in-card"
            style={{
              margin: "0 0 28px",
              padding: "20px 24px",
              background: "#fffbeb",
              border: "1.5px solid #fde68a",
              borderRadius: 18,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ArrowLeftRight size={19} color="#b45309" />
                <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "#78350f" }}>
                  Physical Trade-In Request Attached
                </h3>
              </div>
              {order.tradeIn?.tradeInReference && (
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "#ffffff",
                    border: "1px solid #fcd34d",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    color: "#92400e",
                  }}
                >
                  {order.tradeIn.tradeInReference} · {order.tradeIn.status}
                </span>
              )}
            </div>
            {order.tradeIn ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, fontSize: "0.88rem", color: "#78350f" }}>
                <div>
                  <div style={{ fontSize: "0.74rem", textTransform: "uppercase", fontWeight: 700, opacity: 0.8 }}>Declared Device</div>
                  <div style={{ fontWeight: 700 }}>
                    {order.tradeIn.deviceBrand} {order.tradeIn.deviceModel}
                    {order.tradeIn.deviceStorage ? ` (${order.tradeIn.deviceStorage})` : ""}
                  </div>
                  <div>Condition: {order.tradeIn.declaredOverallCondition}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.74rem", textTransform: "uppercase", fontWeight: 700, opacity: 0.8 }}>Physical Inspection</div>
                  <div style={{ fontWeight: 700 }}>
                    {order.tradeIn.inspectionArrangement === "appointment_request"
                      ? "Inspection Appointment Requested"
                      : `Store Visit — ${order.tradeIn.inspectionLocation || business.address}`}
                  </div>
                  {order.tradeIn.requestedAppointmentNote && (
                    <div>Preferred window: {order.tradeIn.requestedAppointmentNote}</div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: "0.74rem", textTransform: "uppercase", fontWeight: 700, opacity: 0.8 }}>Credit Status</div>
                  <div style={{ fontWeight: 700 }}>GH₵ 0 deducted yet</div>
                  <div>Final offer sent on your tracking page after physical inspection.</div>
                </div>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#78350f" }}>
                Your trade-in request details have been logged with your order for physical inspection at {business.address}. No credit is deducted until physical inspection, offer acceptance, and handover.
              </p>
            )}
          </div>
        )}

        {/* Next Steps Flow */}
        <div style={{ margin: "0 0 32px", padding: "22px 24px", background: "#fbfbfd", borderRadius: 18, border: "1px solid #e5e5ea" }}>
          <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: "0 0 14px", color: "#1d1d1f" }}>What happens next?</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 18 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#1d1d1f", marginBottom: 4 }}>1. Order Logged</div>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
                Reference <strong>{order.referenceNumber}</strong> is saved with Buy &amp; Sell GH. Refreshing this page will not create a duplicate order.
              </p>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#1d1d1f", marginBottom: 4 }}>
                {order.tradeIn ? "2. Physical Inspection & Offer" : "2. Stock & Payment Review"}
              </div>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
                {order.tradeIn
                  ? "Bring your trade-in device for physical inspection. Once verified, you can accept or decline our final offer right on your tracking page."
                  : `Our team confirms availability and coordinates your selected payment (${order.customer.preferredPaymentMethod}).`}
              </p>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#1d1d1f", marginBottom: 4 }}>
                {order.customer.fulfilmentType === "delivery" ? "3. Rider Delivery & Tracking" : "3. In-Store Verification & Pickup"}
              </div>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
                {order.customer.fulfilmentType === "delivery"
                  ? "When your order is ready for dispatch, your assigned rider's name and contact details will appear on your order tracking page."
                  : `Inspect your genuine Apple hardware in person at ${business.address} when your order is Ready for Pickup.`}
              </p>
            </div>
          </div>
        </div>

        <div className="apple-checkout-container" style={{ alignItems: "start" }}>
          {/* Left Column: Ordered Items */}
          <div className="apple-checkout-steps">
            <section className="apple-checkout-step">
              <div className="apple-checkout-step-header">
                <h3 className="apple-checkout-step-title">Ordered Devices ({order.items.length})</h3>
              </div>

              <div className="apple-bag-items">
                {order.items.map((item, index) => (
                  <article
                    className="apple-bag-item"
                    key={`${item.productId}-${item.storage}-${item.colour}-${item.isFreeGift ? "gift" : "paid"}-${index}`}
                    style={{ padding: "18px 0" }}
                  >
                    <div className="apple-bag-item-image" style={{ width: 90, height: 90, borderRadius: 12 }}>
                      {item.productImage ? (
                        <img src={item.productImage} alt={item.productName} loading="lazy" />
                      ) : (
                        <div className="apple-bag-item-image-placeholder">No image</div>
                      )}
                    </div>
                    <div className="apple-bag-item-content">
                      <div className="apple-bag-item-top">
                        <div>
                          {item.isFreeGift && (
                            <span
                              style={{
                                display: "inline-block",
                                background: "#fef3c7",
                                color: "#92400e",
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: 999,
                                marginBottom: 4,
                              }}
                            >
                              Free Promotional Gift
                            </span>
                          )}
                          <h4 className="apple-bag-item-name" style={{ fontSize: "1.1rem" }}>
                            {item.productName}
                          </h4>
                          <p className="apple-bag-item-specs">
                            {[item.storage, item.colour, item.condition].filter(Boolean).join(" · ")}
                          </p>
                          <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#6e6e73" }}>
                            Quantity: <strong>{item.quantity}</strong>{" "}
                            {item.isFreeGift ? "(Included)" : `× ${formatGhs(item.unitPrice)}`}
                          </p>
                        </div>
                        <div className="apple-bag-item-price" style={{ fontSize: "1.1rem" }}>
                          {item.isFreeGift ? (
                            <span style={{ color: "#16a34a", fontWeight: 700 }}>GH₵ 0</span>
                          ) : (
                            formatGhs(item.lineTotal)
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Official Request Summary & Optional WhatsApp */}
          <aside className="apple-checkout-review-sidebar">
            <div className="apple-checkout-review-card">
              <span className="apple-bag-eyebrow">Official Order Summary</span>
              <h3 className="apple-bag-summary-title" style={{ marginTop: 2 }}>
                {order.referenceNumber}
              </h3>

              <div className="apple-bag-summary-rows" style={{ margin: "12px 0" }}>
                <div className="apple-bag-summary-row">
                  <span>Customer</span>
                  <strong style={{ color: "#1d1d1f" }}>{order.customer.fullName}</strong>
                </div>
                <div className="apple-bag-summary-row">
                  <span>Phone / WhatsApp</span>
                  <span>{order.customer.phone}</span>
                </div>
                {order.customer.email && (
                  <div className="apple-bag-summary-row">
                    <span>Email</span>
                    <span>{order.customer.email}</span>
                  </div>
                )}
                <div className="apple-bag-summary-row">
                  <span>Order Type</span>
                  <strong style={{ color: "#1d1d1f" }}>
                    {order.tradeIn || order.orderType === "trade_in" ? "Purchase with Trade-In" : "Regular Purchase"}
                  </strong>
                </div>
                <div className="apple-bag-summary-row">
                  <span>Fulfilment</span>
                  <span>{order.customer.fulfilmentType === "delivery" ? "Doorstep Delivery" : "Store Pickup"}</span>
                </div>
                {order.customer.fulfilmentType === "delivery" && (
                  <div className="apple-bag-summary-row">
                    <span>Address</span>
                    <span style={{ textAlign: "right", maxWidth: 190 }}>{fulfilment}</span>
                  </div>
                )}
                <div className="apple-bag-summary-row">
                  <span>Payment Status</span>
                  <strong style={{ color: "#92400e" }}>{order.paymentStatus}</strong>
                </div>
                {order.promotionSnapshot && (
                  <div
                    className="apple-bag-summary-row"
                    style={{ color: "#166534", background: "#f0fdf4", padding: "6px 8px", borderRadius: 8 }}
                  >
                    <span>Promotion Applied</span>
                    <strong style={{ fontSize: "0.85rem" }}>{order.promotionSnapshot.title}</strong>
                  </div>
                )}
                <div className="apple-bag-summary-row">
                  <span>Product Subtotal</span>
                  <span>{formatGhs(financials.productSubtotal)}</span>
                </div>
                {financials.discountAmount > 0 && (
                  <div className="apple-bag-summary-row" style={{ color: "#16a34a", fontWeight: 600 }}>
                    <span>Promotional Savings</span>
                    <span>-{formatGhs(financials.discountAmount)}</span>
                  </div>
                )}
                <div className="apple-bag-summary-row">
                  <span>Delivery Fee</span>
                  <span>{financials.deliveryFeePending ? "Confirmed on review" : formatGhs(financials.deliveryFee)}</span>
                </div>
                {financials.approvedTradeInCredit > 0 && (
                  <div className="apple-bag-summary-row" style={{ color: "#15803d", fontWeight: 600 }}>
                    <span>Approved Trade-In Credit</span>
                    <span>-{formatGhs(financials.approvedTradeInCredit)}</span>
                  </div>
                )}
                <div className="apple-bag-summary-row is-total">
                  <span>Remaining Balance</span>
                  <span>{formatGhs(financials.outstandingBalance)}</span>
                </div>
              </div>

              <Link
                to={trackRoute}
                state={{ order, trackingToken }}
                className="apple-checkout-btn-primary is-gold"
                style={{ textDecoration: "none" }}
              >
                <PackageSearch size={19} /> View My Order
              </Link>

              <a
                data-testid="optional-whatsapp-btn"
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  minHeight: 46,
                  borderRadius: 980,
                  border: "1.5px solid #d2d2d7",
                  background: "#ffffff",
                  color: "#1d1d1f",
                  fontSize: "0.92rem",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  textDecoration: "none",
                }}
              >
                <MessageCircle size={17} color="#16a34a" /> Message on WhatsApp (Optional)
              </a>

              <ul className="apple-bag-assurances">
                <li>
                  <ShieldCheck size={16} /> 100% Genuine Apple device guarantee
                </li>
                <li>
                  <Store size={16} /> Inspect before payment at Dome Pillar 2
                </li>
                <li>
                  <Truck size={16} /> Safe delivery across Greater Accra &amp; Ghana
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function getOrderFromState(state: unknown) {
  if (!state || typeof state !== "object") return null;
  const order = (state as { order?: StoredOrderRequest }).order;
  return order?.referenceNumber ? order : null;
}

function getStoredOrder(reference?: string) {
  try {
    const stored = sessionStorage.getItem(ORDER_SUCCESS_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored) as StoredOrderRequest;
    return !reference || parsed.referenceNumber === reference ? parsed : null;
  } catch {
    sessionStorage.removeItem(ORDER_SUCCESS_STORAGE_KEY);
    return null;
  }
}
