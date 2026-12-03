
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// GET /api/menu-builder/menus/[location]/versions - version history list
// (Spec #3 D2 #182). Each row = state of the menu BEFORE that publish.
import { NextRequest, NextResponse } from "next/server";
import { prisma, MenuLocation } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

function parseLocation(slug: string): MenuLocation | null {
  const upper = slug.toUpperCase();
  if (upper === "HEADER" || upper === "FOOTER" || upper === "MOBILE") return upper as MenuLocation;
  return null;
}

export async function GET(_: NextRequest, { params }: { params: Promise<{ location: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { location: slug } = await params;
    const location = parseLocation(slug);
    if (!location) return screenPatchstackResponse((NextResponse.json({ error: "Invalid location" }, { status: 400 })), _, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const menu = await prisma.menu.findFirst({ where: { location, tenantId }, select: { id: true } });
    if (!menu) return screenPatchstackResponse((NextResponse.json({ versions: [] })), _, psProtection);

    const versions = await prisma.menuVersion.findMany({
      where: { menuId: menu.id },
      include: { editedBy: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return screenPatchstackResponse((NextResponse.json({ versions })), _, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), _, psProtection); }
}
