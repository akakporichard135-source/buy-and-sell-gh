import { ShieldAlert } from "lucide-react";
import { useCms } from "../cms/CmsContext";
import {
  resolveEffectiveImageUrl,
  resolveImageFrameStyle,
  resolveImagePresentationStyle,
  useIsMobileViewport,
} from "../cms/imagePresentation";
import { defaultPageContent } from "../cms/defaultCmsData";
import { FormField } from "../components/FormField";
import { SEO } from "../components/SEO";
import { ServiceBookingPage } from "../components/ServiceBookingPage";
import { SuccessForm } from "../components/SuccessForm";
import defaultVisaCardCampaign from "../assets/homepage/homepage-visa-card-single.webp";

export function GiftCardsPage() {
  const { pages } = useCms();
  const isMobile = useIsMobileViewport();
  const visaCard = pages?.visaCard || defaultPageContent.visaCard;

  const title = visaCard?.title || "Visa Card Trading Enquiry";
  const eyebrow = visaCard?.eyebrow || "Visa Card Trading";
  const heading = visaCard?.heading || "Check a supported Visa card";
  const subtitle =
    visaCard?.subtitle ||
    "Send your card type, currency, and value for review. Buy & Sell GH confirms accepted card types and current rates directly before any next step.";
  const rawImage = visaCard?.image?.trim() || "";
  const image =
    !rawImage || rawImage.startsWith("/assets/homepage/")
      ? defaultVisaCardCampaign
      : rawImage;
  const sideCardText =
    visaCard?.sideCardText ||
    "Rates, acceptance, and next steps are confirmed directly by Buy & Sell GH. Submitting an enquiry does not guarantee acceptance or lock an online rate.";
  const assistance =
    "Want to confirm whether your specific card region or currency is currently supported? Message our Accra team on WhatsApp.";

  const frameStyle = resolveImageFrameStyle(visaCard?.imagePresentation, { isMobile });
  const imgStyle = resolveImagePresentationStyle(visaCard?.imagePresentation, {
    isMobile,
    defaultFit: "cover",
    sectionBackground: "#0a0a0c",
  });
  const resolvedImg = resolveEffectiveImageUrl(image, visaCard?.imagePresentation);

  const asideVisual = (
    <div className="service-aside-media" style={frameStyle || { background: "#0a0a0c" }}>
      <img src={resolvedImg} alt={heading} loading="eager" decoding="async" style={imgStyle} />
    </div>
  );

  return (
    <>
      <SEO
        title={`${title} | Buy & Sell GH`}
        description="Contact Buy & Sell GH to check supported Visa card trading options. Values and accepted cards are confirmed directly."
      />
      <ServiceBookingPage
        category={eyebrow}
        title={heading}
        description={subtitle}
        guidance={sideCardText}
        assistance={assistance}
        asideExtra={asideVisual}
      >
        <SuccessForm
          serviceType="visa-card"
          buttonLabel="Submit Visa Card Enquiry"
          whatsappMessageBuilder={({ reference, customerName, details }) =>
            `Hello Buy & Sell GH, I submitted a Visa Card Trading enquiry (${reference}) for ${customerName}. Card: ${
              details.cardType || "Visa card"
            } (${details.currency || ""} ${details.cardValue || ""}).`
          }
        >
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">1</span>
            <div>
              <h2>Your Contact Details</h2>
              <p>We'll respond directly to confirm whether your card type is accepted.</p>
            </div>
          </div>

          <FormField
            label="Customer full name"
            name="name"
            required
            maxLength={120}
            placeholder="e.g. Yaw Osei"
          />
          <FormField
            label="Phone number"
            name="phone"
            type="tel"
            required
            maxLength={32}
            placeholder="e.g. 055 197 5451"
            helperText="Call or WhatsApp number."
          />
          <div className="service-booking-wide">
            <FormField
              label="Email address"
              name="email"
              type="email"
              maxLength={254}
              placeholder="Optional — e.g. yaw@example.com"
            />
          </div>

          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">2</span>
            <div>
              <h2>Card Summary</h2>
              <p>Share general card details only — never send card numbers, PINs, or CVV codes.</p>
            </div>
          </div>

          <FormField
            label="Card type"
            name="cardType"
            required
            maxLength={120}
            placeholder="e.g. Physical Visa Gift Card, E-code Visa"
          />
          <FormField
            label="Card currency"
            name="currency"
            maxLength={40}
            placeholder="e.g. USD, GBP, EUR, CAD"
          />
          <FormField
            label="Card value"
            name="cardValue"
            required
            maxLength={80}
            placeholder="e.g. 100, 250, 500"
          />
          <FormField
            label="Country / region on card"
            name="region"
            maxLength={120}
            placeholder="e.g. United States, United Kingdom"
          />
          <div className="service-booking-wide">
            <FormField
              label="Additional information"
              name="details"
              textarea
              maxLength={1600}
              placeholder="Receipt availability, issuer name (e.g. Vanilla), or questions for our team."
            />
          </div>

          <div className="service-booking-wide flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
            <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong>Security reminder:</strong> Never enter full card numbers, PINs, or CVV security codes in this form.
            </span>
          </div>
        </SuccessForm>
      </ServiceBookingPage>
    </>
  );
}
