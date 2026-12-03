
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, seedEpaperTemplates } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function POST(_: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const res = await seedEpaperTemplates(prisma, tenantId);
    return screenPatchstackResponse((NextResponse.json({
      success: true,
      count: res.count,
      message: `${res.count} broadsheet templates seeded successfully.`,
    })), _, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _, psProtection);
  }
}

