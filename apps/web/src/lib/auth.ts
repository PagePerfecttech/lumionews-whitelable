import NextAuth, { CredentialsSignin } from "next-auth";
import type { NextAuthResult } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@rayalaseema/db";
import { compare } from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { normalizeEmail } from "./email";
import { normalizeCode } from "./user-code";

// Distinct sign-in failure for "account exists but is deactivated". Lets
// the client toast a help message ("contact admin") instead of the generic
// "Invalid credentials" - otherwise a deactivated user wastes time
// re-entering passwords they remember correctly. The `code` property is
// what NextAuth v5 surfaces back to the client (signIn result + URL).
class AccountDeactivatedError extends CredentialsSignin {
  code = "account_deactivated";
}

class WrongTenantError extends CredentialsSignin {
  code = "wrong_tenant";
}

interface ExtendedUser {
  id: string;
  role: string;
  mustChangePassword: boolean;
  // Editor + Sub-Editor are gated from editorial actions until VERIFIED.
  // Cached on the JWT so the proxy doesn't hit the DB on every request.
  // `null` means "no profile row yet" - treated as PENDING by the gate.
  kycStatus: string | null;
  tenantId: string | null;
}

const BUILD_DUMMY_DB_URL = "postgresql://build:build@localhost:5432/build";

function getEphemeralAuthSecret(): string {
  const g = globalThis as { __lumioEphemeralAuthSecret?: string };
  if (!g.__lumioEphemeralAuthSecret) {
    g.__lumioEphemeralAuthSecret = randomBytes(32).toString("hex");
  }
  return g.__lumioEphemeralAuthSecret;
}

export function resolveAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (secret && secret.trim()) return secret.trim();

  // Allow Next.js static build phase / page data collection to complete
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return "build-time-static-analysis-dummy-secret-key-32ch";
  }

  // Never share a static hardcoded fallback secret across deployments.
  // If AUTH_SECRET is temporarily unset during initial provisioning, derive a
  // deployment-scoped secret only from real private deployment secrets (never
  // from the build-time localhost dummy URL), otherwise generate a per-process random secret.
  const dbUrl = process.env.DATABASE_URL?.trim();
  const hasRealDbUrl = Boolean(dbUrl && dbUrl !== BUILD_DUMMY_DB_URL);
  const saasSecret = process.env.SAAS_CLIENT_SECRET?.trim() || "";
  const licenseKey = process.env.SAAS_LICENSE_KEY?.trim() || "";

  if (process.env.NODE_ENV === "production") {
    console.error(
      "[auth] SECURITY WARNING: AUTH_SECRET / NEXTAUTH_SECRET is not configured. Configure a unique AUTH_SECRET environment variable per deployment.",
    );
  }

  if (hasRealDbUrl || saasSecret) {
    return createHash("sha256")
      .update([hasRealDbUrl ? dbUrl : "", saasSecret, licenseKey, process.env.SITE_URL?.trim() || ""].join("|"))
      .digest("hex");
  }

  return getEphemeralAuthSecret();
}

const resolvedSecret = resolveAuthSecret();

// In production or multi-tenant Vercel deployments, trust the host from request headers.
// Strip stale localhost values that might have been copied from local .env into cloud host variables.
process.env.AUTH_TRUST_HOST = "true";
if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  if (process.env.NEXTAUTH_URL && (process.env.NEXTAUTH_URL.includes("localhost") || process.env.NEXTAUTH_URL.includes("127.0.0.1"))) {
    delete process.env.NEXTAUTH_URL;
  }
  if (process.env.AUTH_URL && (process.env.AUTH_URL.includes("localhost") || process.env.AUTH_URL.includes("127.0.0.1"))) {
    delete process.env.AUTH_URL;
  }
}

