
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { getMarketData } from "@/lib/market-data";

export const dynamic = "force-dynamic";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const data = await getMarketData();
  if (!data) return screenPatchstackResponse((NextResponse.json({ error: "unavailable" }, { status: 503 })), psRequest, psProtection);
  return screenPatchstackResponse((NextResponse.json(data, {
    headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
  })), psRequest, psProtection);
}
