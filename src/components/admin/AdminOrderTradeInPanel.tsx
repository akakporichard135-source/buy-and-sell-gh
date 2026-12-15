import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Handshake,
  HelpCircle,
  Lock,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { business } from "../../config/business";
import {
  canApplyTradeInCredit,
  canMutateTradeInAction,
  canRecordHandover,
  canSendTradeInOffer,
  isPhysicalInspectionCompleted,
  resolveOrderFinancials,
} from "../../orders/orderWorkflow";
import {
  TRADE_IN_ACCESSORIES,
  TRADE_IN_OVERALL_CONDITIONS,
  type StoredOrderRequest,
  type TradeInOverallCondition,
} from "../../types/order";
import { formatGhs } from "../../utils/format";

interface AdminOrderTradeInPanelProps {
  order: StoredOrderRequest;
  saving: boolean;
  onUpdateTradeIn: (payload: Record<string, unknown>, successMessage: string) => Promise<void>;
}

type TradeInTab = "review" | "inspection" | "offer" | "handover";

function defaultTabForStatus(status: string): TradeInTab {
  if (status === "Inspection Completed" || status === "Offer Sent" || status === "Declined") return "offer";
  if (["Accepted", "Awaiting Device Handover", "Device Received", "Credit Applied", "Completed"].includes(status)) {
    return "handover";
  }
  if (status === "Inspection Scheduled" || status === "Inspection in Progress") return "inspection";
  return "review";
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

export function AdminOrderTradeInPanel({ order, saving, onUpdateTradeIn }: AdminOrderTradeInPanelProps) {
  const tradeIn = order.tradeIn;
  const [activeTab, setActiveTab] = useState<TradeInTab>(() =>
    tradeIn ? defaultTabForStatus(tradeIn.status) : "review"
  );
  const [localError, setLocalError] = useState("");

  // Review / Schedule state
  const [inspectionLocation, setInspectionLocation] = useState(
    tradeIn?.inspectionLocation || business.address
  );
  const [scheduledAt, setScheduledAt] = useState(toDatetimeLocalValue(tradeIn?.inspectionScheduledAt));
  const [clarificationNote, setClarificationNote] = useState(tradeIn?.clarificationRequestNote || "");

  // Physical Inspection Checklist state
  const [verifiedModel, setVerifiedModel] = useState(
    tradeIn?.verifiedModel || (tradeIn ? `${tradeIn.deviceBrand} ${tradeIn.deviceModel}` : "")
  );
  const [verifiedStorage, setVerifiedStorage] = useState(tradeIn?.verifiedStorage || tradeIn?.deviceStorage || "");
  const [verifiedCondition, setVerifiedCondition] = useState<TradeInOverallCondition>(
    tradeIn?.verifiedOverallCondition || tradeIn?.declaredOverallCondition || "Good"
  );
  const [verifiedScreen, setVerifiedScreen] = useState(
    tradeIn?.verifiedScreenCondition || tradeIn?.declaredScreenCondition || ""
  );
  const [verifiedBody, setVerifiedBody] = useState(
    tradeIn?.verifiedBodyCondition || tradeIn?.declaredBodyCondition || ""
  );
  const [verifiedBattery, setVerifiedBattery] = useState(
    tradeIn?.verifiedBatteryHealth || tradeIn?.declaredBatteryHealth || ""
  );
  const [verifiedPower, setVerifiedPower] = useState(tradeIn?.verifiedPowerAndFunctionality || "Verified working");
  const [verifiedCameras, setVerifiedCameras] = useState(tradeIn?.verifiedCameras || "Verified working");
  const [verifiedSpeakers, setVerifiedSpeakers] = useState(tradeIn?.verifiedSpeakers || "Verified working");
  const [verifiedButtons, setVerifiedButtons] = useState(tradeIn?.verifiedButtons || "Verified working");
  const [verifiedCharging, setVerifiedCharging] = useState(tradeIn?.verifiedCharging || "Verified working");
  const [verifiedConnectivity, setVerifiedConnectivity] = useState(
    tradeIn?.verifiedConnectivity || "Wi-Fi, Bluetooth & Cellular OK"
  );
  const [verifiedRepairs, setVerifiedRepairs] = useState(
    tradeIn?.verifiedRepairs || (tradeIn?.declaredRepaired ? tradeIn.declaredRepairDetails || "Previously repaired" : "No prior repair signs")
  );
  const [verifiedWater, setVerifiedWater] = useState(
    tradeIn?.verifiedWaterDamage || (tradeIn?.declaredWaterDamage ? "Water damage declared/visible" : "No liquid indicators triggered")
  );
  const [verifiedFaults, setVerifiedFaults] = useState(tradeIn?.verifiedOtherFaults || tradeIn?.declaredKnownFaults || "");
  const [verifiedAccessories, setVerifiedAccessories] = useState<string[]>(
    tradeIn?.verifiedAccessories && tradeIn.verifiedAccessories.length > 0
      ? tradeIn.verifiedAccessories
      : tradeIn?.declaredAccessories ?? []
  );
  const [verifiedFindMyOff, setVerifiedFindMyOff] = useState<boolean>(Boolean(tradeIn?.verifiedFindMyOff));
  const [verifiedActivationClear, setVerifiedActivationClear] = useState<boolean>(
    Boolean(tradeIn?.verifiedActivationLockClear)
  );
  const [discrepancies, setDiscrepancies] = useState(tradeIn?.conditionDiscrepancies || "");
  const [inspectorName, setInspectorName] = useState(tradeIn?.inspectorName || "");
  const [preliminaryEstimate, setPreliminaryEstimate] = useState(
    tradeIn?.preliminaryEstimate ? String(tradeIn.preliminaryEstimate) : ""
  );
  const [internalNotes, setInternalNotes] = useState(tradeIn?.internalInspectionNotes || "");

  // Final Offer state
  const [finalOfferAmount, setFinalOfferAmount] = useState(
    tradeIn?.finalOfferAmount ? String(tradeIn.finalOfferAmount) : ""
  );
  const [offerNotes, setOfferNotes] = useState(tradeIn?.offerNotes || "");
  const [offerExpiresAt, setOfferExpiresAt] = useState(toDatetimeLocalValue(tradeIn?.offerExpiresAt));

  // Handover state
  const [handoverReceivedBy, setHandoverReceivedBy] = useState(tradeIn?.handoverReceivedBy || "");
  const [handoverCondition, setHandoverCondition] = useState(
    tradeIn?.handoverConditionAtReceipt || tradeIn?.verifiedOverallCondition || ""
  );

  useEffect(() => {
    if (!tradeIn) return;
    setInspectionLocation(tradeIn.inspectionLocation || business.address);
    setScheduledAt(toDatetimeLocalValue(tradeIn.inspectionScheduledAt));
    setClarificationNote(tradeIn.clarificationRequestNote || "");
    setVerifiedModel(tradeIn.verifiedModel || `${tradeIn.deviceBrand} ${tradeIn.deviceModel}`);
    setVerifiedStorage(tradeIn.verifiedStorage || tradeIn.deviceStorage || "");
    setVerifiedCondition(tradeIn.verifiedOverallCondition || tradeIn.declaredOverallCondition || "Good");
    setVerifiedScreen(tradeIn.verifiedScreenCondition || tradeIn.declaredScreenCondition || "");
    setVerifiedBody(tradeIn.verifiedBodyCondition || tradeIn.declaredBodyCondition || "");
    setVerifiedBattery(tradeIn.verifiedBatteryHealth || tradeIn.declaredBatteryHealth || "");
    setDiscrepancies(tradeIn.conditionDiscrepancies || "");
    setInspectorName(tradeIn.inspectorName || "");
    setPreliminaryEstimate(tradeIn.preliminaryEstimate ? String(tradeIn.preliminaryEstimate) : "");
    setInternalNotes(tradeIn.internalInspectionNotes || "");
    setFinalOfferAmount(tradeIn.finalOfferAmount ? String(tradeIn.finalOfferAmount) : "");
    setOfferNotes(tradeIn.offerNotes || "");
    setOfferExpiresAt(toDatetimeLocalValue(tradeIn.offerExpiresAt));
    setHandoverReceivedBy(tradeIn.handoverReceivedBy || "");
    setHandoverCondition(tradeIn.handoverConditionAtReceipt || tradeIn.verifiedOverallCondition || "");
  }, [tradeIn?.updatedAt, tradeIn?.status]);

  if (!tradeIn) return null;

  const financials = resolveOrderFinancials(order);
  const grossOrderTotal = Math.max(0, financials.productSubtotal - financials.discountAmount) + financials.deliveryFee;
  const offerNumeric = Number(finalOfferAmount);
  const inspectionCompleted = isPhysicalInspectionCompleted(tradeIn);
  const canScheduleOrReview = canMutateTradeInAction(tradeIn, "schedule_inspection").allowed;
  const canInspect = canMutateTradeInAction(tradeIn, "save_inspection").allowed;
  const canReject = canMutateTradeInAction(tradeIn, "set_status", "Rejected").allowed;
  const canCancel = canMutateTradeInAction(tradeIn, "set_status", "Cancelled").allowed;
  const offerGuard = canSendTradeInOffer(tradeIn, offerNumeric, grossOrderTotal);
  const handoverGuard = canRecordHandover(tradeIn);
  const creditGuard = canApplyTradeInCredit(tradeIn);

  const toggleVerifiedAccessory = (acc: string) => {
    setVerifiedAccessories((prev) => (prev.includes(acc) ? prev.filter((item) => item !== acc) : [...prev, acc]));
  };

  const runAction = async (payload: Record<string, unknown>, msg: string) => {
    setLocalError("");
    try {
      await onUpdateTradeIn(payload, msg);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Trade-in action failed.");
    }
  };

  const statusBadgeClass =
    tradeIn.status === "Credit Applied" || tradeIn.status === "Completed" || tradeIn.status === "Device Received"
      ? "admin-badge-emerald"
      : ["Declined", "Rejected", "Cancelled"].includes(tradeIn.status)
      ? "admin-badge-rose"
      : ["Offer Sent", "Accepted", "Awaiting Device Handover"].includes(tradeIn.status)
      ? "admin-badge-blue"
      : "admin-badge-amber";

  return (
    <div
      className="admin-card space-y-5 border-amber-200/80"
      data-testid="admin-order-tradein-panel"
      style={{ background: "linear-gradient(180deg, #fffdf7 0%, #ffffff 100%)" }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-amber-200/70">
        <div>
          <div className="flex items-center gap-2">
            <ArrowLeftRight size={18} className="text-[#c59f27]" />
            <h3 className="font-bold text-slate-900 text-sm">
              Physical Trade-In Management ({tradeIn.tradeInReference})
            </h3>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            <strong>
              {tradeIn.deviceBrand} {tradeIn.deviceModel}
            </strong>
            {tradeIn.deviceStorage ? ` · ${tradeIn.deviceStorage}` : ""}
            {tradeIn.deviceColour ? ` · ${tradeIn.deviceColour}` : ""} · Category: {tradeIn.deviceCategory}
          </p>
        </div>
        <span className={`admin-badge text-xs px-2.5 py-1 ${statusBadgeClass}`} data-testid="admin-tradein-status-pill">
          {tradeIn.status}
        </span>
      </div>

      {/* Customer-Declared Summary Strip */}
      <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-slate-800 uppercase tracking-wider text-[0.7rem]">
            Customer Declaration (Unverified Until Inspected)
          </span>
          <span className="text-[0.72rem] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
            {tradeIn.inspectionArrangement === "appointment_request"
              ? `Appointment Requested: ${tradeIn.requestedAppointmentNote || "Time TBC"}`
              : `Store Visit: ${tradeIn.inspectionLocation}`}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-slate-700">
          <div>
            <span className="text-slate-400">Overall:</span> <strong>{tradeIn.declaredOverallCondition}</strong>
          </div>
          <div>
            <span className="text-slate-400">Screen:</span> <strong>{tradeIn.declaredScreenCondition}</strong>
          </div>
          <div>
            <span className="text-slate-400">Body:</span> <strong>{tradeIn.declaredBodyCondition}</strong>
          </div>
          <div>
            <span className="text-slate-400">Battery:</span>{" "}
            <strong>{tradeIn.declaredBatteryHealth || "Not stated"}</strong>
          </div>
          <div>
            <span className="text-slate-400">Repaired:</span>{" "}
            <strong>{tradeIn.declaredRepaired ? `Yes (${tradeIn.declaredRepairDetails || "Details TBC"})` : "No"}</strong>
          </div>
          <div>
            <span className="text-slate-400">Water Damage:</span>{" "}
            <strong>{tradeIn.declaredWaterDamage ? "Yes" : "No"}</strong>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {[
            { ok: tradeIn.declaredPowersOn, label: "Powers On" },
            { ok: tradeIn.declaredTouchscreenWorks, label: "Touchscreen" },
            { ok: tradeIn.declaredCamerasWork, label: "Cameras" },
            { ok: tradeIn.declaredSpeakersButtonsWork, label: "Speakers/Buttons" },
            { ok: tradeIn.declaredChargingPortWorks, label: "Charging" },
          ].map((chk) => (
            <span
              key={chk.label}
              className={`px-2 py-0.5 rounded-full text-[0.7rem] font-semibold ${
                chk.ok ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {chk.ok ? "✓" : "✕"} {chk.label}
            </span>
          ))}
        </div>
        {tradeIn.declaredKnownFaults && (
          <div className="text-amber-900 bg-amber-50/70 p-2 rounded-lg border border-amber-200/70">
            <strong>Declared Faults:</strong> {tradeIn.declaredKnownFaults}
          </div>
        )}
        {tradeIn.declaredAccessories.length > 0 && (
          <div className="text-slate-600">
            <strong>Accessories:</strong> {tradeIn.declaredAccessories.join(", ")}
            {tradeIn.declaredOtherAccessories ? ` (${tradeIn.declaredOtherAccessories})` : ""}
          </div>
        )}
      </div>

      {/* Compact Workflow Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {(
          [
            { id: "review", label: "1. Schedule & Review", icon: CalendarClock },
            { id: "inspection", label: "2. Physical Inspection", icon: ClipboardCheck },
            { id: "offer", label: "3. Final Offer", icon: Send },
            { id: "handover", label: "4. Handover & Credit", icon: Handshake },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`tradein-tab-${tab.id}`}
              onClick={() => {
                setActiveTab(tab.id);
                setLocalError("");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {localError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {/* TAB 1: REVIEW & SCHEDULE */}
      {activeTab === "review" && (
        <div className="space-y-4 text-xs">
          {!canScheduleOrReview && (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
              {canMutateTradeInAction(tradeIn, "schedule_inspection").reason}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Inspection Location</label>
              <input
                type="text"
                value={inspectionLocation}
                disabled={!canScheduleOrReview}
                onChange={(e) => setInspectionLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Scheduled Inspection Date &amp; Time</label>
              <input
                type="datetime-local"
                value={scheduledAt}
                disabled={!canScheduleOrReview}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || !canScheduleOrReview}
              data-testid="admin-schedule-inspection-btn"
              onClick={() =>
                void runAction(
                  {
                    action: "schedule_inspection",
                    inspection_location: inspectionLocation,
                    inspection_scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
                    internal_inspection_notes: internalNotes,
                  },
                  "Physical inspection scheduled and logged in timeline."
                )
              }
              className="admin-btn admin-btn-primary admin-btn-sm"
            >
              <CalendarClock size={14} />
              <span>Confirm / Schedule Physical Inspection</span>
            </button>

            <button
              type="button"
              disabled={saving || !canScheduleOrReview}
              onClick={() =>
                void runAction(
                  { action: "set_status", status: "Pending Review", internal_inspection_notes: internalNotes },
                  "Trade-in marked Pending Review."
                )
              }
              className="admin-btn admin-btn-secondary admin-btn-sm"
            >
              Mark Pending Review
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <label className="block font-bold text-slate-700">Request Clarification from Customer (Optional)</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={clarificationNote}
                disabled={!canScheduleOrReview}
                onChange={(e) => setClarificationNote(e.target.value)}
                placeholder="e.g. Please confirm storage size and whether Face ID works before visiting."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs disabled:opacity-60"
              />
              <button
                type="button"
                disabled={saving || !canScheduleOrReview || !clarificationNote.trim()}
                onClick={() =>
                  void runAction(
                    {
                      action: "request_clarification",
                      clarification_request_note: clarificationNote,
                      internal_inspection_notes: internalNotes,
                    },
                    "Clarification request recorded."
                  )
                }
                className="admin-btn admin-btn-secondary admin-btn-sm shrink-0"
              >
                <HelpCircle size={14} />
                <span>Request Info</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || !canReject}
              onClick={() =>
                void runAction(
                  { action: "set_status", status: "Rejected", internal_inspection_notes: internalNotes },
                  "Trade-in request rejected."
                )
              }
              className="admin-btn admin-btn-secondary admin-btn-sm text-rose-600 border-rose-200 hover:bg-rose-50 disabled:opacity-50"
            >
              <XCircle size={14} />
              <span>Reject Trade-In</span>
            </button>
            <button
              type="button"
              disabled={saving || !canCancel}
              onClick={() =>
                void runAction(
                  { action: "set_status", status: "Cancelled", internal_inspection_notes: internalNotes },
                  "Trade-in request cancelled."
                )
              }
              className="admin-btn admin-btn-secondary admin-btn-sm text-slate-600 disabled:opacity-50"
            >
              Cancel Trade-In
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: PHYSICAL INSPECTION CHECKLIST */}
      {activeTab === "inspection" && (
        <div className="space-y-4 text-xs" data-testid="admin-inspection-checklist">
          {!canInspect && (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
              {canMutateTradeInAction(tradeIn, "save_inspection").reason}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Verified Model *</label>
              <input
                type="text"
                value={verifiedModel}
                onChange={(e) => setVerifiedModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Verified Storage</label>
              <input
                type="text"
                value={verifiedStorage}
                onChange={(e) => setVerifiedStorage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Verified Overall Condition *</label>
              <select
                value={verifiedCondition}
                onChange={(e) => setVerifiedCondition(e.target.value as TradeInOverallCondition)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              >
                {TRADE_IN_OVERALL_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Screen Inspection</label>
              <input
                type="text"
                value={verifiedScreen}
                onChange={(e) => setVerifiedScreen(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Body / Frame Inspection</label>
              <input
                type="text"
                value={verifiedBody}
                onChange={(e) => setVerifiedBody(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Verified Battery Health</label>
              <input
                type="text"
                value={verifiedBattery}
                onChange={(e) => setVerifiedBattery(e.target.value)}
                placeholder="e.g. 84% (Service)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Power &amp; Functionality</label>
              <input
                type="text"
                value={verifiedPower}
                onChange={(e) => setVerifiedPower(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Cameras</label>
              <input
                type="text"
                value={verifiedCameras}
                onChange={(e) => setVerifiedCameras(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Speakers &amp; Audio</label>
              <input
                type="text"
                value={verifiedSpeakers}
                onChange={(e) => setVerifiedSpeakers(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Buttons &amp; Biometrics</label>
              <input
                type="text"
                value={verifiedButtons}
                onChange={(e) => setVerifiedButtons(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Charging Port / MagSafe</label>
              <input
                type="text"
                value={verifiedCharging}
                onChange={(e) => setVerifiedCharging(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Connectivity (Wi-Fi / Cellular)</label>
              <input
                type="text"
                value={verifiedConnectivity}
                onChange={(e) => setVerifiedConnectivity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Repairs Observed</label>
              <input
                type="text"
                value={verifiedRepairs}
                onChange={(e) => setVerifiedRepairs(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Water / Liquid Check</label>
              <input
                type="text"
                value={verifiedWater}
                onChange={(e) => setVerifiedWater(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Other Faults</label>
              <input
                type="text"
                value={verifiedFaults}
                onChange={(e) => setVerifiedFaults(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>

          {/* Apple / Security In-Person Verification (NO passwords ever collected) */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <ShieldCheck size={15} className="text-[#c59f27]" />
              <span>Security &amp; Ownership Verification (In Person — Never Collect Customer Passwords)</span>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={verifiedFindMyOff}
                  onChange={(e) => setVerifiedFindMyOff(e.target.checked)}
                />
                <span>Find My / Device Tracking Turned Off</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={verifiedActivationClear}
                  onChange={(e) => setVerifiedActivationClear(e.target.checked)}
                />
                <span>Activation Lock / Google FRP Clear</span>
              </label>
            </div>
          </div>

          {/* Verified Accessories */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Accessories Verified Physically</label>
            <div className="flex flex-wrap gap-2">
              {TRADE_IN_ACCESSORIES.map((acc) => {
                const checked = verifiedAccessories.includes(acc);
                return (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => toggleVerifiedAccessory(acc)}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold ${
                      checked
                        ? "bg-amber-50 border-amber-400 text-amber-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    {checked ? "✓ " : ""}
                    {acc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Discrepancies & Inspector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Condition Discrepancies vs Customer Declaration (Customer Visible)
              </label>
              <textarea
                rows={2}
                value={discrepancies}
                onChange={(e) => setDiscrepancies(e.target.value)}
                placeholder="e.g. Back glass has a hairline crack and battery health is 78% rather than 88%."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div className="space-y-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Inspector Name</label>
                <input
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  placeholder="e.g. Richard / Dome Lead Inspector"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Non-Binding Preliminary Estimate (Optional, GHS — Never Counted as Credit)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={preliminaryEstimate}
                  onChange={(e) => setPreliminaryEstimate(e.target.value)}
                  placeholder="Optional reference estimate"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          {/* Private Internal Inspection Notes */}
          <div className="p-3 rounded-xl bg-slate-900/5 border border-slate-200">
            <label className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
              <Lock size={13} className="text-slate-600" />
              <span>Internal Private Inspection Notes (Admin-Only — NEVER Exposed to Customer)</span>
            </label>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Internal resale margin, serial/IMEI audit notes, refurbishment cost estimate..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || !canInspect}
              data-testid="admin-save-inspection-progress-btn"
              onClick={() =>
                void runAction(
                  {
                    action: "save_inspection",
                    mark_completed: false,
                    verified_model: verifiedModel,
                    verified_storage: verifiedStorage,
                    verified_overall_condition: verifiedCondition,
                    verified_screen_condition: verifiedScreen,
                    verified_body_condition: verifiedBody,
                    verified_battery_health: verifiedBattery,
                    verified_power_and_functionality: verifiedPower,
                    verified_cameras: verifiedCameras,
                    verified_speakers: verifiedSpeakers,
                    verified_buttons: verifiedButtons,
                    verified_charging: verifiedCharging,
                    verified_connectivity: verifiedConnectivity,
                    verified_repairs: verifiedRepairs,
                    verified_water_damage: verifiedWater,
                    verified_other_faults: verifiedFaults,
                    verified_accessories: verifiedAccessories,
                    verified_find_my_off: verifiedFindMyOff,
                    verified_activation_lock_clear: verifiedActivationClear,
                    condition_discrepancies: discrepancies,
                    inspector_name: inspectorName,
                    preliminary_estimate: preliminaryEstimate || null,
                    internal_inspection_notes: internalNotes,
                  },
                  "Physical inspection saved as In Progress."
                )
              }
              className="admin-btn admin-btn-secondary admin-btn-sm"
            >
              Save In Progress
            </button>

            <button
              type="button"
              disabled={saving || !canInspect}
              data-testid="admin-complete-inspection-btn"
              onClick={() =>
                void runAction(
                  {
                    action: "save_inspection",
                    mark_completed: true,
                    verified_model: verifiedModel,
                    verified_storage: verifiedStorage,
                    verified_overall_condition: verifiedCondition,
                    verified_screen_condition: verifiedScreen,
                    verified_body_condition: verifiedBody,
                    verified_battery_health: verifiedBattery,
                    verified_power_and_functionality: verifiedPower,
                    verified_cameras: verifiedCameras,
                    verified_speakers: verifiedSpeakers,
                    verified_buttons: verifiedButtons,
                    verified_charging: verifiedCharging,
                    verified_connectivity: verifiedConnectivity,
                    verified_repairs: verifiedRepairs,
                    verified_water_damage: verifiedWater,
                    verified_other_faults: verifiedFaults,
                    verified_accessories: verifiedAccessories,
                    verified_find_my_off: verifiedFindMyOff,
                    verified_activation_lock_clear: verifiedActivationClear,
                    condition_discrepancies: discrepancies,
                    inspector_name: inspectorName,
                    preliminary_estimate: preliminaryEstimate || null,
                    internal_inspection_notes: internalNotes,
                  },
                  "Physical inspection completed! You can now send a final trade-in offer."
                ).then(() => setActiveTab("offer"))
              }
              className="admin-btn admin-btn-primary admin-btn-sm"
            >
              <CheckCircle2 size={14} />
              <span>Complete Physical Inspection</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: FINAL VALUATION OFFER */}
      {activeTab === "offer" && (
        <div className="space-y-4 text-xs" data-testid="admin-tradein-offer-tab">
          {!canMutateTradeInAction(tradeIn, "send_offer").allowed ? (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
              {canMutateTradeInAction(tradeIn, "send_offer").reason}
            </div>
          ) : !inspectionCompleted ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-semibold">
              Complete the Physical Inspection checklist (Tab 2 → <strong>Complete Physical Inspection</strong>) before sending a final offer. &ldquo;Save In Progress&rdquo; does not qualify.
            </div>
          ) : null}

          {tradeIn.customerDecision && (
            <div
              className={`p-3.5 rounded-xl border font-semibold ${
                tradeIn.customerDecision === "accepted"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-900"
              }`}
            >
              <div>
                Customer Decision: <span className="uppercase">{tradeIn.customerDecision}</span>{" "}
                {tradeIn.finalOfferAmount ? `(${formatGhs(tradeIn.finalOfferAmount)})` : ""}
              </div>
              {tradeIn.customerDecisionNote && (
                <div className="mt-1 font-normal">Customer note: &ldquo;{tradeIn.customerDecisionNote}&rdquo;</div>
              )}
              {tradeIn.customerDecision === "declined" && (
                <div className="mt-1 font-normal">
                  The customer declined this valuation. The original order remains payable at full price, or you can send a revised offer if agreed.
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Final Confirmed Trade-In Offer (GHS) *
              </label>
              <input
                type="number"
                min={1}
                max={grossOrderTotal}
                step="1"
                data-testid="admin-final-offer-input"
                value={finalOfferAmount}
                onChange={(e) => setFinalOfferAmount(e.target.value)}
                placeholder={`Max ${grossOrderTotal.toLocaleString()} GHS`}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold"
              />
              <span className="text-[0.7rem] text-slate-500 mt-1 block">
                Order gross total: {formatGhs(grossOrderTotal)}. Automatic excess cash payouts are disabled in v1.
              </span>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Offer Expiry (Optional)</label>
              <input
                type="datetime-local"
                value={offerExpiresAt}
                onChange={(e) => setOfferExpiresAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Offer Explanation / Notes (Shown to Customer on Tracking Page)
            </label>
            <textarea
              rows={2}
              value={offerNotes}
              onChange={(e) => setOfferNotes(e.target.value)}
              placeholder="e.g. Verified in-store at Dome Pillar 2. Includes original box; adjusted slightly for 84% battery health."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>

          {!offerGuard.allowed && finalOfferAmount.trim() !== "" && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              {offerGuard.reason}
            </div>
          )}

          <button
            type="button"
            disabled={saving || !offerGuard.allowed}
            data-testid="admin-send-offer-btn"
            onClick={() =>
              void runAction(
                {
                  action: "send_offer",
                  final_offer_amount: offerNumeric,
                  offer_notes: offerNotes,
                  offer_expires_at: offerExpiresAt ? new Date(offerExpiresAt).toISOString() : null,
                },
                `Final trade-in offer of ${formatGhs(offerNumeric)} sent to customer.`
              )
            }
            className="admin-btn admin-btn-primary admin-btn-sm"
          >
            <Send size={14} />
            <span>Send Final Offer to Customer</span>
          </button>
        </div>
      )}

      {/* TAB 4: PHYSICAL HANDOVER & CREDIT APPLICATION */}
      {activeTab === "handover" && (
        <div className="space-y-4 text-xs" data-testid="admin-tradein-handover-tab">
          {/* Step A: Physical Handover */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Handshake size={15} className="text-[#c59f27]" />
                <span>Step A: Physical Device Handover</span>
              </div>
              {tradeIn.handoverReference && (
                <span className="admin-badge admin-badge-emerald text-[0.7rem]">
                  Receipt {tradeIn.handoverReference}
                </span>
              )}
            </div>

            {tradeIn.handoverReceivedAt ? (
              <div className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
                <div>
                  <strong>Device Received Physically</strong> on{" "}
                  {new Date(tradeIn.handoverReceivedAt).toLocaleString("en-GH")}
                </div>
                <div>
                  Receipt Reference: <strong>{tradeIn.handoverReference}</strong> · Received By:{" "}
                  <strong>{tradeIn.handoverReceivedBy || "Staff"}</strong> · Condition:{" "}
                  <strong>{tradeIn.handoverConditionAtReceipt || "Verified"}</strong>
                </div>
              </div>
            ) : (
              <>
                {!handoverGuard.allowed && (
                  <p className="text-slate-500 m-0">{handoverGuard.reason}</p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Receiving Staff Member</label>
                    <input
                      type="text"
                      value={handoverReceivedBy}
                      onChange={(e) => setHandoverReceivedBy(e.target.value)}
                      placeholder="e.g. Richard (Dome Pillar 2)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Condition at Physical Receipt</label>
                    <input
                      type="text"
                      value={handoverCondition}
                      onChange={(e) => setHandoverCondition(e.target.value)}
                      placeholder="e.g. Matches physical inspection, Find My OFF"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving || !handoverGuard.allowed}
                  data-testid="admin-record-handover-btn"
                  onClick={() =>
                    void runAction(
                      {
                        action: "record_handover",
                        handover_received_by: handoverReceivedBy,
                        handover_condition_at_receipt: handoverCondition,
                      },
                      "Physical trade-in device receipt logged! You can now apply the approved trade-in credit."
                    )
                  }
                  className="admin-btn admin-btn-primary admin-btn-sm"
                >
                  <Handshake size={14} />
                  <span>Confirm Physical Device Handover</span>
                </button>
              </>
            )}
          </div>

          {/* Step B: Apply Approved Trade-In Credit */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Coins size={15} className="text-[#c59f27]" />
                <span>Step B: Apply Approved Trade-In Credit</span>
              </div>
              {tradeIn.creditAppliedAmount > 0 && (
                <span className="admin-badge admin-badge-emerald text-[0.7rem]">
                  Applied: {formatGhs(tradeIn.creditAppliedAmount)}
                </span>
              )}
            </div>

            {tradeIn.creditAppliedAmount > 0 ? (
              <div className="space-y-2">
                <div className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                  <strong>{formatGhs(tradeIn.creditAppliedAmount)}</strong> approved trade-in credit has been deducted from the order balance.
                  <div className="mt-1 text-[0.74rem] text-slate-700">
                    Note: Remaining cash/MoMo balance ({formatGhs(financials.outstandingBalance)}) must still be verified separately in the Payment Ledger before marking Paid.
                  </div>
                </div>
                {tradeIn.status === "Credit Applied" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void runAction({ action: "set_status", status: "Completed" }, "Trade-in workflow marked Completed.")
                    }
                    className="admin-btn admin-btn-secondary admin-btn-sm text-emerald-700 border-emerald-200"
                  >
                    <CheckCircle2 size={14} />
                    <span>Mark Trade-In Completed</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="text-slate-600 m-0 leading-relaxed">
                  {creditGuard.allowed
                    ? `Ready to apply ${formatGhs(tradeIn.finalOfferAmount ?? 0)} approved credit. Applying credit updates Final Order Amount and Remaining Balance — it will NEVER automatically mark Payment Status as Paid.`
                    : creditGuard.reason}
                </p>
                <button
                  type="button"
                  disabled={saving || !creditGuard.allowed}
                  data-testid="admin-apply-credit-btn"
                  onClick={() =>
                    void runAction(
                      { action: "apply_credit" },
                      "Approved trade-in credit applied to order balance. Payment status preserved."
                    )
                  }
                  className="admin-btn admin-btn-primary admin-btn-sm"
                >
                  <Coins size={14} />
                  <span>
                    Apply Approved Credit ({tradeIn.finalOfferAmount ? formatGhs(tradeIn.finalOfferAmount) : "—"})
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
