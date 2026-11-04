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
  const session = await auth();
  if (!session?.user) {
    return NextResponse.redirect(publicUrl(req, "/login"));
  }

  const cookieStore = await cookies();
  cookieStore.set("kyc_nudge_seen", "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    httpOnly: true,
    sameSite: "lax",
  });
  return NextResponse.redirect(publicUrl(req, "/onboarding/kyc"));
}
