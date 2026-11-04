import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import {
  blobConfigured,
  storageConfigured,
  videoUploadSas,
  ensureBlobHosted,
} from "../../src/lib/blob";

describe("Storage Adapter Integration (R2 & Azure Fallback)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should report not configured when no storage environment variables exist", () => {
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.AZURE_STORAGE_CONNECTION_STRING;

    expect(blobConfigured()).toBe(false);
    expect(storageConfigured()).toBe(false);
    expect(videoUploadSas("mp4", "video/mp4")).toBeNull();
  });

  it("should generate R2 presigned URL when Cloudflare R2 is configured", () => {
    process.env.R2_ACCOUNT_ID = "cf-account-abc";
    process.env.R2_ACCESS_KEY_ID = "cf-key-id";
    process.env.R2_SECRET_ACCESS_KEY = "cf-secret-xyz";
    process.env.R2_BUCKET_NAME = "news-bucket";
    process.env.R2_PUBLIC_URL = "https://cdn.example.com";

    expect(blobConfigured()).toBe(true);
    expect(storageConfigured()).toBe(true);

    const sas = videoUploadSas("mp4", "video/mp4");
    expect(sas).not.toBeNull();
    expect(sas?.uploadUrl).toContain("https://cf-account-abc.r2.cloudflarestorage.com/news-bucket/videos/");
    expect(sas?.uploadUrl).toContain("X-Amz-Signature=");
    expect(sas?.blobUrl).toContain("https://cdn.example.com/videos/");
  });

  it("should recognize Cloudflare R2 and Azure domains as already hosted", async () => {
    process.env.R2_PUBLIC_URL = "https://cdn.example.com";

    const azureUrl = "https://myaccount.blob.core.windows.net/uploads/image1.jpg";
    const r2Url = "https://cf-acc.r2.cloudflarestorage.com/uploads/image2.jpg";
    const r2DevUrl = "https://pub-12345.r2.dev/image3.jpg";
    const customCdnUrl = "https://cdn.example.com/image4.jpg";

    expect(await ensureBlobHosted(azureUrl)).toBe(azureUrl);
    expect(await ensureBlobHosted(r2Url)).toBe(r2Url);
    expect(await ensureBlobHosted(r2DevUrl)).toBe(r2DevUrl);
    expect(await ensureBlobHosted(customCdnUrl)).toBe(customCdnUrl);
  });
});

