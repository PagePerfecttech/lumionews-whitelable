import { NextRequest, NextResponse } from "next/server";
import { isStorageConfigured, isR2Configured, uploadBufferToR2 } from "@rayalaseema/config";
import { resolveTenantStorageOverrides, uploadBuffer } from "@/lib/blob";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";

// POST /api/epaper/clip - receives a cropped PNG/JPEG/WebP, stores it, returns shareable URL.
// Public: any reader can clip an e-paper region.
export async function POST(req: NextRequest) {
  const reqTenant = await resolveRequestTenant();
  const isEpaperAllowed = await isFeatureAllowed("enableEpaper", reqTenant.slug || undefined);
  if (!isEpaperAllowed) {
    return NextResponse.json({ error: "ePaper feature disabled" }, { status: 403 });
  }
  const tenantOverrides = await resolveTenantStorageOverrides(reqTenant.tenantId);
  if (!isStorageConfigured() && !tenantOverrides) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  }
  try {
    const form = await req.formData();
    const file = form.get("clip") as File;
    if (!file) return NextResponse.json({ error: "No clip provided" }, { status: 400 });
    if (file.size > 6 * 1024 * 1024) {
      return NextResponse.json({ error: "Clip too large" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    // Respect the uploaded format - the viewer sends JPEG (much smaller/faster
    // than PNG for newspaper crops); older clients may still send PNG.
    const type = file.type === "image/jpeg" ? "image/jpeg" : file.type === "image/webp" ? "image/webp" : "image/png";
    const ext = type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";

    if (tenantOverrides || isR2Configured()) {
      const url = await uploadBufferToR2(buffer, ext, type, "clips", tenantOverrides);
      return NextResponse.json({ url });
    }

    const url = await uploadBuffer(buffer, ext, type, tenantOverrides);
    return NextResponse.json({ url });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
