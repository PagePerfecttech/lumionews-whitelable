
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> },
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { filename } = await params;
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename || safeName.includes("..")) {
    return screenPatchstackResponse((new NextResponse("Not found", { status: 404 })), _req, psProtection);
  }

  const filePath = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", safeName);
  try {
    const buf = await fs.readFile(filePath);
    const ext = safeName.split(".").pop()?.toLowerCase() || "";
    const headers: Record<string, string> = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    if (ext === "svg") {
      headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
      headers["Content-Disposition"] = "attachment";
    }
    return screenPatchstackResponse((new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers,
    })), _req, psProtection);
  } catch {
    return screenPatchstackResponse((new NextResponse("Not found", { status: 404 })), _req, psProtection);
  }
}
