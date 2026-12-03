
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
// On-demand cross-app menu revalidation (Spec #3 E1). apps/admin and apps/web
// are separate Next.js processes, so the admin publish route's revalidateTag()
// can't reach this app's menu cache. The admin publish route POSTs here after a
// successful publish to bust the "menu" tag inside THIS process, so the new
// menu shows up on the next request instead of waiting out the 15s TTL.
//
// Auth: shared secret in MENU_REVALIDATE_SECRET (set the same value in both
// apps for prod). If the env is unset (local dev), the call is allowed so it
// works out of the box.
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import crypto from "crypto";
import { menuTag } from "@/lib/cache-utils";

function timingSafeMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const secret = process.env.MENU_REVALIDATE_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return screenPatchstackResponse((NextResponse.json(
        { error: "MENU_REVALIDATE_SECRET is not configured on the server." },
        { status: 503 }
      )), req, psProtection);
    }
  } else {
    const provided = req.headers.get("x-revalidate-secret");
    if (!timingSafeMatch(provided, secret)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
    }
  }

  let tenantSlug: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.tenantSlug === "string" && body.tenantSlug.trim()) {
      tenantSlug = body.tenantSlug.trim().toLowerCase();
    }
  } catch {
    /* optional body */
  }

  const tag = menuTag(tenantSlug);
  revalidateTag("menu", "global");
  revalidateTag(tag, "global");
  return screenPatchstackResponse((NextResponse.json({ ok: true, revalidated: tag })), req, psProtection);
}
