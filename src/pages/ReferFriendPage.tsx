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
import defaultReferralCampaign from "../assets/homepage/owner-refer-friend.jpg";

export function ReferFriendPage() {
  const { pages } = useCms();
  const isMobile = useIsMobileViewport();
  const referral = pages?.referral || defaultPageContent.referral;

  const title = referral?.title || "Refer a Friend";
  const eyebrow = referral?.eyebrow || "Refer a Friend";
  const heading = referral?.heading || "Good tech is better when shared";
  const subtitle =
    referral?.subtitle ||
    "Refer someone looking for a genuine Apple device, trade-in, repair, or custom pre-order in Accra.";
  const rawImage = referral?.image?.trim() || "";
  const image =
    !rawImage || rawImage.startsWith("/assets/homepage/")
      ? defaultReferralCampaign
      : rawImage;
  const sideCardText =
    referral?.sideCardText ||
    "Our Accra team will reach out politely to assist your friend with verified stock, pricing, or service guidance. Rewards or discounts apply only when explicitly confirmed by Buy & Sell GH.";
  const assistance =
    "Prefer to introduce your friend directly in a quick chat? Connect with our team on WhatsApp.";

  const frameStyle = resolveImageFrameStyle(referral?.imagePresentation, { isMobile });
  const imgStyle = resolveImagePresentationStyle(referral?.imagePresentation, {
    isMobile,
    defaultFit: "cover",
    sectionBackground: "#f5f5f7",
  });
  const resolvedImg = resolveEffectiveImageUrl(image, referral?.imagePresentation);

  const asideVisual = (
    <div className="service-aside-media" style={frameStyle || undefined}>
      <img src={resolvedImg} alt={heading} loading="eager" decoding="async" style={imgStyle} />
    </div>
  );

  return (
    <>
      <SEO
        title={`${title} | Buy & Sell GH`}
        description="Refer someone to Buy & Sell GH for phones, repairs, trade-ins, pre-orders and tech support."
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
          serviceType="referral"
          buttonLabel="Submit Referral"
          whatsappMessageBuilder={({ reference, customerName, details }) =>
            `Hello Buy & Sell GH, I submitted a Refer a Friend request (${reference}) from ${customerName} for ${
              details.friendName || "my friend"
            } (${details.interest || "device enquiry"}).`
          }
        >
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">1</span>
            <div>
              <h2>Your Details</h2>
              <p>So we know who referred them.</p>
            </div>
          </div>

          <FormField
            label="Your full name"
            name="yourName"
            required
            maxLength={120}
            placeholder="e.g. Efua Mensah"
          />
          <FormField
            label="Your phone number"
            name="yourPhone"
            type="tel"
            required
            maxLength={32}
            placeholder="e.g. 055 197 5451"
          />

          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">2</span>
            <div>
              <h2>Your Friend's Details</h2>
              <p>Tell us who to contact and what they are looking for.</p>
            </div>
          </div>

          <FormField
            label="Friend's full name"
            name="friendName"
            required
            maxLength={120}
            placeholder="e.g. Kojo Appiah"
          />
          <FormField
            label="Friend's phone number"
            name="friendPhone"
            type="tel"
            required
            maxLength={32}
            placeholder="e.g. 024 000 0000"
          />
          <div className="service-booking-wide">
            <FormField
              label="What do they need?"
              name="interest"
              selectPlaceholder="Select what they need"
              options={["Buy a device", "Sell or trade", "Repair", "Pre-order", "Gift card enquiry", "Not sure"]}
              required
            />
          </div>
          <div className="service-booking-wide">
            <FormField
              label="Additional note"
              name="details"
              textarea
              maxLength={1200}
              placeholder="Optional — specific model, budget, or best time to contact them."
            />
          </div>
        </SuccessForm>
      </ServiceBookingPage>
    </>
  );
}
