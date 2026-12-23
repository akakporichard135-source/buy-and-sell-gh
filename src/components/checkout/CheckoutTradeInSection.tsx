import { ArrowLeftRight, Check } from "lucide-react";
import type { TradeInValidationErrors } from "../../orders/orderWorkflow";
import type { CheckoutTradeInDraft, TradeInAccessory } from "../../types/order";
import { MasterTradeInFormFields } from "../tradein/MasterTradeInFormFields";

interface CheckoutTradeInSectionProps {
  tradeIn: CheckoutTradeInDraft;
  errors: TradeInValidationErrors;
  onToggleEnabled: (enabled: boolean) => void;
  onUpdateField: <K extends keyof CheckoutTradeInDraft>(field: K, value: CheckoutTradeInDraft[K]) => void;
  onToggleAccessory: (accessory: TradeInAccessory) => void;
}

export function CheckoutTradeInSection({
  tradeIn,
  errors,
  onToggleEnabled,
  onUpdateField,
  onToggleAccessory,
}: CheckoutTradeInSectionProps) {
  return (
    <section
      className="apple-checkout-step"
      id="checkout-trade-in-section"
      data-testid="checkout-trade-in-step"
    >
      <div className="apple-checkout-step-header">
        <span className="apple-checkout-step-num">3.</span>
        <h3 className="apple-checkout-step-title">Would you like to trade in your old device?</h3>
      </div>

      <p style={{ margin: "-10px 0 0", fontSize: "0.92rem", color: "#6e6e73", lineHeight: 1.5 }}>
        Attach an existing phone, MacBook, iPad, Apple Watch, or supported device for physical inspection at Buy &amp; Sell GH. Optional photos welcome.
      </p>

      <div className="apple-checkout-option-cards">
        <button
          type="button"
          data-testid="trade-in-no"
          className={`apple-checkout-option-card ${!tradeIn.enabled ? "is-selected" : ""}`}
          onClick={() => onToggleEnabled(false)}
        >
          <div className="apple-checkout-card-header">
            <span className="apple-checkout-card-title">No, continue without trade-in</span>
            {!tradeIn.enabled && <Check size={18} color="#9a6f08" />}
          </div>
          <p className="apple-checkout-card-desc">
            Proceed with a standard order at the full product price.
          </p>
        </button>

        <button
          type="button"
          data-testid="trade-in-yes"
          className={`apple-checkout-option-card ${tradeIn.enabled ? "is-selected" : ""}`}
          onClick={() => onToggleEnabled(true)}
        >
          <div className="apple-checkout-card-header">
            <span className="apple-checkout-card-title">Yes, I want to trade in a device</span>
            <ArrowLeftRight size={18} color="#9a6f08" />
          </div>
          <p className="apple-checkout-card-desc">
            Submit your device details now. Final trade-in value is confirmed after physical inspection.
          </p>
        </button>
      </div>

      {tradeIn.enabled && (
        <MasterTradeInFormFields
          tradeIn={tradeIn}
          errors={errors}
          onUpdateField={onUpdateField}
          onToggleAccessory={onToggleAccessory}
          intent="trade-in"
        />
      )}
    </section>
  );
}
