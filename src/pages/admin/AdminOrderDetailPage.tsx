import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  CreditCard,
  Info,
  KeyRound,
  MessageCircle,
  Package,
  Phone,
  RotateCcw,
  Save,
  ShieldAlert,
  Store,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdminOrderActivityTimeline } from "../../components/admin/AdminOrderActivityTimeline";
import { AdminOrderRiderPanel } from "../../components/admin/AdminOrderRiderPanel";
import { AdminOrderTradeInPanel } from "../../components/admin/AdminOrderTradeInPanel";
import { business } from "../../config/business";
import {
  buildCustomerTrackingLink,
  computeOrderFinancials,
  getOrderNextAction,
  reconcilePaymentStatusAfterAmountChange,
  resolveOrderFinancials,
  validatePaymentStatusTransition,
} from "../../orders/orderWorkflow";
import {
  archiveAdminOrder,
  assignAdminOrderRider,
  deleteAdminOrder,
  fetchAdminOrderById,
  isOrderV2SchemaPending,
  restoreAdminOrder,
  updateAdminOrderDetails,
  updateAdminOrderTradeIn,
} from "../../orders/supabaseOrderRepository";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  REFUND_STATUSES,
  isTestOrder,
  type OrderStatus,
  type PaymentStatus,
  type RefundStatus,
  type StoredOrderRequest,
} from "../../types/order";
import { formatGhs } from "../../utils/format";
import { formatRegionOfSaleLabel, formatSimConfigurationLabel } from "../../catalog/variantHardwareMetadata";
import { ORDER_SPEC_LABELS } from "../../types/order";
import { orderRequestWhatsAppUrl } from "../../utils/whatsapp";

const PICKUP_STATUS_FLOW: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Processing",
  "Ready for Pickup",
  "Collected",
  "Cancelled",
];

const DELIVERY_STATUS_FLOW: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Processing",
  "Preparing for Dispatch",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

