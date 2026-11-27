import { S3Config, generateS3PresignedPutUrl, uploadS3Buffer } from "./s3-sigv4";

export interface TenantStorageOverrides {
  accountId?: string | null;
  accessKeyId?: string | null;
  secretAccessKey?: string | null;
  bucketName?: string | null;
  endpoint?: string | null;
  region?: string | null;
  publicUrl?: string | null;
}

export function getR2Config(tenantOverrides?: TenantStorageOverrides): S3Config | null {
  // 1. If tenant provides their own custom R2 credentials (BYOK), use them
  if (
    tenantOverrides?.accessKeyId &&
    tenantOverrides?.secretAccessKey &&
    (tenantOverrides?.accountId || tenantOverrides?.endpoint)
  ) {
    return {
      accountId: tenantOverrides.accountId || undefined,
      accessKeyId: tenantOverrides.accessKeyId,
      secretAccessKey: tenantOverrides.secretAccessKey,
      bucketName: tenantOverrides.bucketName || "uploads",
      endpoint: tenantOverrides.endpoint || undefined,
      region: tenantOverrides.region || "auto",
      publicUrl: tenantOverrides.publicUrl || undefined,
    };
  }

  // 2. Otherwise fallback to Super Admin platform default R2 credentials
  const accessKeyId =
    process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY;
  const bucketName =
    process.env.R2_BUCKET_NAME || process.env.S3_BUCKET_NAME || "uploads";
  const accountId = process.env.R2_ACCOUNT_ID;
  const endpoint = process.env.S3_ENDPOINT;
  const region = process.env.S3_REGION || "auto";
  const publicUrl =
    process.env.R2_PUBLIC_URL || process.env.S3_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

  if (accessKeyId && secretAccessKey && (accountId || endpoint)) {
    return {
      accountId,
      accessKeyId,
      secretAccessKey,
      bucketName,
      endpoint,
      region,
      publicUrl,
    };
  }
  return null;
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export function isAzureConfigured(): boolean {
  return !!process.env.AZURE_STORAGE_CONNECTION_STRING;
}

export function isStorageConfigured(): boolean {
  return isR2Configured() || isAzureConfigured();
}

export function createR2PresignedUpload(
  ext: string,
  contentType: string,
  keyPrefix = "videos",
  tenantOverrides?: TenantStorageOverrides
): { uploadUrl: string; publicUrl: string } | null {
  const cfg = getR2Config(tenantOverrides);
  if (!cfg) return null;
  const cleanExt = ext.replace(/^\./, "");
  const key = `${keyPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${cleanExt}`;
  return generateS3PresignedPutUrl(cfg, key, contentType);
}

export async function uploadBufferToR2(
  buffer: Buffer,
  ext: string,
  contentType: string,
  keyPrefix = "",
  tenantOverrides?: TenantStorageOverrides
): Promise<string> {
  const cfg = getR2Config(tenantOverrides);
  if (!cfg) {
    throw new Error("Cloudflare R2 is not configured");
  }
  const cleanExt = ext.replace(/^\./, "");
  const filename = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${cleanExt}`;
  const key = keyPrefix ? `${keyPrefix.replace(/\/+$/, "")}/${filename}` : filename;
  return uploadS3Buffer(cfg, key, buffer, contentType);
}

export * from "./s3-sigv4";

