
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getBrandingStorageRoot } from "@/lib/local-branding-storage";

export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  ico: "image/x-icon",
  svg: "image/svg+xml",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const { path: segs } = await context.params;
    if (!segs || segs.length < 2 || segs.length > 3) {
      return screenPatchstackResponse((new NextResponse("Not found", { status: 404 })), _req, psProtection);
    }
    for (const s of segs) {
      if (!/^[a-zA-Z0-9._-]+$/.test(s) || s.includes("..")) {
        return screenPatchstackResponse((new NextResponse("Forbidden", { status: 403 })), _req, psProtection);
      }
    }

    const root = path.resolve(getBrandingStorageRoot());
    const target = path.resolve(root, ...segs);
    if (!target.startsWith(root + path.sep)) {
      return screenPatchstackResponse((new NextResponse("Forbidden", { status: 403 })), _req, psProtection);
    }

    const buf = await fs.readFile(target);
    const ext = path.extname(target).replace(/^\./, "").toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    if (ext === "svg") {
      headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
      headers["Content-Disposition"] = "attachment";
    }
    return screenPatchstackResponse((new NextResponse(buf, {
      status: 200,
      headers,
    })), _req, psProtection);
  } catch {
    return screenPatchstackResponse((new NextResponse("Not found", { status: 404 })), _req, psProtection);
  }
}
