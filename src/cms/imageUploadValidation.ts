/**
 * Shared image upload validation, magic-byte MIME verification, managed Storage path
 * detection, and user-safe Storage error formatting across Brand New & UK Used pipelines.
 */

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (matches Supabase product-images bucket)

export type VerifiedImageMime = "image/jpeg" | "image/png" | "image/webp" | "image/avif";

export const VERIFIED_IMAGE_EXTENSIONS: Record<VerifiedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const TOLERATED_BROWSER_MIMES = new Set([
  "",
  "application/octet-stream",
  "image/jpg",
  "image/pjpeg",
  "image/x-png",
]);

/**
 * Inspects binary file magic bytes so authentic JPEG, PNG, WebP, and AVIF images
 * succeed even when an OS or browser omits or aliases `file.type` (e.g. `""`, `image/jpg`,
 * `image/x-png`, or `application/octet-stream`), while explicitly identifying HEIC/HEIF
 * camera files with an actionable conversion message.
 */
export async function detectVerifiedImageMimeFromBytes(
  file: File
): Promise<{ mime: VerifiedImageMime | null; isHeic: boolean }> {
  const buffer = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4) return { mime: null, isHeic: false };

  const isPng =
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v);
  if (isPng) return { mime: "image/png", isHeic: false };

  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (isJpeg) return { mime: "image/jpeg", isHeic: false };

  if (bytes.length >= 12) {
    const riff = String.fromCharCode(...bytes.slice(0, 4));
    const webp = String.fromCharCode(...bytes.slice(8, 12));
    if (riff === "RIFF" && webp === "WEBP") {
      return { mime: "image/webp", isHeic: false };
    }

    const ftyp = String.fromCharCode(...bytes.slice(4, 8));
    const brand = String.fromCharCode(...bytes.slice(8, 12)).toLowerCase();
    if (ftyp === "ftyp") {
      if (brand === "avif" || brand === "avis") {
        return { mime: "image/avif", isHeic: false };
      }
      if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
        return { mime: null, isHeic: true };
      }
    }
  }

  return { mime: null, isHeic: false };
}

export interface ValidatedImageUpload {
  mime: VerifiedImageMime;
  extension: string;
}

/**
 * Validates size, format, and binary signature before hitting Supabase Storage.
 * Throws a clear, human-readable Error on oversized files, HEIC/unsupported formats,
 * corrupted files, or mismatched headers.
 */
export async function validateImageUploadFile(
  file: File,
  options: { maxBytes?: number; label?: string } = {}
): Promise<ValidatedImageUpload> {
  const maxBytes = options.maxBytes ?? MAX_PRODUCT_IMAGE_BYTES;
  const label = options.label || `"${file.name}"`;

  if (!file || file.size <= 0) {
    throw new Error(`${label} is empty and cannot be uploaded. Choose a valid image file.`);
  }

  if (file.size > maxBytes) {
    const actualMb = (file.size / (1024 * 1024)).toFixed(1);
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw new Error(
      `${label} is ${actualMb} MB, which exceeds the ${maxMb} MB upload limit. Resize or compress the image before uploading.`
    );
  }

  const lowerName = (file.name || "").toLowerCase();
  const lowerType = (file.type || "").toLowerCase().trim();
  if (lowerName.endsWith(".heic") || lowerName.endsWith(".heif") || lowerType.includes("heic") || lowerType.includes("heif")) {
    throw new Error(
      `${label} is an Apple HEIC/HEIF image, which Supabase Storage does not accept directly. Export or convert it to JPG, PNG, or WebP first.`
    );
  }

  const { mime, isHeic } = await detectVerifiedImageMimeFromBytes(file);
  if (isHeic) {
    throw new Error(
      `${label} is encoded as HEIC/HEIF. Convert it to JPG, PNG, WebP, or AVIF and upload again.`
    );
  }

  if (!mime) {
    throw new Error(
      `${label} is not a supported JPG, PNG, WebP, or AVIF image file.`
    );
  }

  if (lowerType && !TOLERATED_BROWSER_MIMES.has(lowerType) && lowerType !== mime) {
    throw new Error(
      `${label} has a mismatched file type (${lowerType} vs actual ${mime}). Save the image cleanly as JPG, PNG, WebP, or AVIF.`
    );
  }

  return {
    mime,
    extension: VERIFIED_IMAGE_EXTENSIONS[mime],
  };
}

/**
 * Formats Supabase Storage / Auth / RLS / Network upload errors into clear Admin messages
 * (Supabase Storage errors are often plain objects rather than `instanceof Error`).
 */
export function formatStorageUploadError(
  err: unknown,
  contextLabel = "image"
): Error {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : typeof err === "string"
          ? err
          : "";

  const lower = rawMessage.toLowerCase();

  if (lower.includes("aal2") || lower.includes("mfa") || lower.includes("two-factor")) {
    return new Error(
      `Admin MFA verification (AAL2) is required to upload ${contextLabel}. Re-verify your TOTP code in Admin and try again.`
    );
  }
  if (lower.includes("row-level security") || lower.includes("permission") || lower.includes("unauthorized") || lower.includes("forbidden") || lower.includes("403")) {
    return new Error(
      `Permission denied while uploading ${contextLabel} to Supabase Storage. Confirm you are signed in as an AAL2-verified administrator.`
    );
  }
  if (lower.includes("exceeded the maximum allowed size") || lower.includes("payload too large") || lower.includes("413") || lower.includes("5mb")) {
    return new Error(
      `Upload rejected: the ${contextLabel} exceeds the 5 MB Supabase Storage limit. Compress or resize the photo under 5 MB and retry.`
    );
  }
  if (lower.includes("mime type") || lower.includes("not supported")) {
    return new Error(
      `Unsupported image format for ${contextLabel}. Only authentic JPG, PNG, WebP, and AVIF images are accepted.`
    );
  }
  if (lower.includes("bucket not found")) {
    return new Error(
      `Supabase Storage bucket "product-images" was not found. Verify Storage configuration before uploading.`
    );
  }
  if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("timeout")) {
    return new Error(
      `Network interruption while uploading ${contextLabel}. Check your internet connection and retry.`
    );
  }
  if (rawMessage) {
    return new Error(`Failed to upload ${contextLabel}: ${rawMessage}`);
  }
  return new Error(`Failed to upload ${contextLabel}. Check your Admin session and image format, then try again.`);
}

/**
 * Extracts a normalized Storage object path inside the `product-images` bucket from either
 * a `storagePath` field or a Supabase public Storage URL. Returns `null` for static/external assets.
 */
export function extractManagedProductImagesStoragePath(
  storagePath?: string | null,
  publicUrl?: string | null,
  bucketName = "product-images"
): string | null {
  const cleanCandidate = (raw?: string | null): string => (raw || "").trim().replace(/^\/+/, "");
  const direct = cleanCandidate(storagePath);
  if (
    direct &&
    !direct.startsWith("http://") &&
    !direct.startsWith("https://") &&
    !direct.startsWith("products/") &&
    !direct.startsWith("assets/") &&
    !direct.startsWith("services/") &&
    !direct.startsWith("brand/")
  ) {
    return direct.split("?")[0];
  }

  const url = (publicUrl || "").trim();
  const marker = `/storage/v1/object/public/${bucketName}/`;
  const idx = url.indexOf(marker);
  if (idx >= 0) {
    const extracted = decodeURIComponent(url.slice(idx + marker.length).split("?")[0]).replace(/^\/+/, "");
    return extracted || null;
  }

  return null;
}
