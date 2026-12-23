import { ArrowLeft, ArrowLeftRight, Banknote, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCms } from "../cms/CmsContext";
import { FormField } from "../components/FormField";
import { SEO } from "../components/SEO";
import { ServiceBookingPage, ServicePhotoField } from "../components/ServiceBookingPage";
import { SuccessForm } from "../components/SuccessForm";
import {
  parseTradeInContext,
  type TradeInDesiredAction,
} from "../utils/tradeInLinks";

const DEVICE_TYPES = [
  "iPhone",
  "Android Phone",
  "iPad / Tablet",
  "MacBook / Laptop",
  "Apple Watch",
  "AirPods / Audio",
  "Game Console",
  "Other",
] as const;

const APPLE_DEVICE_TYPES = new Set([
  "iPhone",
  "iPad / Tablet",
  "MacBook / Laptop",
  "Apple Watch",
  "AirPods / Audio",
]);

const CONDITION_OPTIONS = [
  { value: "Excellent", label: "Excellent — Like new, no cracks or faults" },
  { value: "Very Good", label: "Very Good — Light everyday wear, fully working" },
  { value: "Good", label: "Good — Visible scratches/wear, works properly" },
  { value: "Faulty", label: "Faulty / Damaged — Cracked screen, weak battery, or hardware issue" },
];

function getModelPlaceholder(deviceType: string): string {
  switch (deviceType) {
    case "iPhone":
      return "e.g. iPhone 15 Pro Max";
    case "Android Phone":
      return "e.g. Samsung Galaxy S24 Ultra";
    case "iPad / Tablet":
      return "e.g. iPad Pro 11-inch (M2)";
    case "MacBook / Laptop":
      return "e.g. MacBook Air 13-inch (M2)";
    case "Apple Watch":
      return "e.g. Apple Watch Ultra 2 (49mm)";
    case "AirPods / Audio":
      return "e.g. AirPods Pro (2nd generation)";
    case "Game Console":
      return "e.g. PlayStation 5 Slim Disc Edition";
    default:
      return "Enter the exact device model";
  }
}

