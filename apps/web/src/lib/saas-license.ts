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
  | "UNLINKED"
  | "UNLICENSED";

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
 * Checks whether this instance has a configured SaaS license key.
 */
export function hasConfiguredLicenseKey(): boolean {
  const key = process.env.SAAS_LICENSE_KEY?.trim();
  return Boolean(key && key.length > 5);
}

export function sanitizeHubUrl(rawUrl?: string): string {
  const canonical = "https://app.smsinfotek.in";
  if (!rawUrl || !rawUrl.trim()) return canonical;
  let u = rawUrl.trim();
  if (u.includes("saasnews.vercel.app")) {
    u = u.replace("saasnews.vercel.app", "app.smsinfotek.in");
  }
  return u.replace(/\/+$/, "");
}

export function sanitizePaymentUrl(rawUrl?: string | null, _licenseKey?: string): string {
  const hub = sanitizeHubUrl(process.env.SAAS_HUB_URL);
  const domain = (
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ""
  )
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .trim();

  const domainFallback = domain ? `${hub}/billing?d=${encodeURIComponent(domain)}` : `${hub}/billing`;

  if (!rawUrl || !rawUrl.trim()) {
    return domainFallback;
  }

  let u = rawUrl.trim();
  if (u.includes("saasnews.vercel.app")) {
    u = u.replace("saasnews.vercel.app", "app.smsinfotek.in");
  }

  // Remove raw licenseKey query param from URL to avoid leaking secret in browser address bars / history
  try {
    if (u.startsWith("http://") || u.startsWith("https://")) {
      const parsed = new URL(u);
      if (parsed.searchParams.has("licenseKey")) {
        parsed.searchParams.delete("licenseKey");
        if (domain && !parsed.searchParams.has("d") && !parsed.searchParams.has("session") && !parsed.searchParams.has("token")) {
          parsed.searchParams.set("d", domain);
        }
        u = parsed.toString();
      }
    }
  } catch {
    // If not a full URL or parsing fails, do a regex scrub
    u = u.replace(/([?&])licenseKey=[^&]*(&|$)/g, (_m, p1, p2) => (p2 === "&" ? p1 : ""));
  }

  return u;
}

/**
 * Returns the unconfigured / unlicensed status block.
 * When SAAS_LICENSE_KEY is missing, both frontend and backend are locked.
 */
