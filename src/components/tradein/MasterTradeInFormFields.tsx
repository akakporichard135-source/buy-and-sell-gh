import {
  CalendarClock,
  Check,
  Info,
  ShieldAlert,
  ShieldCheck,
  Store,
} from "lucide-react";
import { business } from "../../config/business";
import {
  TRADE_IN_BRAND_SUGGESTIONS,
  type TradeInValidationErrors,
} from "../../orders/orderWorkflow";
import {
  TRADE_IN_ACCESSORIES,
  TRADE_IN_DEVICE_CATEGORIES,
  TRADE_IN_OVERALL_CONDITIONS,
  type CheckoutTradeInDraft,
  type TradeInAccessory,
  type TradeInDeviceCategory,
  type TradeInOverallCondition,
} from "../../types/order";
import { ServicePhotoField } from "../ServiceBookingPage";

export interface MasterTradeInFormFieldsProps {
  tradeIn: CheckoutTradeInDraft;
  errors: TradeInValidationErrors;
  onUpdateField: <K extends keyof CheckoutTradeInDraft>(
    field: K,
    value: CheckoutTradeInDraft[K]
  ) => void;
  onToggleAccessory: (accessory: TradeInAccessory) => void;
  onPhotosSummaryChange?: (summary: string, count: number) => void;
  photoResetSignal?: number;
  /** Tailors subtle copy for standalone Sell vs Trade-In toward an order. */
  intent?: "trade-in" | "sell";
}

export const TRADE_IN_CONDITION_HINTS: Record<TradeInOverallCondition, string> = {
  Excellent: "Minimal wear, everything works cleanly",
  Good: "Normal light wear, fully functional",
  Fair: "Visible wear or minor issue",
  Damaged: "Cracked glass, fault, or needs repair",
};

export const TRADE_IN_FUNCTIONALITY_CHECKS: Array<{
  field:
    | "declaredPowersOn"
    | "declaredTouchscreenWorks"
    | "declaredCamerasWork"
    | "declaredSpeakersButtonsWork"
    | "declaredChargingPortWorks";
  label: string;
}> = [
  { field: "declaredPowersOn", label: "Powers on normally" },
  { field: "declaredTouchscreenWorks", label: "Touchscreen / display works" },
  { field: "declaredCamerasWork", label: "Cameras work" },
  { field: "declaredSpeakersButtonsWork", label: "Speakers & buttons work" },
  { field: "declaredChargingPortWorks", label: "Charging port works" },
];

/**
 * Shared Master Physical Trade-In Form (Sections A–F).
 *
 * Used identically across:
 * - Checkout Step 3 (`CheckoutTradeInSection`)
 * - Unified Sell / Trade-In page (`/sell-your-device`, `/sell-or-trade`, `/trade-in`, `/sell-trade`)
 *
 * Guarantees one authoritative physical inspection & ownership declaration workflow
 * everywhere on Buy & Sell GH.
 */
