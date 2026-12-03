
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { getReporterContext } from "@/lib/reporter-auth";
import { uploadBuffer, blobConfigured, resolveTenantStorageOverrides } from "@/lib/blob";
import { sniffImageMime } from "@/lib/image-magic";

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

// Image upload for the reporter app (article photos). Token-protected;
// uploads the file to Azure Blob and returns its public URL.
//
// Defense in depth - we check BOTH:
//   1. The client-declared `file.type` is in our allow-list (cheap).
//   2. The actual file bytes start with the magic signature for that MIME
//      (the multipart Content-Type header is attacker-controlled, so a
//      `malware.html` renamed to `photo.jpg` can otherwise sneak in and
//      get served back as an XSS payload from Azure Blob).
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const reporter = await getReporterContext(req);
  if (!reporter) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  const overrides = await resolveTenantStorageOverrides(reporter.tenantId);
  if (!blobConfigured() && !overrides?.endpoint) {
    return screenPatchstackResponse((NextResponse.json({ error: "Object storage not configured" }, { status: 503 })), req, psProtection);
  }
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) return screenPatchstackResponse((NextResponse.json({ error: "No file provided" }, { status: 400 })), req, psProtection);

    if (!EXT_BY_TYPE[file.type]) {
      return screenPatchstackResponse((NextResponse.json({ error: "Only JPEG, PNG, WebP, GIF, AVIF allowed" }, { status: 400 })), req, psProtection);
    }
    if (file.size > 5 * 1024 * 1024) {
      return screenPatchstackResponse((NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 })), req, psProtection);
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Magic-byte verification - the bytes have to actually be the image type
    // the client claimed. Stops content-type spoofing in its tracks.
    const detected = sniffImageMime(buffer);
    if (!detected || detected !== file.type) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "File contents do not match an allowed image format" },
        { status: 400 },
      )), req, psProtection);
    }

    const url = await uploadBuffer(buffer, EXT_BY_TYPE[detected], detected, overrides);

    return screenPatchstackResponse((NextResponse.json({ url, size: file.size })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((NextResponse.json({ error: e?.message || "Upload failed" }, { status: 500 })), req, psProtection);
  }
}
