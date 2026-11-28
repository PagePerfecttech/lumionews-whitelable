import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug")?.trim().toLowerCase();
  if (!slug) {
    return NextResponse.json({ status: null }, { status: 400 });
  }
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { status: true },
    });
    return NextResponse.json({ status: tenant?.status ?? null });
  } catch {
    return NextResponse.json({ status: null });
  }
}
