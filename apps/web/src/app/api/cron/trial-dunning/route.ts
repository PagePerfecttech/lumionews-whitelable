import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured on server" }, { status: 503 });
  }
  if ((req.headers.get("authorization") || "") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const graceCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [movedToGrace, suspended] = await Promise.all([
    prisma.tenant.updateMany({
      where: { status: "TRIAL", validUntil: { lt: now } },
      data: { status: "GRACE_PERIOD" },
    }),
    prisma.tenant.updateMany({
      where: { status: "GRACE_PERIOD", validUntil: { lt: graceCutoff } },
      data: { status: "SUSPENDED" },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    movedToGrace: movedToGrace.count,
    suspended: suspended.count,
  });
}
