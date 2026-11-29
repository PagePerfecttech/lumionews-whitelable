import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SUPERADMIN_COOKIE_NAME, verifySuperAdminToken } from "./superadmin-auth";

export async function isSuperAdminAuthenticated(req?: NextRequest): Promise<boolean> {
  const token = req
    ? req.cookies.get(SUPERADMIN_COOKIE_NAME)?.value
    : (await cookies()).get(SUPERADMIN_COOKIE_NAME)?.value;
  return verifySuperAdminToken(token);
}

/**
 * Defense-in-depth route guard for /api/superadmin/* and privileged SaaS endpoints.
 */
export async function requireSuperAdmin(req?: NextRequest): Promise<NextResponse | null> {
  const ok = await isSuperAdminAuthenticated(req);
  if (!ok) {
    return NextResponse.json(
      { success: false, error: "Unauthorized: Super Admin authentication required." },
      { status: 401 },
    );
  }
  return null;
}
