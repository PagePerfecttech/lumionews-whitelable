
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { fetchAndWritePreciousMetalRates } from "@/lib/jobs/fetch-precious-metals";

// POST /api/precious-metals/sync
//
// On-demand variant of /api/cron/fetch-precious-metals. Triggered by the
// "Sync now from API" button on the /precious-metals admin page. Uses
// session auth (EDITOR or ADMIN), no Bearer secret needed.
export async function POST(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const result = await fetchAndWritePreciousMetalRates(tenantId);
    if (!result.ok) return screenPatchstackResponse((NextResponse.json(result, { status: 502 })), psRequest, psProtection);
    return screenPatchstackResponse((NextResponse.json(result)), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}
