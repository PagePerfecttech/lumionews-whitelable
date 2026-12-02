import crypto from "node:crypto";

const PREFIX = "enc:v1:";

function resolveSecretKey(): Buffer {
  const raw =
    process.env.KYC_ENCRYPTION_KEY?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.SUPERADMIN_PASSWORD?.trim();

  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Encryption key missing: set KYC_ENCRYPTION_KEY or NEXTAUTH_SECRET.");
    }
    return crypto.createHash("sha256").update("dev-only-byok-secret-key").digest();
  }

  // Derive a deterministic 32-byte key from configured secret
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Encrypts a BYOK secret string with AES-256-GCM (`enc:v1:<iv>:<tag>:<ciphertext>`).
 * Returns null if input is empty/null. Already-encrypted strings are returned as-is.
 */
export function encryptSecret(plaintext: string | null | undefined): string | null {
  if (!plaintext || !plaintext.trim()) return null;
  const trimmed = plaintext.trim();
  if (trimmed.startsWith(PREFIX)) return trimmed;

  const key = resolveSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Decrypts a BYOK secret stored with `encryptSecret`.
 * Gracefully returns legacy plaintext values untouched for backward compatibility.
 */
function candidateSecretKeys(): Buffer[] {
  const candidates = [
    process.env.KYC_ENCRYPTION_KEY?.trim(),
    process.env.ENCRYPTION_KEY?.trim(),
    process.env.AUTH_SECRET?.trim(),
    process.env.NEXTAUTH_SECRET?.trim(),
    process.env.SUPERADMIN_PASSWORD?.trim(),
    ...(process.env.NODE_ENV !== "production" ? ["dev-only-byok-secret-key"] : []),
  ].filter((v): v is string => Boolean(v));
  const seen = new Set<string>();
  const out: Buffer[] = [];
  for (const raw of candidates) {
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(crypto.createHash("sha256").update(raw).digest());
  }
  return out;
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored || !stored.trim()) return null;
  const trimmed = stored.trim();
  if (!trimmed.startsWith(PREFIX)) {
    return trimmed;
  }

  const rest = trimmed.slice(PREFIX.length);
  const [ivB64, tagB64, dataB64] = rest.split(":");
  if (!ivB64 || !tagB64 || !dataB64) return null;

  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");

  for (const key of candidateSecretKeys()) {
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
      return decrypted.toString("utf8").trim();
    } catch {
      // try next candidate key (supports secrets encrypted before KYC_ENCRYPTION_KEY was added)
    }
  }
  return null;
}

export function maskSecret(stored: string | null | undefined): string | null {
  return stored && stored.trim().length > 0 ? "••••••••••••••••" : null;
}
