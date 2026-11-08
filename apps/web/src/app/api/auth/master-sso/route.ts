import { NextRequest, NextResponse } from "next/server";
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
  const { searchParams, origin } = req.nextUrl;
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
    // Find an active ADMIN user to establish the dashboard context
    let targetUser = await prisma.user.findFirst({
      where: {
        role: "ADMIN",
        active: true,
      },
      orderBy: { createdAt: "asc" },
    });

    // If no active admin exists in the database, provision an authorized master delegate
    if (!targetUser) {
      targetUser = await prisma.user.upsert({
        where: { email: verification.email || "superadmin@lumio.network" },
        update: {
          role: "ADMIN",
          active: true,
        },
        create: {
          email: verification.email || "superadmin@lumio.network",
          name: verification.name || "SaaS Super Admin",
          passwordHash: "$2a$12$eX4mPL3DUMMYHASHFORSSOONLYNOTUSABLEVIAFORM...",
          role: "ADMIN",
          active: true,
          mustChangePassword: false,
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
        mustChangePassword: false,
        kycStatus: "VERIFIED",
      },
      secret: authSecret,
      salt: cookieName,
      maxAge,
    });

    const destination = targetRedirect.startsWith("/admin") ? targetRedirect : "/admin";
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

