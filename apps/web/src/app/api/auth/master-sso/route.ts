import { NextRequest, NextResponse } from "next/server";
import { getExternalOrigin } from "@/lib/request-origin";
import { encode } from "next-auth/jwt";
import { prisma } from "@rayalaseema/db";
import { verifyMasterSsoToken } from "@/lib/saas-license";
import { resolveAuthSecret } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/master-sso?token=...&redirect=/admin
 * Provides 1-click passwordless login from your Central Super Admin Hub.
 * Verifies the HMAC token signed by SAAS_CLIENT_SECRET, logs in as an ADMIN,
 * and redirects straight to the client's CMS dashboard.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const origin = getExternalOrigin(req);
  const token = searchParams.get("token");
  const targetRedirect = searchParams.get("redirect") || "/admin";

  if (!token) {
    return NextResponse.redirect(
      new URL("/admin/login?error=Missing+SSO+token", origin)
    );
  }

  const verification = await verifyMasterSsoToken(token);
  if (!verification.valid) {
    console.warn("[Master SSO] Token verification rejected:", verification.error);
    return NextResponse.redirect(
      new URL(`/admin/login?error=${encodeURIComponent(verification.error || "Invalid SSO token")}`, origin)
    );
  }

  try {
    const reqTenantSlug = searchParams.get("tenant") || req.headers.get("x-tenant-slug");
    const targetTenant = reqTenantSlug
      ? await prisma.tenant.findUnique({ where: { slug: reqTenantSlug }, select: { id: true, slug: true } })
      : null;

    if (reqTenantSlug && !targetTenant) {
      return NextResponse.redirect(
        new URL("/admin/login?error=Tenant+not+found+for+SSO", origin)
      );
    }

    // Find an active ADMIN user scoped strictly to targetTenant when specified
    let targetUser = await prisma.user.findFirst({
      where: {
        role: "ADMIN",
        active: true,
        ...(targetTenant ? { tenantId: targetTenant.id } : {}),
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

    return response;
  } catch (err: any) {
    console.error("[Master SSO Error]:", err?.message);
    return NextResponse.redirect(
      new URL("/admin/login?error=Internal+SSO+dispatch+error", origin)
    );
  }
}

