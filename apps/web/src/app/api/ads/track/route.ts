
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { trackSaaSAdEvent } from "@/lib/saas-ads";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const blocked = await rateLimit(req, {
      maxRequests: 120,
      windowMs: 60_000,
      prefix: "ads_track",
    });
    if (blocked) return screenPatchstackResponse((blocked), req, psProtection);
    const body = await req.json().catch(() => ({}));
    const adId = String(body.adId || body.id || "").trim();
    const type = body.type === "click" ? "click" : "impression";
    if (!adId) {
      return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 400 })), req, psProtection);
    }

    if (adId.startsWith("saas-net-")) {
      const reqTenant = await resolveRequestTenant().catch(() => null);
      await (trackSaaSAdEvent as any)(adId, type, reqTenant?.tenantId ?? undefined).catch(() => {});
      return screenPatchstackResponse((NextResponse.json({ ok: true, scope: "network" })), req, psProtection);
    }

    await prisma.ad
      .update({
        where: { id: adId },
        data: type === "click" ? { clicks: { increment: 1 } } : { impressions: { increment: 1 } },
      })
      .catch(() => null);

    return screenPatchstackResponse((NextResponse.json({ ok: true, scope: "local" })), req, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json({ ok: false }, { status: 200 })), req, psProtection);
  }
}
