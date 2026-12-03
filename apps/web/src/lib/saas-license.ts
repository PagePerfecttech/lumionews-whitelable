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
  enableWebPortal?: boolean;
  enableBreakingNews?: boolean;
  enableEpaper?: boolean;
  enableMobileApi?: boolean;
  enableYouTubeSync?: boolean;
  enableLiveTv?: boolean;
  enableMandiRates?: boolean;
  enablePreciousMetals?: boolean;
  enablePolls?: boolean;
  enableStringers?: boolean;
  enableCustomDomain?: boolean;
  enableByokStorage?: boolean;
  [key: string]: boolean | undefined;
}

export type CanonicalPlanId = "basic" | "pro" | "bundle";

export function normalizePlanId(planId?: string | null): CanonicalPlanId {
  const raw = (planId || "pro").toLowerCase().trim();
  if (raw === "basic" || raw === "website_basic") return "basic";
  if (raw === "bundle" || raw === "web_app_bundle") return "bundle";
  return "pro";
}

export function getPlanMeta(planId?: string | null): {
  id: CanonicalPlanId;
  name: string;
  amountInr: number;
  amountPaise: number;
} {
  const id = normalizePlanId(planId);
  if (id === "basic") {
    return { id: "basic", name: "Basic Portal", amountInr: 499, amountPaise: 49900 };
  }
  if (id === "bundle") {
    return { id: "bundle", name: "Mobile Bundle", amountInr: 2999, amountPaise: 299900 };
  }
  return { id: "pro", name: "Pro Publisher", amountInr: 1499, amountPaise: 149900 };
}

export function getDefaultFeaturesForPlan(planId?: string | null): Required<Omit<LicenseFeatures, string>> & LicenseFeatures {
  const id = normalizePlanId(planId);
  const isProOrAbove = id === "pro" || id === "bundle";
  const isBundle = id === "bundle";
  return {
    enableWebPortal: true,
    enableBreakingNews: true,
    enableLiveTv: true,
    enablePolls: true,
    enableEpaper: isProOrAbove,
    enableYouTubeSync: isProOrAbove,
    enableMandiRates: isProOrAbove,
    enablePreciousMetals: isProOrAbove,
    enableStringers: isProOrAbove,
    enableCustomDomain: isProOrAbove,
    enableByokStorage: true,
    enableMobileApi: isBundle,
  };
}

export function getPlanQuotas(planId?: string | null): {
  maxArticles: number;
  maxUsers: number;
  maxStorageMb: number;
} {
  const id = normalizePlanId(planId);
  if (id === "basic") return { maxArticles: 500, maxUsers: 5, maxStorageMb: 2048 };
  if (id === "bundle") return { maxArticles: 25000, maxUsers: 100, maxStorageMb: 51200 };
  return { maxArticles: 5000, maxUsers: 25, maxStorageMb: 10240 };
}

export async function checkTenantQuota(
  tenantId: string | null | undefined,
  kind: "articles" | "users",
): Promise<{ allowed: boolean; current: number; limit: number; planId: CanonicalPlanId }> {
  if (!tenantId) {
    return { allowed: true, current: 0, limit: Number.MAX_SAFE_INTEGER, planId: "bundle" };
  }
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { planId: true },
  });
  const planId = normalizePlanId(tenant?.planId);
  const quotas = getPlanQuotas(planId);
  const limit = kind === "articles" ? quotas.maxArticles : quotas.maxUsers;
  const current =
    kind === "articles"
      ? await prisma.content.count({ where: { tenantId, deletedAt: null } })
      : await prisma.user.count({ where: { tenantId, active: true } });
  return { allowed: current < limit, current, limit, planId };
}

/**
 * Normalizes a tenant's stored `features` JSON (handling both canonical `enable*`
 * keys and legacy `epaper` / `mobileApi` / `flutterApp` keys) with plan defaults.
 */
