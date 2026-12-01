import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { trackSaaSAdEvent } from "@/lib/saas-ads";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const blocked = await rateLimit(req, {
      maxRequests: 120,
      windowMs: 60_000,
      prefix: "ads_track",
    });
    if (blocked) return blocked;
    const body = await req.json().catch(() => ({}));
    const adId = String(body.adId || body.id || "").trim();
    const type = body.type === "click" ? "click" : "impression";
    if (!adId) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    if (adId.startsWith("saas-net-")) {
      const reqTenant = await resolveRequestTenant().catch(() => null);
      await (trackSaaSAdEvent as any)(adId, type, reqTenant?.tenantId ?? undefined).catch(() => {});
      return NextResponse.json({ ok: true, scope: "network" });
    }

    await prisma.ad
      .update({
        where: { id: adId },
        data: type === "click" ? { clicks: { increment: 1 } } : { impressions: { increment: 1 } },
      })
      .catch(() => null);

    return NextResponse.json({ ok: true, scope: "local" });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
