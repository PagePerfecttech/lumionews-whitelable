
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Category list for the visual editor's dynamic-card "Category" filter dropdown.
import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const categories = await prisma.category.findMany({
      where: { active: true, ...(tenantId ? { tenantId } : { tenantId: null }) },
      orderBy: { sortOrder: "asc" },
      select: { name: true, slug: true },
    });
    return screenPatchstackResponse((NextResponse.json({ categories })), psRequest, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), psRequest, psProtection);
  }
}
