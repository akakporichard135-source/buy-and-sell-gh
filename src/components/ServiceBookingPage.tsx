import { ImagePlus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { WhatsAppButton } from "./WhatsAppButton";
import type { WhatsAppIntent } from "../utils/whatsapp";
import "../styles/service-booking.css";

type ServiceBookingPageProps = {
  category: string;
  title: string;
  description: string;
  guidance: string;
  assistance: string;
  intent?: WhatsAppIntent;
  topBanner?: React.ReactNode;
  asideExtra?: React.ReactNode;
  children: React.ReactNode;
};

export function ServiceBookingPage({
  category,
  title,
  description,
  guidance,
  assistance,
  intent = "general",
  topBanner,
  asideExtra,
  children,
}: ServiceBookingPageProps) {
  return (
    <main className="service-booking-page">
      <div className="service-booking-container">
        <header className="service-booking-intro">
          <p className="service-booking-category">Buy &amp; Sell GH Services / {category}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {topBanner && <div className="service-booking-top-banner">{topBanner}</div>}
        <div className="service-booking-layout">
          <div className="service-booking-primary">
            {children}
            <p className="service-booking-form-note">
              Submitting saves your request directly to the Buy &amp; Sell GH Accra team. WhatsApp follow-up is optional after confirmation.
            </p>
          </div>
          <aside className="service-booking-aside" aria-label={`${category} information and assistance`}>
            {asideExtra}
            <section>
              <h2>What to expect</h2>
              <p>{guidance}</p>
            </section>
            <section>
              <h2>Need assistance?</h2>
              <p>{assistance}</p>
              <WhatsAppButton intent={intent}>Ask on WhatsApp</WhatsAppButton>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

const MAX_PHOTOS = 6;
const MAX_SINGLE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

interface PhotoPreviewItem {
  id: string;
  file: File;
  previewUrl: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ServicePhotoField({
  label = "Device photos",
  instructions = "Add up to 6 clear photos (front, back, sides, screen, and battery health). Accepted formats: JPEG, PNG, WebP, or AVIF (max 5 MB each).",
  onSummaryChange,
  resetSignal,
}: {
  label?: string;
  instructions?: string;
  onSummaryChange?: (summary: string, count: number) => void;
  resetSignal?: number;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [photos, setPhotos] = useState<PhotoPreviewItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const previewsRef = useRef<PhotoPreviewItem[]>([]);
  previewsRef.current = photos;

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      previewsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  // Clear previews automatically if the enclosing form is reset
  useEffect(() => {
    const form = containerRef.current?.closest("form");
    if (!form) return;
    const onReset = () => {
      previewsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setPhotos([]);
      setPhotoError("");
      if (inputRef.current) inputRef.current.value = "";
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const syncFileInput = (nextItems: PhotoPreviewItem[]) => {
    const input = inputRef.current;
    if (!input || typeof DataTransfer === "undefined") return;
    try {
      const dt = new DataTransfer();
      nextItems.forEach((item) => dt.items.add(item.file));
      input.files = dt.files;
    } catch {
      // Older browsers without DataTransfer constructor support fall back gracefully
    }
  };

  const handleAddFiles = (incomingList: FileList | File[]) => {
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    const errors: string[] = [];
    const next: PhotoPreviewItem[] = [...photos];
    let totalBytes = next.reduce((sum, item) => sum + item.file.size, 0);

    for (const file of incoming) {
      if (next.length >= MAX_PHOTOS) {
        errors.push(`You can attach up to ${MAX_PHOTOS} photos.`);
        break;
      }
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        errors.push(`"${file.name}" is not a supported format (use JPEG, PNG, WebP, or AVIF).`);
        continue;
      }
      if (file.size > MAX_SINGLE_BYTES) {
        errors.push(`"${file.name}" is larger than 5 MB.`);
        continue;
      }
      if (totalBytes + file.size > MAX_TOTAL_BYTES) {
        errors.push("Total photo size must be 20 MB or less.");
        break;
      }
      const duplicate = next.some(
        (existing) =>
          existing.file.name === file.name &&
          existing.file.size === file.size &&
          existing.file.lastModified === file.lastModified
      );
      if (duplicate) continue;

      totalBytes += file.size;
      next.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setPhotoError(errors[0] || "");
    setPhotos(next);
    syncFileInput(next);
  };

  const handleRemove = (id: string) => {
    setPhotos((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = current.filter((item) => item.id !== id);
      syncFileInput(next);
      return next;
    });
    setPhotoError("");
  };

  const handleClearAll = () => {
    photos.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setPhotos([]);
    setPhotoError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const photoSummaryValue = useMemo(() => {
    if (photos.length === 0) return "";
    const names = photos
      .map((item) => item.file.name.replace(/\s+/g, " ").trim())
      .join(", ");
    return `${photos.length} photo${photos.length === 1 ? "" : "s"} prepared for WhatsApp follow-up (${names})`.slice(
      0,
      400
    );
  }, [photos]);

  useEffect(() => {
    onSummaryChange?.(photoSummaryValue, photos.length);
  }, [onSummaryChange, photoSummaryValue, photos.length]);

  useEffect(() => {
    if (resetSignal === undefined || resetSignal === 0) return;
    previewsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setPhotos([]);
    setPhotoError("");
    if (inputRef.current) inputRef.current.value = "";
  }, [resetSignal]);

  return (
    <div ref={containerRef} className="service-booking-photo-field" data-testid="service-photo-field">
      <div className="service-photo-header">
        <label htmlFor={inputId} className="service-photo-label">
          <span>{label}</span>
          <span className="service-field-optional">Optional · up to {MAX_PHOTOS}</span>
        </label>
        {photos.length > 0 && (
          <div className="service-photo-counter-row">
            <span className="service-photo-count">
              {photos.length} / {MAX_PHOTOS} selected
            </span>
            <button
              type="button"
              className="service-photo-clear-btn"
              onClick={handleClearAll}
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      <div
        className={`service-photo-dropzone ${dragActive ? "is-drag-active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleAddFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          name="images"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="service-photo-input-native"
          onChange={(e) => {
            if (e.target.files) handleAddFiles(e.target.files);
          }}
        />
        <div className="service-photo-dropzone-content">
          <span className="service-photo-icon" aria-hidden="true">
            {photos.length > 0 ? <ImagePlus size={20} /> : <Upload size={20} />}
          </span>
          <div>
            <p className="service-photo-dropzone-title">
              <strong>Choose device photos</strong> or drag and drop here
            </p>
            <p className="service-photo-dropzone-sub">{instructions}</p>
          </div>
        </div>
      </div>

      {photoSummaryValue && (
        <input type="hidden" name="selectedPhotos" value={photoSummaryValue} />
      )}

      {photoError && (
        <p className="service-field-error" role="alert">
          {photoError}
        </p>
      )}

      {photos.length > 0 && (
        <ul className="service-photo-grid" aria-label="Selected device photo previews" data-testid="service-photo-previews">
          {photos.map((item) => (
            <li key={item.id} className="service-photo-card">
              <div className="service-photo-thumb-wrap">
                <img src={item.previewUrl} alt={`Preview of ${item.file.name}`} />
                <button
                  type="button"
                  className="service-photo-remove"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remove ${item.file.name}`}
                  title="Remove photo"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
              <div className="service-photo-meta">
                <span className="service-photo-filename" title={item.file.name}>
                  {item.file.name}
                </span>
                <span className="service-photo-size">{formatBytes(item.file.size)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <small className="service-photo-privacy-note">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>
          Photo previews stay private on your device. After submitting, tap <strong>Continue on WhatsApp</strong> to share them directly with our Accra team using your reference number.
        </span>
      </small>
    </div>
  );
}