export function getUnlicensedLicenseInfo(): LicenseInfo {
  return {
    isManaged: true,
    status: "UNLICENSED",
    planId: "none",
    planName: "Unlicensed Installation",
    validUntil: null,
    lockScope: "FULL_SITE",
    suspensionReason: "SAAS_LICENSE_KEY is not configured in environment variables. An active license from Lumio SaaS Hub (app.smsinfotek.in) is required.",
    features: {},
    lastSyncedAt: new Date().toISOString(),
    hubUrl: sanitizeHubUrl(process.env.SAAS_HUB_URL),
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
  const hubUrl = sanitizeHubUrl(process.env.SAAS_HUB_URL);
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim();
  const clientSecret = process.env.SAAS_CLIENT_SECRET?.trim();

  // If license credentials are not configured, instance is UNLICENSED (blocks both frontend & backend)
  if (!licenseKey || !clientSecret) {
    const unlic = getUnlicensedLicenseInfo();
    await saveLicenseCache(unlic);
    return unlic;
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
      return getUnlicensedLicenseInfo();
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
      paymentUrl: sanitizePaymentUrl(data.paymentUrl, licenseKey),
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
    return cached || getUnlicensedLicenseInfo();
  }
}

/**
 * Authoritative accessor for the current license status.
 * Reads cache first for 0ms latency; triggers background refresh if stale (> 6 hours).
 */
export async function getLicenseStatus(forceRefresh = false): Promise<LicenseInfo> {
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim();
  const clientSecret = process.env.SAAS_CLIENT_SECRET?.trim();

  // If no license key configured, instance is unconditionally UNLICENSED (blocks frontend & backend)
  if (!licenseKey || !clientSecret) {
    return getUnlicensedLicenseInfo();
  }

  if (forceRefresh) {
    return syncLicenseWithHub();
  }

  const cached = await readLicenseCache();
  if (!cached || cached.status === "UNLICENSED") {
    // Sync immediately with hub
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

/**
 * Evaluates whether the requested area ("ADMIN" or "FRONTEND") is locked.
 */
export function isLicenseLocked(license: LicenseInfo, area: "ADMIN" | "FRONTEND" = "ADMIN"): boolean {
  if (license.status === "UNLICENSED") {
    return true; // Unconditionally locked for both
  }
  if (
    license.status === "SUSPENDED" ||
    license.status === "EXPIRED" ||
    license.status === "CANCELLED"
  ) {
    if (license.lockScope === "FULL_SITE") return true;
    return area === "ADMIN";
  }
  return false;
}

/**
 * Checks whether a specific modular feature is unlocked for this client.
 */
export async function isFeatureAllowed(feature: keyof LicenseFeatures): Promise<boolean> {
  // Allow explicit override via environment variables (e.g. ENABLE_EPAPER=true)
  if (feature === "enableEpaper") {
    const envVal = process.env.ENABLE_EPAPER ?? process.env.NEXT_PUBLIC_ENABLE_EPAPER;
    if (envVal === "true" || envVal === "1") return true;
    if (envVal === "false" || envVal === "0") return false;
  }
  if (feature === "enableMobileApi") {
    const envVal = process.env.ENABLE_MOBILE_API ?? process.env.NEXT_PUBLIC_ENABLE_MOBILE_API;
    if (envVal === "true" || envVal === "1") return true;
    if (envVal === "false" || envVal === "0") return false;
  }

  // Standalone / White-label mode: If no centralized SaaS license key is configured,
  // allow modular features by default so self-hosted/white-label sites are never locked out.
  if (!hasConfiguredLicenseKey()) {
    return true;
  }

  const license = await getLicenseStatus();
  if (license.status === "UNLICENSED") return false;
  if (isLicenseLocked(license, "ADMIN")) return false;

  // Check explicit feature flag from SaaS Hub
  if (license.features && license.features[feature] !== undefined) {
    return Boolean(license.features[feature]);
  }

  // Default tiers
  if (feature === "enableEpaper") {
    return license.planId === "website_pro" || license.planId === "web_app_bundle";
  }
  if (feature === "enableMobileApi") {
    return license.planId === "web_app_bundle";
  }

  return true;
}

/**
 * Contacts the Central SaaS Hub to fetch or generate an instant Razorpay renewal payment link.
 */
export async function fetchRenewalPaymentUrl(): Promise<{
  paymentUrl: string | null;
  amount?: number;
  planName?: string;
  currency?: string;
  error?: string;
}> {
  const license = await getLicenseStatus();
  if (license.status === "UNLICENSED") {
    return {
      paymentUrl: null,
      error: "Instance is unlicensed. Please configure SAAS_LICENSE_KEY first.",
    };
  }

  const hubUrl = sanitizeHubUrl(process.env.SAAS_HUB_URL);
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim() || "";

  // If cached license already has a working payment URL, return it (sanitized to remove any stale endpoints)
  if (license.paymentUrl && license.paymentUrl.startsWith("http")) {
    const cleanUrl = sanitizePaymentUrl(license.paymentUrl, licenseKey);
    return {
      paymentUrl: cleanUrl,
      amount: license.amount,
      planName: license.planName,
      currency: license.currency,
    };
  }

  try {
    const payload = JSON.stringify({
      request: "renewal_link",
      licenseKey,
      timestamp: Date.now(),
    });
    const timestamp = Date.now();
    const signature = signPayload(payload, timestamp);

    const cleanHub = hubUrl.replace(/\/+$/, "");
    const fallbackPaymentUrl = sanitizePaymentUrl(
      process.env.SAAS_PAYMENT_URL || `${cleanHub}/billing`
    );

    const res = await fetch(`${cleanHub}/api/v1/fleet/renew`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-License-Key": licenseKey,
        "X-Timestamp": String(timestamp),
        "X-Signature": signature,
      },
      body: payload,
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        paymentUrl: fallbackPaymentUrl,
        amount: license.amount,
        planName: license.planName,
        currency: license.currency,
      };
    }

    const data = await res.json().catch(() => ({}));
    const finalPaymentUrl = sanitizePaymentUrl(data.paymentUrl || fallbackPaymentUrl, licenseKey);

    if (data.paymentUrl) {
      const updated = { ...license, paymentUrl: finalPaymentUrl };
      await saveLicenseCache(updated);
    }

    return {
      paymentUrl: finalPaymentUrl,
      amount: data.amount || license.amount,
      planName: data.planName || license.planName,
      currency: data.currency || license.currency,
    };
  } catch (err: any) {
    const cleanHub = hubUrl.replace(/\/+$/, "");
    const fallbackPaymentUrl = sanitizePaymentUrl(
      process.env.SAAS_PAYMENT_URL || `${cleanHub}/billing`
    );
    return {
      paymentUrl: fallbackPaymentUrl,
      amount: license.amount,
      planName: license.planName,
      currency: license.currency,
    };
  }
}

export const SAAS_CATALOG_PLANS = [
  {
    code: "website_basic",
    name: "Website Basic",
    priceFormatted: "₹499 / month",
    amount: 49900,
    currency: "INR",
    billingCycle: "Monthly",
    description: "Standard white-label news portal with breaking news ticker, YouTube sync, 24x7 Live TV, Mandi rates, and Gold/Silver widgets.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableYouTubeSync", name: "YouTube Channel Auto-Sync & Video IQ", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enableMandiRates", name: "Mandi Market Rates Widget", included: true },
      { key: "enablePreciousMetals", name: "Gold & Silver Live Rates", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Edition", included: false, note: "Requires Website Pro" },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: false, note: "Requires Newsroom Suite" },
    ],
  },
  {
    code: "website_pro",
    name: "Website Pro + ePaper",
    priceFormatted: "₹599 / month",
    amount: 59900,
    currency: "INR",
    isPopular: true,
    billingCycle: "Monthly",
    description: "Everything in Basic plus interactive digital PDF ePaper edition with crop & share, edition archive, and ePaper advertisement placements.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableYouTubeSync", name: "YouTube Channel Auto-Sync & Video IQ", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enableMandiRates", name: "Mandi Market Rates Widget", included: true },
      { key: "enablePreciousMetals", name: "Gold & Silver Live Rates", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Edition", included: true, highlight: true },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: false, note: "Requires Newsroom Suite" },
    ],
  },
  {
    code: "web_app_bundle",
    name: "Newsroom Suite + Mobile Apps",
    priceFormatted: "₹999 / month",
    amount: 99900,
    currency: "INR",
    billingCycle: "Monthly",
    description: "Complete media enterprise: Web Portal + ePaper + Journalist Mobile Field Reporting System + Consumer Mobile App (Android & iOS) with Push Notifications.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableYouTubeSync", name: "YouTube Channel Auto-Sync & Video IQ", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enableMandiRates", name: "Mandi Market Rates Widget", included: true },
      { key: "enablePreciousMetals", name: "Gold & Silver Live Rates", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Edition", included: true },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: true, highlight: true },
    ],
  },
];



