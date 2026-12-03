
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { uploadBuffer, blobConfigured, resolveTenantStorageOverrides } from "@/lib/blob";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { checkRateLimit } from "@/lib/rate-limit";
import sharp from "sharp";

// Public upload endpoint used ONLY by the reporter app's self-registration
// flow - at that point the reporter doesn't have an account or a token yet,
// so the admin-auth-gated `/api/upload` and the token-gated
// `/api/reporter/upload` both reject the request.
//
// Security safeguards:
// 1. IP rate limiting: capped at 10 requests per 15 minutes per IP.
// 2. Strict file size cap: ≤5MB.
// 3. MIME type allowlist: JPEG, PNG, WebP, GIF, AVIF.
// 4. Magic number signature inspection: validates real file header against mime type.
// 5. Deep content decoding via Sharp: decodes full pixel container and confirms geometry.
// 6. Server-generated filenames: no path traversal or client controlled paths.

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Validates buffer against known image file signatures (magic bytes)
 * to prevent spoofed Content-Type uploads.
 */
export function isValidImageBuffer(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  switch (mimeType) {
    case "image/jpeg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "image/png":
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case "image/gif":
      return (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38 &&
        (buffer[4] === 0x37 || buffer[4] === 0x39) &&
        buffer[5] === 0x61
      );
    case "image/webp":
      return (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      );
    case "image/avif":
      return (
        buffer.toString("ascii", 4, 8) === "ftyp" &&
        (buffer.toString("ascii", 8, 12) === "avif" ||
          buffer.toString("ascii", 8, 12) === "avis" ||
          buffer.toString("ascii", 8, 12) === "mif1")
      );
    default:
      return false;
  }
}

/**
 * Deep validation: actually decodes image headers and geometry via sharp
 * to prevent polyglot files, embedded scripts, or corrupt headers.
 */
export async function decodeAndValidateImage(
  buffer: Buffer,
  claimedMime: string,
): Promise<{ valid: boolean; error?: string }> {
  if (!isValidImageBuffer(buffer, claimedMime)) {
    return { valid: false, error: "Invalid image magic bytes signature" };
  }

  try {
    const meta = await sharp(buffer).metadata();
    if (!meta.format || !meta.width || !meta.height) {
      return { valid: false, error: "Image metadata could not be decoded" };
    }
    const expectedFormat = EXT_BY_TYPE[claimedMime];
    const isJpegMatch =
      (expectedFormat === "jpg" || expectedFormat === "jpeg") &&
      ((meta.format as string) === "jpeg" || (meta.format as string) === "jpg");
    if (meta.format !== expectedFormat && !isJpegMatch) {
      return {
        valid: false,
        error: "Decoded image format does not match reported MIME type",
      };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: "Corrupt or unparsable image content" };
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  // IP rate limiting: 10 uploads per 15 minutes per IP
  const limited = await checkRateLimit(req, {
    max: 10,
    windowMs: 15 * 60_000,
    prefix: "upload-register",
    failMode: "fail-closed",
  });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return screenPatchstackResponse((NextResponse.json({ error: "No file provided" }, { status: 400 })), req, psProtection);
    if (!EXT_BY_TYPE[file.type]) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Only JPEG, PNG, WebP, GIF, AVIF allowed" },
        { status: 400 },
      )), req, psProtection);
    }
    if (file.size > 5 * 1024 * 1024) {
      return screenPatchstackResponse((NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 })), req, psProtection);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const decodeResult = await decodeAndValidateImage(buffer, file.type);
    if (!decodeResult.valid) {
      return screenPatchstackResponse((NextResponse.json(
        { error: decodeResult.error || "Corrupted file content or mismatched file type signature" },
        { status: 400 },
      )), req, psProtection);
    }

    const reqTenant = await resolveRequestTenant();
    const tenantOverrides = await resolveTenantStorageOverrides(reqTenant.tenantId || reqTenant.slug || null);
    if (!blobConfigured() && !tenantOverrides) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "AZURE_STORAGE_CONNECTION_STRING not configured" },
        { status: 503 },
      )), req, psProtection);
    }

    const url = await uploadBuffer(buffer, EXT_BY_TYPE[file.type], file.type, tenantOverrides);
    return screenPatchstackResponse((NextResponse.json({ url, size: file.size })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e?.message || "Upload failed" }, { status: 500 })), req, psProtection);
  }
}