const nextAuth = NextAuth({
  secret: resolvedSecret,
  providers: [
    Credentials({
      name: "credentials",
      // `email` retained as the field name for backwards compatibility with
      // anything that still posts {email, password}; the value can be EITHER
      // a registered email address OR a staff login code.
      credentials: {
        email: { label: "Email or Staff Code", type: "text" },
        password: { label: "Password", type: "password" },
        tenantSlug: { label: "Tenant Slug", type: "text" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) return null;

        try {
          const rawIdentifier = String(credentials.email).trim();
          const submittedPass = String(credentials.password);
          if (!rawIdentifier || !submittedPass) return null;

          const headerSlug =
            typeof req?.headers?.get === "function"
              ? req.headers.get("x-tenant-slug")
              : null;
          const headerCustomDomain =
            typeof req?.headers?.get === "function"
              ? req.headers.get("x-tenant-custom-domain")
              : null;
          const requestedSlug =
            (typeof credentials.tenantSlug === "string" && credentials.tenantSlug.trim()) ||
            headerSlug ||
            null;

          const code = normalizeCode(rawIdentifier);
          const normalizedEmail = normalizeEmail(rawIdentifier);
          if (!code && !normalizedEmail.includes("@")) {
            return null;
          }

          const user = await prisma.user.findUnique({
            where: code ? { userCode: code } : { email: normalizedEmail },
            include: { reporterProfile: { select: { kycStatus: true } } },
          });

          if (!user || !user.passwordHash) return null;

          // Verify password strictly against stored bcrypt hash BEFORE checking active/tenant state
          // so account existence/deactivation cannot be enumerated without valid credentials.
          const isValid = await compare(submittedPass, user.passwordHash);
          if (!isValid) return null;

          if (!user.active) {
            throw new AccountDeactivatedError();
          }

          // Strict Tenant Isolation: if logging in on a specific tenant portal or custom domain,
          // reject users who belong to a different tenant (or no tenant).
          if (requestedSlug || headerCustomDomain) {
            const cleanDomain = headerCustomDomain
              ? headerCustomDomain.toLowerCase().split(":")[0].replace(/^www\./, "")
              : null;
            const targetTenant = requestedSlug
              ? await prisma.tenant.findUnique({
                  where: { slug: requestedSlug },
                  select: { id: true },
                })
              : await prisma.tenant.findFirst({
                  where: {
                    OR: [{ customDomain: cleanDomain! }, { customDomain: `www.${cleanDomain}` }],
                  },
                  select: { id: true },
                });
            if (!targetTenant || user.tenantId !== targetTenant.id) {
              throw new WrongTenantError();
            }
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            mustChangePassword: user.mustChangePassword,
            kycStatus: user.reporterProfile?.kycStatus ?? null,
            tenantId: user.tenantId ?? null,
          };
        } catch (error) {
          if (error instanceof AccountDeactivatedError || error instanceof WrongTenantError) {
            throw error;
          }
          console.error("[NextAuth Authorize Error]:", error);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.role = (user as ExtendedUser).role;
        token.id = user.id;
        token.mustChangePassword = (user as ExtendedUser).mustChangePassword;
        token.kycStatus = (user as ExtendedUser).kycStatus;
        token.tenantId = (user as ExtendedUser).tenantId ?? null;
      }
      // Client calls `session.update()` after a successful password change
      // OR after the admin verifies the user's KYC, so the gate clears
      // without a full sign-out. Re-read from DB on update triggers to
      // pick up the fresh flag (and any role / kycStatus change).
      if (trigger === "update" && token.id) {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: {
            role: true,
            mustChangePassword: true,
            tenantId: true,
            reporterProfile: { select: { kycStatus: true } },
          },
        });
        if (fresh) {
          token.role = fresh.role;
          token.mustChangePassword = fresh.mustChangePassword;
          token.tenantId = fresh.tenantId ?? null;
          token.kycStatus = fresh.reporterProfile?.kycStatus ?? null;
        }
      } else if (token.id && token.role !== "ADMIN" && token.kycStatus !== "VERIFIED") {
        // Self-heal: while the user isn't VERIFIED yet, re-read kycStatus from
        // the DB on every token use (server auth() AND the client session
        // fetch). This makes an admin's KYC approval reflect on the user's
        // next request - a plain page refresh or nav - without a re-login or
        // an explicit session.update(). It's cheap and self-limiting: the
        // query only runs while the user is pending, and stops for good once
        // kycStatus reads VERIFIED (cached on the token). ADMINs are exempt
        // from the KYC gate, so we skip the lookup for them entirely.
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { reporterProfile: { select: { kycStatus: true } } },
        });
        token.kycStatus = fresh?.reporterProfile?.kycStatus ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        // ✅ Type-safe session extension
        const extendedUser = session.user as unknown as ExtendedUser;
        extendedUser.role = (token.role as string) || "USER";
        extendedUser.id = (token.id as string) || "";
        extendedUser.mustChangePassword = (token.mustChangePassword as boolean) || false;
        extendedUser.kycStatus = (token.kycStatus as string | null) || null;
        extendedUser.tenantId = (token.tenantId as string | null) ?? null;
      }
      return session;
    },
  },
  pages: {
    signIn: "/admin/login",
    error: "/admin/login",
  },
  session: { strategy: "jwt" },
  trustHost: true,
});

// Explicit annotations: next-auth's inferred export types reference non-portable
// internal paths (TS2742) when consumed across the monorepo.
export const handlers: NextAuthResult["handlers"] = nextAuth.handlers;
export const auth: NextAuthResult["auth"] = nextAuth.auth;
export const signIn: NextAuthResult["signIn"] = nextAuth.signIn;
export const signOut: NextAuthResult["signOut"] = nextAuth.signOut;
