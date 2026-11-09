import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  SASProtocol,
} from "@azure/storage-blob";
import {
  isR2Configured,
  createR2PresignedUpload,
  uploadBufferToR2,
  isStorageConfigured,
} from "@rayalaseema/config";
import { processImageBuffer } from "./image-process";

const CONN = process.env.AZURE_STORAGE_CONNECTION_STRING;
const CONTAINER = "uploads";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function blobConfigured(): boolean {
  return true; // Cloudflare R2, Azure Blob, or local static disk fallback
}

export function storageConfigured(): boolean {
  return true;
}

function isAlreadyHosted(url: string): boolean {
  if (url.includes(".blob.core.windows.net/")) return true;
  if (url.includes(".r2.cloudflarestorage.com/")) return true;
  if (url.includes(".r2.dev/")) return true;
  const customR2 = process.env.R2_PUBLIC_URL || process.env.S3_PUBLIC_URL;
  if (customR2) {
    const host = customR2.replace(/^https?:\/\//, "").split("/")[0];
    if (host && url.includes(host)) return true;
  }
  return false;
}

// Parse account name/key out of the connection string so we can mint a SAS.
function parseConnString(conn: string): { accountName: string; accountKey: string; suffix: string } | null {
  const map: Record<string, string> = {};
  for (const part of conn.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) map[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  if (!map.AccountName || !map.AccountKey) return null;
  return { accountName: map.AccountName, accountKey: map.AccountKey, suffix: map.EndpointSuffix || "core.windows.net" };
}

/**
 * Mint a short-lived, write-only presigned upload URL so the browser can
 * upload directly to Cloudflare R2 or Azure Blob, bypassing Next server memory limits.
 */
export function videoUploadSas(
  ext: string,
  contentType: string,
): { uploadUrl: string; blobUrl: string } | null {
  if (isR2Configured()) {
    const r2Presigned = createR2PresignedUpload(ext, contentType, "videos");
    if (r2Presigned) {
      return { uploadUrl: r2Presigned.uploadUrl, blobUrl: r2Presigned.publicUrl };
    }
  }

  if (!CONN) return null;
  const parsed = parseConnString(CONN);
  if (!parsed) return null;
  const { accountName, accountKey, suffix } = parsed;
  const cred = new StorageSharedKeyCredential(accountName, accountKey);
  const blobName = `videos/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const now = Date.now();
  const sas = generateBlobSASQueryParameters(
    {
      containerName: CONTAINER,
      blobName,
      permissions: BlobSASPermissions.parse("cw"), // create + write only
      startsOn: new Date(now - 60_000),
      expiresOn: new Date(now + 15 * 60_000),
      protocol: SASProtocol.Https,
      contentType,
    },
    cred,
  ).toString();
  const base = `https://${accountName}.blob.${suffix}/${CONTAINER}/${blobName}`;
  return { uploadUrl: `${base}?${sas}`, blobUrl: base };
}

/** Upload a raw buffer to Cloudflare R2 or Azure Blob, returning its public URL. */
export async function uploadBuffer(buffer: Buffer, ext: string, contentType: string): Promise<string> {
  if (isR2Configured()) {
    return uploadBufferToR2(buffer, ext, contentType);
  }

  if (CONN) {
    try {
      const filename = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
      const container = BlobServiceClient.fromConnectionString(CONN).getContainerClient(CONTAINER);
      const blob = container.getBlockBlobClient(filename);
      await blob.uploadData(buffer, {
        blobHTTPHeaders: { blobContentType: contentType, blobCacheControl: "public, max-age=31536000" },
      });
      return blob.url;
    } catch (azureErr) {
      console.warn("[uploadBuffer] Azure Blob upload failed, attempting local fallback:", azureErr);
    }
  }

  // Graceful local disk fallback when cloud storage is not configured or fails
  try {
    const fs = await import("fs/promises");
    const path = await import("path");
    const filename = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
    const dir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, filename), buffer);
    return `/uploads/${filename}`;
  } catch (err) {
    console.error("[uploadBuffer] Local disk fallback failed:", err);
    throw new Error("Storage not configured and local disk write failed");
  }
}

/**
 * Download an external image and re-host it on Cloudflare R2 or Azure Blob.
 * Returns the hosted URL, or null if the source can't be fetched (403/hotlink-blocked/timeout).
 */
export async function uploadImageFromUrlWithMeta(
  srcUrl: string | null | undefined,
): Promise<{ url: string; width: number; height: number } | null> {
  if (!srcUrl || !isStorageConfigured()) return null;
  // Already hosted on our storage CDN - don't re-host
  if (isAlreadyHosted(srcUrl)) return { url: srcUrl, width: 0, height: 0 };

  try {
    const res = await fetch(srcUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "image/*",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;

    const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!IMAGE_TYPES.includes(ct)) return null;

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) return null;

    // Strip third-party EXIF + stamp tenant logo. Defaults: resize
    // to 1600px wide, JPEG q85 (PNG if source had alpha).
    try {
      const processed = await processImageBuffer(buffer);
      const url = await uploadBuffer(processed.buffer, processed.ext, processed.contentType);
      return { url, width: processed.origWidth, height: processed.origHeight };
    } catch (e) {
      // If sharp chokes on the format (rare - animated GIF, exotic AVIF),
      // fall back to uploading the original bytes. Better a clean republish
      // than a 404 on the public site.
      console.warn("[uploadImageFromUrl] processImageBuffer failed, uploading raw:", e);
      const url = await uploadBuffer(buffer, EXT_BY_TYPE[ct] || "jpg", ct);
      return { url, width: 0, height: 0 };
    }
  } catch {
    return null;
  }
}

export async function uploadImageFromUrl(srcUrl: string | null | undefined): Promise<string | null> {
  return (await uploadImageFromUrlWithMeta(srcUrl))?.url ?? null;
}

/**
 * Idempotent guard: if `url` is already on our storage CDN, return
 * it unchanged. If it's an external http(s) URL, download + re-host
 * through processImageBuffer and return the new hosted URL.
 */
export async function ensureBlobHosted(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  if (typeof url !== "string") return null;
  if (isAlreadyHosted(url)) return url;
  if (!/^https?:\/\//i.test(url)) return url;
  try {
    const rehosted = await uploadImageFromUrl(url);
    return rehosted || url;
  } catch (e) {
    console.warn("[ensureBlobHosted] rehost failed, keeping original:", e);
    return url;
  }
}
