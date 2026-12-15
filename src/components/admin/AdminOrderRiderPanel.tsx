import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, MessageCircle, Phone, Store, Truck } from "lucide-react";
import { business } from "../../config/business";
import { riderCallHref, riderWhatsAppUrl, shouldExposeRiderToCustomer } from "../../orders/orderWorkflow";
import type { StoredOrderRequest } from "../../types/order";

interface AdminOrderRiderPanelProps {
  order: StoredOrderRequest;
  saving: boolean;
  onAssignRider: (rider: { name: string; phone: string; deliveryNote?: string }) => Promise<void>;
}

export function AdminOrderRiderPanel({ order, saving, onAssignRider }: AdminOrderRiderPanelProps) {
  const [riderName, setRiderName] = useState(order.rider?.name || "");
  const [riderPhone, setRiderPhone] = useState(order.rider?.phone || "");
  const [deliveryNote, setDeliveryNote] = useState(order.rider?.deliveryNote || "");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setRiderName(order.rider?.name || "");
    setRiderPhone(order.rider?.phone || "");
    setDeliveryNote(order.rider?.deliveryNote || "");
  }, [order.rider?.name, order.rider?.phone, order.rider?.deliveryNote]);

  if (order.customer.fulfilmentType !== "delivery") {
    return (
      <div className="admin-card space-y-2 bg-slate-50/70" data-testid="admin-pickup-no-rider-notice">
        <div className="flex items-center gap-2">
          <Store size={17} className="text-[#c59f27]" />
          <h3 className="font-bold text-slate-900 text-sm">Store Pickup Fulfilment</h3>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed m-0">
          This order is set for <strong>In-Store Pickup</strong> at {business.address}. Delivery rider assignment is disabled for pickup orders, and no rider details will ever appear on the customer tracking page.
        </p>
      </div>
    );
  }

  const visibleToCustomer = shouldExposeRiderToCustomer(order);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riderName.trim() || !riderPhone.trim()) {
      setLocalError("Enter both the rider's full name and Ghana phone number.");
      return;
    }
    setLocalError("");
    try {
      await onAssignRider({
        name: riderName.trim(),
        phone: riderPhone.trim(),
        deliveryNote: deliveryNote.trim() || undefined,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not assign delivery rider.");
    }
  };

  return (
    <div className="admin-card space-y-4" data-testid="admin-rider-assignment-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Truck size={17} className="text-[#c59f27]" />
          <h3 className="font-bold text-slate-900 text-sm">Delivery Rider Assignment</h3>
        </div>
        {order.rider?.name ? (
          <span
            className={`admin-badge text-[0.72rem] flex items-center gap-1 ${
              visibleToCustomer ? "admin-badge-emerald" : "admin-badge-amber"
            }`}
          >
            {visibleToCustomer ? <Eye size={12} /> : <EyeOff size={12} />}
            {visibleToCustomer
              ? "Visible to Customer on Tracker"
              : "Hidden Until Preparing for Dispatch / Out for Delivery"}
          </span>
        ) : (
          <span className="admin-badge admin-badge-slate text-[0.72rem]">No Rider Assigned</span>
        )}
      </div>

      {order.rider?.name && (
        <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs space-y-2">
          <div className="flex flex-wrap justify-between items-start gap-2">
            <div>
              <div className="text-[0.68rem] uppercase tracking-wider text-amber-300 font-bold">
                Current Assigned Rider
              </div>
              <div className="text-sm font-bold mt-0.5">{order.rider.name}</div>
              <div className="text-slate-300">{order.rider.phone}</div>
            </div>
            <div className="flex gap-2">
              <a
                href={riderCallHref(order.rider.phone)}
                className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold inline-flex items-center gap-1"
              >
                <Phone size={12} /> Call
              </a>
              <a
                href={riderWhatsAppUrl(order.rider.phone, order.referenceNumber, order.customer.fullName)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
              >
                <MessageCircle size={12} /> WhatsApp
              </a>
            </div>
          </div>
          {order.rider.deliveryNote && (
            <div className="text-slate-200 bg-white/10 rounded-lg p-2">
              <strong>Note:</strong> {order.rider.deliveryNote}
            </div>
          )}
          {order.rider.assignedAt && (
            <div className="text-[0.7rem] text-slate-400">
              Assigned {new Date(order.rider.assignedAt).toLocaleString("en-GH")}
              {order.rider.assignedBy ? ` by ${order.rider.assignedBy}` : ""}
            </div>
          )}
        </div>
      )}

      {localError && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {localError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="admin-rider-name" className="block font-bold text-slate-700 mb-1">
              Rider Full Name *
            </label>
            <input
              id="admin-rider-name"
              data-testid="admin-rider-name-input"
              type="text"
              value={riderName}
              onChange={(e) => setRiderName(e.target.value)}
              placeholder="e.g. Samuel Osei"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="admin-rider-phone" className="block font-bold text-slate-700 mb-1">
              Rider Phone / WhatsApp *
            </label>
            <input
              id="admin-rider-phone"
              data-testid="admin-rider-phone-input"
              type="tel"
              value={riderPhone}
              onChange={(e) => setRiderPhone(e.target.value)}
              placeholder="e.g. 055 000 1234"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="admin-rider-note" className="block font-bold text-slate-700 mb-1">
            Delivery Note for Customer &amp; Dispatch (Optional)
          </label>
          <input
            id="admin-rider-note"
            data-testid="admin-rider-note-input"
            type="text"
            value={deliveryNote}
            onChange={(e) => setDeliveryNote(e.target.value)}
            placeholder="e.g. Red dispatch motorbike, arriving around 2:30 PM"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          data-testid="admin-assign-rider-btn"
          className="admin-btn admin-btn-primary admin-btn-sm"
        >
          <CheckCircle2 size={14} />
          <span>{order.rider?.name ? "Update Assigned Rider" : "Assign Delivery Rider"}</span>
        </button>
      </form>
    </div>
  );
}