export function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<StoredOrderRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  // Accounting & Payment fields
  const [deliveryFeeInput, setDeliveryFeeInput] = useState("");
  const [amountPaidInput, setAmountPaidInput] = useState("0");
  const [paymentRefInput, setPaymentRefInput] = useState("");
  const [refundStatusInput, setRefundStatusInput] = useState<RefundStatus>("None");
  const [expectedDeliveryNoteInput, setExpectedDeliveryNoteInput] = useState("");
  const [paidConfirmOpen, setPaidConfirmOpen] = useState(false);
  const [paidConfirmAmountInput, setPaidConfirmAmountInput] = useState("");
  const [paidConfirmRefInput, setPaidConfirmRefInput] = useState("");

  // Internal staff notes
  const [staffNote, setStaffNote] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [hardDelete, setHardDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const syncFormFieldsFromOrder = (data: StoredOrderRequest) => {
    const fin = resolveOrderFinancials(data);
    setDeliveryFeeInput(data.deliveryFee === null || data.deliveryFee === undefined ? "" : String(data.deliveryFee));
    setAmountPaidInput(String(fin.amountPaid));
    setPaymentRefInput(data.paymentReference || "");
    setRefundStatusInput(data.refundStatus || "None");
    setExpectedDeliveryNoteInput(data.expectedDeliveryNote || "");
    setStaffNote(data.adminNote || "");
  };

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    setLoading(true);
    fetchAdminOrderById(orderId)
      .then((data) => {
        if (active) {
          setOrder(data);
          syncFormFieldsFromOrder(data);
        }
      })
      .catch((failure) => {
        if (active) setError(failure instanceof Error ? failure.message : "Order could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const showToast = (msg: string) => {
    setActionSuccess(msg);
    window.setTimeout(() => setActionSuccess(""), 4500);
  };

  const changeStatus = async (status: OrderStatus) => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, { status });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      showToast(`Fulfilment status updated to ${status}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Order status could not be updated.");
    } finally {
      setSaving(false);
    }
  };

  const changePaymentStatus = async (paymentStatus: PaymentStatus) => {
    if (!order || saving) return;
    const currentFin = resolveOrderFinancials(order);
    const guard = validatePaymentStatusTransition({
      nextStatus: paymentStatus,
      finalOrderAmount: currentFin.finalOrderAmount,
      amountPaid: currentFin.amountPaid,
    });
    if (!guard.allowed) {
      // Never silently mark Paid while verified amount_paid is below final_order_amount!
      setPaidConfirmAmountInput(String(currentFin.finalOrderAmount));
      setPaidConfirmRefInput(order.paymentReference || "");
      setPaidConfirmOpen(true);
      setError("");
      return;
    }

    setPaidConfirmOpen(false);
    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, { paymentStatus });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      showToast(`Payment status updated to ${paymentStatus}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Payment status could not be updated.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmVerifiedPaid = async (mode: "full" | "partial") => {
    if (!order || saving) return;
    const currentFin = resolveOrderFinancials(order);
    const parsedAmount = Number(paidConfirmAmountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError("Enter a valid non-negative verified cash/MoMo amount received.");
      return;
    }

    if (mode === "full") {
      const guard = validatePaymentStatusTransition({
        nextStatus: "Paid",
        finalOrderAmount: currentFin.finalOrderAmount,
        amountPaid: parsedAmount,
      });
      if (!guard.allowed) {
        setError(
          `Verified amount (GHS ${parsedAmount.toLocaleString()}) is below Final Order Amount (GHS ${currentFin.finalOrderAmount.toLocaleString()}). Use "Record Partial Payment (Keep Pending)" for partial receipts.`
        );
        return;
      }
    }

    const nextStatus: PaymentStatus =
      mode === "full" ? "Paid" : parsedAmount > 0 ? "Pending" : "Unpaid";

    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, {
        paymentStatus: nextStatus,
        amountPaid: parsedAmount,
        paymentReference: paidConfirmRefInput,
      });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      setPaidConfirmOpen(false);
      showToast(
        mode === "full"
          ? `Verified payment of ${formatGhs(parsedAmount)} recorded and order marked Paid.`
          : `Partial payment of ${formatGhs(parsedAmount)} recorded. Payment status kept as ${nextStatus}.`
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to record verified payment.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFinancialLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || saving) return;
    const trimmedDelivery = deliveryFeeInput.trim();
    const parsedDelivery = trimmedDelivery === "" ? null : Number(trimmedDelivery);
    if (trimmedDelivery !== "" && (!Number.isFinite(parsedDelivery) || (parsedDelivery ?? 0) < 0)) {
      setError("Enter a valid non-negative Delivery Fee or leave blank if pending.");
      return;
    }
    const parsedPaid = Number(amountPaidInput);
    if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
      setError("Enter a valid non-negative Amount Paid.");
      return;
    }

    const projectedFin = computeOrderFinancials({
      subtotal: order.subtotal,
      discountAmount: order.discountAmount ?? 0,
      deliveryFee: parsedDelivery,
      approvedTradeInCredit: order.approvedTradeInCredit ?? 0,
      amountPaid: parsedPaid,
    });
    const reconciledStatus = reconcilePaymentStatusAfterAmountChange({
      currentStatus: order.paymentStatus,
      finalOrderAmount: projectedFin.finalOrderAmount,
      amountPaid: parsedPaid,
    });

    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, {
        ...(reconciledStatus !== order.paymentStatus ? { paymentStatus: reconciledStatus } : {}),
        deliveryFee: parsedDelivery,
        clearDeliveryFee: trimmedDelivery === "",
        amountPaid: parsedPaid,
        paymentReference: paymentRefInput,
        refundStatus: refundStatusInput,
      });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      setPaidConfirmOpen(false);
      showToast(
        reconciledStatus !== order.paymentStatus
          ? `Payment ledger saved. Payment status reconciled to ${reconciledStatus} because remaining balance is ${formatGhs(projectedFin.outstandingBalance)}.`
          : "Payment ledger and balance updated."
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to save payment ledger.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveExpectedNote = async () => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, {
        expectedDeliveryNote: expectedDeliveryNoteInput,
      });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      showToast("Expected delivery/pickup schedule note saved.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to save schedule note.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStaffNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderDetails(order.id, { adminNote: staffNote });
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      setNoteSaved(true);
      window.setTimeout(() => setNoteSaved(false), 2500);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to save internal staff note.");
    } finally {
      setSaving(false);
    }
  };

  const handleAssignRider = async (rider: { name: string; phone: string; deliveryNote?: string }) => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await assignAdminOrderRider(order.id, rider);
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      showToast(`Delivery rider ${rider.name} assigned and logged in timeline.`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTradeIn = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await updateAdminOrderTradeIn(order.id, payload);
      setOrder(saved);
      syncFormFieldsFromOrder(saved);
      showToast(successMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      await archiveAdminOrder(order.id, order.referenceNumber);
      const now = new Date().toISOString();
      setOrder({ ...order, archivedAt: now });
      showToast(`Order ${order.referenceNumber} has been moved to Archived Orders.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to archive order.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      await restoreAdminOrder(order.id, order.referenceNumber);
      setOrder({ ...order, archivedAt: null, archivedBy: null });
      showToast(`Order ${order.referenceNumber} restored to Active Orders queue.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to restore order.");
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!order || saving) return;
    setSaving(true);
    setError("");
    try {
      await deleteAdminOrder(
        {
          id: order.id,
          referenceNumber: order.referenceNumber,
          total: order.total,
          customerName: order.customer.fullName,
        },
        { hard: hardDelete, reason: deleteReason }
      );
      setDeleteModalOpen(false);
      navigate("/admin/orders", {
        state: {
          flashMessage: `Order ${order.referenceNumber} ${hardDelete ? "permanently deleted" : "safely removed"}.`,
        },
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Failed to delete order.");
      setDeleteModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const copyCustomerTrackingUrl = async () => {
    if (!order?.trackingToken) return;
    const publicOrigin =
      window.location.hostname.includes("admin.")
        ? "https://buyandsellgh.com"
        : window.location.origin;
    const url = buildCustomerTrackingLink(order.referenceNumber, order.trackingToken, publicOrigin);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTrackingLink(true);
      setTimeout(() => setCopiedTrackingLink(false), 2400);
    } catch {
      // Clipboard unavailable
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 font-medium">
        Loading order workspace from database...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <div className="admin-card text-center py-12">
          <h2 className="text-xl font-bold text-slate-900">Order Not Found</h2>
          <p className="text-sm text-slate-500 mt-1">
            This order ID does not exist or was removed from the database.
          </p>
          <Link to="/admin/orders" className="admin-btn admin-btn-secondary mt-4">
            <ArrowLeft size={16} />
            <span>Return to Orders</span>
          </Link>
        </div>
      </div>
    );
  }

  const financials = resolveOrderFinancials(order);
  const nextAction = getOrderNextAction(order);
  const isCompleted = order.status === "Delivered" || order.status === "Collected";
  const isCancelled = order.status === "Cancelled";
  const isPending = order.status === "Pending";
  const hasTradeIn = Boolean(order.tradeIn || order.orderType === "trade_in");
  const statusButtons: OrderStatus[] =
    order.customer.fulfilmentType === "delivery" ? DELIVERY_STATUS_FLOW : PICKUP_STATUS_FLOW;
  const fullStatusButtons = statusButtons.includes(order.status)
    ? statusButtons
    : [...statusButtons, ...ORDER_STATUSES.filter((s) => s === order.status)];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6" data-testid="admin-order-workspace">
      {/* 1. ORDER OVERVIEW WORKSPACE HEADER */}
      <div className="admin-card space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to="/admin/orders"
                className="text-xs font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1"
              >
                <ArrowLeft size={13} />
                <span>Orders Queue</span>
              </Link>
              <span className="text-slate-300">/</span>
              <span className="text-xs font-mono font-bold text-[#c59f27]">{order.referenceNumber}</span>
              <span
                className={`admin-badge text-[0.7rem] ${
                  hasTradeIn ? "admin-badge-amber" : "admin-badge-slate"
                }`}
              >
                {hasTradeIn ? "Purchase with Trade-In" : "Regular Purchase"}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight m-0">
                Order {order.referenceNumber}
              </h2>
              <span className="text-sm font-semibold text-slate-600">— {order.customer.fullName}</span>
            </div>

            <p className="text-xs text-slate-500 m-0">
              Placed{" "}
              {new Date(order.createdAt).toLocaleString("en-GH", {
                weekday: "short",
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              ·{" "}
              {order.customer.fulfilmentType === "delivery"
                ? `Doorstep Delivery (${[order.customer.city, order.customer.region].filter(Boolean).join(", ") || "Ghana"})`
                : `In-Store Pickup (${business.address})`}
            </p>
          </div>

          {/* Primary Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={orderRequestWhatsAppUrl(order)}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn admin-btn-secondary admin-btn-sm text-emerald-700 border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50"
            >
              <MessageCircle size={14} />
              <span>WhatsApp</span>
            </a>
            <a href={`tel:${order.customer.phone}`} className="admin-btn admin-btn-secondary admin-btn-sm">
              <Phone size={14} />
              <span>Call</span>
            </a>
            {order.trackingToken && (
              <button
                type="button"
                onClick={() => void copyCustomerTrackingUrl()}
                className="admin-btn admin-btn-secondary admin-btn-sm"
                title="Copy private customer order tracking link"
              >
                {copiedTrackingLink ? <Check size={14} className="text-emerald-600" /> : <ClipboardCopy size={14} />}
                <span>{copiedTrackingLink ? "Tracking Link Copied" : "Copy Tracker Link"}</span>
              </button>
            )}

            {order.archivedAt ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleRestore()}
                className="admin-btn admin-btn-secondary admin-btn-sm text-emerald-700 hover:text-emerald-800"
                title="Restore to active queue"
              >
                <RotateCcw size={14} />
                <span>Restore Order</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleArchive()}
                className="admin-btn admin-btn-secondary admin-btn-sm text-slate-700 hover:text-slate-900"
                title="Archive this order"
              >
                <Archive size={14} />
                <span>Archive Order</span>
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setHardDelete(false);
                setDeleteReason("");
                setDeleteModalOpen(true);
              }}
              className="admin-btn admin-btn-secondary admin-btn-sm text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
              title="Delete this order"
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Status & Financial KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[0.68rem] font-bold uppercase text-slate-400">Fulfilment</div>
            <span
              className={`admin-badge mt-1 ${
                isCompleted
                  ? "admin-badge-emerald"
                  : isPending
                  ? "admin-badge-amber"
                  : isCancelled
                  ? "admin-badge-rose"
                  : "admin-badge-blue"
              }`}
              data-testid="admin-overview-order-status"
            >
              {order.status}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[0.68rem] font-bold uppercase text-slate-400">Payment</div>
            <span
              className={`admin-badge mt-1 ${
                order.paymentStatus === "Paid"
                  ? "admin-badge-emerald"
                  : order.paymentStatus === "Pending"
                  ? "admin-badge-amber"
                  : order.paymentStatus === "Refunded"
                  ? "admin-badge-purple"
                  : "admin-badge-rose"
              }`}
              data-testid="admin-overview-payment-status"
            >
              {order.paymentStatus}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[0.68rem] font-bold uppercase text-slate-400">Trade-In</div>
            {order.tradeIn ? (
              <span className="admin-badge admin-badge-amber mt-1">{order.tradeIn.status}</span>
            ) : (
              <div className="text-xs font-semibold text-slate-500 mt-1.5">None</div>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[0.68rem] font-bold uppercase text-slate-400">Final Order Value</div>
            <div className="text-sm font-extrabold text-slate-900 mt-1">{formatGhs(financials.finalOrderAmount)}</div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="text-[0.68rem] font-bold uppercase text-slate-400">Amount Paid</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-1">{formatGhs(financials.amountPaid)}</div>
          </div>

          <div
            className={`p-2.5 rounded-xl border ${
              financials.outstandingBalance > 0
                ? "bg-amber-50 border-amber-200"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div className="text-[0.68rem] font-bold uppercase text-slate-500">Outstanding Balance</div>
            <div
              className={`text-sm font-extrabold mt-1 ${
                financials.outstandingBalance > 0 ? "text-amber-900" : "text-emerald-800"
              }`}
              data-testid="admin-overview-outstanding-balance"
            >
              {formatGhs(financials.outstandingBalance)}
            </div>
          </div>
        </div>

        {/* Next Required Action + Section Quick-Jump Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-full font-bold ${
                nextAction.tone === "urgent"
                  ? "bg-rose-100 text-rose-800"
                  : nextAction.tone === "gold"
                  ? "bg-amber-100 text-amber-900"
                  : nextAction.tone === "success"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-blue-100 text-blue-800"
              }`}
            >
              Next Action: {nextAction.label}
            </span>
            <span className="text-slate-500 hidden sm:inline">{nextAction.detail}</span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {order.tradeIn && (
              <button
                type="button"
                onClick={() => scrollToSection("order-tradein-section")}
                className="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-semibold hover:bg-amber-100 whitespace-nowrap"
              >
                Trade-In
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection("order-payment-section")}
              className="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 whitespace-nowrap"
            >
              Payment
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("order-fulfilment-section")}
              className="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 whitespace-nowrap"
            >
              {order.customer.fulfilmentType === "delivery" ? "Fulfilment & Rider" : "Fulfilment"}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("order-timeline-section")}
              className="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 whitespace-nowrap"
            >
              History
            </button>
          </div>
        </div>
      </div>

      {/* Schema 031 Notice if not yet applied in Supabase */}
      {isOrderV2SchemaPending() && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-3">
          <Info size={18} className="shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong>Database Upgrade Pending (Migration 031):</strong> Run{" "}
            <code className="px-1.5 py-0.5 bg-white rounded border border-amber-200">
              supabase/migrations/031_order_management_trade_in_and_tracking.sql
            </code>{" "}
            in the Supabase SQL Editor to enable full persistence for physical trade-ins, rider assignment, customer tracking keys, and activity timelines. Existing orders and status updates remain fully functional.
          </div>
        </div>
      )}

      {/* Archived Banner */}
      {order.archivedAt && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <Archive size={20} className="text-amber-700 shrink-0" />
            <div>
              <p className="text-xs font-bold text-amber-900">This order is currently archived</p>
              <p className="text-[0.75rem] text-amber-800">
                Archived on{" "}
                {new Date(order.archivedAt).toLocaleDateString("en-GH", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {order.archivedBy ? ` by ${order.archivedBy}` : ""}. It is hidden from the active orders queue and excluded from active order counts.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleRestore()}
            className="admin-btn admin-btn-secondary admin-btn-sm bg-white border-amber-300 text-amber-900 hover:bg-amber-100 shrink-0 font-bold"
          >
            <RotateCcw size={14} />
            <span>Restore to Active Orders</span>
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>{actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess("")} className="text-emerald-600 hover:text-emerald-800">
            <X size={14} />
          </button>
        </div>
      )}

      {isTestOrder(order) && (
        <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={18} className="text-purple-600 shrink-0" />
            <span>
              <strong>Automated / Dev Test Record:</strong> This order matches known test markers and is excluded from genuine business operational metrics.
            </span>
          </div>
          <span className="px-2.5 py-1 rounded bg-purple-200 text-purple-900 font-bold text-[0.68rem] uppercase tracking-wider shrink-0">
            Test Record
          </span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* 2. ORGANISED TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT PRIMARY COLUMN (2 cols on desktop) */}
        <div className="lg:col-span-2 space-y-6">
          {/* A. PROMINENT PHYSICAL TRADE-IN WORKSPACE (when applicable) */}
          {order.tradeIn && (
            <div id="order-tradein-section">
              <AdminOrderTradeInPanel order={order} saving={saving} onUpdateTradeIn={handleUpdateTradeIn} />
            </div>
          )}

          {/* B. PURCHASED PRODUCTS */}
          <div className="admin-card space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Package size={17} className="text-[#c59f27]" />
                <span>Purchased Products ({order.items.length})</span>
              </h3>
              <span className="text-xs font-bold text-slate-500">
                Subtotal: {formatGhs(financials.productSubtotal)}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {order.items.map((item, idx) => {
                const specs = item.specifications ?? {};
                const isUkUsedItem =
                  specs.conditionLane === "uk-used" ||
                  /uk used|excellent|very good/i.test(item.condition || "");
                const simLabel = specs.simConfiguration
                  ? formatSimConfigurationLabel(
                      specs.simConfiguration,
                      specs.simConfigurationDescription
                    )
                  : "";
                const extraSpecEntries = Object.entries(specs).filter(([key, val]) => {
                  if (!val || !val.trim()) return false;
                  const lower = key.toLowerCase();
                  if (
                    [
                      "storage",
                      "color",
                      "colour",
                      "finish",
                      "model",
                      "condition",
                      "conditionlane",
                      "selectedcondition",
                      "simconfiguration",
                      "simconfigurationdescription",
                      "regionofsale",
                      "applemodelidentifier",
                    ].includes(lower)
                  ) {
                    return false;
                  }
                  if (lower === "tradein" && val.trim().toLowerCase() === "no") return false;
                  return true;
                });

                return (
                <div key={idx} className="py-3.5 flex items-start gap-4" data-testid={`admin-order-item-${idx}`}>
                  {item.productImage ? (
                    <img
                      src={item.productImage}
                      alt={item.productName}
                      className="w-16 h-16 rounded-lg object-contain bg-slate-50 border border-slate-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-slate-100 border border-slate-200 grid place-items-center text-xs text-slate-400 font-semibold shrink-0">
                      No photo
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {item.isFreeGift ? (
                        <span className="admin-badge admin-badge-amber text-[10px] px-2 py-0.5 inline-block">
                          Promotional Free Gift
                        </span>
                      ) : (
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            isUkUsedItem
                              ? "bg-amber-100 text-amber-900 border border-amber-200"
                              : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          }`}
                        >
                          {isUkUsedItem
                            ? item.condition && item.condition.toLowerCase() !== "uk used"
                              ? `UK Used · ${item.condition}`
                              : "UK Used"
                            : "Brand New"}
                        </span>
                      )}
                      {simLabel && (
                        <span
                          data-testid="admin-order-item-sim"
                          className="inline-block rounded-full bg-slate-900 text-[#f8eed4] px-2 py-0.5 text-[10px] font-bold"
                        >
                          SIM: {simLabel}
                        </span>
                      )}
                      {specs.regionOfSale && (
                        <span
                          data-testid="admin-order-item-region"
                          className="inline-block rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold"
                        >
                          Region: {formatRegionOfSaleLabel(specs.regionOfSale)}
                        </span>
                      )}
                      {specs.appleModelIdentifier && (
                        <span
                          data-testid="admin-order-item-model-id"
                          className="inline-block rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 text-[10px] font-mono font-semibold"
                        >
                          {specs.appleModelIdentifier}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm">{item.productName}</h4>
                    <p className="text-xs text-slate-600 mt-0.5 font-medium">
                      {[
                        item.storage ? `Storage: ${item.storage}` : "",
                        item.colour ? `Colour: ${item.colour}` : "",
                        item.condition ? `Condition: ${item.condition}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {extraSpecEntries.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5" data-testid="admin-order-item-extra-specs">
                        {extraSpecEntries.map(([specKey, specVal]) => (
                          <span
                            key={specKey}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[10px] text-slate-700 font-medium"
                          >
                            {ORDER_SPEC_LABELS[specKey] || specKey}: {specVal}
                          </span>
                        ))}
                      </div>
                    )}
                    {item.includedItems && item.includedItems.length > 0 && (
                      <div className="mt-1.5 p-2 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600">
                        <strong className="text-slate-800">Bundle Contents:</strong>
                        <ul className="mt-1 pl-3.5 list-disc space-y-0.5">
                          {item.includedItems.map((inc, i) => (
                            <li key={i}>{inc}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-slate-700 font-semibold">
                        Qty: {item.quantity}{" "}
                        {item.isFreeGift ? "(Complimentary Gift)" : `× ${formatGhs(item.unitPrice)}`}
                      </span>
                      {item.variantId && (
                        <span className="text-[10px] font-mono text-slate-400">
                          Variant: {item.variantId}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="font-extrabold text-slate-900 text-sm whitespace-nowrap">
                    {item.isFreeGift ? (
                      <span className="text-emerald-600 font-bold">GH₵ 0</span>
                    ) : (
                      formatGhs(item.lineTotal)
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {/* C. FULFILMENT & DELIVERY CONTROLS */}
          <div id="order-fulfilment-section" className="admin-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  {order.customer.fulfilmentType === "delivery" ? (
                    <Truck size={17} className="text-[#c59f27]" />
                  ) : (
                    <Store size={17} className="text-[#c59f27]" />
                  )}
                  <span>
                    Fulfilment &amp; {order.customer.fulfilmentType === "delivery" ? "Dispatch" : "Store Pickup"} Controls
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Updates customer-visible order progress and logs directly into the activity timeline.
                </p>
              </div>
              <span className="admin-badge admin-badge-blue text-xs px-2.5 py-1">
                Current: {order.status}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {fullStatusButtons.map((st) => (
                <button
                  key={st}
                  type="button"
                  data-testid={`admin-order-status-${st.toLowerCase().replace(/\s+/g, "-")}`}
                  disabled={saving || st === order.status}
                  onClick={() => void changeStatus(st)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    st === order.status
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                  }`}
                >
                  {st === order.status && <CheckCircle2 size={14} className="text-emerald-400" />}
                  <span>{st}</span>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Operational Dispatch / Pickup Window Note (Optional — only enter actual confirmed info)
                </label>
                <input
                  type="text"
                  value={expectedDeliveryNoteInput}
                  onChange={(e) => setExpectedDeliveryNoteInput(e.target.value)}
                  placeholder={
                    order.customer.fulfilmentType === "delivery"
                      ? "e.g. Dispatched from Dome at 2:00 PM — ETA 3:00 PM"
                      : "e.g. Sealed unit reserved at Dome Pillar 2 counter"
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveExpectedNote()}
                className="admin-btn admin-btn-secondary admin-btn-sm shrink-0"
              >
                <Save size={13} />
                <span>Save Schedule Note</span>
              </button>
            </div>
          </div>

          {/* D. RIDER ASSIGNMENT PANEL (Delivery Only; Pickup explains disabled state) */}
          <AdminOrderRiderPanel order={order} saving={saving} onAssignRider={handleAssignRider} />

          {/* E. CHRONOLOGICAL ORDER ACTIVITY TIMELINE */}
          <div id="order-timeline-section">
            <AdminOrderActivityTimeline events={order.activityEvents ?? []} createdAt={order.createdAt} />
          </div>
        </div>

        {/* RIGHT SECONDARY COLUMN (1 col on desktop) */}
        <div className="space-y-6">
          {/* F. DEDICATED PAYMENT & ACCOUNTING LEDGER */}
          <div id="order-payment-section" className="admin-card space-y-4" data-testid="admin-payment-ledger">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <CreditCard size={17} className="text-[#c59f27]" />
                <span>Payment Summary</span>
              </h3>
              <span
                className={`admin-badge text-xs ${
                  order.paymentStatus === "Paid"
                    ? "admin-badge-emerald"
                    : order.paymentStatus === "Pending"
                    ? "admin-badge-amber"
                    : "admin-badge-rose"
                }`}
              >
                {order.paymentStatus}
              </span>
            </div>

            {/* Structured Financial Breakdown */}
            <div className="space-y-2 text-xs">
              {order.promotionSnapshot && (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between font-semibold">
                  <span>Promo: {order.promotionSnapshot.title}</span>
                  <span>{order.promotionSnapshot.type}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Product Subtotal</span>
                <strong className="text-slate-900">{formatGhs(financials.productSubtotal)}</strong>
              </div>
              {financials.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Promotional Discount</span>
                  <span>-{formatGhs(financials.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <strong className="text-slate-900">
                  {order.customer.fulfilmentType === "pickup"
                    ? "GH₵ 0 (Pickup)"
                    : financials.deliveryFeePending
                    ? "Pending"
                    : formatGhs(financials.deliveryFee)}
                </strong>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Approved Trade-In Credit</span>
                <span>
                  {financials.approvedTradeInCredit > 0
                    ? `-${formatGhs(financials.approvedTradeInCredit)}`
                    : "GH₵ 0"}
                </span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>Final Order Amount</span>
                <span>{formatGhs(financials.finalOrderAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-700 font-semibold">
                <span>Verified Amount Paid</span>
                <span className="text-emerald-700">{formatGhs(financials.amountPaid)}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold pt-2 border-t border-slate-200">
                <span className="text-slate-900">Outstanding Balance</span>
                <span className={financials.outstandingBalance > 0 ? "text-amber-700" : "text-emerald-700"}>
                  {formatGhs(financials.outstandingBalance)}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[0.72rem] text-slate-600 space-y-1">
              <div>
                <strong>Payment Method:</strong> {order.customer.preferredPaymentMethod}
              </div>
              {order.paymentReference && (
                <div>
                  <strong>Payment Ref:</strong> {order.paymentReference}
                </div>
              )}
              <div>
                <strong>Refund Status:</strong> {order.refundStatus || "None"}
              </div>
            </div>

            {/* Payment Status Pills */}
            <div className="space-y-1.5">
              <div className="text-[0.72rem] font-bold text-slate-700">Payment Status</div>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_STATUSES.map((pst) => (
                  <button
                    key={pst}
                    type="button"
                    data-testid={`admin-payment-status-${pst.toLowerCase()}`}
                    disabled={saving || pst === order.paymentStatus}
                    onClick={() => void changePaymentStatus(pst)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                      pst === order.paymentStatus
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                    }`}
                  >
                    {pst === order.paymentStatus && <CheckCircle2 size={12} className="text-emerald-400" />}
                    <span>{pst}</span>
                  </button>
                ))}
              </div>
              <p className="text-[0.7rem] text-slate-500 leading-snug m-0">
                Never count an estimated or pending trade-in offer as money received. Marking Paid requires verifying the full cash/MoMo payment amount below.
              </p>

              {/* Inline Verification Guard when Admin attempts to mark Paid while amount_paid < finalOrderAmount */}
              {paidConfirmOpen && (
                <div
                  data-testid="admin-verify-paid-panel"
                  className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5 text-xs"
                >
                  <div className="font-bold text-amber-950">
                    Confirm Verified Payment Before Marking Paid
                  </div>
                  <p className="text-[0.72rem] text-amber-900 leading-snug m-0">
                    Verified paid amount is currently <strong>{formatGhs(financials.amountPaid)}</strong> out of{" "}
                    <strong>{formatGhs(financials.finalOrderAmount)}</strong>
                    {financials.approvedTradeInCredit > 0
                      ? ` (after ${formatGhs(financials.approvedTradeInCredit)} approved trade-in credit — credit is never counted as cash paid)`
                      : ""}
                    . Confirm the actual MoMo, bank transfer, or cash received:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[0.7rem] font-bold text-amber-950 mb-1">
                        Verified Cash / MoMo Received (GHS)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        data-testid="admin-verify-paid-amount-input"
                        value={paidConfirmAmountInput}
                        onChange={(e) => setPaidConfirmAmountInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[0.7rem] font-bold text-amber-950 mb-1">
                        MoMo / Bank / Receipt Reference (Optional)
                      </label>
                      <input
                        type="text"
                        data-testid="admin-verify-paid-ref-input"
                        value={paidConfirmRefInput}
                        onChange={(e) => setPaidConfirmRefInput(e.target.value)}
                        placeholder="e.g. MoMo TXN 884210"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-900"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      data-testid="admin-confirm-full-paid-btn"
                      onClick={() => void handleConfirmVerifiedPaid("full")}
                      className="admin-btn admin-btn-primary admin-btn-sm"
                    >
                      <CheckCircle2 size={13} />
                      <span>Confirm Verified &amp; Mark Paid</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      data-testid="admin-record-partial-payment-btn"
                      onClick={() => void handleConfirmVerifiedPaid("partial")}
                      className="admin-btn admin-btn-secondary admin-btn-sm"
                    >
                      <span>Record Partial (Keep Pending)</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setPaidConfirmOpen(false)}
                      className="admin-btn admin-btn-secondary admin-btn-sm text-slate-600"
                    >
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Editable Ledger Form */}
            <form onSubmit={handleSaveFinancialLedger} className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Delivery Fee (GHS)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={deliveryFeeInput}
                    onChange={(e) => setDeliveryFeeInput(e.target.value)}
                    placeholder="Pending"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount Paid (GHS)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    data-testid="admin-amount-paid-input"
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment Reference (MoMo / Receipt #)</label>
                <input
                  type="text"
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                  placeholder="e.g. MoMo TXN 772940182"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Refund Status</label>
                <select
                  value={refundStatusInput}
                  onChange={(e) => setRefundStatusInput(e.target.value as RefundStatus)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                >
                  {REFUND_STATUSES.map((rs) => (
                    <option key={rs} value={rs}>
                      {rs}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                data-testid="admin-save-payment-ledger-btn"
                className="admin-btn admin-btn-primary admin-btn-sm w-full"
              >
                <Save size={13} />
                <span>{saving ? "Saving..." : "Save Payment Ledger"}</span>
              </button>
            </form>
          </div>

          {/* G. CUSTOMER INFORMATION & DESTINATION */}
          <div className="admin-card space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <User size={17} className="text-[#c59f27]" />
              <h3 className="font-bold text-slate-900 text-sm">Customer Information</h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Customer Full Name</span>
                <span className="font-bold text-slate-900 text-sm">{order.customer.fullName}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-400 block font-medium">Primary Phone</span>
                  <span className="font-bold text-slate-900">{order.customer.phone}</span>
                </div>
                {order.customer.whatsapp && (
                  <div>
                    <span className="text-slate-400 block font-medium">WhatsApp</span>
                    <span className="font-bold text-emerald-700">{order.customer.whatsapp}</span>
                  </div>
                )}
              </div>
              {order.customer.email && (
                <div>
                  <span className="text-slate-400 block font-medium">Email Address</span>
                  <span className="font-medium text-slate-800">{order.customer.email}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div>
                  <span className="text-slate-400 block font-medium">Delivery / Pickup Preference</span>
                  <span className="admin-badge admin-badge-slate mt-0.5">
                    {order.customer.fulfilmentType === "delivery" ? "Doorstep Delivery" : "In-Store Pickup"}
                  </span>
                </div>

                {order.customer.fulfilmentType === "delivery" ? (
                  <>
                    {order.customer.deliveryAddress && (
                      <div>
                        <span className="text-slate-400 block font-medium">Complete Delivery Address</span>
                        <span className="font-semibold text-slate-900 block mt-0.5">
                          {order.customer.deliveryAddress}
                        </span>
                      </div>
                    )}
                    {order.customer.landmark && (
                      <div>
                        <span className="text-slate-400 block font-medium">Landmark</span>
                        <span className="font-medium text-slate-800">{order.customer.landmark}</span>
                      </div>
                    )}
                    {(order.customer.city || order.customer.region) && (
                      <div>
                        <span className="text-slate-400 block font-medium">City &amp; Region</span>
                        <span className="font-medium text-slate-800">
                          {[order.customer.city, order.customer.region].filter(Boolean).join(", ")}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div>
                    <span className="text-slate-400 block font-medium">Showroom Pickup Location</span>
                    <span className="font-semibold text-slate-900">{business.address}</span>
                  </div>
                )}

                {order.customer.additionalNote && (
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/70 mt-2">
                    <span className="text-amber-800 font-bold block text-[0.68rem] uppercase">
                      Customer Instructions / Notes
                    </span>
                    <p className="text-slate-700 mt-1 whitespace-pre-line">{order.customer.additionalNote}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <a
                href={orderRequestWhatsAppUrl(order)}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-btn admin-btn-secondary w-full text-emerald-700 border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 text-xs"
              >
                <MessageCircle size={15} />
                <span>Contact on WhatsApp</span>
              </a>
              <a href={`tel:${order.customer.phone}`} className="admin-btn admin-btn-secondary w-full text-xs">
                <Phone size={14} />
                <span>Call Customer Directly</span>
              </a>
              {order.trackingToken && (
                <button
                  type="button"
                  onClick={() => void copyCustomerTrackingUrl()}
                  className="admin-btn admin-btn-secondary w-full text-xs"
                >
                  <KeyRound size={14} />
                  <span>{copiedTrackingLink ? "Copied Private Tracking Link" : "Copy Private Customer Tracking Link"}</span>
                </button>
              )}
            </div>
          </div>

          {/* H. PRIVATE INTERNAL STAFF NOTES */}
          <div className="admin-card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">Internal Staff Notes</h3>
              <span className="text-[0.68rem] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                Admin-Only
              </span>
            </div>
            <p className="text-xs text-slate-500 m-0">
              Private operational notes (IMEI, serial checks, MoMo verification). Never visible on customer tracking pages.
            </p>
            <form onSubmit={handleSaveStaffNote} className="space-y-2">
              <textarea
                rows={3}
                value={staffNote}
                onChange={(e) => setStaffNote(e.target.value)}
                placeholder="Log internal comments, IMEI/serial check, verification details..."
                className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <span className="text-[0.72rem] text-slate-400">
                  {noteSaved ? (
                    <span className="text-emerald-600 font-bold">Saved!</span>
                  ) : (
                    "Persisted to orders.admin_note"
                  )}
                </span>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-secondary admin-btn-sm">
                  <Save size={13} />
                  <span>{saving ? "Saving..." : "Save Note"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Safe Delete Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-6">
              <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 grid place-items-center mb-4">
                <AlertTriangle size={24} className="text-rose-600" />
              </div>

              <h3 className="text-lg font-bold text-slate-900">Delete Order Safely</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                You are about to remove order{" "}
                <span className="font-mono font-bold text-slate-900">{order.referenceNumber}</span> (
                {formatGhs(financials.finalOrderAmount)} &bull; {order.customer.fullName}).
              </p>

              <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="deleteMode"
                    checked={!hardDelete}
                    onChange={() => setHardDelete(false)}
                    className="mt-0.5 text-slate-900 focus:ring-slate-900"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Soft Delete (Recommended)</span>
                    <span className="text-[0.72rem] text-slate-500 block leading-tight">
                      Hides order from all views while preserving historical revenue, customer record, and audit log.
                    </span>
                  </div>
                </label>

                <div className="border-t border-slate-200/80 my-1" />

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="deleteMode"
                    checked={hardDelete}
                    onChange={() => setHardDelete(true)}
                    className="mt-0.5 text-rose-600 focus:ring-rose-600"
                  />
                  <div>
                    <span className="text-xs font-bold text-rose-700 block">Permanent Hard Delete</span>
                    <span className="text-[0.72rem] text-slate-500 block leading-tight">
                      Requires AAL2 MFA admin permission. Writes full snapshot to audit log, then purges order records. Customers and products are never deleted.
                    </span>
                  </div>
                </label>
              </div>

              <div className="mt-4">
                <label className="block text-[0.72rem] font-bold text-slate-700 mb-1">
                  Reason for Deletion (Logged in Audit History):
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="e.g. Duplicate order, test run, customer canceled..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#d4af37]/30"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteModalOpen(false)}
                className="admin-btn admin-btn-secondary admin-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleExecuteDelete()}
                className={`admin-btn admin-btn-sm font-bold text-white shadow-xs ${
                  hardDelete ? "bg-rose-700 hover:bg-rose-800" : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {saving ? "Removing..." : hardDelete ? "Confirm Hard Delete" : "Confirm Soft Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