export function normalizeTenantFeatures(
  planId?: string | null,
  rawFeatures?: unknown,
): LicenseFeatures {
  const defaults = getDefaultFeaturesForPlan(planId);
  const raw = (rawFeatures && typeof rawFeatures === "object" ? rawFeatures : {}) as Record<string, unknown>;

  const pick = (canonical: keyof LicenseFeatures, ...legacyKeys: string[]): boolean => {
    if (typeof raw[canonical as string] === "boolean") return raw[canonical as string] as boolean;
    for (const k of legacyKeys) {
      if (typeof raw[k] === "boolean") return raw[k] as boolean;
    }
    return Boolean(defaults[canonical]);
  };

  return {
    enableWebPortal: pick("enableWebPortal"),
    enableBreakingNews: pick("enableBreakingNews"),
    enableLiveTv: pick("enableLiveTv"),
    enablePolls: pick("enablePolls"),
    enableEpaper: pick("enableEpaper", "epaper"),
    enableYouTubeSync: pick("enableYouTubeSync", "youtubeSync"),
    enableMandiRates: pick("enableMandiRates", "mandiRates"),
    enablePreciousMetals: pick("enablePreciousMetals", "preciousMetals"),
    enableStringers: pick("enableStringers", "stringers"),
    enableCustomDomain: pick("enableCustomDomain", "customDomain"),
    enableByokStorage: pick("enableByokStorage", "byokStorage"),
    enableMobileApi: pick("enableMobileApi", "mobileApi", "flutterApp"),
  };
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
export const GRACE_WINDOW_DAYS = 3;

/**
 * Evaluates effective tenant subscription status from raw DB status and expiry timestamp.
 * Trials/Active plans past `validUntil` get a 3-day GRACE_PERIOD before transitioning to EXPIRED.
 */
export function computeEffectiveTenantStatus(
  rawStatus?: string | null,
  validUntil?: Date | string | null,
): LicenseStatus {
  const status = (rawStatus || "ACTIVE").toUpperCase() as LicenseStatus;
  if (status === "SUSPENDED" || status === "CANCELLED" || status === "EXPIRED" || status === "UNLICENSED") {
    return status;
  }
  if (!validUntil) return status;

  const exp = validUntil instanceof Date ? validUntil : new Date(validUntil);
  if (Number.isNaN(exp.getTime())) return status;

  const now = Date.now();
  if (exp.getTime() >= now) {
    return status;
  }

  const graceEnd = exp.getTime() + GRACE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return now <= graceEnd ? "GRACE_PERIOD" : "EXPIRED";
}

/**
 * Authoritative multi-tenant license resolver backed by PostgreSQL Tenant + Invoice state.
 */
export async function getTenantLicenseStatus(
  idOrSlug: string,
  by: "id" | "slug" = "id",
): Promise<LicenseInfo | null> {
  const tenant = await prisma.tenant
    .findUnique({
      where: by === "id" ? { id: idOrSlug } : { slug: idOrSlug },
      select: {
        id: true,
        slug: true,
        status: true,
        planId: true,
        validUntil: true,
        features: true,
        updatedAt: true,
      },
    })
    .catch(() => null);

  if (!tenant) return null;

  const meta = getPlanMeta(tenant.planId);
  const effectiveStatus = computeEffectiveTenantStatus(tenant.status, tenant.validUntil);
  const gracePeriodEnd = tenant.validUntil
    ? new Date(tenant.validUntil.getTime() + GRACE_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
    : null;

  return {
    isManaged: true,
    status: effectiveStatus,
    planId: meta.id,
    planName: meta.name,
    amount: meta.amountPaise,
    currency: "INR",
    validUntil: tenant.validUntil ? tenant.validUntil.toISOString() : null,
    gracePeriodEnd,
    lockScope: tenant.status === "SUSPENDED" ? "FULL_SITE" : "ADMIN_ONLY",
    paymentUrl: `/${tenant.slug}/admin/subscription`,
    suspensionReason:
      effectiveStatus === "EXPIRED"
        ? "Subscription period and grace window ended. Renew below to restore CMS access."
        : effectiveStatus === "SUSPENDED"
          ? "Account suspended by platform administrator."
          : null,
    features: normalizeTenantFeatures(tenant.planId, tenant.features),
    lastSyncedAt: new Date().toISOString(),
    hubUrl: process.env.SITE_URL?.trim() || "https://newslinks.in",
  };
}

/**
 * Checks whether this instance has a configured SaaS license key.
 */
export function hasConfiguredLicenseKey(): boolean {
  const key = process.env.SAAS_LICENSE_KEY?.trim();
  return Boolean(key && key.length > 5);
}

export function sanitizeHubUrl(rawUrl?: string): string {
  const canonical = process.env.SITE_URL?.trim() || "https://newslinks.in";
  if (!rawUrl || !rawUrl.trim()) return canonical.replace(/\/+$/, "");
  let u = rawUrl.trim();
  if (u.includes("saasnews.vercel.app") || u.includes("app.smsinfotek.in")) {
    return canonical.replace(/\/+$/, "");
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

  const domainFallback = domain ? `https://${domain}/admin/subscription` : `${hub}/pricing`;

  if (!rawUrl || !rawUrl.trim()) {
    return domainFallback;
  }

  let u = rawUrl.trim();
  if (u.includes("saasnews.vercel.app") || u.includes("app.smsinfotek.in")) {
    return domainFallback;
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
  // Multi-tenant first: check active tenant header when running under NewsLinks SaaS
  try {
    const { headers } = await import("next/headers");
    const slug = (await headers()).get("x-tenant-slug");
    if (slug) {
      const tenantLicense = await getTenantLicenseStatus(slug, "slug");
      if (tenantLicense) return tenantLicense;
    }
  } catch {
    // Non-request / static context fallback
  }

  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim();
  const clientSecret = process.env.SAAS_CLIENT_SECRET?.trim();

  // Platform multi-tenant mode without single-tenant external license key: return active NewsLinks platform default
  if (!licenseKey || !clientSecret) {
    return {
      isManaged: true,
      status: "ACTIVE",
      planId: "pro",
      planName: "NewsLinks Platform",
      amount: 149900,
      currency: "INR",
      validUntil: null,
      lockScope: "ADMIN_ONLY",
      features: getDefaultFeaturesForPlan("pro"),
      lastSyncedAt: new Date().toISOString(),
      hubUrl: process.env.SITE_URL?.trim() || "https://newslinks.in",
    };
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
function getSsoSecret(): string | null {
  return (
    process.env.SAAS_CLIENT_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    null
  );
}

export function signMasterSsoToken(input: { email: string; name?: string; tenantSlug?: string }): string {
  const secret = getSsoSecret();
  if (!secret) {
    throw new Error("SAAS_CLIENT_SECRET or NEXTAUTH_SECRET is not configured");
  }
  const payload = {
    iss: "saas_master_hub",
    email: input.email,
    name: input.name || "SaaS Super Admin",
    tenantSlug: input.tenantSlug || null,
    jti: crypto.randomBytes(16).toString("hex"),
    exp: Date.now() + 5 * 60 * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payloadB64).digest("hex");
  return `${payloadB64}.${signature}`;
}

export async function verifyMasterSsoToken(token: string): Promise<{
  valid: boolean;
  email?: string;
  name?: string;
  tenantSlug?: string | null;
  jti?: string;
  exp?: number;
  error?: string;
}> {
  const secret = getSsoSecret();
  if (!secret) {
    return { valid: false, error: "SAAS_CLIENT_SECRET or NEXTAUTH_SECRET not configured" };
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

    const expectedBuf = Buffer.from(expectedSignature, "hex");
    const actualBuf = Buffer.from(signature, "hex");
    const validSig =
      actualBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(actualBuf, expectedBuf);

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
      tenantSlug: typeof payload.tenantSlug === "string" ? payload.tenantSlug : null,
      jti: typeof payload.jti === "string" ? payload.jti : undefined,
      exp: typeof payload.exp === "number" ? payload.exp : undefined,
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
export async function isFeatureAllowed(
  feature: keyof LicenseFeatures,
  explicitTenantSlug?: string,
): Promise<boolean> {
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

  // Multi-tenant DB check: resolve current tenant from explicit slug or request headers
  let slug = explicitTenantSlug;
  if (!slug) {
    try {
      const { headers } = await import("next/headers");
      slug = (await headers()).get("x-tenant-slug") || undefined;
    } catch { }
  }

  if (slug) {
    const tenantLicense = await getTenantLicenseStatus(slug, "slug");
    if (tenantLicense) {
      if (
        tenantLicense.status === "SUSPENDED" ||
        tenantLicense.status === "EXPIRED" ||
        tenantLicense.status === "CANCELLED"
      ) {
        return false;
      }
      if (tenantLicense.features && tenantLicense.features[feature] !== undefined) {
        return Boolean(tenantLicense.features[feature]);
      }
      return true;
    }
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
    code: "basic",
    name: "Basic Portal",
    priceFormatted: "₹499 / month",
    amount: 49900,
    currency: "INR",
    billingCycle: "Monthly",
    description: "White-label news portal with breaking news ticker, live TV player, reader polls, and BYOK Cloudflare R2 storage.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableByokStorage", name: "Cloudflare R2 & OneSignal BYOK", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Studio", included: false, note: "Requires Pro Publisher" },
      { key: "enableYouTubeSync", name: "YouTube Auto-Sync & Video IQ", included: false, note: "Requires Pro Publisher" },
      { key: "enableMandiRates", name: "Mandi & Gold/Silver Widgets", included: false, note: "Requires Pro Publisher" },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: false, note: "Requires Mobile Bundle" },
    ],
  },
  {
    code: "pro",
    name: "Pro Publisher + ePaper",
    priceFormatted: "₹1,499 / month",
    amount: 149900,
    currency: "INR",
    isPopular: true,
    billingCycle: "Monthly",
    description: "Everything in Basic plus digital PDF ePaper studio, YouTube Video IQ sync, Mandi & Gold/Silver rates, Stringers, and Custom Domain SSL.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableByokStorage", name: "Cloudflare R2 & OneSignal BYOK", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Studio", included: true, highlight: true },
      { key: "enableYouTubeSync", name: "YouTube Auto-Sync & Video IQ", included: true },
      { key: "enableMandiRates", name: "Mandi & Gold/Silver Widgets", included: true },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: false, note: "Requires Mobile Bundle" },
    ],
  },
  {
    code: "bundle",
    name: "Mobile Bundle Suite",
    priceFormatted: "₹2,999 / month",
    amount: 299900,
    currency: "INR",
    billingCycle: "Monthly",
    description: "Complete media enterprise: Web Portal + ePaper + Journalist Field Reporting + Consumer Mobile App (Android & iOS) with Push Notifications.",
    features: [
      { key: "enableWebPortal", name: "Responsive News Portal & Admin CMS", included: true },
      { key: "enableBreakingNews", name: "Live Breaking News Ticker", included: true },
      { key: "enableLiveTv", name: "24x7 Live TV Stream Player", included: true },
      { key: "enablePolls", name: "Interactive Reader Polls", included: true },
      { key: "enableByokStorage", name: "Cloudflare R2 & OneSignal BYOK", included: true },
      { key: "enableEpaper", name: "Digital PDF ePaper Studio", included: true },
      { key: "enableYouTubeSync", name: "YouTube Auto-Sync & Video IQ", included: true },
      { key: "enableMandiRates", name: "Mandi & Gold/Silver Widgets", included: true },
      { key: "enableMobileApi", name: "Consumer Mobile App (Android/iOS)", included: true, highlight: true },
    ],
  },
];



