import { describe, it, expect } from "bun:test";
import {
  S3Config,
  generateS3PresignedPutUrl,
  uploadS3Buffer,
} from "../src/s3-sigv4";

const hasCredentials = Boolean(
  process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY &&
  (process.env.R2_ACCOUNT_ID || process.env.S3_ENDPOINT)
);

const LIVE_R2_CONFIG: S3Config = {
  accountId: process.env.R2_ACCOUNT_ID || "",
  accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  bucketName: process.env.R2_BUCKET_NAME || "lumionews-demo",
  publicUrl:
    process.env.R2_PUBLIC_URL ||
    "https://pub-83f04174db98474b8ff4337b9eb3fe4f.r2.dev",
  region: "auto",
};

describe("Live Cloudflare R2 Integration Tests", () => {
  it("should upload a buffer directly to Cloudflare R2 using SigV4 headers", async () => {
    if (!hasCredentials) {
      console.log("Skipping live R2 upload: missing environment credentials");
      return;
    }

    const testPayload = Buffer.from(
      JSON.stringify({
        test: "direct-upload",
        timestamp: new Date().toISOString(),
        tenant: "lumionews-white-label",
      }),
      "utf8"
    );
    const key = `integration-tests/test-direct-${Date.now()}.json`;

    const publicUrl = await uploadS3Buffer(
      LIVE_R2_CONFIG,
      key,
      testPayload,
      "application/json"
    );

    expect(publicUrl).toBe(
      `${LIVE_R2_CONFIG.publicUrl}/${key}`
    );

    // Verify object is readable from public R2 domain
    const fetchRes = await fetch(publicUrl);
    expect(fetchRes.status).toBe(200);
    const downloadedJson = await fetchRes.json();
    expect(downloadedJson.test).toBe("direct-upload");
    expect(downloadedJson.tenant).toBe("lumionews-white-label");
  });

  it("should generate a presigned PUT upload URL and successfully upload via HTTP PUT", async () => {
    if (!hasCredentials) {
      console.log("Skipping live R2 presigned PUT: missing environment credentials");
      return;
    }

    const key = `integration-tests/test-presigned-${Date.now()}.txt`;
    const contentType = "text/plain";
    const payload = "Verified Cloudflare R2 Presigned Upload on commercial-white-label";

    const { uploadUrl, publicUrl } = generateS3PresignedPutUrl(
      LIVE_R2_CONFIG,
      key,
      contentType,
      300
    );

    expect(uploadUrl).toContain("X-Amz-Signature=");
    expect(uploadUrl).toContain(LIVE_R2_CONFIG.bucketName);

    // Execute upload via HTTP PUT to the presigned URL
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "content-type": contentType,
      },
      body: payload,
    });

    expect(putRes.ok).toBe(true);

    // Verify retrieval from the public URL
    const fetchRes = await fetch(publicUrl);
    expect(fetchRes.status).toBe(200);
    const text = await fetchRes.text();
    expect(text).toBe(payload);
  });
});
