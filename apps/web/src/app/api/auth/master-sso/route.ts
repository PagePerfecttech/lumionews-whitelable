
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { getExternalOrigin } from "@/lib/request-origin";
import { encode } from "next-auth/jwt";
import { prisma } from "@rayalaseema/db";
import { verifyMasterSsoToken } from "@/lib/saas-license";
import { resolveAuthSecret } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const gSso = globalThis as { __spentSsoNonces?: Map<string, number> };
if (!gSso.__spentSsoNonces) gSso.__spentSsoNonces = new Map();

function consumeSsoNonce(jti: string | undefined, exp: number | undefined): boolean {
  if (!jti) return false;
  const now = Date.now();
  const store = gSso.__spentSsoNonces!;
  for (const [k, v] of store.entries()) {
    if (v <= now) store.delete(k);
  }
  if (store.has(jti)) return false;
  store.set(jti, exp && exp > now ? exp : now + 5 * 60 * 1000);
  return true;
}

/**
 * GET /api/auth/master-sso?token=...&redirect=/admin
 * Provides 1-click passwordless login from your Central Super Admin Hub.
 * Verifies the HMAC token signed by SAAS_CLIENT_SECRET, logs in as an ADMIN,
 * and redirects straight to the client's CMS dashboard.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const blocked = await rateLimit(req, {
    maxRequests: 15,
    windowMs: 15 * 60 * 1000,
    prefix: "master_sso",
    failMode: "fail-closed",
  });
  if (blocked) return screenPatchstackResponse((blocked), req, psProtection);

  const { searchParams } = req.nextUrl;
  const origin = getExternalOrigin(req);
  const token = searchParams.get("token");
  const rawRedirect = searchParams.get("redirect") || "/admin";
  const targetRedirect =
    rawRedirect.startsWith("/admin") &&
    !rawRedirect.startsWith("//") &&
    !rawRedirect.includes("\\")
      ? rawRedirect
      : "/admin";

  if (!token) {
    return screenPatchstackResponse((NextResponse.redirect(
      new URL("/admin/login?error=Missing+SSO+token", origin)
    )), req, psProtection);
  }

  const verification = await verifyMasterSsoToken(token);
  if (!verification.valid) {
    console.warn("[Master SSO] Token verification rejected:", verification.error);
    return screenPatchstackResponse((NextResponse.redirect(
      new URL(`/admin/login?error=${encodeURIComponent(verification.error || "Invalid SSO token")}`, origin)
    )), req, psProtection);
  }

  if (!consumeSsoNonce(verification.jti, verification.exp)) {
    return screenPatchstackResponse((NextResponse.redirect(
      new URL("/admin/login?error=SSO+token+already+used+or+missing+nonce", origin)
    )), req, psProtection);
  }

  try {
    const reqTenantSlug = searchParams.get("tenant") || req.headers.get("x-tenant-slug");
    if (verification.tenantSlug && verification.tenantSlug !== reqTenantSlug) {
      return screenPatchstackResponse((NextResponse.redirect(
        new URL("/admin/login?error=SSO+tenant+mismatch", origin)
      )), req, psProtection);
    }

    const targetTenant = reqTenantSlug
      ? await prisma.tenant.findUnique({ where: { slug: reqTenantSlug }, select: { id: true, slug: true } })
      : null;

    if (reqTenantSlug && !targetTenant) {
      return screenPatchstackResponse((NextResponse.redirect(
        new URL("/admin/login?error=Tenant+not+found+for+SSO", origin)
      )), req, psProtection);
    }

    // Find an active ADMIN user scoped strictly to targetTenant (or platform-null if no tenant)
    let targetUser = await prisma.user.findFirst({
      where: {
        role: "ADMIN",
        active: true,
        tenantId: targetTenant ? targetTenant.id : null,
      },
      orderBy: { createdAt: "asc" },
    });

    // If no active admin exists for this context, provision an authorized master delegate
    if (!targetUser) {
      const delegateEmail = targetTenant
        ? `superadmin+${targetTenant.slug}@newslinks.in`
        : verification.email || "superadmin@lumio.network";
      targetUser = await prisma.user.upsert({
        where: { email: delegateEmail },
        update: {
          role: "ADMIN",
          active: true,
          ...(targetTenant ? { tenantId: targetTenant.id } : {}),
        },
        create: {
          email: delegateEmail,
          name: verification.name || "SaaS Super Admin",
          passwordHash: "$2a$12$eX4mPL3DUMMYHASHFORSSOONLYNOTUSABLEVIAFORM...",
          role: "ADMIN",
          active: true,
          mustChangePassword: false,
          tenantId: targetTenant?.id ?? null,
        },
      });
    }

    const isProd = process.env.NODE_ENV === "production";
    const cookieName = isProd ? "__Secure-authjs.session-token" : "authjs.session-token";
    const authSecret = resolveAuthSecret();

    const maxAge = 4 * 60 * 60; // 4 hours master session

    const sessionJwt = await encode({
      token: {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
        role: "ADMIN",
        tenantId: targetUser.tenantId ?? null,
        mustChangePassword: false,
        kycStatus: "VERIFIED",
      },
      secret: authSecret,
      salt: cookieName,
      maxAge,
    });

    const baseRedirect = targetRedirect.startsWith("/admin") ? targetRedirect : "/admin";
    const destination =
      targetTenant && !req.headers.get("x-tenant-custom-domain")
        ? `/${targetTenant.slug}${baseRedirect}`
        : baseRedirect;
    const response = NextResponse.redirect(new URL(destination, origin));

    response.cookies.set(cookieName, sessionJwt, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: isProd,
      maxAge,
    });

    // Also set fallback cookie for compatibility
    if (isProd) {
      response.cookies.set("authjs.session-token", sessionJwt, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: true,
        maxAge,
      });
    }

    return screenPatchstackResponse((response), req, psProtection);
  } catch (err: any) {
    console.error("[Master SSO Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.redirect(
      new URL("/admin/login?error=Internal+SSO+dispatch+error", origin)
    )), req, psProtection);
  }
}

