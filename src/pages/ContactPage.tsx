import { ArrowUpRight, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import { useCms } from "../cms/CmsContext";
import { defaultPageContent } from "../cms/defaultCmsData";
import { FormField } from "../components/FormField";
import { SEO } from "../components/SEO";
import { SuccessForm } from "../components/SuccessForm";
import { WhatsAppButton } from "../components/WhatsAppButton";
import { business } from "../config/business";
import "../styles/service-booking.css";
import "../styles/service-experience.css";

export function ContactPage() {
  const { settings, pages } = useCms();
  const contact = pages?.contact || defaultPageContent.contact;

  const eyebrow = contact?.eyebrow || "Contact & Support";
  const heading = contact?.heading || "Talk to Buy & Sell GH";
  const subtitle =
    contact?.subtitle ||
    "Call, WhatsApp, send a message, or confirm a visit to our Dome Pillar 2 showroom in Accra.";
  const visitHeading = contact?.visitHeading || "Visit the shop";
  const visitNotice =
    contact?.visitNotice ||
    "Contact Buy & Sell GH before setting off so product availability and pickup timing can be confirmed.";

  const phonePrimary = settings?.phones?.[0] || business.phones[0];
  const phoneSecondary = settings?.phones?.[1] || business.phones[1];
  const waPrimary = settings?.whatsapp?.primary || business.whatsapp.primary;
  const waSecondary = settings?.whatsapp?.secondary || business.whatsapp.secondary;
  const storeLocation = settings?.location || business.location;
  const supportEmail = settings?.email || business.email || "support@buyandsellgh.com";
  const hours = settings?.hours && settings.hours.length > 0 ? settings.hours : business.hours;
  const username = settings?.username || business.username;

  return (
    <div className="service-experience-page contact-experience">
      <SEO
        title="Contact & Support | Buy & Sell GH"
        description="Contact Buy & Sell GH by phone or WhatsApp, visit Accra Dome Pillar 2 No Visa, or submit a support message."
      />
      <section className="contact-experience-hero">
        <p className="eyebrow-dark">{eyebrow}</p>
        <h1>{heading}</h1>
        <p>{subtitle}</p>
      </section>
      <section className="contact-experience-layout">
        <aside className="contact-experience-details">
          <a href={`tel:+${waPrimary.replace(/^\+/, "")}`}>
            <Phone />{" "}
            <div>
              <strong>{phonePrimary}</strong>
              <span>Phone and WhatsApp</span>
            </div>
          </a>
          {phoneSecondary && phoneSecondary !== phonePrimary && (
            <a href={`tel:+${waSecondary.replace(/^\+/, "")}`}>
              <Phone />{" "}
              <div>
                <strong>{phoneSecondary}</strong>
                <span>Secondary phone and WhatsApp</span>
              </div>
            </a>
          )}
          {supportEmail && (
            <a href={`mailto:${supportEmail}`} data-testid="contact-email-link">
              <Mail />{" "}
              <div>
                <strong>{supportEmail}</strong>
                <span>Email support &amp; inquiries</span>
              </div>
            </a>
          )}
          <div>
            <MapPin />{" "}
            <div>
              <strong>{storeLocation}</strong>
              <span>Confirm product availability and pickup timing before setting off.</span>
            </div>
          </div>
          <div className="contact-experience-hours">
            <h2 className="text-xl font-black">Opening hours</h2>
            {hours.map((hour) => (
              <p className="mt-3 text-sm font-bold text-ink/70" key={hour.day}>
                {hour.day}: {hour.time}
              </p>
            ))}
          </div>
          <WhatsAppButton className="w-full">Open WhatsApp</WhatsAppButton>

          <div className="mt-5 rounded-xl border border-black/8 bg-[#fbfbfd] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#8a6412]">
              Dedicated Services
            </p>
            <div className="mt-2.5 flex flex-col gap-2 text-sm font-semibold">
              <Link to="/sell-your-device" className="flex items-center justify-between text-[#1d1d1f] hover:text-[#8a6412]">
                <span>Sell or Trade-In a Device</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/repairs" className="flex items-center justify-between text-[#1d1d1f] hover:text-[#8a6412]">
                <span>Book a Repair</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/installment" className="flex items-center justify-between text-[#1d1d1f] hover:text-[#8a6412]">
                <span>Installment Plans (Pay Small-Small)</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/pre-order" className="flex items-center justify-between text-[#1d1d1f] hover:text-[#8a6412]">
                <span>Device Sourcing &amp; Pre-Order</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/track-order" className="flex items-center justify-between text-[#1d1d1f] hover:text-[#8a6412]">
                <span>Track an Existing Order</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </aside>
        <div>
          <SuccessForm
            serviceType="contact"
            buttonLabel="Submit Support Message"
            whatsappMessageBuilder={({ reference, customerName, details }) =>
              `Hello Buy & Sell GH, I submitted a Contact / Support message (${reference}) from ${customerName}${
                details.subject ? ` regarding "${details.subject}"` : ""
              }.`
            }
          >
            <div className="service-form-section-head sm:col-span-2">
              <span className="service-form-step-badge">1</span>
              <div>
                <h2>Send Us a Message</h2>
                <p>Ask about product availability, order updates, warranty, or showroom pickup.</p>
              </div>
            </div>

            <FormField
              label="Full name"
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
            />
            <FormField
              label="Email address"
              name="email"
              type="email"
              maxLength={254}
              placeholder="Optional — e.g. kwame@example.com"
            />
            <FormField
              label="Subject"
              name="subject"
              maxLength={160}
              placeholder="e.g. Stock availability, Order enquiry, Showroom visit"
            />
            <div className="sm:col-span-2">
              <FormField
                label="Message"
                name="message"
                textarea
                required
                maxLength={2000}
                placeholder="How can our Accra team help you today?"
              />
            </div>
          </SuccessForm>
          <div className="contact-visit-details">
            <p className="eyebrow-dark">{visitHeading}</p>
            <h2 className="mt-2 text-2xl font-black">{storeLocation}</h2>
            <p className="mt-3 text-sm font-bold leading-7 text-ink/65">{visitNotice}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <WhatsAppButton className="sm:w-auto">Confirm Visit</WhatsAppButton>
              <a className="btn-secondary" href={`tel:+${waPrimary.replace(/^\+/, "")}`}>
                <Phone size={17} /> Call Shop
              </a>
              <a
                className="btn-ghost"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  storeLocation
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={17} /> Open Map
              </a>
            </div>
          </div>
          <p className="mt-4 text-sm font-black text-ink">Social media: {username}</p>
        </div>
      </section>
    </div>
  );
}
