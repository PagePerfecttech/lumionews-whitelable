import crypto from "crypto";
import { prisma } from "@rayalaseema/db";

export type LicenseStatus =
  | "ACTIVE"
  | "TRIAL"
  | "GRACE_PERIOD"
  | "PAST_DUE"
  | "SUSPENDED"
  | "EXPIRED"
  | "CANCELLED"
  | "UNLINKED";

export type LockScope = "ADMIN_ONLY" | "FULL_SITE";

export interface LicenseFeatures {
  enableEpaper?: boolean;
  enableMobileApi?: boolean;
  enableYouTubeSync?: boolean;
  enableLiveTv?: boolean;
  enableMandiRates?: boolean;
  enablePreciousMetals?: boolean;
  enablePolls?: boolean;
  enableStringers?: boolean;
  [key: string]: boolean | undefined;
}

export interface LicenseInfo {
  isManaged: boolean;
  status: LicenseStatus;
  planId?: string;
  planName?: string;
  amount?: number; // In paise (e.g., 49900 = ₹499)
  currency?: string;
  validUntil?: string | null;
  gracePeriodEnd?: string | null;
  lockScope?: LockScope;
  paymentUrl?: string | null;
  suspensionReason?: string | null;
  features?: LicenseFeatures;
  lastSyncedAt?: string;
  hubUrl?: string;
}

const CACHE_KEY = "saas_license_cache";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FAILOVER_BUFFER_MS = 24 * 60 * 60 * 1000; // 24 hours fallback buffer

/**
 * Returns default unlinked standalone license info.
 * If SAAS_HUB_URL is not set, this standalone instance runs fully open without locks.
 */
function getDefaultUnlinkedLicense(): LicenseInfo {
  return {
    isManaged: false,
    status: "ACTIVE",
    planId: "standalone",
    planName: "Standalone License",
    validUntil: null,
    lockScope: "ADMIN_ONLY",
    features: {
      enableEpaper: true,
      enableMobileApi: true,
      enableYouTubeSync: true,
      enableLiveTv: true,
      enableMandiRates: true,
      enablePreciousMetals: true,
      enablePolls: true,
      enableStringers: true,
    },
    lastSyncedAt: new Date().toISOString(),
  };
}

/**
 * Verifies HMAC-SHA256 signature sent by the Central Super Admin Hub.
 */
export function verifyHubSignature(
  rawBody: string,
  signature: string | null | undefined,
  timestamp: string | null | undefined
): boolean {
  const secret = process.env.SAAS_CLIENT_SECRET?.trim();
  if (!secret || !signature || !timestamp) return false;

  // Replay attack prevention: Reject timestamps older than 5 minutes
  const parsedTs = parseInt(timestamp, 10);
  if (isNaN(parsedTs) || Math.abs(Date.now() - parsedTs) > 5 * 60 * 1000) {
    return false;
  }

  const payloadToSign = `${rawBody}:${timestamp}`;
  const computedSignature = crypto
    .createHmac("sha256", secret)
    .update(payloadToSign)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(computedSignature, "hex")
    );
  } catch {
    return false;
  }
}

/**
 * Generates an HMAC-SHA256 signature for client-to-hub requests.
 */
function signPayload(body: string, timestamp: number): string {
  const secret = process.env.SAAS_CLIENT_SECRET?.trim() || "";
  return crypto
    .createHmac("sha256", secret)
    .update(`${body}:${timestamp}`)
    .digest("hex");
}

/**
 * Persists updated license status to local database siteConfig.
 */
export async function saveLicenseCache(license: LicenseInfo): Promise<void> {
  try {
    await prisma.siteConfig.upsert({
      where: { key: CACHE_KEY },
      update: { value: JSON.stringify(license) },
      create: { key: CACHE_KEY, value: JSON.stringify(license) },
    });
  } catch (err: any) {
    console.warn("[SaaS License] Failed to persist license cache to DB:", err?.message);
  }
}

/**
 * Reads cached license info from local database siteConfig.
 */
export async function readLicenseCache(): Promise<LicenseInfo | null> {
  try {
    const record = await prisma.siteConfig.findUnique({
      where: { key: CACHE_KEY },
    });
    if (!record?.value) return null;
    return JSON.parse(record.value) as LicenseInfo;
  } catch {
    return null;
  }
}

/**
 * Contacts Central Super Admin Hub to perform periodic heartbeat sync.
 */
