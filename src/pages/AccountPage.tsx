import { ArrowLeftRight, MessageCircle, PackageSearch, ShoppingBag, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import { buildCustomerTrackingLink, listTrackedOrderCredentials } from "../orders/orderWorkflow";
import { formatGhs } from "../utils/format";
import "../styles/product-experience.css";

export function AccountPage() {
  const recentOrders = listTrackedOrderCredentials();

  return (
    <div className="customer-account-page">
      <SEO
        title="Account & Order Tracking | Buy & Sell GH"
        description="Track your Buy & Sell GH orders, physical trade-in inspections, final offers, and delivery progress."
      />
      <section>
        <span className="customer-account-icon">
          <UserRound aria-hidden="true" />
        </span>
        <p>Account &amp; orders</p>
        <h1>Your shopping and live order tracking, kept straightforward.</h1>
        <strong>Buy &amp; Sell GH does not require a password-protected account to place or track orders.</strong>
        <span>
          Track your active order status, view physical trade-in valuation offers, and see assigned delivery riders using your order reference and private access key.
        </span>
        <div className="experience-actions">
          <Link className="experience-button experience-button-primary" to="/track-order">
            <PackageSearch size={18} /> Track My Order
          </Link>
          <Link className="experience-button experience-button-secondary" to="/cart">
            <ShoppingBag size={18} /> Open Bag
          </Link>
          <Link className="experience-button experience-button-secondary" to="/contact">
            <MessageCircle size={18} /> Order Support
          </Link>
        </div>

        {recentOrders.length > 0 && (
          <div
            style={{
              marginTop: 28,
              paddingTop: 22,
              borderTop: "1px solid #e5e5ea",
              textAlign: "left",
              width: "100%",
            }}
          >
            <h2 style={{ margin: "0 0 12px", fontSize: "1.02rem", fontWeight: 700, color: "#1d1d1f" }}>
              Recent Orders on This Device
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recentOrders.map((entry) => (
                <Link
                  key={entry.referenceNumber}
                  to={buildCustomerTrackingLink(entry.referenceNumber, entry.trackingToken)}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    padding: "13px 16px",
                    borderRadius: 14,
                    border: "1px solid #e5e5ea",
                    background: "#ffffff",
                    textDecoration: "none",
                    color: "#1d1d1f",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>{entry.referenceNumber}</strong>
                      {entry.orderType === "trade_in" && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: "#fef3c7",
                            color: "#92400e",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                          }}
                        >
                          <ArrowLeftRight size={12} /> Trade-In
                        </span>
                      )}
                    </div>
                    {entry.itemSummary && (
                      <div style={{ fontSize: "0.82rem", color: "#6e6e73", marginTop: 2 }}>
                        {entry.itemSummary}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    {entry.total > 0 && (
                      <div style={{ fontSize: "0.88rem", fontWeight: 700 }}>{formatGhs(entry.total)}</div>
                    )}
                    <div style={{ fontSize: "0.78rem", color: "#9a6f08", fontWeight: 700 }}>Track Live →</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
