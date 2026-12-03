
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { compare } from "bcryptjs";
import { prisma } from "@rayalaseema/db";
import {
  SUPERADMIN_COOKIE_NAME,
  constantTimeEqual,
  createSuperAdminToken,
} from "@/lib/superadmin-auth";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const blocked = await rateLimit(req, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000,
      prefix: "superadmin_auth",
    });
    if (blocked) return screenPatchstackResponse((blocked), req, psProtection);
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400 },
      )), req, psProtection);
    }

    const expectedPass = process.env.SUPERADMIN_PASSWORD?.trim();
    const expectedEmail = (
      process.env.SUPERADMIN_EMAIL?.trim() ||
      process.env.ADMIN_EMAIL?.trim() ||
      "admin@newslinks.in"
    ).toLowerCase();

    let authenticated = false;

    // 1. Check platform-level DB ADMIN (tenantId === null) first so password/email changes take effect.
    // Fail closed if the database check itself fails rather than falling back to env bootstrap.
    const platformAdminCount = await prisma.user.count({
      where: { role: "ADMIN", tenantId: null, active: true },
    });

    if (platformAdminCount > 0) {
      const platformAdmin = await prisma.user.findFirst({
        where: { email, role: "ADMIN", tenantId: null, active: true },
        select: { passwordHash: true },
      });
      if (platformAdmin?.passwordHash && (await compare(password, platformAdmin.passwordHash))) {
        authenticated = true;
      }
    } else if (expectedPass && email === expectedEmail && constantTimeEqual(password, expectedPass)) {
      // 2. Bootstrap fallback strictly before any DB platform admin exists
      authenticated = true;
    }

    if (!authenticated) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Invalid Super Admin email or password." },
        { status: 401 },
      )), req, psProtection);
    }

    const token = await createSuperAdminToken();
    const res = NextResponse.json({ success: true });
    res.cookies.set(SUPERADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24, // 24 hours
    });
    return screenPatchstackResponse((res), req, psProtection);
  } catch (err: any) {
    console.error("[SuperAdmin Auth Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: "Authentication failed." },
      { status: 500 },
    )), req, psProtection);
  }
}

export async function DELETE(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const res = NextResponse.json({ success: true });
  res.cookies.set(SUPERADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return screenPatchstackResponse((res), psRequest, psProtection);
}
