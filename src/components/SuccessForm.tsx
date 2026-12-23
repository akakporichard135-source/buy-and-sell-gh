import { useRef, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, MessageCircle, RotateCcw, Send } from "lucide-react";
import { submitServiceRequest, type ServiceType } from "../services/serviceRequestRepository";
import { buildServiceRequestPayload, serviceRequestSignature } from "../services/serviceRequestPayload";
import { whatsappUrl } from "../utils/whatsapp";

const serviceNames: Record<ServiceType, string> = {
  installment: "Installment Payment",
  repair: "Expert Repairs",
  "trade-in": "Sell / Trade-In",
  upgrade: "Trade-In & Upgrade",
  "visa-card": "Visa Card Trading",
  "pre-order": "Device Sourcing & Pre-Order",
  referral: "Refer a Friend",
  contact: "Contact & Support",
};

interface SubmittedSummary {
  reference: string;
  customerName: string;
  phone: string;
  details: Record<string, string>;
}

const PHONE_REGEX = /^\+?[0-9]{9,15}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/[\s()-]/g, "").trim();
}

function getFieldLabel(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  const fromAttr = element.getAttribute("data-field-label");
  if (fromAttr) return fromAttr;
  const label = element.closest("label");
  const raw = label?.textContent?.replace(/\*/g, "").replace(/Optional/gi, "").trim();
  return raw || element.name || "This field";
}

function validateFormControls(form: HTMLFormElement): {
  message: string;
  firstInvalid: HTMLElement | null;
} {
  const controls = Array.from(
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      "input:not([type='hidden']):not([type='file']):not([name='website']), select, textarea"
    )
  );

  // Clear prior invalid indicators before re-validating
  controls.forEach((ctrl) => {
    ctrl.removeAttribute("aria-invalid");
    ctrl.classList.remove("is-invalid");
  });

  for (const ctrl of controls) {
    if (ctrl.disabled) continue;
    const value = ctrl.value.trim();
    const label = getFieldLabel(ctrl);
    const nameLower = ctrl.name.toLowerCase();

    if (ctrl.required && !value) {
      ctrl.setAttribute("aria-invalid", "true");
      ctrl.classList.add("is-invalid");
      return {
        message: `Please complete "${label}" before submitting.`,
        firstInvalid: ctrl,
      };
    }

    if ((ctrl.name === "name" || ctrl.name === "yourName") && value && value.length < 2) {
      ctrl.setAttribute("aria-invalid", "true");
      ctrl.classList.add("is-invalid");
      return {
        message: `Please enter at least 2 characters for "${label}".`,
        firstInvalid: ctrl,
      };
    }

    if (
      value &&
      (ctrl.type === "tel" || nameLower === "phone" || nameLower === "yourphone" || nameLower === "friendphone")
    ) {
      const normalized = normalizePhoneDigits(value);
      if (!PHONE_REGEX.test(normalized)) {
        ctrl.setAttribute("aria-invalid", "true");
        ctrl.classList.add("is-invalid");
        return {
          message: `Please enter a valid phone number for "${label}" (9 to 15 digits, e.g. 055 197 5451).`,
          firstInvalid: ctrl,
        };
      }
    }

    if (value && (ctrl.type === "email" || nameLower.includes("email"))) {
      if (!EMAIL_REGEX.test(value)) {
        ctrl.setAttribute("aria-invalid", "true");
        ctrl.classList.add("is-invalid");
        return {
          message: `Please enter a valid email address for "${label}", or leave it blank.`,
          firstInvalid: ctrl,
        };
      }
    }

    if (!ctrl.checkValidity()) {
      ctrl.setAttribute("aria-invalid", "true");
      ctrl.classList.add("is-invalid");
      return {
        message: `Please check "${label}" and try again.`,
        firstInvalid: ctrl,
      };
    }
  }

  return { message: "", firstInvalid: null };
}