export async function syncLicenseWithHub(overrides?: Partial<LicenseInfo>): Promise<LicenseInfo> {
  const hubUrl = process.env.SAAS_HUB_URL?.trim();
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim();
  const clientSecret = process.env.SAAS_CLIENT_SECRET?.trim();

  // If hub credentials are not configured, treat as unlinked standalone
  if (!hubUrl || !licenseKey || !clientSecret) {
    const defaultLic = getDefaultUnlinkedLicense();
    await saveLicenseCache(defaultLic);
    return defaultLic;
  }

  const cached = await readLicenseCache();

  try {
    // Gather basic client telemetry to send with heartbeat
    const [articleCount, userCount] = await Promise.all([
      prisma.content.count().catch(() => 0),
      prisma.user.count().catch(() => 0),
    ]);

    const domain =
      process.env.SITE_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_URL ||
      "";

    const payload = JSON.stringify({
      domain: domain.replace(/^https?:\/\//i, "").replace(/\/.*$/, ""),
      licenseKey,
      installedVersion: "1.0.0",
      stats: {
        articlesCount: articleCount,
        usersCount: userCount,
      },
      lastReportedAt: new Date().toISOString(),
      ...(overrides || {}),
    });

    const timestamp = Date.now();
    const signature = signPayload(payload, timestamp);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000); // 4s timeout

    const cleanHub = hubUrl.replace(/\/+$/, "");
    const res = await fetch(`${cleanHub}/api/v1/fleet/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-License-Key": licenseKey,
        "X-Timestamp": String(timestamp),
        "X-Signature": signature,
      },
      body: payload,
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`[SaaS License] Hub heartbeat returned status: ${res.status}`);
      // Fail-safe: Keep using existing cache if present
      if (cached) return cached;
      return getDefaultUnlinkedLicense();
    }

    const data = await res.json();
    const newLicense: LicenseInfo = {
      isManaged: true,
      status: (data.status as LicenseStatus) || "ACTIVE",
      planId: data.planId || "website_standard",
      planName: data.planName || "Monthly Subscription",
      amount: data.amount || 49900,
      currency: data.currency || "INR",
      validUntil: data.validUntil || null,
      gracePeriodEnd: data.gracePeriodEnd || null,
      lockScope: (data.lockScope as LockScope) || "ADMIN_ONLY",
      paymentUrl: data.paymentUrl || null,
      suspensionReason: data.suspensionReason || null,
      features: data.features || {},
      lastSyncedAt: new Date().toISOString(),
      hubUrl: cleanHub,
    };

    await saveLicenseCache(newLicense);
    return newLicense;
  } catch (err: any) {
    console.warn("[SaaS License] Hub unreachable during sync:", err?.message);
    if (cached) {
      // If cached license is still within 24h failover buffer, continue using it
      const cachedTime = cached.lastSyncedAt ? new Date(cached.lastSyncedAt).getTime() : 0;
      if (Date.now() - cachedTime < FAILOVER_BUFFER_MS) {
        return cached;
      }
    }
    return cached || getDefaultUnlinkedLicense();
  }
}

/**
 * Authoritative accessor for the current license status.
 * Reads cache first for 0ms latency; triggers background refresh if stale (> 6 hours).
 */
export async function getLicenseStatus(forceRefresh = false): Promise<LicenseInfo> {
  const hubUrl = process.env.SAAS_HUB_URL?.trim();
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim();

  // If no hub credentials configured, always run in autonomous standalone mode
  if (!hubUrl || !licenseKey) {
    return getDefaultUnlinkedLicense();
  }

  if (forceRefresh) {
    return syncLicenseWithHub();
  }

  const cached = await readLicenseCache();
  if (!cached) {
    // First time running with hub credentials: sync immediately
    return syncLicenseWithHub();
  }

  // Check TTL: If older than 6 hours, trigger background sync
  const lastSync = cached.lastSyncedAt ? new Date(cached.lastSyncedAt).getTime() : 0;
  const isStale = Date.now() - lastSync > CACHE_TTL_MS;

  if (isStale) {
    // Background non-blocking sync
    syncLicenseWithHub().catch((e) =>
      console.warn("[SaaS License] Background sync error:", e?.message)
    );
  }

  return cached;
}

/**
 * Validates a Master SSO Token issued by your Central Super Admin Hub.
 * Allows 1-click passwordless login from your Central Dashboard into any client site.
 */
export async function verifyMasterSsoToken(token: string): Promise<{
  valid: boolean;
  email?: string;
  name?: string;
  error?: string;
}> {
  const secret = process.env.SAAS_CLIENT_SECRET?.trim();
  if (!secret) {
    return { valid: false, error: "SAAS_CLIENT_SECRET not configured on client instance" };
  }

  try {
    // Expected format: base64Payload.signature
    const [payloadB64, signature] = token.split(".");
    if (!payloadB64 || !signature) {
      return { valid: false, error: "Malformed SSO token structure" };
    }

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(payloadB64)
      .digest("hex");

    const validSig = crypto.timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(expectedSignature, "hex")
    );

    if (!validSig) {
      return { valid: false, error: "Invalid cryptographic signature" };
    }

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));

    // Check expiration (token valid for 5 minutes)
    if (!payload.exp || Date.now() > payload.exp) {
      return { valid: false, error: "SSO token expired" };
    }

    if (payload.iss !== "saas_master_hub") {
      return { valid: false, error: "Invalid token issuer" };
    }

    return {
      valid: true,
      email: payload.email || "superadmin@lumio.network",
      name: payload.name || "SaaS Super Admin",
    };
  } catch (err: any) {
    return { valid: false, error: err?.message || "Token verification failed" };
  }
}

