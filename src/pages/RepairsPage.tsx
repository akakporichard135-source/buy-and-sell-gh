import { useSearchParams } from "react-router-dom";
import { useCms } from "../cms/CmsContext";
import { FormField } from "../components/FormField";
import { SEO } from "../components/SEO";
import { ServiceBookingPage, ServicePhotoField } from "../components/ServiceBookingPage";
import { SuccessForm } from "../components/SuccessForm";

export function RepairsPage() {
  const [searchParams] = useSearchParams();
  const requestedModel = searchParams.get("model")?.trim() || "";
  const { pages } = useCms();
  const repairs = pages?.repairs;

  const title = repairs?.title || "Book a Device Repair";
  const description =
    repairs?.description ||
    "Tell us about your device and the issue you're experiencing. Our Accra repair technicians will review your details and confirm the next steps.";
  const guidance =
    repairs?.guidance ||
    "Repair pricing and turnaround time depend on inspecting the device and confirming the fault. Our team will contact you with a clear diagnostic plan before any work begins.";
  const assistance =
    repairs?.assistance ||
    "Have a quick question about screen, battery, charging, or board repairs? Speak directly with the Buy & Sell GH team on WhatsApp.";

  return (
    <>
      <SEO title={`${title} | Buy & Sell GH`} description={description} />
      <ServiceBookingPage
        category="Repairs & Diagnostics"
        title={title}
        description={description}
        guidance={guidance}
        assistance={assistance}
        intent="general"
      >
        <SuccessForm
          serviceType="repair"
          buttonLabel="Submit Repair Enquiry"
          whatsappMessageBuilder={({ reference, customerName, details }) =>
            `Hello Buy & Sell GH, I submitted a Repair enquiry (${reference}) for ${customerName}. Device: ${
              details.model || details.deviceType || "Device"
            }. Issue: ${details.issue || "Diagnostic needed"}.`
          }
        >
          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">1</span>
            <div>
              <h2>Your Contact Details</h2>
              <p>So our technicians can reach you with diagnostic options and pricing.</p>
            </div>
          </div>

          <FormField
            label="Customer full name"
            name="name"
            required
            maxLength={120}
            placeholder="e.g. Ama Serwaa"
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
              placeholder="Optional — e.g. ama@example.com"
            />
          </div>

          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">2</span>
            <div>
              <h2>Device &amp; Fault Details</h2>
              <p>Describe the model and symptoms so we can check parts availability.</p>
            </div>
          </div>

          <FormField
            label="Device type"
            name="deviceType"
            required
            selectPlaceholder="Select device type"
            options={["iPhone", "Android Phone", "MacBook / Laptop", "iPad / Tablet", "Apple Watch", "Game Console", "Other"]}
          />
          <FormField
            label="Device brand & model"
            name="model"
            required
            defaultValue={requestedModel}
            maxLength={160}
            placeholder="e.g. iPhone 15 Pro, MacBook Air M2"
          />
          <div className="service-booking-wide">
            <FormField
              label="Problem summary"
              name="issue"
              required
              textarea
              maxLength={500}
              placeholder="Describe what happened (e.g. cracked screen, battery draining fast, water exposure, not charging, no display)."
            />
          </div>
          <FormField
            label="Repair history"
            name="repairHistory"
            maxLength={500}
            placeholder="Any previous repairs or part replacements"
          />
          <FormField
            label="Preferred visit time"
            name="visitTime"
            maxLength={120}
            placeholder="e.g. Tomorrow afternoon at Dome Pillar 2"
          />
          <div className="service-booking-wide">
            <FormField
              label="Additional information"
              name="details"
              textarea
              maxLength={1600}
              placeholder="Anything else our repair team should know before inspecting the device?"
            />
          </div>

          <div className="service-form-section-head service-booking-wide">
            <span className="service-form-step-badge">3</span>
            <div>
              <h2>Damage Photos</h2>
              <p>Optional photos of screen cracks or physical damage help us check replacement parts.</p>
            </div>
          </div>

          <ServicePhotoField
            label="Device damage photos"
            instructions="Add up to 6 clear photos showing the screen, frame, or damaged area (JPEG, PNG, WebP, or AVIF, max 5 MB each)."
          />
        </SuccessForm>
      </ServiceBookingPage>
    </>
  );
}
