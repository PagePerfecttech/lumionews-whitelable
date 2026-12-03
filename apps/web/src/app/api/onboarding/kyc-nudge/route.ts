
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// GET /api/onboarding/kyc-nudge - sets the "kyc_nudge_seen" cookie and
// 302-redirects to /onboarding/kyc.
//
// Why a Route Handler: Next.js 15+ forbids cookie writes from Server
// Components (and therefore from page.tsx). The dashboard page detects
// the "first PENDING staff visit" condition and redirects HERE; this
// handler is the only place allowed to set the suppression cookie.
//
// Auth: Verifies session server-side before issuing suppression cookie.
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { publicUrl } from "@/lib/public-url";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await auth();
  if (!session?.user) {
    return screenPatchstackResponse((NextResponse.redirect(publicUrl(req, "/login"))), req, psProtection);
  }

  const cookieStore = await cookies();
  cookieStore.set("kyc_nudge_seen", "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  return screenPatchstackResponse((NextResponse.redirect(publicUrl(req, "/onboarding/kyc"))), req, psProtection);
}
