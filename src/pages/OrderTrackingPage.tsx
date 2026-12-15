import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  MessageCircle,
  Package,
  PackageSearch,
  Phone,
  RefreshCw,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { SEO } from "../components/SEO";
import { business } from "../config/business";
import {
  buildCustomerTrackingLink,
  canCustomerRespondToOffer,
  extractTrackingTokenFromHash,
  getOrderFulfilmentProgressSteps,
  getTrackedOrderToken,
  getTradeInProgressSteps,
  listTrackedOrderCredentials,
  resolveOrderFinancials,
  riderCallHref,
  riderWhatsAppUrl,
  saveTrackedOrderCredential,
  shouldExposeRiderToCustomer,
} from "../orders/orderWorkflow";
import {
  fetchCustomerOrderTracking,
  respondToTradeInOffer,
  subscribeToCustomerOrderTracking,
} from "../orders/supabaseOrderRepository";
import type { OrderStatus, StoredOrderRequest, TradeInStatus } from "../types/order";
import { formatGhs } from "../utils/format";
import { whatsappUrl } from "../utils/whatsapp";
import "../styles/apple-bag-checkout.css";
import "../styles/order-tracking.css";

function statusTone(status: OrderStatus): string {
  if (status === "Delivered" || status === "Collected") return "is-green";
  if (status === "Cancelled") return "is-red";
  if (status === "Out for Delivery" || status === "Preparing for Dispatch" || status === "Ready for Pickup") {
    return "is-blue";
  }
  return "is-gold";
}

function tradeInTone(status: TradeInStatus): string {
  if (status === "Credit Applied" || status === "Completed" || status === "Device Received") return "is-green";
  if (status === "Declined" || status === "Rejected" || status === "Cancelled") return "is-red";
  if (status === "Offer Sent" || status === "Accepted" || status === "Awaiting Device Handover") return "is-blue";
  return "is-gold";
}

function formatDateTime(value?: string | null): string {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString("en-GH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return value;
  }
}

