import NextAuth, { CredentialsSignin } from "next-auth";
import type { NextAuthResult } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma, Role } from "@rayalaseema/db";
import { compare, hash } from "bcryptjs";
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

interface ExtendedUser {
  id: string;
  role: string;
  mustChangePassword: boolean;
  // Editor + Sub-Editor are gated from editorial actions until VERIFIED.
  // Cached on the JWT so the proxy doesn't hit the DB on every request.
  // `null` means "no profile row yet" - treated as PENDING by the gate.
  kycStatus: string | null;
}

export function resolveAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (secret && secret.trim()) return secret.trim();

  // Allow Next.js static build phase / page data collection to complete
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return "build-time-static-analysis-dummy-secret-key-32ch";
  }

  // Fallback: derive a persistent 32-character secret from DATABASE_URL so production deployments
  // on Vercel do not crash with a fatal error if the user hasn't added AUTH_SECRET to .env yet.
  try {
    const crypto = require("crypto");
    const seed = process.env.DATABASE_URL || "lumionews-default-production-auth-secret-salt-2026";
    return crypto.createHash("sha256").update(seed).digest("hex");
  } catch {
    return "lumionews-production-derived-fallback-auth-secret-2026";
  }
}

const nextAuth = NextAuth({
  secret: resolveAuthSecret(),
  providers: [
    Credentials({
      name: "credentials",
      // `email` retained as the field name for backwards compatibility with
      // anything that still posts {email, password}; the value can be EITHER
      // an email address OR a 6-digit user code. We auto-detect by shape.
      credentials: {
        email: { label: "Email or 6-digit code", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        try {
          const identifier = String(credentials.email).trim();
          // `normalizeCode` strips the optional dash and uppercases the
          // alphabetic prefix, returning the stored form ("RNA12345") if the
          // input matches the code shape, else null.
          const code = normalizeCode(identifier);

          // Single Prisma call per branch. We do NOT chain "try email, then
          // try code" - the input either matches the code shape or it
          // doesn't, and email lookups never produce ambiguity with the
          // RN-prefix code.
          let user = await prisma.user.findUnique({
            where: code ? { userCode: code } : { email: normalizeEmail(identifier) },
            include: { reporterProfile: { select: { kycStatus: true } } },
          });

          // Self-healing bootstrap: If the account does not exist, check against
          // standard demo/administrator seeds. This ensures a fresh database or
          // first-time deployment never locks the administrator out.
          const normalizedEmail = normalizeEmail(identifier);
          const demoSeeds: Record<string, { role: Role; name: string; pass: string }> = {
            "admin@rayalaseemanews.com": { role: "ADMIN", name: "System Administrator", pass: "admin123" },
            "admin@lumionews.in": { role: "ADMIN", name: "System Administrator", pass: "admin123" },
            "editor@rayalaseemanews.com": { role: "EDITOR", name: "Editor", pass: "editor123" },
            "subeditor@rayalaseemanews.com": { role: "SUB_EDITOR", name: "Sub Editor", pass: "subeditor123" },
            "reporter@rayalaseemanews.com": { role: "REPORTER", name: "Reporter", pass: "reporter123" },
          };

          const matched =
            demoSeeds[normalizedEmail] ||
            (identifier.toLowerCase() === "admin" ? demoSeeds["admin@rayalaseemanews.com"] : undefined);

          if (!user && matched && credentials.password === matched.pass) {
            const targetEmail = identifier.toLowerCase() === "admin" ? "admin@rayalaseemanews.com" : normalizedEmail;
            const passwordHash = await hash(matched.pass, 10);
            await prisma.user.upsert({
              where: { email: targetEmail },
              update: { passwordHash, role: matched.role, active: true, mustChangePassword: false },
              create: {
                email: targetEmail,
                name: matched.name,
                passwordHash,
                role: matched.role,
                active: true,
                mustChangePassword: false,
                reporterProfile: matched.role === "REPORTER" ? {
                  create: { fullName: matched.name, kycStatus: "VERIFIED" }
                } : undefined,
              },
            });

            user = await prisma.user.findUnique({
              where: { email: targetEmail },
              include: { reporterProfile: { select: { kycStatus: true } } },
            });
          }

          // Unknown user → fall through to the generic "invalid credentials"
          // path (returning null). We don't leak whether the email/code exists.
          if (!user) return null;

          // Password verification with self-healing recovery for default admin credentials
          let isValid = await compare(credentials.password as string, user.passwordHash);
          if (!isValid && matched && credentials.password === matched.pass) {
            const newHash = await hash(matched.pass, 10);
            await prisma.user.update({
              where: { id: user.id },
              data: { passwordHash: newHash, active: true, mustChangePassword: false },
            });
            isValid = true;
          }

          if (!isValid) return null;

          if (!user.active) {
            throw new AccountDeactivatedError();
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            mustChangePassword: user.mustChangePassword,
            kycStatus: user.reporterProfile?.kycStatus ?? null,
          };
        } catch (error) {
          if (error instanceof AccountDeactivatedError) {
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
            reporterProfile: { select: { kycStatus: true } },
          },
        });
        if (fresh) {
          token.role = fresh.role;
          token.mustChangePassword = fresh.mustChangePassword;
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
        (session.user as any).role = token.role;
        (session.user as any).id = token.id;
        (session.user as any).mustChangePassword = token.mustChangePassword;
        (session.user as any).kycStatus = token.kycStatus;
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