export function MasterTradeInFormFields({
  tradeIn,
  errors,
  onUpdateField,
  onToggleAccessory,
  onPhotosSummaryChange,
  photoResetSignal,
  intent = "trade-in",
}: MasterTradeInFormFieldsProps) {
  const handleCategoryChange = (category: TradeInDeviceCategory) => {
    onUpdateField("deviceCategory", category);
    const suggested = TRADE_IN_BRAND_SUGGESTIONS[category];
    if (suggested) {
      onUpdateField("deviceBrand", suggested);
    } else if (tradeIn.deviceBrand === "Apple" || tradeIn.deviceBrand === "Samsung") {
      onUpdateField("deviceBrand", "");
    }
  };

  const isSellIntent = intent === "sell";

  return (
    <div
      data-testid="trade-in-form-panel"
      style={{
        background: "#fbfbfd",
        border: "1.5px solid #e5e5ea",
        borderRadius: 18,
        padding: "22px",
        display: "flex",
        flexDirection: "column",
        gap: 22,
      }}
    >
      {/* Physical Inspection & Security Assurance Banner */}
      <div
        style={{
          background: "#fffbeb",
          border: "1px solid #fde68a",
          borderRadius: 12,
          padding: "12px 14px",
          display: "flex",
          gap: 12,
          alignItems: "flex-start",
        }}
      >
        <ShieldAlert size={20} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: "0.85rem", color: "#78350f", lineHeight: 1.45 }}>
          <strong>Physical inspection required — optional photos welcome.</strong> You must present your actual device at Buy &amp; Sell GH before a final {isSellIntent ? "offer" : "trade-in credit"} is confirmed.{" "}
          <strong>Never share your Apple ID, Google account, or device passcode.</strong> You will only sign out of Find My / Activation Lock in person if you accept our final offer.
        </div>
      </div>

      {/* A. Device Information */}
      <div>
        <h4 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
          A. Device Information
        </h4>
        <div className="apple-checkout-form-grid">
          <div className={`apple-checkout-field ${errors.deviceCategory ? "has-error" : ""}`}>
            <label htmlFor="ti-category">Device Category *</label>
            <select
              id="ti-category"
              className="apple-checkout-select"
              value={tradeIn.deviceCategory}
              onChange={(e) => handleCategoryChange(e.target.value as TradeInDeviceCategory)}
            >
              {TRADE_IN_DEVICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {errors.deviceCategory && (
              <span className="apple-checkout-error-text">{errors.deviceCategory}</span>
            )}
          </div>

          <div className={`apple-checkout-field ${errors.deviceBrand ? "has-error" : ""}`}>
            <label htmlFor="ti-brand">Brand *</label>
            <input
              id="ti-brand"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Apple, Samsung, Google, Sony"
              value={tradeIn.deviceBrand}
              onChange={(e) => onUpdateField("deviceBrand", e.target.value)}
            />
            {errors.deviceBrand && (
              <span className="apple-checkout-error-text">{errors.deviceBrand}</span>
            )}
          </div>

          <div className={`apple-checkout-field ${errors.deviceModel ? "has-error" : ""}`}>
            <label htmlFor="ti-model">Exact Model *</label>
            <input
              id="ti-model"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. iPhone 15 Pro Max, Galaxy S24 Ultra, MacBook Air M2"
              value={tradeIn.deviceModel}
              onChange={(e) => onUpdateField("deviceModel", e.target.value)}
            />
            {errors.deviceModel && (
              <span className="apple-checkout-error-text">{errors.deviceModel}</span>
            )}
          </div>

          <div className="apple-checkout-field">
            <label htmlFor="ti-storage">
              Storage / Capacity <span style={{ color: "#86868b", fontWeight: 400 }}>(if applicable)</span>
            </label>
            <input
              id="ti-storage"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. 256GB, 512GB / 16GB RAM"
              value={tradeIn.deviceStorage}
              onChange={(e) => onUpdateField("deviceStorage", e.target.value)}
            />
          </div>

          <div className="apple-checkout-field">
            <label htmlFor="ti-colour">
              Colour / Finish <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional)</span>
            </label>
            <input
              id="ti-colour"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Natural Titanium, Midnight"
              value={tradeIn.deviceColour}
              onChange={(e) => onUpdateField("deviceColour", e.target.value)}
            />
          </div>

          <div className="apple-checkout-field">
            <label htmlFor="ti-year">
              Year / Generation <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional)</span>
            </label>
            <input
              id="ti-year"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. 2023, M3, Series 9"
              value={tradeIn.deviceYearOrGeneration}
              onChange={(e) => onUpdateField("deviceYearOrGeneration", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* B. Declared Device Condition */}
      <div>
        <h4 style={{ margin: "0 0 10px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
          B. Declared Device Condition
        </h4>
        <p style={{ margin: "0 0 12px", fontSize: "0.84rem", color: "#6e6e73" }}>
          Select the closest match — our team will verify all details physically during inspection.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
            gap: 10,
            marginBottom: 16,
          }}
        >
          {TRADE_IN_OVERALL_CONDITIONS.map((cond) => {
            const active = tradeIn.declaredOverallCondition === cond;
            return (
              <button
                key={cond}
                type="button"
                data-testid={`ti-condition-${cond.toLowerCase()}`}
                onClick={() => onUpdateField("declaredOverallCondition", cond)}
                style={{
                  textAlign: "left",
                  padding: "11px 13px",
                  borderRadius: 12,
                  border: active ? "1.5px solid #c59f27" : "1px solid #d2d2d7",
                  background: active ? "rgba(216, 167, 45, 0.08)" : "#ffffff",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#1d1d1f" }}>{cond}</div>
                <div style={{ fontSize: "0.75rem", color: "#6e6e73", marginTop: 2, lineHeight: 1.3 }}>
                  {TRADE_IN_CONDITION_HINTS[cond]}
                </div>
              </button>
            );
          })}
        </div>

        <div className="apple-checkout-form-grid">
          <div className={`apple-checkout-field ${errors.declaredScreenCondition ? "has-error" : ""}`}>
            <label htmlFor="ti-screen">Screen Condition *</label>
            <input
              id="ti-screen"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Clean, light scratches, hairline crack"
              value={tradeIn.declaredScreenCondition}
              onChange={(e) => onUpdateField("declaredScreenCondition", e.target.value)}
            />
            {errors.declaredScreenCondition && (
              <span className="apple-checkout-error-text">{errors.declaredScreenCondition}</span>
            )}
          </div>

          <div className={`apple-checkout-field ${errors.declaredBodyCondition ? "has-error" : ""}`}>
            <label htmlFor="ti-body">Body &amp; Frame Condition *</label>
            <input
              id="ti-body"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Clean, minor edge scuffs, dented corner"
              value={tradeIn.declaredBodyCondition}
              onChange={(e) => onUpdateField("declaredBodyCondition", e.target.value)}
            />
            {errors.declaredBodyCondition && (
              <span className="apple-checkout-error-text">{errors.declaredBodyCondition}</span>
            )}
          </div>

          <div className="apple-checkout-field">
            <label htmlFor="ti-battery">
              Battery Health <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional, if known)</span>
            </label>
            <input
              id="ti-battery"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. 88%, Normal, Service needed"
              value={tradeIn.declaredBatteryHealth}
              onChange={(e) => onUpdateField("declaredBatteryHealth", e.target.value)}
            />
          </div>

          <div className="apple-checkout-field" style={{ justifyContent: "center" }}>
            <label style={{ marginBottom: 4 }}>Device History</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
              <label className="apple-checkout-checkbox-row" style={{ marginTop: 0 }}>
                <input
                  type="checkbox"
                  checked={tradeIn.declaredRepaired}
                  onChange={(e) => onUpdateField("declaredRepaired", e.target.checked)}
                />
                <span>Previously repaired</span>
              </label>
              <label className="apple-checkout-checkbox-row" style={{ marginTop: 0 }}>
                <input
                  type="checkbox"
                  checked={tradeIn.declaredWaterDamage}
                  onChange={(e) => onUpdateField("declaredWaterDamage", e.target.checked)}
                />
                <span>Any liquid / water damage</span>
              </label>
            </div>
          </div>

          {tradeIn.declaredRepaired && (
            <div className={`apple-checkout-field is-full ${errors.declaredRepairDetails ? "has-error" : ""}`}>
              <label htmlFor="ti-repair-details">What was repaired or replaced? (Optional)</label>
              <input
                id="ti-repair-details"
                type="text"
                className="apple-checkout-input"
                placeholder="e.g. Battery replaced at Apple / screen replaced"
                value={tradeIn.declaredRepairDetails}
                onChange={(e) => onUpdateField("declaredRepairDetails", e.target.value)}
              />
              {errors.declaredRepairDetails && (
                <span className="apple-checkout-error-text">{errors.declaredRepairDetails}</span>
              )}
            </div>
          )}
        </div>

        {/* Basic Function Check */}
        <div style={{ marginTop: 14 }}>
          <label style={{ display: "block", fontSize: "0.86rem", fontWeight: 600, color: "#1d1d1f", marginBottom: 8 }}>
            Basic Function Check (uncheck anything that is not working properly)
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 8 }}>
            {TRADE_IN_FUNCTIONALITY_CHECKS.map((item) => (
              <label
                key={item.field}
                className="apple-checkout-checkbox-row"
                style={{
                  marginTop: 0,
                  padding: "9px 12px",
                  background: "#ffffff",
                  border: "1px solid #e5e5ea",
                  borderRadius: 10,
                  fontSize: "0.85rem",
                }}
              >
                <input
                  type="checkbox"
                  data-testid={`ti-check-${item.field}`}
                  checked={tradeIn[item.field]}
                  onChange={(e) => onUpdateField(item.field, e.target.checked)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div
          className={`apple-checkout-field is-full ${errors.declaredKnownFaults ? "has-error" : ""}`}
          style={{ marginTop: 14 }}
        >
          <label htmlFor="ti-faults">
            Known Faults or Issues <span style={{ color: "#86868b", fontWeight: 400 }}>(Optional)</span>
          </label>
          <textarea
            id="ti-faults"
            rows={2}
            className="apple-checkout-textarea"
            placeholder="e.g. Face ID inactive, slight speaker crackle, or leave blank if no faults"
            value={tradeIn.declaredKnownFaults}
            onChange={(e) => onUpdateField("declaredKnownFaults", e.target.value)}
          />
          {errors.declaredKnownFaults && (
            <span className="apple-checkout-error-text">{errors.declaredKnownFaults}</span>
          )}
        </div>
      </div>

      {/* C. Included Accessories */}
      <div>
        <h4 style={{ margin: "0 0 8px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
          C. Included Accessories{" "}
          <span style={{ color: "#86868b", fontWeight: 400, fontSize: "0.85rem" }}>(Optional)</span>
        </h4>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {TRADE_IN_ACCESSORIES.map((acc) => {
            const selected = tradeIn.declaredAccessories.includes(acc);
            return (
              <button
                key={acc}
                type="button"
                data-testid={`ti-accessory-${acc.toLowerCase().replace(/\s+/g, "-")}`}
                onClick={() => onToggleAccessory(acc)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: selected ? "1.5px solid #c59f27" : "1px solid #d2d2d7",
                  background: selected ? "rgba(216, 167, 45, 0.12)" : "#ffffff",
                  color: "#1d1d1f",
                  fontSize: "0.85rem",
                  fontWeight: selected ? 700 : 500,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {selected && <Check size={14} color="#9a6f08" />}
                {acc}
              </button>
            );
          })}
        </div>
        {tradeIn.declaredAccessories.includes("Other") && (
          <div className="apple-checkout-field" style={{ marginTop: 10 }}>
            <label htmlFor="ti-other-acc">Other Included Accessories</label>
            <input
              id="ti-other-acc"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Apple Pencil, Magic Keyboard, case"
              value={tradeIn.declaredOtherAccessories}
              onChange={(e) => onUpdateField("declaredOtherAccessories", e.target.value)}
            />
          </div>
        )}
      </div>

      {/* D. Physical Inspection Arrangement */}
      <div>
        <h4 style={{ margin: "0 0 10px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
          D. Physical Inspection Arrangement *
        </h4>
        <div className="apple-checkout-option-cards">
          <button
            type="button"
            data-testid="ti-arrangement-store"
            className={`apple-checkout-option-card ${
              tradeIn.inspectionArrangement === "store_visit" ? "is-selected" : ""
            }`}
            onClick={() => onUpdateField("inspectionArrangement", "store_visit")}
          >
            <div className="apple-checkout-card-header">
              <span className="apple-checkout-card-title">Visit our store</span>
              <Store size={18} color="#9a6f08" />
            </div>
            <p className="apple-checkout-card-desc">
              Bring your device for physical verification at <strong>{business.address}</strong>.{" "}
              {business.hours[0]?.time}
            </p>
          </button>

          <button
            type="button"
            data-testid="ti-arrangement-appointment"
            className={`apple-checkout-option-card ${
              tradeIn.inspectionArrangement === "appointment_request" ? "is-selected" : ""
            }`}
            onClick={() => onUpdateField("inspectionArrangement", "appointment_request")}
          >
            <div className="apple-checkout-card-header">
              <span className="apple-checkout-card-title">Request an inspection appointment</span>
              <CalendarClock size={18} color="#9a6f08" />
            </div>
            <p className="apple-checkout-card-desc">
              Tell us your preferred day/time window and our team will confirm your physical inspection schedule.
            </p>
          </button>
        </div>

        {tradeIn.inspectionArrangement === "appointment_request" && (
          <div
            className={`apple-checkout-field is-full ${errors.requestedAppointmentNote ? "has-error" : ""}`}
            style={{ marginTop: 12 }}
          >
            <label htmlFor="ti-appointment-note">Preferred Day &amp; Time Window *</label>
            <input
              id="ti-appointment-note"
              type="text"
              className="apple-checkout-input"
              placeholder="e.g. Tomorrow afternoon around 2:00 PM at Dome Pillar 2"
              value={tradeIn.requestedAppointmentNote}
              onChange={(e) => onUpdateField("requestedAppointmentNote", e.target.value)}
            />
            {errors.requestedAppointmentNote && (
              <span className="apple-checkout-error-text">{errors.requestedAppointmentNote}</span>
            )}
          </div>
        )}
      </div>

      {/* E. Device Photographs (Optional) */}
      <div data-testid="ti-photos-section">
        <h4 style={{ margin: "0 0 8px", fontSize: "1rem", fontWeight: 700, color: "#1d1d1f" }}>
          E. Device Photographs{" "}
          <span style={{ color: "#86868b", fontWeight: 400, fontSize: "0.85rem" }}>(Optional)</span>
        </h4>
        <p style={{ margin: "0 0 10px", fontSize: "0.84rem", color: "#6e6e73", lineHeight: 1.45 }}>
          Add clear photos of the front, back, edges, screen, or Battery Health screen so our technicians can review cosmetic condition ahead of your physical inspection.
        </p>
        <ServicePhotoField
          label="Upload device photographs"
          instructions="Up to 6 photos (JPEG, PNG, WebP, or AVIF — max 5 MB each). Preview and remove photos before submitting."
          onSummaryChange={onPhotosSummaryChange}
          resetSignal={photoResetSignal}
        />
      </div>

      {/* F. Mandatory Customer Declaration */}
      <div
        style={{
          background: "#ffffff",
          border: errors.customerDeclarationAccepted
            ? "1.5px solid #c93434"
            : "1.5px solid #d2d2d7",
          borderRadius: 14,
          padding: "16px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <ShieldCheck size={18} color="#9a6f08" />
          <strong style={{ fontSize: "0.94rem", color: "#1d1d1f" }}>
            F. Customer Trade-In Declaration *
          </strong>
        </div>
        <label
          className="apple-checkout-checkbox-row"
          style={{ alignItems: "flex-start", marginTop: 0, lineHeight: 1.5 }}
        >
          <input
            type="checkbox"
            data-testid="ti-declaration-checkbox"
            checked={tradeIn.customerDeclarationAccepted}
            onChange={(e) => onUpdateField("customerDeclarationAccepted", e.target.checked)}
            style={{ marginTop: 3, flexShrink: 0 }}
          />
          <span style={{ fontSize: "0.86rem", color: "#3a3a3c" }}>
            I confirm that I am the rightful owner of this device and that the information above is accurate. I understand that{" "}
            <strong>physical inspection by Buy &amp; Sell GH is required</strong>, submitting this request is{" "}
            <strong>not a guaranteed offer</strong>, no credit is deducted today, and the final {isSellIntent ? "valuation" : "trade-in value"} depends on actual inspected condition, my acceptance of the final offer, and physical device handover.
          </span>
        </label>
        {errors.customerDeclarationAccepted && (
          <div className="apple-checkout-error-text" style={{ marginTop: 8 }}>
            {errors.customerDeclarationAccepted}
          </div>
        )}
        <div
          style={{
            marginTop: 10,
            paddingTop: 10,
            borderTop: "1px solid #f2f2f7",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.78rem",
            color: "#6e6e73",
          }}
        >
          <Info size={14} style={{ flexShrink: 0 }} />
          <span>
            {isSellIntent
              ? "If you decline our final offer after physical inspection, your device is returned immediately with zero obligation."
              : "If you decline our final trade-in offer after inspection, you can still purchase your new device at the original order price."}
          </span>
        </div>
      </div>
    </div>
  );
}
