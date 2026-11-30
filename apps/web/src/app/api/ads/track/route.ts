import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { trackSaaSAdEvent } from "@/lib/saas-ads";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const adId = String(body.adId || body.id || "").trim();
    const type = body.type === "click" ? "click" : "impression";
    if (!adId) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    if (adId.startsWith("saas-net-")) {
      await trackSaaSAdEvent(adId, type).catch(() => {});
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
