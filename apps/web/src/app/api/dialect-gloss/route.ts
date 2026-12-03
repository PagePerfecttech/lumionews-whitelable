
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

// GET /api/dialect-gloss - full glossary, cached aggressively.
// Small list (curated, hundreds not thousands) so shipping the whole map
// to every article reader is fine and lets the tooltip work without N
// extra requests per page.
export const revalidate = 600;

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const rows = await prisma.dialectGloss.findMany({
    select: { token: true, standardTelugu: true, note: true, region: true },
  });
  return screenPatchstackResponse((NextResponse.json({ glosses: rows }, {
    headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
  })), psRequest, psProtection);
}