export function OrderTrackingPage() {
  const { reference: routeReference } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const routerState = (location.state ?? null) as {
    order?: StoredOrderRequest;
    trackingToken?: string;
  } | null;

  const initialRef = (routeReference || routerState?.order?.referenceNumber || "").trim();
  const initialToken = useMemo(() => {
    const hashToken = extractTrackingTokenFromHash(location.hash);
    if (hashToken) return hashToken;
    if (routerState?.trackingToken) return routerState.trackingToken.trim();
    if (routerState?.order?.trackingToken) return routerState.order.trackingToken.trim();
    if (initialRef) return getTrackedOrderToken(initialRef);
    return "";
  }, [initialRef, location.hash, routerState]);

  const [lookupRef, setLookupRef] = useState(initialRef);
  const [lookupToken, setLookupToken] = useState(initialToken);
  const [activeRef, setActiveRef] = useState(initialRef);
  const [activeToken, setActiveToken] = useState(initialToken);

  const [order, setOrder] = useState<StoredOrderRequest | null>(
    routerState?.order && routerState.order.referenceNumber === initialRef ? routerState.order : null
  );
  const [loading, setLoading] = useState(Boolean(initialRef && initialToken));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [respondingDecision, setRespondingDecision] = useState<"accepted" | "declined" | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const lastFetchedAtRef = useRef<number>(0);

  const savedDeviceOrders = useMemo(() => listTrackedOrderCredentials(), [order?.referenceNumber]);

  // Strip #token= from address bar cleanly once captured in state/localStorage
  useEffect(() => {
    const hashToken = extractTrackingTokenFromHash(location.hash);
    if (hashToken && routeReference) {
      setLookupToken(hashToken);
      setActiveToken(hashToken);
      saveTrackedOrderCredential({
        referenceNumber: routeReference,
        trackingToken: hashToken,
        orderType: "regular",
        total: 0,
        createdAt: new Date().toISOString(),
      });
      window.history.replaceState(null, "", `/track-order/${encodeURIComponent(routeReference)}`);
    }
  }, [location.hash, routeReference]);

  // Sync if user navigates between different tracked order routes
  useEffect(() => {
    if (!routeReference) return;
    const cleanRef = routeReference.trim();
    const resolvedToken =
      extractTrackingTokenFromHash(location.hash) ||
      routerState?.trackingToken ||
      routerState?.order?.trackingToken ||
      getTrackedOrderToken(cleanRef) ||
      "";
    setLookupRef(cleanRef);
    setActiveRef(cleanRef);
    if (resolvedToken) {
      setLookupToken(resolvedToken);
      setActiveToken(resolvedToken);
    }
  }, [routeReference, location.hash, routerState]);

  const loadOrder = useCallback(
    async (refToLoad: string, tokenToLoad: string, isManualRefresh = false) => {
      const ref = refToLoad.trim();
      const tok = tokenToLoad.trim();
      if (!ref || !tok) {
        setLoading(false);
        return;
      }
      if (isManualRefresh) {
        setRefreshing(true);
        setActionBanner(null);
      } else {
        setLoading(true);
      }
      setErrorMessage("");
      try {
        const fetched = await fetchCustomerOrderTracking(ref, tok);
        if (!fetched) {
          setOrder(null);
          setErrorMessage(
            "We could not verify that order reference and access key combination. Check your details and try again."
          );
        } else {
          lastFetchedAtRef.current = Date.now();
          setOrder(fetched);
          saveTrackedOrderCredential({
            referenceNumber: fetched.referenceNumber,
            trackingToken: tok,
            orderType: fetched.orderType ?? (fetched.tradeIn ? "trade_in" : "regular"),
            total: fetched.total,
            createdAt: fetched.createdAt,
            itemSummary: fetched.items.map((item) => `${item.productName} ×${item.quantity}`).join(", "),
          });
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Could not load live order status.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeRef && activeToken) {
      void loadOrder(activeRef, activeToken, false);
    }
  }, [activeRef, activeToken, loadOrder]);

  // Subscribe to zero-PII Realtime broadcast pings + gentle visibility-aware fallback polling
  const isTerminalSettledOrder = Boolean(
    order &&
      (order.status === "Cancelled" ||
        ((order.status === "Delivered" || order.status === "Collected") &&
          order.paymentStatus === "Paid" &&
          (!order.tradeIn || ["Completed", "Declined", "Rejected", "Cancelled"].includes(order.tradeIn.status))))
  );

  useEffect(() => {
    if (!order?.id || !activeRef || !activeToken) return;
    const unsubscribe = subscribeToCustomerOrderTracking(order.id, () => {
      void loadOrder(activeRef, activeToken, true);
    });

    if (isTerminalSettledOrder || typeof window === "undefined" || typeof document === "undefined") {
      return unsubscribe;
    }

    const POLL_INTERVAL_MS = 30_000;
    const STALE_ON_VISIBLE_MS = 15_000;

    let timerId: number | null = null;
    const stopPolling = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };
    const startPolling = () => {
      stopPolling();
      if (document.visibilityState !== "visible") return;
      timerId = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          void loadOrder(activeRef, activeToken, true);
        }
      }, POLL_INTERVAL_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopPolling();
      } else {
        if (Date.now() - lastFetchedAtRef.current >= STALE_ON_VISIBLE_MS) {
          void loadOrder(activeRef, activeToken, true);
        }
        startPolling();
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribe();
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [order?.id, activeRef, activeToken, isTerminalSettledOrder, loadOrder]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ref = lookupRef.trim();
    const tok = lookupToken.trim();
    if (!ref || !tok) {
      setErrorMessage("Enter both your Order Reference and Private Access Key.");
      return;
    }
    setErrorMessage("");
    if (routeReference?.toUpperCase() !== ref.toUpperCase()) {
      // Navigate once carrying the token in router state so the route effect issues a single clean fetch (no aborted duplicate request).
      navigate(`/track-order/${encodeURIComponent(ref)}`, {
        replace: true,
        state: { trackingToken: tok },
      });
    } else if (activeRef !== ref || activeToken !== tok) {
      setActiveRef(ref);
      setActiveToken(tok);
    } else {
      void loadOrder(ref, tok, false);
    }
  };

  const handleOfferDecision = async (decision: "accepted" | "declined") => {
    if (!order || !activeToken) return;
    setRespondingDecision(decision);
    setActionBanner(null);
    try {
      const updated = await respondToTradeInOffer(order.referenceNumber, activeToken, decision, decisionNote);
      setOrder(updated);
      setDecisionNote("");
      setActionBanner({
        type: "success",
        text:
          decision === "accepted"
            ? "You accepted the final trade-in offer. Please bring your trade-in device to Buy & Sell GH for handover so your approved credit can be applied."
            : "You declined the trade-in offer. Your order remains available at the original product price.",
      });
    } catch (err) {
      setActionBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not submit your offer response.",
      });
    } finally {
      setRespondingDecision(null);
    }
  };

  // Unauthenticated / Lookup State
  if (!order) {
    return (
      <div className="bsg-track-page" data-testid="order-tracking-lookup">
        <SEO
          title="Track Your Order | Buy & Sell GH"
          description="Track your Buy & Sell GH order status, physical trade-in inspection, final offer, and delivery rider securely."
        />
        <div className="bsg-track-shell" style={{ maxWidth: 680 }}>
          <div style={{ textAlign: "center", marginBottom: 28 }}>
            <div
              style={{
                width: 58,
                height: 58,
                borderRadius: "50%",
                background: "rgba(216, 167, 45, 0.14)",
                color: "#9a6f08",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 14,
              }}
            >
              <PackageSearch size={28} />
            </div>
            <p className="apple-bag-eyebrow">Live Order &amp; Trade-In Tracker</p>
            <h1 className="apple-bag-heading" style={{ fontSize: "clamp(1.8rem, 4vw, 2.4rem)" }}>
              Track Your Order
            </h1>
            <p className="apple-bag-subtitle">
              Enter your order reference and private access key to view live fulfilment progress, trade-in offers, and rider details.
            </p>
          </div>

          <form onSubmit={handleLookupSubmit} className="bsg-track-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="apple-checkout-field">
              <label htmlFor="track-ref-input">Order Reference *</label>
              <input
                id="track-ref-input"
                type="text"
                className="apple-checkout-input"
                placeholder="e.g. BSG-261215-A1B2"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
              />
            </div>

            <div className="apple-checkout-field">
              <label htmlFor="track-token-input">Private Order Access Key *</label>
              <input
                id="track-token-input"
                type="text"
                className="apple-checkout-input"
                placeholder="Paste the private access key from your order confirmation"
                value={lookupToken}
                onChange={(e) => setLookupToken(e.target.value)}
              />
            </div>

            {errorMessage && (
              <div
                data-testid="order-tracking-error"
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#991b1b",
                  fontSize: "0.88rem",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="apple-checkout-btn-primary is-gold"
              data-testid="track-order-submit-btn"
            >
              <KeyRound size={18} />
              {loading ? "Verifying Order Access..." : "View Live Order Status"}
            </button>

            <p style={{ margin: 0, fontSize: "0.8rem", color: "#6e6e73", textAlign: "center", lineHeight: 1.45 }}>
              For your privacy, order details are locked to your unique access key. Changing an order reference alone cannot reveal another customer&apos;s order.
            </p>
          </form>

          {savedDeviceOrders.length > 0 && (
            <div className="bsg-track-card is-soft" style={{ marginTop: 22 }}>
              <h2 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
                Recent Orders Saved on This Device
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {savedDeviceOrders.map((entry) => (
                  <button
                    key={entry.referenceNumber}
                    type="button"
                    onClick={() => {
                      setLookupRef(entry.referenceNumber);
                      setLookupToken(entry.trackingToken);
                      setActiveRef(entry.referenceNumber);
                      setActiveToken(entry.trackingToken);
                      navigate(`/track-order/${encodeURIComponent(entry.referenceNumber)}`, { replace: true });
                    }}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: "1px solid #e5e5ea",
                      background: "#ffffff",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: "#1d1d1f", fontSize: "0.94rem" }}>
                        {entry.referenceNumber}
                      </div>
                      {entry.itemSummary && (
                        <div style={{ fontSize: "0.8rem", color: "#6e6e73", marginTop: 2 }}>{entry.itemSummary}</div>
                      )}
                    </div>
                    <span className="bsg-status-pill is-gold">Open Tracker</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ textAlign: "center", marginTop: 24 }}>
            <Link to="/store" className="apple-bag-action-btn">
              Return to Buy &amp; Sell GH Store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const financials = resolveOrderFinancials(order);
  const fulfilmentSteps = getOrderFulfilmentProgressSteps(order);
  const showRider = shouldExposeRiderToCustomer(order);
  const tradeIn = order.tradeIn ?? null;
  const tradeInSteps = tradeIn ? getTradeInProgressSteps(tradeIn) : [];
  const offerActionable = canCustomerRespondToOffer(tradeIn);
  const visibleEvents = (order.activityEvents ?? []).filter((ev) => ev.visibleToCustomer);
  const supportWhatsAppHref = whatsappUrl(
    `Hello Buy & Sell GH, I am checking on my order ${order.referenceNumber}${tradeIn ? ` (Trade-In ${tradeIn.tradeInReference})` : ""}.`
  );

  return (
    <div className="bsg-track-page" data-testid="order-tracking-view">
      <SEO
        title={`Order ${order.referenceNumber} — Live Tracking | Buy & Sell GH`}
        description="Live order status, physical trade-in valuation, and delivery tracking."
      />

      <div className="bsg-track-shell">
        {/* Top Overview Header */}
        <div className="bsg-track-header">
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span className={`bsg-status-pill ${statusTone(order.status)}`} data-testid="tracking-order-status">
                {order.status}
              </span>
              <span
                className={`bsg-status-pill ${order.paymentStatus === "Paid" ? "is-green" : "is-gold"}`}
                data-testid="tracking-payment-status"
              >
                Payment: {order.paymentStatus}
              </span>
              <span className="bsg-status-pill is-neutral">
                {tradeIn || order.orderType === "trade_in" ? "Purchase with Trade-In" : "Regular Purchase"}
              </span>
              {tradeIn && (
                <span className={`bsg-status-pill ${tradeInTone(tradeIn.status)}`} data-testid="tracking-tradein-status">
                  Trade-In: {tradeIn.status}
                </span>
              )}
            </div>
            <h1 className="apple-bag-heading" style={{ fontSize: "clamp(1.7rem, 3.6vw, 2.3rem)", marginBottom: 4 }}>
              Order {order.referenceNumber}
            </h1>
            <p style={{ margin: 0, fontSize: "0.9rem", color: "#6e6e73" }}>
              Placed {formatDateTime(order.createdAt)} ·{" "}
              {order.customer.fulfilmentType === "delivery" ? "Doorstep Delivery" : `Store Pickup (${business.address})`}
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              onClick={() => void loadOrder(activeRef, activeToken, true)}
              disabled={refreshing}
              data-testid="tracking-refresh-btn"
              style={{
                padding: "10px 16px",
                borderRadius: 980,
                border: "1px solid #d2d2d7",
                background: "#ffffff",
                color: "#1d1d1f",
                fontSize: "0.86rem",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "Refreshing..." : "Refresh Status"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOrder(null);
                setErrorMessage("");
              }}
              style={{
                padding: "10px 16px",
                borderRadius: 980,
                border: "1px solid #d2d2d7",
                background: "#fbfbfd",
                color: "#6e6e73",
                fontSize: "0.86rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Check Another Order
            </button>
          </div>
        </div>

        {actionBanner && (
          <div
            data-testid="tracking-action-banner"
            style={{
              marginBottom: 22,
              padding: "14px 18px",
              borderRadius: 14,
              background: actionBanner.type === "success" ? "#f0fdf4" : "#fef2f2",
              border: `1px solid ${actionBanner.type === "success" ? "#bbf7d0" : "#fecaca"}`,
              color: actionBanner.type === "success" ? "#166534" : "#991b1b",
              fontSize: "0.92rem",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            {actionBanner.type === "success" ? <CheckCircle2 size={19} /> : <AlertCircle size={19} />}
            <span>{actionBanner.text}</span>
          </div>
        )}

        <div className="bsg-track-grid">
          {/* LEFT PRIMARY COLUMN */}
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            {/* 1. Delivery or Pickup Progress Timeline */}
            <section className="bsg-track-card" data-testid="tracking-fulfilment-progress">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {order.customer.fulfilmentType === "delivery" ? (
                    <Truck size={20} color="#9a6f08" />
                  ) : (
                    <Store size={20} color="#9a6f08" />
                  )}
                  <h2 style={{ margin: 0, fontSize: "1.12rem", fontWeight: 700 }}>
                    {order.customer.fulfilmentType === "delivery" ? "Delivery Progress" : "Store Pickup Progress"}
                  </h2>
                </div>
                {order.expectedDeliveryNote && (
                  <span style={{ fontSize: "0.82rem", color: "#6e6e73", fontWeight: 600 }}>
                    {order.expectedDeliveryNote}
                  </span>
                )}
              </div>

              {order.status === "Cancelled" && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "10px 14px",
                    borderRadius: 10,
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#991b1b",
                    fontSize: "0.86rem",
                    fontWeight: 600,
                  }}
                >
                  This order has been cancelled. Contact Buy &amp; Sell GH if you need assistance placing a new order.
                </div>
              )}

              <div className="bsg-stepper">
                {fulfilmentSteps.map((step, index) => (
                  <div key={step.key} className={`bsg-step-item is-${step.state}`}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span className="bsg-step-badge">
                        {step.state === "completed" ? <Check size={13} /> : index + 1}
                      </span>
                      {step.state === "current" && (
                        <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#9a6f08", textTransform: "uppercase" }}>
                          Current
                        </span>
                      )}
                    </div>
                    <div className="bsg-step-label">{step.label}</div>
                    <p className="bsg-step-desc">{step.description}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Assigned Delivery Rider Card (ONLY shown on eligible delivery orders!) */}
            {showRider && order.rider && (
              <section className="bsg-rider-card" data-testid="tracking-rider-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#fbbf24", fontWeight: 700 }}>
                      Assigned Delivery Rider
                    </div>
                    <h2 style={{ margin: "4px 0 2px", fontSize: "1.28rem", fontWeight: 700, color: "#ffffff" }}>
                      {order.rider.name}
                    </h2>
                    <div style={{ fontSize: "0.95rem", color: "#e5e7eb", fontWeight: 600 }}>
                      {order.rider.phone}
                    </div>
                  </div>
                  <span className="bsg-status-pill is-gold">
                    <Truck size={14} /> {order.status}
                  </span>
                </div>

                {order.rider.deliveryNote && (
                  <div
                    style={{
                      padding: "10px 14px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.08)",
                      fontSize: "0.86rem",
                      color: "#f3f4f6",
                      lineHeight: 1.45,
                    }}
                  >
                    <strong>Delivery Note:</strong> {order.rider.deliveryNote}
                  </div>
                )}

                <div className="bsg-rider-actions">
                  <a
                    href={riderCallHref(order.rider.phone)}
                    data-testid="call-rider-btn"
                    className="bsg-rider-btn is-call"
                  >
                    <Phone size={16} /> Call Rider
                  </a>
                  <a
                    href={riderWhatsAppUrl(order.rider.phone, order.referenceNumber, order.customer.fullName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="whatsapp-rider-btn"
                    className="bsg-rider-btn is-whatsapp"
                  >
                    <MessageCircle size={16} /> WhatsApp Rider
                  </a>
                </div>
              </section>
            )}

            {/* 3. Physical Trade-In Progress & Final Offer Decision */}
            {tradeIn && (
              <section className="bsg-track-card is-gold" data-testid="tracking-tradein-section">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <ArrowLeftRight size={19} color="#b45309" />
                      <h2 style={{ margin: 0, fontSize: "1.14rem", fontWeight: 700, color: "#78350f" }}>
                        Physical Trade-In ({tradeIn.tradeInReference})
                      </h2>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "#78350f" }}>
                      {tradeIn.deviceBrand} {tradeIn.deviceModel}
                      {tradeIn.deviceStorage ? ` · ${tradeIn.deviceStorage}` : ""} · Declared {tradeIn.declaredOverallCondition}
                    </p>
                  </div>
                  <span className={`bsg-status-pill ${tradeInTone(tradeIn.status)}`}>{tradeIn.status}</span>
                </div>

                {/* Clarification Request Notice */}
                {tradeIn.status === "Additional Information Required" && tradeIn.clarificationRequestNote && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1.5px solid #f59e0b",
                      color: "#78350f",
                      fontSize: "0.88rem",
                    }}
                  >
                    <strong>Additional information requested by Buy &amp; Sell GH:</strong> {tradeIn.clarificationRequestNote}
                  </div>
                )}

                {/* Scheduled Inspection Notice */}
                {tradeIn.inspectionScheduledAt && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1px solid #fde68a",
                      fontSize: "0.88rem",
                      color: "#1d1d1f",
                    }}
                  >
                    <strong>Physical Inspection Scheduled:</strong> {formatDateTime(tradeIn.inspectionScheduledAt)} at{" "}
                    <strong>{tradeIn.inspectionLocation}</strong>.
                  </div>
                )}

                {/* Verified Inspection Summary (Customer-Safe Only) */}
                {(tradeIn.inspectedAt || tradeIn.verifiedOverallCondition) && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: "14px 16px",
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1px solid #e5e5ea",
                      fontSize: "0.86rem",
                      color: "#3a3a3c",
                    }}
                  >
                    <div style={{ fontWeight: 700, color: "#1d1d1f", marginBottom: 6 }}>
                      Physical Inspection Summary {tradeIn.inspectedAt ? `(${formatDateTime(tradeIn.inspectedAt)})` : ""}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
                      {tradeIn.verifiedModel && (
                        <div>
                          <span style={{ color: "#6e6e73" }}>Verified Model:</span> <strong>{tradeIn.verifiedModel}</strong>
                        </div>
                      )}
                      {tradeIn.verifiedStorage && (
                        <div>
                          <span style={{ color: "#6e6e73" }}>Verified Storage:</span> <strong>{tradeIn.verifiedStorage}</strong>
                        </div>
                      )}
                      {tradeIn.verifiedOverallCondition && (
                        <div>
                          <span style={{ color: "#6e6e73" }}>Inspected Condition:</span>{" "}
                          <strong>{tradeIn.verifiedOverallCondition}</strong>
                        </div>
                      )}
                      {tradeIn.verifiedBatteryHealth && (
                        <div>
                          <span style={{ color: "#6e6e73" }}>Battery Health:</span>{" "}
                          <strong>{tradeIn.verifiedBatteryHealth}</strong>
                        </div>
                      )}
                    </div>
                    {tradeIn.conditionDiscrepancies && (
                      <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #f2f2f7", color: "#92400e" }}>
                        <strong>Inspection Notes / Condition Differences:</strong> {tradeIn.conditionDiscrepancies}
                      </div>
                    )}
                  </div>
                )}

                {/* Actionable Final Trade-In Offer Card */}
                {offerActionable && tradeIn.finalOfferAmount && (
                  <div
                    data-testid="customer-tradein-offer-card"
                    style={{
                      marginTop: 16,
                      padding: "20px",
                      borderRadius: 16,
                      background: "#ffffff",
                      border: "2px solid #d8a72d",
                      boxShadow: "0 6px 20px rgba(216, 167, 45, 0.14)",
                    }}
                  >
                    <div style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 800, color: "#9a6f08", letterSpacing: "0.06em" }}>
                      Final Confirmed Trade-In Offer
                    </div>
                    <div style={{ fontSize: "2rem", fontWeight: 800, color: "#1d1d1f", margin: "4px 0 8px" }}>
                      {formatGhs(tradeIn.finalOfferAmount)}
                    </div>
                    {tradeIn.offerNotes && (
                      <p style={{ margin: "0 0 10px", fontSize: "0.88rem", color: "#3a3a3c", lineHeight: 1.45 }}>
                        {tradeIn.offerNotes}
                      </p>
                    )}
                    {tradeIn.offerExpiresAt && (
                      <p style={{ margin: "0 0 10px", fontSize: "0.82rem", color: "#92400e", fontWeight: 600 }}>
                        Offer valid until {formatDateTime(tradeIn.offerExpiresAt)}.
                      </p>
                    )}
                    <div
                      style={{
                        padding: "10px 12px",
                        background: "#fbfbfd",
                        borderRadius: 10,
                        border: "1px solid #e5e5ea",
                        fontSize: "0.84rem",
                        color: "#3a3a3c",
                        marginBottom: 14,
                      }}
                    >
                      Once you accept and hand over your trade-in device physically at Buy &amp; Sell GH, your estimated remaining order balance will be{" "}
                      <strong>
                        {formatGhs(
                          Math.max(
                            0,
                            financials.finalOrderAmount - tradeIn.finalOfferAmount - financials.amountPaid
                          )
                        )}
                      </strong>
                      . If you decline, you can still buy your new device at the original order price.
                    </div>

                    <div className="apple-checkout-field" style={{ marginBottom: 14 }}>
                      <label htmlFor="customer-offer-note">Optional Note to Buy &amp; Sell GH</label>
                      <input
                        id="customer-offer-note"
                        type="text"
                        className="apple-checkout-input"
                        placeholder="e.g. I will bring the device tomorrow morning"
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                      />
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      <button
                        type="button"
                        data-testid="accept-tradein-offer-btn"
                        disabled={respondingDecision !== null}
                        onClick={() => void handleOfferDecision("accepted")}
                        className="apple-checkout-btn-primary is-gold"
                        style={{ flex: "1 1 200px" }}
                      >
                        <CheckCircle2 size={18} />
                        {respondingDecision === "accepted" ? "Accepting Offer..." : "Accept Trade-In Offer"}
                      </button>

                      <button
                        type="button"
                        data-testid="decline-tradein-offer-btn"
                        disabled={respondingDecision !== null}
                        onClick={() => void handleOfferDecision("declined")}
                        style={{
                          flex: "1 1 160px",
                          minHeight: 52,
                          borderRadius: 980,
                          border: "1.5px solid #d2d2d7",
                          background: "#ffffff",
                          color: "#991b1b",
                          fontSize: "0.95rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                        }}
                      >
                        <XCircle size={18} />
                        {respondingDecision === "declined" ? "Declining..." : "Decline Offer"}
                      </button>

                      <a
                        href={supportWhatsAppHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          minHeight: 46,
                          padding: "0 18px",
                          borderRadius: 980,
                          border: "1px solid #d2d2d7",
                          background: "#fbfbfd",
                          color: "#1d1d1f",
                          fontSize: "0.86rem",
                          fontWeight: 600,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          textDecoration: "none",
                        }}
                      >
                        <MessageCircle size={15} color="#16a34a" /> Contact Buy &amp; Sell GH
                      </a>
                    </div>
                  </div>
                )}

                {/* Handover / Applied Credit Confirmation */}
                {tradeIn.handoverReference && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#f0fdf4",
                      border: "1px solid #bbf7d0",
                      color: "#166534",
                      fontSize: "0.86rem",
                    }}
                  >
                    <strong>Device Handover Confirmed</strong> · Receipt <strong>{tradeIn.handoverReference}</strong>
                    {tradeIn.creditAppliedAmount > 0 && (
                      <span> · Approved Credit Applied: <strong>{formatGhs(tradeIn.creditAppliedAmount)}</strong></span>
                    )}
                  </div>
                )}

                {/* 7-Step Trade-In Progress Stepper */}
                <div className="bsg-stepper">
                  {tradeInSteps.map((step, index) => (
                    <div key={step.key} className={`bsg-step-item is-${step.state}`}>
                      <span className="bsg-step-badge">
                        {step.state === "completed" ? <Check size={13} /> : index + 1}
                      </span>
                      <div className="bsg-step-label">{step.label}</div>
                      <p className="bsg-step-desc">{step.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4. Purchased Products */}
            <section className="bsg-track-card">
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <Package size={19} color="#9a6f08" />
                <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
                  Ordered Devices ({order.items.length})
                </h2>
              </div>
              <div className="apple-bag-items">
                {order.items.map((item, idx) => (
                  <article
                    key={`${item.productId}-${item.storage}-${item.colour}-${idx}`}
                    className="apple-bag-item"
                    style={{ padding: "14px 0" }}
                  >
                    <div className="apple-bag-item-image" style={{ width: 78, height: 78, borderRadius: 12 }}>
                      {item.productImage ? (
                        <img src={item.productImage} alt={item.productName} loading="lazy" />
                      ) : (
                        <div className="apple-bag-item-image-placeholder">No image</div>
                      )}
                    </div>
                    <div className="apple-bag-item-content">
                      <div className="apple-bag-item-top">
                        <div>
                          <h3 className="apple-bag-item-name" style={{ fontSize: "1.02rem" }}>
                            {item.productName}
                          </h3>
                          <p className="apple-bag-item-specs">
                            {[item.storage, item.colour, item.condition].filter(Boolean).join(" · ")}
                          </p>
                          <p style={{ margin: "3px 0 0", fontSize: "0.84rem", color: "#6e6e73" }}>
                            Qty {item.quantity} {item.isFreeGift ? "(Free Gift)" : `× ${formatGhs(item.unitPrice)}`}
                          </p>
                        </div>
                        <div className="apple-bag-item-price" style={{ fontSize: "1.02rem" }}>
                          {item.isFreeGift ? (
                            <span style={{ color: "#16a34a" }}>GH₵ 0</span>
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

            {/* 5. Chronological Order Activity Timeline (Customer-Visible Events Only) */}
            <section className="bsg-track-card" data-testid="tracking-activity-timeline">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={19} color="#9a6f08" />
                <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Order Activity</h2>
              </div>
              {visibleEvents.length === 0 ? (
                <p style={{ margin: "12px 0 0", fontSize: "0.88rem", color: "#6e6e73" }}>
                  Order received on {formatDateTime(order.createdAt)}. Live milestones will appear here as your order progresses.
                </p>
              ) : (
                <ol className="bsg-timeline">
                  {visibleEvents.map((ev) => (
                    <li key={ev.id} className="bsg-timeline-item">
                      <span className="bsg-timeline-dot" aria-hidden="true" />
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "0.92rem", color: "#1d1d1f" }}>{ev.title}</strong>
                        <span style={{ fontSize: "0.78rem", color: "#86868b" }}>{formatDateTime(ev.createdAt)}</span>
                      </div>
                      {ev.description && (
                        <p style={{ margin: "3px 0 0", fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
                          {ev.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          {/* RIGHT SUMMARY COLUMN */}
          <aside style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Financial & Payment Ledger */}
            <section className="bsg-track-card" data-testid="tracking-payment-summary">
              <h2 style={{ margin: "0 0 12px", fontSize: "1.08rem", fontWeight: 700 }}>Payment Summary</h2>
              <div className="apple-bag-summary-rows" style={{ padding: "12px 0" }}>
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
                  <span>Delivery Charge</span>
                  <span>
                    {order.customer.fulfilmentType === "pickup"
                      ? "Free (Store Pickup)"
                      : financials.deliveryFeePending
                      ? "Confirmed on review"
                      : formatGhs(financials.deliveryFee)}
                  </span>
                </div>
                {financials.approvedTradeInCredit > 0 && (
                  <div className="apple-bag-summary-row" style={{ color: "#15803d", fontWeight: 700 }}>
                    <span>Approved Trade-In Credit</span>
                    <span>-{formatGhs(financials.approvedTradeInCredit)}</span>
                  </div>
                )}
                <div className="apple-bag-summary-row" style={{ fontWeight: 700, color: "#1d1d1f" }}>
                  <span>Final Order Amount</span>
                  <span>{formatGhs(financials.finalOrderAmount)}</span>
                </div>
                <div className="apple-bag-summary-row">
                  <span>Amount Paid</span>
                  <span style={{ fontWeight: 600, color: financials.amountPaid > 0 ? "#166534" : "#6e6e73" }}>
                    {formatGhs(financials.amountPaid)}
                  </span>
                </div>
                <div className="apple-bag-summary-row is-total" data-testid="tracking-outstanding-balance">
                  <span>Remaining Balance</span>
                  <span>{formatGhs(financials.outstandingBalance)}</span>
                </div>
              </div>

              <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6, fontSize: "0.84rem", color: "#6e6e73" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>Payment Method</span>
                  <strong style={{ color: "#1d1d1f", textAlign: "right" }}>{order.customer.preferredPaymentMethod}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>Payment Status</span>
                  <strong style={{ color: order.paymentStatus === "Paid" ? "#166534" : "#92400e" }}>
                    {order.paymentStatus}
                  </strong>
                </div>
                {order.paymentReference && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>Payment Reference</span>
                    <strong style={{ color: "#1d1d1f" }}>{order.paymentReference}</strong>
                  </div>
                )}
                {order.refundStatus && order.refundStatus !== "None" && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>Refund Status</span>
                    <strong style={{ color: "#1e40af" }}>{order.refundStatus}</strong>
                  </div>
                )}
              </div>
            </section>

            {/* Fulfilment Details */}
            <section className="bsg-track-card is-soft">
              <h2 style={{ margin: "0 0 12px", fontSize: "1.05rem", fontWeight: 700 }}>
                {order.customer.fulfilmentType === "delivery" ? "Delivery Details" : "Store Pickup Details"}
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.86rem", color: "#3a3a3c" }}>
                <div>
                  <span style={{ color: "#6e6e73" }}>Customer:</span> <strong>{order.customer.fullName}</strong>
                </div>
                <div>
                  <span style={{ color: "#6e6e73" }}>Phone / WhatsApp:</span> <strong>{order.customer.phone}</strong>
                </div>
                {order.customer.fulfilmentType === "delivery" ? (
                  <div>
                    <span style={{ color: "#6e6e73" }}>Address:</span>{" "}
                    <strong>
                      {[order.customer.deliveryAddress, order.customer.city, order.customer.region]
                        .filter(Boolean)
                        .join(", ")}
                    </strong>
                  </div>
                ) : (
                  <div>
                    <span style={{ color: "#6e6e73" }}>Showroom:</span> <strong>{business.address}</strong>
                  </div>
                )}
              </div>
            </section>

            {/* Optional Support Actions */}
            <section className="bsg-track-card">
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <ShieldCheck size={18} color="#9a6f08" />
                <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>Need Help with This Order?</h2>
              </div>
              <p style={{ margin: "0 0 14px", fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
                Contact our Dome Pillar 2 team directly if you have questions about inspection, payment, or delivery.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <a
                  href={supportWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    minHeight: 44,
                    borderRadius: 980,
                    border: "1.5px solid #d2d2d7",
                    background: "#ffffff",
                    color: "#1d1d1f",
                    fontSize: "0.88rem",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    textDecoration: "none",
                  }}
                >
                  <MessageCircle size={16} color="#16a34a" /> Message on WhatsApp (Optional)
                </a>
                <a
                  href={riderCallHref(business.phones[0])}
                  style={{
                    minHeight: 42,
                    borderRadius: 980,
                    border: "1px solid #e5e5ea",
                    background: "#fbfbfd",
                    color: "#1d1d1f",
                    fontSize: "0.86rem",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    textDecoration: "none",
                  }}
                >
                  <Phone size={15} color="#9a6f08" /> Call {business.phones[0]}
                </a>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