export function SellTradePage() {
  const [searchParams] = useSearchParams();
  const entryContext = parseTradeInContext(searchParams);
  const { pages } = useCms();
  const tradeInCms = pages?.tradeIn;

  const [deviceType, setDeviceType] = useState<string>("");
  const [brand, setBrand] = useState<string>("");
  const [brandManuallyEdited, setBrandManuallyEdited] = useState(false);
  const [desiredAction, setDesiredAction] = useState<TradeInDesiredAction>(
    entryContext.desiredAction
  );
  const [replacementDevice, setReplacementDevice] = useState<string>(
    entryContext.formattedTargetProduct
  );

  // Synchronize incoming product/action context when navigating from a product page or CTA
  useEffect(() => {
    setDesiredAction(entryContext.desiredAction);
    if (entryContext.formattedTargetProduct) {
      setReplacementDevice(entryContext.formattedTargetProduct);
    }
  }, [entryContext.desiredAction, entryContext.formattedTargetProduct]);

  const handleDeviceTypeChange = (nextType: string) => {
    setDeviceType(nextType);
    if (!brandManuallyEdited) {
      if (APPLE_DEVICE_TYPES.has(nextType)) {
        setBrand("Apple");
      } else if (brand === "Apple") {
        setBrand("");
      }
    }
  };

  const handleResetForm = () => {
    setDeviceType("");
    setBrand("");
    setBrandManuallyEdited(false);
    setDesiredAction(entryContext.desiredAction);
    setReplacementDevice(entryContext.formattedTargetProduct);
  };

  const showStorageField = deviceType !== "AirPods / Audio";
  const showBiometricsField =
    !deviceType ||
    deviceType === "iPhone" ||
    deviceType === "Android Phone" ||
    deviceType === "iPad / Tablet";
  const showBatteryField = deviceType !== "Game Console";
  const showScreenAndCameraFields =
    deviceType !== "AirPods / Audio" && deviceType !== "Game Console";
  const showNetworkField =
    !deviceType ||
    deviceType === "iPhone" ||
    deviceType === "Android Phone" ||
    deviceType === "iPad / Tablet" ||
    deviceType === "Apple Watch";

  const title = tradeInCms?.title || "Sell or Trade In Your Device";
  const description =
    tradeInCms?.description ||
    "Tell us about your current device to sell it outright or trade it in toward your next Apple upgrade at Buy & Sell GH in Accra.";
  const guidance =
    tradeInCms?.guidance ||
    "Final sell or trade-in value is confirmed after a quick physical inspection at our Dome Pillar 2 showroom or verified handover in Accra. Details and photos help us prepare an accurate estimate before you visit.";
  const assistance =
    tradeInCms?.assistance ||
    "Prefer to speak with our Accra desk before filling out the form? Send your device details and photos directly on WhatsApp.";

  const serviceType = desiredAction === "Trade-In" ? "upgrade" : "trade-in";

  const productContextBanner = entryContext.hasProductContext ? (
    <div className="service-context-banner" data-testid="trade-in-product-context">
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
  ) : undefined;

  return (
    <>
      <SEO
        title={`${title} | Buy & Sell GH`}
        description={description}
      />
      <ServiceBookingPage
        category="Sell or Trade-In"
        title={title}
        description={description}
        guidance={guidance}
        assistance={assistance}
        intent="trade"
        topBanner={productContextBanner}
      >
        <SuccessForm
          serviceType={serviceType}
          buttonLabel={
            desiredAction === "Trade-In"
              ? "Request Trade-In Valuation"
              : "Request Sell Valuation"
          }
          onReset={handleResetForm}
          whatsappMessageBuilder={({ reference, customerName, details }) => {
            const deviceLine = [details.brand, details.model, details.storage]
              .filter(Boolean)
              .join(" ");
            const targetLine =
              details.action === "Trade-In" && details.replacement
                ? ` Upgrade target: ${details.replacement}.`
                : "";
            const photoLine = details.selectedPhotos
              ? ` (${details.selectedPhotos})`
              : "";
            return `Hello Buy & Sell GH, I submitted a ${
              details.action || desiredAction
            } request (${reference}) for ${customerName}. Device: ${
              deviceLine || "Device"
            } (${details.condition || "Condition to confirm"}).${targetLine}${photoLine}`;
          }}
        >
          {/* 1–3: Customer Contact Information */}
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">1</span>
            <div>
              <h2>Your Contact Details</h2>
              <p>So our Accra team can send your assessment and confirm inspection timing.</p>
            </div>
          </div>

          <FormField
            label="Customer full name"
            name="name"
            required
            maxLength={120}
            placeholder="e.g. Kwame Mensah"
          />
          <FormField
            label="Phone number"
            name="phone"
            type="tel"
            required
            maxLength={32}
            placeholder="e.g. 055 197 5451"
            helperText="Call or WhatsApp number (Ghana or international)."
          />
          <div className="service-booking-wide">
            <FormField
              label="Email address"
              name="email"
              type="email"
              maxLength={254}
              placeholder="Optional — e.g. kwame@example.com"
            />
          </div>

          {/* 4–9: Device Details */}
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">2</span>
            <div>
              <h2>Your Current Device</h2>
              <p>Share accurate specifications and condition so we can prepare a realistic valuation.</p>
            </div>
          </div>

          <FormField
            label="Device type"
            name="deviceType"
            required
            selectPlaceholder="Select device type"
            options={[...DEVICE_TYPES]}
            value={deviceType}
            onChange={(e) => handleDeviceTypeChange(e.target.value)}
          />
          <FormField
            label="Device brand"
            name="brand"
            required
            maxLength={80}
            placeholder="e.g. Apple, Samsung, Sony"
            value={brand}
            onChange={(e) => {
              setBrandManuallyEdited(true);
              setBrand(e.target.value);
            }}
          />
          <FormField
            label="Device model"
            name="model"
            required
            maxLength={160}
            placeholder={getModelPlaceholder(deviceType)}
          />

          {showStorageField && (
            <FormField
              label="Storage capacity"
              name="storage"
              selectPlaceholder="Select storage capacity"
              options={["64GB", "128GB", "256GB", "512GB", "1TB", "2TB", "Not sure"]}
            />
          )}

          <div className={showStorageField ? "service-booking-wide" : ""}>
            <FormField
              label="Device condition"
              name="condition"
              required
              selectPlaceholder="Select overall condition"
              options={CONDITION_OPTIONS}
            />
          </div>

          <div className="service-booking-wide">
            <FormField
              label="Known issues or damage"
              name="issues"
              textarea
              maxLength={600}
              placeholder="Describe any screen cracks, weak battery, Face ID / Touch ID faults, speaker, camera, or charging issues — or write 'None' if everything works properly."
            />
          </div>

          {/* 10: Desired Action — Sell or Trade-In */}
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">3</span>
            <div>
              <h2>Desired Action</h2>
              <p>Choose whether you want to sell outright or apply your value toward another device.</p>
            </div>
          </div>

          <div className="service-booking-wide" role="radiogroup" aria-label="Desired action">
            <span className="service-field-label-row mb-2">
              <span>Would you like to Sell or Trade-In?</span>
              <span className="service-field-required" aria-hidden="true">*</span>
            </span>
            <div className="service-action-cards">
              <button
                type="button"
                role="radio"
                aria-checked={desiredAction === "Sell"}
                data-testid="trade-action-sell"
                className={`service-action-card ${desiredAction === "Sell" ? "is-selected" : ""}`}
                onClick={() => setDesiredAction("Sell")}
              >
                <span className="service-action-card-icon" aria-hidden="true">
                  <Banknote size={18} />
                </span>
                <span>
                  <strong>Sell my device</strong>
                  <small>Receive a direct offer after inspection in Accra.</small>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={desiredAction === "Trade-In"}
                data-testid="trade-action-tradein"
                className={`service-action-card ${desiredAction === "Trade-In" ? "is-selected" : ""}`}
                onClick={() => setDesiredAction("Trade-In")}
              >
                <span className="service-action-card-icon" aria-hidden="true">
                  <ArrowLeftRight size={18} />
                </span>
                <span>
                  <strong>Trade-In toward an upgrade</strong>
                  <small>Apply your inspected trade-in credit toward another device.</small>
                </span>
              </button>
            </div>
            <input type="hidden" name="action" value={desiredAction} />
            {entryContext.targetProductSlug && (
              <input type="hidden" name="targetProductSlug" value={entryContext.targetProductSlug} />
            )}
            {entryContext.entrySource && (
              <input type="hidden" name="entrySource" value={entryContext.entrySource} />
            )}
          </div>

          {desiredAction === "Trade-In" && (
            <div className="service-booking-wide" data-testid="trade-in-replacement-field">
              <FormField
                label="Preferred device to upgrade to"
                name="replacement"
                maxLength={160}
                placeholder="e.g. iPhone 18 Pro Max (512GB) or MacBook Air M4"
                value={replacementDevice}
                onChange={(e) => setReplacementDevice(e.target.value)}
                helperText="Pre-filled automatically when started from a product page — feel free to edit."
              />
            </div>
          )}

          {/* Optional Hardware Checklist */}
          <details className="service-booking-more">
            <summary>
              More hardware details <span>Optional — speeds up your quote</span>
            </summary>
            <div className="service-booking-more-grid">
              <FormField label="Colour / Finish" name="color" maxLength={80} placeholder="e.g. Natural Titanium, Midnight" />
              {showBatteryField && (
                <FormField label="Battery health" name="battery" placeholder="e.g. 88%" maxLength={20} />
              )}
              {showBiometricsField && (
                <FormField
                  label="Face ID / Touch ID status"
                  name="faceId"
                  selectPlaceholder="Select status"
                  options={["Working", "Not working", "Not applicable"]}
                />
              )}
              {showScreenAndCameraFields && (
                <>
                  <FormField
                    label="Screen condition"
                    name="screen"
                    selectPlaceholder="Select screen condition"
                    options={["Clean", "Scratched", "Cracked", "Replaced"]}
                  />
                  <FormField
                    label="Back glass / body condition"
                    name="back"
                    selectPlaceholder="Select body condition"
                    options={["Clean", "Scratched", "Cracked", "Replaced"]}
                  />
                  <FormField
                    label="Camera condition"
                    name="camera"
                    selectPlaceholder="Select camera condition"
                    options={["Working", "Faulty"]}
                  />
                </>
              )}
              {showNetworkField && (
                <FormField
                  label="Network / Lock status"
                  name="network"
                  selectPlaceholder="Select network status"
                  options={["Unlocked", "Locked", "Not sure"]}
                />
              )}
              <FormField
                label="Previous repairs"
                name="repair"
                maxLength={500}
                placeholder="e.g. Original parts only, or screen replaced"
              />
              <FormField
                label="Accessories included"
                name="accessories"
                maxLength={500}
                placeholder="e.g. Original box, cable, receipt"
              />
              <FormField
                label="Expected amount (GH₵)"
                name="expected"
                maxLength={80}
                placeholder="Optional — your target value in GH₵"
              />
            </div>
          </details>

          {/* 11: Additional Information */}
          <div className="service-booking-wide">
            <FormField
              label="Additional information"
              name="details"
              textarea
              maxLength={2000}
              placeholder="Share your preferred showroom visit day at Dome Pillar 2, delivery notes, or any questions for our team."
            />
          </div>

          {/* 12: Device Photos */}
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">4</span>
            <div>
              <h2>Device Photos</h2>
              <p>Optional photos help us review cosmetic condition before inspection.</p>
            </div>
          </div>

          <ServicePhotoField />
        </SuccessForm>
      </ServiceBookingPage>
    </>
  );
}
