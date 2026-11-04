import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import {
  generateS3PresignedPutUrl,
  getR2Config,
  isR2Configured,
  isAzureConfigured,
  isStorageConfigured,
  createR2PresignedUpload,
  sha256Hex,
} from "../src";

describe("Cloudflare R2 Storage Adapter & SigV4 Verification", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should detect when R2 is not configured", () => {
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.S3_ACCESS_KEY_ID;

    expect(isR2Configured()).toBe(false);
    expect(getR2Config()).toBeNull();
  });

  it("should configure R2 when credentials are present", () => {
    process.env.R2_ACCOUNT_ID = "test-account-12345";
    process.env.R2_ACCESS_KEY_ID = "test-access-key";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret-key-123456789";
    process.env.R2_BUCKET_NAME = "news-media";
    process.env.R2_PUBLIC_URL = "https://media.rayalaseemanews.com";

    expect(isR2Configured()).toBe(true);
    const cfg = getR2Config();
    expect(cfg).not.toBeNull();
    expect(cfg?.bucketName).toBe("news-media");
    expect(cfg?.publicUrl).toBe("https://media.rayalaseemanews.com");
  });

  it("should generate a valid SigV4 presigned PUT upload URL with custom expiry and headers", () => {
    process.env.R2_ACCOUNT_ID = "test-account-12345";
    process.env.R2_ACCESS_KEY_ID = "test-access-key";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret-key-123456789";
    process.env.R2_BUCKET_NAME = "news-media";
    process.env.R2_PUBLIC_URL = "https://media.rayalaseemanews.com";

    const presigned = createR2PresignedUpload("mp4", "video/mp4", "videos");
    expect(presigned).not.toBeNull();
    expect(presigned?.uploadUrl).toContain("https://test-account-12345.r2.cloudflarestorage.com/news-media/videos/");
    expect(presigned?.uploadUrl).toContain(".mp4?");
    expect(presigned?.uploadUrl).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
    expect(presigned?.uploadUrl).toContain("X-Amz-Credential=");
    expect(presigned?.uploadUrl).toContain("X-Amz-Signature=");
    expect(presigned?.uploadUrl).toContain("X-Amz-Expires=900");
    expect(presigned?.publicUrl).toContain("https://media.rayalaseemanews.com/videos/");
    expect(presigned?.publicUrl.endsWith(".mp4")).toBe(true);
  });

  it("should support custom expiration in seconds", () => {
    const cfg = {
      accountId: "acct-test",
      accessKeyId: "key-1",
      secretAccessKey: "secret-1",
      bucketName: "bucket-1",
      publicUrl: "https://cdn.example.com",
    };
    const res = generateS3PresignedPutUrl(cfg, "test.jpg", "image/jpeg", 3600);
    expect(res.uploadUrl).toContain("X-Amz-Expires=3600");
  });

  it("should produce deterministic SHA-256 payload hashes", () => {
    const payload = Buffer.from("hello world news payload", "utf8");
    const hash = sha256Hex(payload);
    expect(hash).toBe("a6a7b34e788c5ff57298380b026b00adce90a19d1ab555f8508ed384347856fb");
  });

  it("should alter signature when secret key or payload parameters differ", () => {
    const cfg1 = {
      accountId: "acct-test",
      accessKeyId: "key-1",
      secretAccessKey: "secret-A",
      bucketName: "bucket-1",
    };
    const cfg2 = {
      accountId: "acct-test",
      accessKeyId: "key-1",
      secretAccessKey: "secret-B",
      bucketName: "bucket-1",
    };
    const res1 = generateS3PresignedPutUrl(cfg1, "item.webp", "image/webp");
    const res2 = generateS3PresignedPutUrl(cfg2, "item.webp", "image/webp");

    const sig1 = new URL(res1.uploadUrl).searchParams.get("X-Amz-Signature");
    const sig2 = new URL(res2.uploadUrl).searchParams.get("X-Amz-Signature");
    expect(sig1).not.toBe(sig2);
  });

  it("should report storageConfigured when either R2 or Azure is active", () => {
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.AZURE_STORAGE_CONNECTION_STRING;
    expect(isStorageConfigured()).toBe(false);

    process.env.AZURE_STORAGE_CONNECTION_STRING = "DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key;EndpointSuffix=core.windows.net";
    expect(isAzureConfigured()).toBe(true);
    expect(isStorageConfigured()).toBe(true);
  });
});
