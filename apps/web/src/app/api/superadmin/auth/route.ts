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
  try {
    const blocked = await rateLimit(req, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000,
      prefix: "superadmin_auth",
    });
    if (blocked) return blocked;
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required." },
        { status: 400 },
      );
    }

    const expectedPass = process.env.SUPERADMIN_PASSWORD?.trim();
    const expectedEmail = (
      process.env.SUPERADMIN_EMAIL?.trim() ||
      process.env.ADMIN_EMAIL?.trim() ||
      "admin@newslinks.in"
    ).toLowerCase();

    let authenticated = false;

    // 1. Check platform-level DB ADMIN (tenantId === null) first so password/email changes take effect
    const platformAdminCount = await prisma.user
      .count({ where: { role: "ADMIN", tenantId: null, active: true } })
      .catch(() => 0);

    if (platformAdminCount > 0) {
      const platformAdmin = await prisma.user
        .findFirst({
          where: { email, role: "ADMIN", tenantId: null, active: true },
          select: { passwordHash: true },
        })
        .catch(() => null);
      if (platformAdmin?.passwordHash && (await compare(password, platformAdmin.passwordHash))) {
        authenticated = true;
      }
    } else if (expectedPass && email === expectedEmail && constantTimeEqual(password, expectedPass)) {
      // 2. Bootstrap fallback before a DB platform admin is created
      authenticated = true;
    }

    if (!authenticated) {
      return NextResponse.json(
        { success: false, error: "Invalid Super Admin email or password." },
        { status: 401 },
      );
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
    return res;
  } catch (err: any) {
    console.error("[SuperAdmin Auth Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: "Authentication failed." },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SUPERADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
