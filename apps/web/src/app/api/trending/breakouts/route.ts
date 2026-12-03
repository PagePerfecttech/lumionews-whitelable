
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { breakouts } from "@/lib/video-iq/trending";

// GET /api/trending/breakouts → local stories on 3+ channels in the last hour
// or a 10x outlier with a town (spec 12.11). Feeds the dashboard banner.
export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth();
  if (isAuthError(auth)) return screenPatchstackResponse((auth), psRequest, psProtection);
  try {
    return screenPatchstackResponse((NextResponse.json({ breakouts: await breakouts(prisma) })), psRequest, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), psRequest, psProtection);
  }
}
