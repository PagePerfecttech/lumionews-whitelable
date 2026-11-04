import { NextRequest, NextResponse } from "next/server";
import { BlobServiceClient } from "@azure/storage-blob";
import {
  isStorageConfigured,
  isR2Configured,
  uploadBufferToR2,
} from "@rayalaseema/config";

const CONN = process.env.AZURE_STORAGE_CONNECTION_STRING;
const CONTAINER = "uploads";

// POST /api/epaper/clip - receives a cropped PNG/JPEG/WebP, stores it, returns shareable URL.
// Public: any reader can clip an e-paper region.
export async function POST(req: NextRequest) {
  if (!isStorageConfigured()) {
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

    if (isR2Configured()) {
      const url = await uploadBufferToR2(buffer, ext, type, "clips");
      return NextResponse.json({ url });
    }

    if (!CONN) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
    }

    const name = `clip-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
    const container = BlobServiceClient.fromConnectionString(CONN).getContainerClient(CONTAINER);
    const blob = container.getBlockBlobClient(name);
    await blob.uploadData(buffer, {
      blobHTTPHeaders: { blobContentType: type, blobCacheControl: "public, max-age=31536000" },
    });

    return NextResponse.json({ url: blob.url });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
