import crypto from "node:crypto";

/**
 * Constant-time string equality comparison using fixed-size SHA-256 digests
 * so comparison timing never leaks secret length or prefix bytes.
 */
export function timingSafeMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Constant-time Bearer token check against an expected secret.
 */
export function timingSafeBearerMatch(
  authHeader: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || !authHeader) return false;
  return timingSafeMatch(authHeader.trim(), `Bearer ${secret.trim()}`);
}
