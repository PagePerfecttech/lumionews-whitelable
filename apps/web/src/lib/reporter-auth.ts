import crypto from "crypto";
import { prisma } from "@rayalaseema/db";
import { auth } from "@/lib/auth";
import { computeEffectiveTenantStatus } from "@/lib/saas-license";

// Token auth for the reporter (Expo) app.
//
// A stateless, HMAC-signed token (a minimal JWT): base64url(payload).base64url(sig).
// Issued at login, sent by the app as `Authorization: Bearer <token>`, and
// verified here so reporter endpoints derive identity from the token rather
// than trusting an id passed in the URL.
function getReporterSecret(): string {
  const secret = process.env.REPORTER_TOKEN_SECRET || process.env.NEXTAUTH_SECRET;
  if (secret && secret.trim()) return secret.trim();

  // Allow Next.js static build phase / page data collection to complete
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return "build-time-static-analysis-dummy-secret-key-32ch";
  }

  // ✅ SECURITY FIX: CRITICAL - Do not provide hardcoded fallbacks. Fail explicitly.
  // If this is reached in production, it means the deployment is missing the required
  // environment variable. Better to crash at startup than silently use insecure defaults.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[FATAL] REPORTER_TOKEN_SECRET is required in production. " +
      "Generate a 32-character secret: openssl rand -base64 32\n" +
      "Set it as REPORTER_TOKEN_SECRET or NEXTAUTH_SECRET in your .env.production file.\n" +
      "Refusing to proceed with hardcoded fallback credentials that expose the system to JWT forgery attacks.",
    );
  }

  // Development mode: provide a clear warning but allow local development to continue
  console.warn(
    "[WARNING] Reporter token secret not configured. Using development-only insecure default.\n" +
    "For production, set REPORTER_TOKEN_SECRET or NEXTAUTH_SECRET in .env\n" +
    "Generate with: openssl rand -base64 32",
  );
  return "dev-local-only-insecure-reporter-secret-change-in-env";
}

const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const sign = (body: string) =>
  crypto.createHmac("sha256", getReporterSecret()).update(body).digest("base64url");

// Issues a signed token carrying the reporter's user id.
export function createReporterToken(userId: string): string {
  const body = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + TTL_MS }),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

// Verifies a token's signature + expiry; returns the user id, or null.
export function verifyReporterToken(token?: string | null): string | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;

  const expected = sign(body);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    if (typeof uid !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    return uid;
  } catch {
    return null;
  }
}

// Pulls the bearer token off a request and returns the reporter's user id,
// OR null if (a) the token is missing/invalid/expired, OR (b) the user has
// been deactivated in the admin portal since the token was issued.
//
// The DB check on (b) is what makes "admin toggles reporter inactive â†’
// reporter's Expo app force-logs-out" work: the next API call returns 401,
// and the app's `api()` clears the stored token and bounces to /login.
export async function getReporterContext(req: Request): Promise<{ userId: string; tenantId: string | null } | null> {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
  if (token) {
    const uid = verifyReporterToken(token);
    if (!uid) return null;
    const user = await prisma.user.findUnique({
      where: { id: uid },
      select: { active: true, role: true, tenantId: true, tenant: { select: { status: true, validUntil: true } } },
    });
    if (!user || !user.active || user.role !== "REPORTER") return null;
    if (user.tenant && computeEffectiveTenantStatus(user.tenant.status, user.tenant.validUntil) === "SUSPENDED") return null;
    return { userId: uid, tenantId: user.tenantId ?? null };
  }

  const session = await auth();
  const uid = (session?.user as any)?.id as string | undefined;
  const role = (session?.user as any)?.role as string | undefined;
  if (!uid || role !== "REPORTER") return null;
  const user = await prisma.user.findUnique({
    where: { id: uid },
    select: { active: true, role: true, tenantId: true, tenant: { select: { status: true, validUntil: true } } },
  });
  if (!user || !user.active || user.role !== "REPORTER") return null;
  if (user.tenant && computeEffectiveTenantStatus(user.tenant.status, user.tenant.validUntil) === "SUSPENDED") return null;
  return { userId: uid, tenantId: user.tenantId ?? null };
}

export async function getReporterId(req: Request): Promise<string | null> {
  const ctx = await getReporterContext(req);
  return ctx ? ctx.userId : null;
}