export function SuccessForm({
  children,
  serviceType,
  buttonLabel = "Submit request",
  whatsappMessageBuilder,
  onReset,
}: {
  children: React.ReactNode;
  serviceType: ServiceType;
  buttonLabel?: string;
  whatsappMessageBuilder?: (summary: SubmittedSummary) => string;
  onReset?: () => void;
}) {
  const [submitted, setSubmitted] = useState<SubmittedSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);
  const attempt = useRef({ signature: "", key: "" });
  const inFlight = useRef(false);

  const handleFieldInput = (event: FormEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && target.getAttribute("aria-invalid") === "true") {
      target.removeAttribute("aria-invalid");
      target.classList.remove("is-invalid");
    }
    if (error) setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || submitted) return;
    const form = event.currentTarget;

    const validation = validateFormControls(form);
    if (validation.message) {
      setError(validation.message);
      if (validation.firstInvalid) {
        validation.firstInvalid.focus({ preventScroll: false });
        validation.firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    const fileError = formFileValidationError(form);
    if (fileError) {
      setError(fileError);
      return;
    }

    const formData = new FormData(form);
    const payload = buildServiceRequestPayload(formData, serviceType);
    const signature = serviceRequestSignature(payload);
    if (attempt.current.signature !== signature) {
      attempt.current = { signature, key: crypto.randomUUID() };
    }

    inFlight.current = true;
    setError("");
    setSubmitting(true);
    try {
      const savedReference = await submitServiceRequest({
        ...payload,
        idempotencyKey: attempt.current.key,
      });
      setSubmitted({
        reference: savedReference,
        customerName: payload.name,
        phone: payload.phone,
        details: payload.details,
      });
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Your request could not be saved right now. Your details are still filled in — please try again."
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleStartAnother = () => {
    setSubmitted(null);
    setError("");
    attempt.current = { signature: "", key: "" };
    formRef.current?.reset();
    onReset?.();
  };

  const defaultWhatsAppText = submitted
    ? `Hello Buy & Sell GH, I submitted a ${serviceNames[serviceType]} request (${submitted.reference}). Name: ${submitted.customerName}.`
    : "";

  const whatsappHref = submitted
    ? whatsappUrl(whatsappMessageBuilder ? whatsappMessageBuilder(submitted) : defaultWhatsAppText)
    : "";

  return (
    <form
      ref={formRef}
      className="service-success-form rounded-lg border border-black/7 bg-white p-5 shadow-card sm:p-7"
      noValidate
      onSubmit={handleSubmit}
      onInput={handleFieldInput}
      onChange={handleFieldInput}
    >
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
      <input
        name="website"
        type="text"
        autoComplete="off"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          padding: 0,
          margin: "-1px",
          overflow: "hidden",
          clip: "rect(0, 0, 0, 0)",
          border: 0,
        }}
      />

      {error && (
        <div
          className="form-error mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-semibold text-red-800"
          role="alert"
          data-testid="service-form-error"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!submitted ? (
        <button
          className="btn-primary mt-6 w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          data-testid="service-form-submit"
        >
          <Send size={17} aria-hidden="true" />
          <span>{submitting ? "Submitting request..." : buttonLabel}</span>
        </button>
      ) : (
        <div
          className="service-confirmation-card mt-6 rounded-xl border border-emerald-200 bg-emerald-50/90 p-5 text-emerald-950"
          role="status"
          aria-live="polite"
          data-testid="service-request-confirmation"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-emerald-900">
                Your {serviceNames[serviceType]} request has been submitted.
              </p>
              <p className="mt-1 text-sm font-normal text-emerald-800">
                Thank you, <strong>{submitted.customerName}</strong>. Our Accra team has received your details and will reach out on{" "}
                <strong>{submitted.phone}</strong>.
              </p>
              <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-bold text-emerald-900">
                <span>Reference:</span>
                <code className="font-mono text-[#8f650e]" data-testid="service-request-reference">
                  {submitted.reference}
                </code>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  <span>Continue on WhatsApp (Optional)</span>
                </a>
                <button
                  type="button"
                  onClick={handleStartAnother}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Submit another request</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

function formFileValidationError(form: HTMLFormElement) {
  const files = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="file"]')).flatMap((input) =>
    Array.from(input.files ?? [])
  );
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
  if (files.length > 6) return "Select no more than 6 device photos.";
  if (files.some((file) => !allowedTypes.has(file.type)))
    return "Use JPEG, PNG, WebP or AVIF device photos only.";
  if (files.some((file) => file.size > 5 * 1024 * 1024))
    return "Each device photo must be 5MB or smaller.";
  if (files.reduce((total, file) => total + file.size, 0) > 20 * 1024 * 1024)
    return "Selected device photos must total 20MB or less.";
  return "";
}
