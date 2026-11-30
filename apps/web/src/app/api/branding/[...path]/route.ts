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
  try {
    const { path: segs } = await context.params;
    if (!segs || segs.length < 2 || segs.length > 3) {
      return new NextResponse("Not found", { status: 404 });
    }
    for (const s of segs) {
      if (!/^[a-zA-Z0-9._-]+$/.test(s) || s.includes("..")) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    }

    const root = path.resolve(getBrandingStorageRoot());
    const target = path.resolve(root, ...segs);
    if (!target.startsWith(root + path.sep)) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const buf = await fs.readFile(target);
    const ext = path.extname(target).replace(/^\./, "").toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
