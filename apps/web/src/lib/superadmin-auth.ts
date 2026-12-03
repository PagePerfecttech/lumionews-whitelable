/**
 * Edge-compatible HMAC token helpers for Super Admin authentication.
 * Uses Web Crypto API (crypto.subtle) so it runs identically in both
 * Next.js Edge Middleware and Node.js Route Handlers.
 */

export const SUPERADMIN_COOKIE_NAME = "superadmin-token";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function getEphemeralDevSecret(): string {
  const g = globalThis as { __lumioSuperAdminDevSecret?: string };
  if (!g.__lumioSuperAdminDevSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    g.__lumioSuperAdminDevSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return g.__lumioSuperAdminDevSecret;
}

function getSigningSecret(): string | null {
  const configured =
    process.env.SUPERADMIN_JWT_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return getEphemeralDevSecret();
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Constant-time string comparison safe for Edge and Node runtimes. */
export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

export async function createSuperAdminToken(): Promise<string> {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be configured in production.");
  }
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const payload = `superadmin:${expiresAt}`;
  const sig = await hmacHex(secret, payload);
  return `${expiresAt}.${sig}`;
}

export async function verifySuperAdminToken(token: string | undefined | null): Promise<boolean> {
  const secret = getSigningSecret();
  if (!secret) return false;
  if (!token || !token.includes(".")) return false;
  const [expStr, sig] = token.split(".");
  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  if (!sig) return false;

  const expectedSig = await hmacHex(secret, `superadmin:${expiresAt}`);
  return constantTimeEqual(sig, expectedSig);
}
