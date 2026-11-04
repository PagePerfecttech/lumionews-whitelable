import { createHmac, createHash } from "crypto";

export interface S3Config {
  accountId?: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint?: string;
  region?: string;
  publicUrl?: string;
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

export function getSignatureKey(
  key: string,
  dateStamp: string,
  regionName: string,
  serviceName: string
): Buffer {
  const kDate = hmacSha256("AWS4" + key, dateStamp);
  const kRegion = createHmac("sha256", kDate).update(regionName, "utf8").digest();
  const kService = createHmac("sha256", kRegion).update(serviceName, "utf8").digest();
  const kSigning = createHmac("sha256", kService).update("aws4_request", "utf8").digest();
  return kSigning;
}

/**
 * Builds a presigned URL for PUT uploads to an S3/Cloudflare R2 bucket.
 */
export function generateS3PresignedPutUrl(
  config: S3Config,
  key: string,
  contentType: string,
  expiresInSeconds = 900 // 15 minutes default
): { uploadUrl: string; publicUrl: string } {
  const region = config.region || "auto";
  const service = "s3";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // e.g. 20261104T003500Z
  const dateStamp = amzDate.substring(0, 8); // e.g. 20261104

  // Resolve base endpoint: if accountId provided, Cloudflare R2 default endpoint
  const endpoint = config.endpoint
    ? config.endpoint.replace(/\/+$/, "")
    : config.accountId
    ? `https://${config.accountId}.r2.cloudflarestorage.com`
    : `https://s3.${region}.amazonaws.com`;

  const urlObj = new URL(endpoint);
  const host = urlObj.host;
  const canonicalUri = `/${config.bucketName}/${encodeURI(key).replace(/\+/g, "%20")}`;

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  // Query params for SigV4 Presigned URL
  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": expiresInSeconds.toString(),
    "X-Amz-SignedHeaders": "content-type;host",
  };

  const sortedKeys = Object.keys(queryParams).sort();
  const canonicalQueryString = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
    .join("&");

  const canonicalHeaders = `content-type:${contentType.trim()}\nhost:${host}\n`;
  const signedHeaders = "content-type;host";
  const payloadHash = "UNSIGNED-PAYLOAD";

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQueryString,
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

  const uploadUrl = `${endpoint}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;

  const publicBase = config.publicUrl
    ? config.publicUrl.replace(/\/+$/, "")
    : `${endpoint}/${config.bucketName}`;
  const publicUrl = `${publicBase}/${encodeURI(key).replace(/\+/g, "%20")}`;

  return { uploadUrl, publicUrl };
}

/**
 * Direct PUT upload of a Buffer to S3/Cloudflare R2 using standard fetch and SigV4 headers.
 */
export async function uploadS3Buffer(
  config: S3Config,
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const region = config.region || "auto";
  const service = "s3";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.substring(0, 8);

  const endpoint = config.endpoint
    ? config.endpoint.replace(/\/+$/, "")
    : config.accountId
    ? `https://${config.accountId}.r2.cloudflarestorage.com`
    : `https://s3.${region}.amazonaws.com`;

  const urlObj = new URL(endpoint);
  const host = urlObj.host;
  const canonicalUri = `/${config.bucketName}/${encodeURI(key).replace(/\+/g, "%20")}`;
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const payloadHash = sha256Hex(buffer);

  const headersToSign: Record<string, string> = {
    "content-length": buffer.length.toString(),
    "content-type": contentType.trim(),
    host: host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders =
    sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}`).join("\n") + "\n";
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "", // empty query string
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

  const requestUrl = `${endpoint}${canonicalUri}`;

  const res = await fetch(requestUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType.trim(),
      "Content-Length": buffer.length.toString(),
      Host: host,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization: authorizationHeader,
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => "");
    throw new Error(
      `S3/R2 upload failed with HTTP ${res.status}: ${res.statusText} - ${errorBody}`
    );
  }

  const publicBase = config.publicUrl
    ? config.publicUrl.replace(/\/+$/, "")
    : `${endpoint}/${config.bucketName}`;
  return `${publicBase}/${encodeURI(key).replace(/\+/g, "%20")}`;
}
