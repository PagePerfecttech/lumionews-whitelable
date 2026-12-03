
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { isStorageConfigured, isR2Configured, uploadBufferToR2 } from "@rayalaseema/config";
import { resolveTenantStorageOverrides, uploadBuffer } from "@/lib/blob";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";
import { rateLimit } from "@/lib/rate-limit";
import { detectImageFormat } from "@/lib/image-sniff";

// POST /api/epaper/clip - receives a cropped PNG/JPEG/WebP, stores it, returns shareable URL.
// Public: any reader can clip an e-paper region.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const limited = await rateLimit(req, { maxRequests: 20, windowMs: 60_000, prefix: "epaper-clip", failMode: "fail-closed" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  const reqTenant = await resolveRequestTenant();
  const isEpaperAllowed = await isFeatureAllowed("enableEpaper", reqTenant.slug || undefined);
  if (!isEpaperAllowed) {
    return screenPatchstackResponse((NextResponse.json({ error: "ePaper feature disabled" }, { status: 403 })), req, psProtection);
  }
  const tenantOverrides = await resolveTenantStorageOverrides(reqTenant.tenantId);
  if (!isStorageConfigured() && !tenantOverrides) {
    return screenPatchstackResponse((NextResponse.json({ error: "Storage not configured" }, { status: 503 })), req, psProtection);
  }
  try {
    const form = await req.formData();
    const file = form.get("clip") as File;
    if (!file) return screenPatchstackResponse((NextResponse.json({ error: "No clip provided" }, { status: 400 })), req, psProtection);
    if (file.size > 6 * 1024 * 1024) {
      return screenPatchstackResponse((NextResponse.json({ error: "Clip too large" }, { status: 400 })), req, psProtection);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sniffed = detectImageFormat(buffer);
    if (!sniffed || !["image/jpeg", "image/webp", "image/png"].includes(sniffed.mime)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid clip image format" }, { status: 400 })), req, psProtection);
    }
    const type = sniffed.mime;
    const ext = sniffed.ext;

    if (tenantOverrides || isR2Configured()) {
      const url = await uploadBufferToR2(buffer, ext, type, "clips", tenantOverrides);
      return screenPatchstackResponse((NextResponse.json({ url })), req, psProtection);
    }

    const url = await uploadBuffer(buffer, ext, type, tenantOverrides);
    return screenPatchstackResponse((NextResponse.json({ url })), req, psProtection);
  } catch (error: any) {
    console.error("[epaper/clip] Error:", error);
    return screenPatchstackResponse((NextResponse.json({ error: "Failed to save clip" }, { status: 500 })), req, psProtection);
  }
}
