
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { createHmac } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { getSignatureKey, sha256Hex, uploadS3Buffer, type S3Config } from "@rayalaseema/config";
import { decryptSecret } from "@/lib/crypto/secrets";

export const dynamic = "force-dynamic";

async function deleteS3Object(config: S3Config, key: string): Promise<boolean> {
  const region = config.region || "auto";
  const service = "s3";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.substring(0, 8);
  const endpoint = `https://${config.accountId}.r2.cloudflarestorage.com`;
  const urlObj = new URL(endpoint);
  const host = urlObj.host;
  const canonicalUri = `/${config.bucketName}/${encodeURI(key).replace(/\+/g, "%20")}`;
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const payloadHash = sha256Hex("");

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders =
    sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}`).join("\n") + "\n";
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    "DELETE",
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSignatureKey(config.secretAccessKey, dateStamp, region, service);
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  const authorizationHeader = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${endpoint}${canonicalUri}`, {
    method: "DELETE",
    headers: {
      Host: host,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization: authorizationHeader,
    },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);

  return Boolean(res && res.ok);
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json().catch(() => ({}));
    let accountId = String(body.accountId ?? body.r2_account_id ?? "").trim();
    let bucketName = String(body.bucketName ?? body.r2_bucket_name ?? "").trim();
    let accessKeyId = String(body.accessKeyId ?? body.r2_access_key_id ?? "").trim();
    let secretAccessKey = String(body.secretAccessKey ?? body.r2_secret_access_key ?? "").trim();
    let publicUrl = String(body.publicUrl ?? body.r2_public_url ?? "").trim();

    // Fall back to saved tenant BYOK credentials when testing existing masked secrets
    const sessionTenantId = (session.user as any)?.tenantId as string | null | undefined;
    if (sessionTenantId && (!secretAccessKey || secretAccessKey.startsWith("••••") || !accountId || !accessKeyId || !bucketName)) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: sessionTenantId },
        select: {
          r2AccountId: true,
          r2BucketName: true,
          r2AccessKeyId: true,
          r2SecretAccessKey: true,
          r2PublicUrl: true,
        },
      });
      if (tenant) {
        if (!accountId && tenant.r2AccountId) accountId = tenant.r2AccountId;
        if (!bucketName && tenant.r2BucketName) bucketName = tenant.r2BucketName;
        if (!accessKeyId && tenant.r2AccessKeyId) accessKeyId = tenant.r2AccessKeyId;
        if ((!secretAccessKey || secretAccessKey.startsWith("••••")) && tenant.r2SecretAccessKey) {
          secretAccessKey = decryptSecret(tenant.r2SecretAccessKey) || tenant.r2SecretAccessKey;
        }
        if (!publicUrl && tenant.r2PublicUrl) publicUrl = tenant.r2PublicUrl;
      }
    }

    if (!accountId || !bucketName || !accessKeyId || !secretAccessKey || secretAccessKey.startsWith("••••")) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          message: "Please enter Cloudflare Account ID, Bucket Name, R2 Access Key ID, and R2 Secret Access Key before testing.",
        },
        { status: 400 },
      )), req, psProtection);
    }

    if (!/^[a-zA-Z0-9-]{8,64}$/.test(accountId)) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          message: "Invalid Cloudflare Account ID format. Expected a 32-character hex ID from your Cloudflare R2 dashboard.",
        },
        { status: 400 },
      )), req, psProtection);
    }

    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucketName)) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          message: "Invalid R2 bucket name. Use lowercase letters, numbers, dots, or hyphens only.",
        },
        { status: 400 },
      )), req, psProtection);
    }

    if (publicUrl) {
      let parsedPublic: URL;
      try {
        parsedPublic = new URL(publicUrl);
      } catch {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, message: "R2 Public CDN URL must be a valid https:// URL." },
          { status: 400 },
        )), req, psProtection);
      }
      if (!["https:", "http:"].includes(parsedPublic.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(parsedPublic.hostname)) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, message: "R2 Public CDN URL must point to a public internet domain (e.g. https://media.yourdomain.in)." },
          { status: 400 },
        )), req, psProtection);
      }
      publicUrl = parsedPublic.toString().replace(/\/+$/, "");
    }

    const s3Cfg: S3Config = {
      accountId,
      bucketName,
      accessKeyId,
      secretAccessKey,
      publicUrl: publicUrl || undefined,
      region: "auto",
    };

    const testKey = `_healthcheck/r2-test-${Date.now()}.txt`;
    const payload = Buffer.from(`newslinks-r2-healthcheck:${new Date().toISOString()}`, "utf8");

    const started = Date.now();
    const uploadedUrl = await uploadS3Buffer(s3Cfg, testKey, payload, "text/plain");
    const writeLatencyMs = Date.now() - started;

    let publicUrlOk: boolean | null = null;
    let publicStatus: number | null = null;
    let publicError: string | null = null;

    if (publicUrl) {
      try {
        const pubRes = await fetch(uploadedUrl, {
          method: "GET",
          signal: AbortSignal.timeout(7000),
        });
        publicStatus = pubRes.status;
        publicUrlOk = pubRes.ok;
        if (!pubRes.ok) {
          publicError = `Public CDN URL returned HTTP ${pubRes.status}. Verify Custom Domain or r2.dev public access on this bucket.`;
        }
      } catch (e: any) {
        publicUrlOk = false;
        publicError = e?.message || "Could not reach Public CDN URL";
      }
    }

    const cleanupOk = await deleteS3Object(s3Cfg, testKey);

    const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucketName}`;
    const message =
      publicUrl && publicUrlOk === false
        ? `R2 upload succeeded (${writeLatencyMs}ms), but Public CDN check failed: ${publicError}`
        : publicUrl
        ? `R2 bucket write, Public CDN read (HTTP ${publicStatus}), and cleanup all passed in ${writeLatencyMs}ms.`
        : `R2 bucket write and cleanup succeeded in ${writeLatencyMs}ms. Add a Public CDN URL (e.g. r2.dev or custom domain) so readers can load uploaded images.`;

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      writeOk: true,
      publicUrlOk,
      publicStatus,
      publicError,
      cleanupOk,
      latencyMs: writeLatencyMs,
      endpoint,
      bucketName,
      message,
    })), req, psProtection);
  } catch (err: any) {
    const rawMsg = err?.message || "R2 connection failed";
    let hint = "Double-check Account ID, Bucket Name, Access Key ID, and Secret Access Key in Cloudflare R2 -> Manage R2 API Tokens.";
    if (rawMsg.includes("403") || rawMsg.includes("SignatureDoesNotMatch") || rawMsg.includes("InvalidAccessKeyId")) {
      hint = "Credentials rejected by Cloudflare R2 (403). Verify Access Key ID, Secret Access Key, and ensure the API token has Object Read & Write permissions for this bucket.";
    } else if (rawMsg.includes("404") || rawMsg.includes("NoSuchBucket")) {
      hint = "Bucket not found (404). Verify the exact R2 Bucket Name and Cloudflare Account ID.";
    }
    return screenPatchstackResponse((NextResponse.json(
      {
        success: false,
        writeOk: false,
        message: rawMsg,
        hint,
      },
      { status: 400 },
    )), req, psProtection);
  }
}
