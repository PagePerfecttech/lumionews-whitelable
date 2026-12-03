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
  type TenantStorageOverrides,
} from "@rayalaseema/config";
import { processImageBuffer } from "./image-process";
import { safeFetch } from "./ssrf-guard";
import { detectImageFormat } from "./image-sniff";

const CONN = process.env.AZURE_STORAGE_CONNECTION_STRING;
const CONTAINER = "uploads";
const PRIVATE_CONTAINER = process.env.AZURE_STORAGE_PRIVATE_CONTAINER || "kyc-documents-private";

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
  tenantOverrides?: TenantStorageOverrides,
): { uploadUrl: string; blobUrl: string } | null {
  if (isR2Configured() || tenantOverrides) {
    const r2Presigned = createR2PresignedUpload(ext, contentType, "videos", tenantOverrides);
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

/**
 * Upload a raw buffer to Cloudflare R2 or Azure Blob, returning its public URL.
 * Supports per-tenant BYOK Cloudflare R2 bucket overrides.
 */
export async function uploadBuffer(
  buffer: Buffer,
  ext: string,
  contentType: string,
  tenantOverrides?: TenantStorageOverrides
): Promise<string> {
  const isR2Ready = isR2Configured() || Boolean(tenantOverrides?.accountId && tenantOverrides?.accessKeyId);
  if (isR2Ready) {
    try {
      return await uploadBufferToR2(buffer, ext, contentType, "", tenantOverrides);
    } catch (r2Err) {
      console.warn("[uploadBuffer] Cloudflare R2 upload failed:", r2Err);
    }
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
 * ✅ SECURITY FIX: HIGH - Upload KYC documents to a PRIVATE storage container.
 * 
 * KYC documents (Aadhaar, PAN, ID proof, address proof) contain sensitive PII
 * and must NOT be publicly accessible. This function uploads to a private
 * container and returns the filename only (not a public URL).
 *
 * To access KYC documents, admins must use the GET /api/reporters/[id]/kyc-document
 * endpoint which generates short-lived signed read URLs.
 */
export async function uploadKycDocument(
  buffer: Buffer,
  ext: string,
  contentType: string,
  reporterId: string,
  docType: "aadhaar_front" | "aadhaar_back" | "pan" | "photo" | "id_proof" | "address_proof",
): Promise<string> {
  // Validate input
  if (!reporterId || !reporterId.trim()) {
    throw new Error("reporterId is required for KYC document uploads");
  }

  const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!ALLOWED_MIMES.has(contentType)) {
    throw new Error(`Invalid MIME type for KYC document: ${contentType}. Only JPEG, PNG, WebP allowed.`);
  }

  const MAX_KYC_SIZE = 10 * 1024 * 1024; // 10MB max per document
  if (buffer.length > MAX_KYC_SIZE) {
    throw new Error(`KYC document too large: ${(buffer.length / 1024 / 1024).toFixed(1)}MB. Max: 10MB`);
  }

  // Generate a safe filename that includes the reporter ID and document type
  // Format: kyc/{reporterId}/{docType}.{ext}
  const filename = `kyc/${reporterId}/${docType}.${ext}`;

  if (isR2Configured()) {
    // TODO: Implement R2 private bucket upload
    // For now, fall through to Azure Blob
  }

  if (CONN) {
    try {
      const container = BlobServiceClient.fromConnectionString(CONN).getContainerClient(PRIVATE_CONTAINER);
      const blob = container.getBlockBlobClient(filename);

      // ✅ SECURITY: Do NOT set Cache-Control to public
      // Private documents should not be cached by CDNs without authentication
      await blob.uploadData(buffer, {
        blobHTTPHeaders: {
          blobContentType: contentType,
          blobCacheControl: "private, no-cache, no-store, must-revalidate",
        },
        metadata: {
          reporterId,
          docType,
          uploadedAt: new Date().toISOString(),
        },
      });

      // ✅ SECURITY: Return only the filename, NOT the public URL
      // Public URLs will be generated on-demand by authenticated API endpoint
      return filename;
    } catch (azureErr) {
      console.error("[uploadKycDocument] Azure Blob upload failed:", azureErr);
      throw new Error("Failed to upload KYC document to secure storage");
    }
  }

  throw new Error("KYC storage not configured. Secure blob storage is required for KYC documents.");
}

export async function resolveTenantStorageOverrides(
  tenantIdOrSlug?: string | null,
): Promise<TenantStorageOverrides | undefined> {
  if (!tenantIdOrSlug) return undefined;
  try {
    const { prisma } = await import("@rayalaseema/db");
    const tenant = await prisma.tenant.findFirst({
      where: {
        OR: [{ id: tenantIdOrSlug }, { slug: tenantIdOrSlug }],
      },
      select: {
        r2AccountId: true,
        r2AccessKeyId: true,
        r2SecretAccessKey: true,
        r2BucketName: true,
        r2PublicUrl: true,
      },
    });
    if (tenant?.r2AccountId && tenant?.r2AccessKeyId && tenant?.r2SecretAccessKey) {
      const { decryptSecret } = await import("@/lib/crypto/secrets");
      const decryptedSecret = decryptSecret(tenant.r2SecretAccessKey);
      if (decryptedSecret) {
        return {
          accountId: tenant.r2AccountId.trim(),
          accessKeyId: tenant.r2AccessKeyId.trim(),
          secretAccessKey: decryptedSecret.trim(),
          bucketName: tenant.r2BucketName?.trim() || undefined,
          publicUrl: tenant.r2PublicUrl?.trim() || undefined,
        };
      }
    }
  } catch (err) {
    console.warn("[resolveTenantStorageOverrides] lookup failed:", err);
  }
  return undefined;
}

/**
 * Download an external image and re-host it on Cloudflare R2 or Azure Blob.
 * Returns the hosted URL, or null if the source can't be fetched (403/hotlink-blocked/timeout).
 */
export async function uploadImageFromUrlWithMeta(
  srcUrl: string | null | undefined,
  tenantId?: string | null,
): Promise<{ url: string; width: number; height: number } | null> {
  if (!srcUrl || !isStorageConfigured()) return null;
  const tenantOverrides = await resolveTenantStorageOverrides(tenantId);
  const customHost = tenantOverrides?.publicUrl?.replace(/^https?:\/\//, "").split("/")[0];
  if (isAlreadyHosted(srcUrl) || (customHost && srcUrl.includes(customHost))) {
    return { url: srcUrl, width: 0, height: 0 };
  }

  try {
    const res = await safeFetch(srcUrl, {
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

    const sniffed = detectImageFormat(buffer);
    if (!sniffed || !IMAGE_TYPES.includes(sniffed.mime)) return null;

    if (sniffed.mime === "image/gif") {
      const url = await uploadBuffer(buffer, "gif", "image/gif", tenantOverrides);
      return { url, width: 0, height: 0 };
    }

    const processed = await processImageBuffer(buffer);
    const url = await uploadBuffer(processed.buffer, processed.ext, processed.contentType, tenantOverrides);
    return { url, width: processed.origWidth, height: processed.origHeight };
  } catch {
    return null;
  }
}

export async function uploadImageFromUrl(
  srcUrl: string | null | undefined,
  tenantId?: string | null,
): Promise<string | null> {
  return (await uploadImageFromUrlWithMeta(srcUrl, tenantId))?.url ?? null;
}

/**
 * ✅ SECURITY FIX: HIGH - Generate a short-lived (15-minute) signed read URL for KYC documents.
 *
 * This ensures KYC documents can only be accessed by:
 * 1. Authenticated ADMIN users via the /api/reporters/[id]/kyc-document endpoint
 * 2. For a maximum of 15 minutes from generation
 * 3. All access is logged in the audit trail
 *
 * @param kycFilename The private filename returned from uploadKycDocument() (e.g., "kyc/{reporterId}/{docType}.jpg")
 * @returns A short-lived HTTPS URL with SAS parameters, or null if storage is not configured
 */
export async function generateKycDocumentSignedUrl(kycFilename: string): Promise<string | null> {
  if (!CONN) {
    console.error("[generateKycDocumentSignedUrl] Azure Blob storage not configured");
    return null;
  }

  try {
    const parsed = parseConnString(CONN);
    if (!parsed) {
      console.error("[generateKycDocumentSignedUrl] Failed to parse Azure connection string");
      return null;
    }

    const { accountName, accountKey, suffix } = parsed;
    const cred = new StorageSharedKeyCredential(accountName, accountKey);

    const now = Date.now();
    const expiryTime = 15 * 60 * 1000; // 15 minutes

    const sas = generateBlobSASQueryParameters(
      {
        containerName: PRIVATE_CONTAINER,
        blobName: kycFilename,
        permissions: BlobSASPermissions.parse("r"), // read-only
        startsOn: new Date(now - 60_000), // valid from 1 minute ago (clock skew tolerance)
        expiresOn: new Date(now + expiryTime),
        protocol: SASProtocol.Https,
      },
      cred,
    ).toString();

    return `https://${accountName}.blob.${suffix}/${PRIVATE_CONTAINER}/${kycFilename}?${sas}`;
  } catch (err) {
    console.error("[generateKycDocumentSignedUrl] Failed to generate signed URL:", err);
    return null;
  }
}

/**
 * Idempotent guard: if `url` is already on our storage CDN, return
 * it unchanged. If it's an external http(s) URL, download + re-host
 * through processImageBuffer and return the new hosted URL.
 */
export async function ensureBlobHosted(
  url: string | null | undefined,
  tenantId?: string | null,
): Promise<string | null> {
  if (!url) return null;
  if (typeof url !== "string") return null;
  if (isAlreadyHosted(url)) return url;
  if (!/^https?:\/\//i.test(url)) return url;
  try {
    const rehosted = await uploadImageFromUrl(url, tenantId);
    return rehosted || url;
  } catch (e) {
    console.warn("[ensureBlobHosted] rehost failed, keeping original:", e);
    return url;
  }
}
