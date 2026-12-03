
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId = (session.user as any)?.tenantId ?? null;
    const configs = await prisma.paymentConfig.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
      orderBy: { rate: "asc" },
      take: 1000, // Safety limit for admin listing
    });
    return screenPatchstackResponse((NextResponse.json(configs)), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId = (session.user as any)?.tenantId ?? null;
    const b = await req.json();
    const data: any = { tenantId };
    for (const key of ["articleType", "name", "nameTE", "rate", "minWords", "requiresImage", "requiresVideo", "bonusRate", "active"] as const) {
      if (b[key] !== undefined) data[key] = b[key];
    }
    const existing = await prisma.paymentConfig.findFirst({
      where: { articleType: data.articleType, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    const config = existing
      ? await prisma.paymentConfig.update({
          where: { id: existing.id },
          data: {
            name: data.name,
            nameTE: data.nameTE,
            rate: data.rate,
            minWords: data.minWords || 0,
            requiresImage: data.requiresImage || false,
            requiresVideo: data.requiresVideo || false,
            bonusRate: data.bonusRate || 0,
            active: data.active !== false,
          },
        })
      : await prisma.paymentConfig.create({ data });
    return screenPatchstackResponse((NextResponse.json(config)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
