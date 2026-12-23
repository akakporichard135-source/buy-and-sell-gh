import { ArrowUpRight, CheckCircle2, Clock3, MapPin, ShieldCheck, Store } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useCms } from "../cms/CmsContext";
import { defaultPageContent } from "../cms/defaultCmsData";
import { FormField } from "../components/FormField";
import { SEO } from "../components/SEO";
import { SuccessForm } from "../components/SuccessForm";
import { WhatsAppButton } from "../components/WhatsAppButton";
import "../styles/service-booking.css";
import "../styles/service-experience.css";

function normalizeRequestedCondition(raw?: string | null): string {
  const clean = (raw || "").trim().toLowerCase();
  if (!clean) return "";
  if (clean.includes("used") || clean === "uk-used") return "UK Used";
  if (clean.includes("new") || clean === "brand-new") return "Brand New";
  if (clean === "either" || clean === "any") return "Either";
  return "";
}

export function DeviceRequestPage() {
  const [searchParams] = useSearchParams();
  const requestedModel =
    searchParams.get("model")?.trim() || searchParams.get("device")?.trim() || "";
  const requestedStorage = searchParams.get("storage")?.trim() ?? "";
  const requestedColor = searchParams.get("color")?.trim() ?? "";
  const requestedCondition = normalizeRequestedCondition(searchParams.get("condition"));

  const { pages } = useCms();
  const preOrder = pages?.preOrder || defaultPageContent.preOrder;

  const title = preOrder?.title || "Device Sourcing & Pre-Order | Buy & Sell GH";
  const eyebrow = preOrder?.eyebrow || "Custom Sourcing & Pre-Order";
  const heading = preOrder?.heading || "Can't find the device you want?";
  const subtitle =
    preOrder?.subtitle ||
    "Submit a direct sourcing request to our Accra team. We verify availability, exact pricing, and arrival timeline before any payment step.";
  const howItWorksHeading = preOrder?.howItWorksHeading || "A request first. Confirmation second.";
  const steps =
    preOrder?.steps && preOrder.steps.length > 0
      ? preOrder.steps
      : [
          "Share your exact model, storage, colour, and preferred condition.",
          "Our Dome Pillar 2 team checks supplier availability and confirmed Ghana cedis pricing.",
          "You receive a verified quote and timeline before paying any deposit.",
        ];
  const whatsappLabel = preOrder?.whatsappLabel || "Pre-Order on WhatsApp";

  return (
    <div
      className="service-experience-page preorder-experience"
      data-testid="sourcing-request-page"
    >
      <SEO
        title={title}
        description="Submit a custom Apple device sourcing or pre-order request to Buy & Sell GH in Accra. No upfront payment required until availability and pricing are confirmed."
      />

      {/* Clean, focused header — no oversized promotional banner */}
      <header className="sourcing-header">
        <div className="sourcing-container">
          <div className="sourcing-header-inner">
            <div className="sourcing-header-copy">
              <p className="sourcing-eyebrow">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>{eyebrow}</span>
              </p>
              <h1>{heading}</h1>
              <p className="sourcing-subtitle">{subtitle}</p>
            </div>

            <div className="sourcing-quick-nav" aria-label="Browse in-stock catalogues">
              <Link to="/store" className="sourcing-pill-link">
                <Store size={14} aria-hidden="true" />
                <span>Browse Brand New</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
              <Link to="/uk-used" className="sourcing-pill-link">
                <span>Browse UK Used</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="sourcing-trust-row" aria-label="Sourcing commitments">
            <span className="sourcing-trust-badge">
              <CheckCircle2 size={14} aria-hidden="true" /> No payment until availability is confirmed
            </span>
            <span className="sourcing-trust-badge">
              <Clock3 size={14} aria-hidden="true" /> Direct Accra review &amp; clear timeline
            </span>
            <span className="sourcing-trust-badge">
              <MapPin size={14} aria-hidden="true" /> Dome Pillar 2 Showroom handover or delivery
            </span>
          </div>
        </div>
      </header>

      {/* Main 2-column sourcing workspace */}
      <section className="sourcing-workspace" aria-label="Custom device sourcing form">
        <div className="sourcing-container sourcing-workspace-grid">
          <div className="sourcing-form-shell">
            <div className="sourcing-form-intro">
              <span className="sourcing-form-step-tag">Request Details</span>
              <h2>Tell us the exact device to source</h2>
              <p>
                Fill in your contact details and specifications below. Only essential fields are required — add storage,
                colour, or SIM preferences if you have them.
              </p>
            </div>

            <SuccessForm
              serviceType="pre-order"
              buttonLabel="Submit Sourcing Request"
              whatsappMessageBuilder={({ reference, customerName, details }) =>
                `Hello Buy & Sell GH, I submitted a Device Sourcing / Pre-Order request (${reference}) for ${customerName}. Device: ${
                  details.model || "Device"
                } (${details.storage || "Any storage"}, ${details.condition || "Any condition"}). Budget: ${
                  details.budget || "To discuss"
                }.`
              }
            >
              <div className="service-form-section-head sm:col-span-2">
                <span className="service-form-step-badge">1</span>
                <div>
                  <h2>Your Contact Details</h2>
                  <p>So we can confirm availability, arrival dates, and exact GH₵ pricing.</p>
                </div>
              </div>

              <FormField
                label="Customer full name"
                name="name"
                required
                placeholder="e.g. Kwame Mensah"
                maxLength={120}
              />
              <FormField
                label="Phone / WhatsApp number"
                name="phone"
                type="tel"
                required
                placeholder="e.g. 055 197 5451"
                maxLength={32}
              />
              <div className="sm:col-span-2">
                <FormField
                  label="Email address"
                  name="email"
                  type="email"
                  placeholder="Optional — e.g. kwame@example.com"
                  maxLength={254}
                />
              </div>

              <div className="service-form-section-head sm:col-span-2">
                <span className="service-form-step-badge">2</span>
                <div>
                  <h2>Device Specifications</h2>
                  <p>Specify the exact model, capacity, condition, and estimated budget.</p>
                </div>
              </div>

              <div className="sourcing-form-span-2 sm:col-span-2">
                <FormField
                  label="Device model"
                  name="model"
                  required
                  defaultValue={requestedModel}
                  placeholder="e.g. iPhone 17 Pro Max, MacBook Air M4 15-inch, iPad Pro M5"
                  maxLength={160}
                />
              </div>
              <FormField
                label="Storage / Configuration"
                name="storage"
                defaultValue={requestedStorage}
                placeholder="e.g. 256GB, 512GB, 24GB / 1TB"
                maxLength={80}
              />
              <FormField
                label="Preferred colour"
                name="color"
                defaultValue={requestedColor}
                placeholder="e.g. Natural Titanium, Midnight, Silver"
                maxLength={80}
              />
              <FormField
                label="Preferred condition"
                name="condition"
                selectPlaceholder="Select preferred condition"
                defaultValue={requestedCondition}
                options={["Brand New", "UK Used", "Either"]}
              />
              <FormField
                label="Estimated budget (GH₵)"
                name="budget"
                required
                placeholder="e.g. GH₵ 14,500"
                maxLength={80}
              />

              <div className="service-form-section-head sm:col-span-2">
                <span className="service-form-step-badge">3</span>
                <div>
                  <h2>Fulfilment &amp; Notes</h2>
                  <p>Optional payment, SIM preference, or delivery notes.</p>
                </div>
              </div>

              <FormField
                label="Preferred payment method"
                name="payment"
                selectPlaceholder="Select payment preference"
                options={["Cash", "Mobile Money", "Bank transfer", "To confirm"]}
              />
              <FormField
                label="Delivery or pickup location"
                name="delivery"
                placeholder="e.g. Dome Pillar 2 pickup, East Legon, Kumasi"
                maxLength={500}
              />
              <div className="sourcing-form-span-2 sm:col-span-2">
                <FormField
                  label="Additional notes (SIM preference, timeline, trade-in)"
                  name="info"
                  textarea
                  placeholder="Let us know if you prefer Physical SIM or eSIM, want to trade in a current device, or have a target delivery date."
                  maxLength={2000}
                />
              </div>
            </SuccessForm>
          </div>

          <aside className="sourcing-sidebar" aria-label="Sourcing guidance and direct support">
            <div className="sourcing-card sourcing-card-gold">
              <p className="sourcing-card-eyebrow">How it works</p>
              <h2>{howItWorksHeading}</h2>
              <ol className="sourcing-steps-list">
                {steps.map((step, idx) => (
                  <li key={idx}>
                    <span className="sourcing-step-num" aria-hidden="true">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="sourcing-card">
              <p className="sourcing-card-eyebrow">Prefer instant chat?</p>
              <h3>Speak directly with our Accra desk</h3>
              <p className="sourcing-card-copy">
                Need quick guidance on specs, Physical SIM vs eSIM models, or current Accra
                restock dates? Message us directly on WhatsApp.
              </p>
              <WhatsAppButton intent="request" className="mt-4 w-full justify-center">
                {whatsappLabel}
              </WhatsAppButton>
            </div>

            <div className="sourcing-card sourcing-card-subtle">
              <p className="sourcing-card-eyebrow">Looking for ready stock?</p>
              <p className="sourcing-card-copy">
                Explore devices currently available for same-day pickup or Accra delivery.
              </p>
              <div className="sourcing-sidebar-links">
                <Link to="/store" className="sourcing-sidebar-link">
                  <span>Brand New Store</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/uk-used" className="sourcing-sidebar-link">
                  <span>UK Used Marketplace</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/sell-your-device?action=trade-in" className="sourcing-sidebar-link">
                  <span>Trade In &amp; Upgrade</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
