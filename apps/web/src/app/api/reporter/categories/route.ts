
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { getReporterContext } from "@/lib/reporter-auth";

// Category list for the reporter app's article composer. Token-protected,
// returns only active categories.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const reporter = await getReporterContext(req);
  if (!reporter) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  try {
    const categories = await prisma.category.findMany({
      where: { active: true, tenantId: reporter.tenantId },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, nameEn: true, slug: true, color: true },
    });
    return screenPatchstackResponse((NextResponse.json(categories)), req, psProtection);
  } catch {
    return screenPatchstackResponse((NextResponse.json({ error: "Failed to load categories" }, { status: 500 })), req, psProtection);
  }
}
