
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { fetchCricketScores, getCricketConfig } from "@/lib/cricket-service";
import { resolveRequestTenant } from "@/lib/request-tenant";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const reqTenant = await resolveRequestTenant();
    const tenantKey = reqTenant.tenantId || reqTenant.slug || null;
    const config = await getCricketConfig(tenantKey);

    if (!config.enabled) {
      return screenPatchstackResponse((NextResponse.json({
        enabled: false,
        message: "Live cricket scores are disabled by the administrator. Enable them in Admin Settings with an API key.",
        matches: [],
        count: 0,
        updatedAt: new Date().toISOString(),
      }, {
        headers: { "Cache-Control": "public, s-maxage=60" },
      })), psRequest, psProtection);
    }

    const result = await fetchCricketScores(false, tenantKey);

    return screenPatchstackResponse((NextResponse.json({
      enabled: result.enabled,
      provider: result.provider,
      count: result.matches.length,
      matches: result.matches,
      cached: result.cached,
      updatedAt: new Date().toISOString(),
    }, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    })), psRequest, psProtection);
  } catch (error: any) {
    return screenPatchstackResponse((NextResponse.json({
      enabled: false,
      error: error?.message || "Failed to retrieve cricket scores",
      matches: [],
      count: 0,
      updatedAt: new Date().toISOString(),
    }, { status: 500 })), psRequest, psProtection);
  }
}
