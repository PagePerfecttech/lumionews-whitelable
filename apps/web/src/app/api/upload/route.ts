
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { uploadBuffer, blobConfigured, resolveTenantStorageOverrides } from "@/lib/blob";
import { processImageBuffer } from "@/lib/image-process";
import { queueMirror, type MirrorRole } from "@/lib/sharepoint";
import { isSuperAdminAuthenticated } from "@/lib/superadmin-guard";
import { saveBrandingAssetToServer } from "@/lib/local-branding-storage";
import { detectImageFormat, sanitizeSvgBuffer } from "@/lib/image-sniff";

const VALID_ROLES = new Set<MirrorRole>(["cover", "body", "gallery", "thumb", "video"]);

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

const BRANDING_EXT_BY_TYPE: Record<string, string> = {
  ...EXT_BY_TYPE,
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "image/svg+xml": "svg",
};

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const isSuper = await isSuperAdminAuthenticated(req);
  let sessionUser: any = null;
  if (!isSuper) {
    const session = await requireAuth();
    if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
    sessionUser = session.user;
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    if (!file) return screenPatchstackResponse((NextResponse.json({ error: "No file provided" }, { status: 400 })), req, psProtection);

    const purpose = String(formData.get("purpose") || "").trim().toLowerCase();
    const roleRaw = String(formData.get("role") || "body").trim().toLowerCase();
    const assetType = String(formData.get("assetType") || roleRaw || "brand").trim().toLowerCase();
    const isBranding =
      purpose === "branding" ||
      purpose === "logo" ||
      purpose === "favicon" ||
      roleRaw === "logo" ||
      roleRaw === "favicon";

    if (file.size > 5 * 1024 * 1024) {
      return screenPatchstackResponse((NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 })), req, psProtection);
    }

    const userTenantId = (sessionUser?.tenantId as string | null | undefined) ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");

    // 1. Branding assets (logos & favicons) -> Server Local Storage
    if (isBranding) {
      let buf: Buffer = Buffer.from(await file.arrayBuffer());
      const sniffed = detectImageFormat(buf);
      if (!sniffed) {
        return screenPatchstackResponse((NextResponse.json(
          { error: "File contents do not match a valid PNG, JPEG, WebP, GIF, AVIF, ICO, or SVG image" },
          { status: 400 }
        )), req, psProtection);
      }
      if (sniffed.mime === "image/svg+xml") {
        buf = sanitizeSvgBuffer(buf);
      }
      const ext = sniffed.ext;

      // Never trust x-tenant-slug from a tenant admin; only superadmins can specify tenantSlug directly
      let tenantKey = isSuper && tenantSlug ? tenantSlug : "platform";
      if (userTenantId) {
        const { prisma } = await import("@rayalaseema/db");
        const t = await prisma.tenant.findUnique({ where: { id: userTenantId }, select: { slug: true } });
        if (t?.slug) tenantKey = t.slug;
      }

      const saved = await saveBrandingAssetToServer({
        buffer: buf,
        ext,
        tenantKey,
        assetType,
      });

      return screenPatchstackResponse((NextResponse.json({
        url: saved.url,
        storage: "server-local",
        size: buf.length,
      })), req, psProtection);
    }

    // 2. Media content (articles, galleries, ads, ePaper) -> Cloudflare R2
    const inBuf: Buffer = Buffer.from(await file.arrayBuffer());
    const sniffedMedia = detectImageFormat(inBuf);
    if (!sniffedMedia || !EXT_BY_TYPE[sniffedMedia.mime]) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid image payload; only JPEG, PNG, WebP, GIF, AVIF allowed" }, { status: 400 })), req, psProtection);
    }

    const effectiveTenantScope = userTenantId || (isSuper ? tenantSlug : null) || null;
    const tenantOverrides = await resolveTenantStorageOverrides(effectiveTenantScope);
    if (!blobConfigured() && !tenantOverrides?.endpoint) {
      return screenPatchstackResponse((NextResponse.json({ error: "Cloudflare R2 storage not configured" }, { status: 503 })), req, psProtection);
    }

    // Strip EXIF (GPS / camera body / original photographer) + stamp our
    // copyright + force orientation upright. GIFs skip processing - sharp
    // would collapse the animation to a single frame. Fail-closed on corrupt raster payloads.
    let outBuf: Buffer = inBuf;
    let outCt: string = sniffedMedia.mime;
    let outExt: string = EXT_BY_TYPE[sniffedMedia.mime];
    let origWidth = 0;
    if (sniffedMedia.mime !== "image/gif") {
      try {
        const p = await processImageBuffer(inBuf);
        outBuf = p.buffer;
        outCt = p.contentType;
        outExt = p.ext;
        origWidth = p.origWidth;
      } catch (e) {
        console.warn("[upload] processImageBuffer rejected payload:", e);
        return screenPatchstackResponse((NextResponse.json({ error: "Image could not be processed or is corrupted" }, { status: 400 })), req, psProtection);
      }
    }

    const url = await uploadBuffer(outBuf, outExt, outCt, tenantOverrides);

    // Mirror to SharePoint (fire-and-forget). Pulls optional contentId +
    // role from the form so the file lands under the right article +
    // slug-prefixed filename. Skipped silently if SP env not configured.
    const contentId = (formData.get("contentId") as string | null) || null;
    const role: MirrorRole = VALID_ROLES.has(roleRaw as MirrorRole)
      ? (roleRaw as MirrorRole)
      : "body";
    void queueMirror({
      blobUrl: url,
      contentId,
      role,
      mimeType: outCt,
      sizeBytes: outBuf.length,
      tenantId: userTenantId,
    }).catch((e) => console.warn("[upload] sp mirror enqueue failed:", e));

    // Low-resolution warning (don't block) - a small image looks blurry shown
    // large. 800px is the floor for a featured/hero image.
    const lowRes = origWidth > 0 && origWidth < 800;
    return screenPatchstackResponse((NextResponse.json({
      url,
      storage: "cloudflare-r2",
      size: outBuf.length,
      width: origWidth,
      ...(lowRes
        ? { warning: `This image is only ${origWidth}px wide and may look blurry when published. Use an image at least 800px wide, or click Upscale to enlarge it.` }
        : {}),
    })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
