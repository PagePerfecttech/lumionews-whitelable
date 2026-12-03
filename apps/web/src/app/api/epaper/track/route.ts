
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";
import crypto from "crypto";

// POST /api/epaper/track
// Body: { editionId, pageNumber, articleSlug? }
// Fire-and-forget ping from the /epaper viewer. Rate-limited to prevent spam/poisoning.
// IP + UA get sha256'd into a single short hash so we can approximate uniques
// without storing PII.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    // Rate limit to prevent analytics poisoning (10 requests per minute per IP)
    const limited = await rateLimit(req, { maxRequests: 10, windowMs: 60_000, prefix: "epaper-track" });
    if (limited) return screenPatchstackResponse((limited), req, psProtection);

    const reqTenant = await resolveRequestTenant();
    const isEpaperAllowed = await isFeatureAllowed("enableEpaper", reqTenant.slug || undefined);
    if (!isEpaperAllowed) return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 403 })), req, psProtection);

    const body = await req.json().catch(() => null);
    if (!body?.editionId || typeof body?.pageNumber !== "number") {
      return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 400 })), req, psProtection);
    }

    // Validate input types and ranges
    const editionId = String(body.editionId).trim();
    const pageNumber = Math.max(1, Math.floor(body.pageNumber)); // Ensure positive integer
    const articleSlug = body.articleSlug ? String(body.articleSlug).trim().slice(0, 200) : null;

    if (!editionId || editionId.length > 100) {
      return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 400 })), req, psProtection);
    }
    if (pageNumber > 1000) { // Sanity check - ePapers shouldn't exceed 1000 pages
      return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 400 })), req, psProtection);
    }

    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...getTenantContentWhere(reqTenant) },
      select: { id: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 404 })), req, psProtection);

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
    const ua = req.headers.get("user-agent") || "";
    const ipHash = crypto.createHash("sha256").update(`${ip}|${ua}`).digest("hex").slice(0, 32);
    const referrer = req.headers.get("referer") || null;

    await prisma.epaperPageView.create({
      data: {
        editionId,
        pageNumber,
        articleSlug,
        referrer,
        ipHash,
      },
    });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), req, psProtection);
  } catch {
    // Swallow - never break the viewer over telemetry
    return screenPatchstackResponse((NextResponse.json({ ok: false })), req, psProtection);
  }
}
