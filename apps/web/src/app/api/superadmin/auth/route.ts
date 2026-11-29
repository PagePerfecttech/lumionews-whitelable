import { NextRequest, NextResponse } from "next/server";
import {
  SUPERADMIN_COOKIE_NAME,
  constantTimeEqual,
  createSuperAdminToken,
} from "@/lib/superadmin-auth";
import { rateLimit } from "@/lib/rate-limit";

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
    const password = typeof body.password === "string" ? body.password : "";
    const expected = process.env.SUPERADMIN_PASSWORD?.trim();

    if (!expected) {
      return NextResponse.json(
        {
          success: false,
          error: "SUPERADMIN_PASSWORD is not configured on the server.",
        },
        { status: 500 },
      );
    }

    if (!password || !constantTimeEqual(password, expected)) {
      return NextResponse.json(
        { success: false, error: "Invalid Super Admin password." },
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
