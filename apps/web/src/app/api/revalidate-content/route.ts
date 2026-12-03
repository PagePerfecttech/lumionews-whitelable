
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
// On-demand cross-app CONTENT revalidation. apps/admin and apps/web are
// separate Next.js processes, so a revalidatePath() in the admin publish route
// can't reach this app's page cache. After an article is published the admin
// POSTs here so the affected public pages refresh immediately instead of
// waiting out their ISR TTL (the homepage is cached 30s, hubs/articles vary).
//
// The homepage "/" is ALWAYS revalidated (it surfaces the latest articles);
// any extra `paths` in the body (the article's own URL, its district /
// constituency / category hubs) are revalidated too.
//
// Auth: shared secret in MENU_REVALIDATE_SECRET (already set in both apps for
// prod - reused so no new env var). If unset (local dev) the call is allowed.
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { revalidateTenantCache } from "@/lib/revalidate-web";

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

  let paths: string[] = [];
  let tags: string[] = [];
  let tenantSlug: string | null = null;
  try {
    const body = await req.json();
    if (Array.isArray(body?.paths)) {
      paths = body.paths.filter((p: unknown): p is string => typeof p === "string" && p.startsWith("/"));
    }
    if (Array.isArray(body?.tags)) {
      tags = body.tags.filter((t: unknown): t is string => typeof t === "string" && t.length > 0);
    }
    if (typeof body?.tenantSlug === "string" && body.tenantSlug.trim()) {
      tenantSlug = body.tenantSlug.trim().toLowerCase();
    }
  } catch {
    /* no/invalid body - just revalidate the homepage */
  }

  const all = revalidateTenantCache({ tenantSlug, paths, tags });
  return screenPatchstackResponse((NextResponse.json({ ok: true, revalidated: all, tags })), req, psProtection);
}
