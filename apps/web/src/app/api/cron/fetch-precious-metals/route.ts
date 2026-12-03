
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { fetchAndWritePreciousMetalRates } from "@/lib/jobs/fetch-precious-metals";
import { timingSafeBearerMatch } from "@/lib/timing-safe";

// POST /api/cron/fetch-precious-metals
//
// Daily job: pulls today's gold + silver spot from goldprice.org and writes
// per-city rows into PreciousMetalRate. Idempotent within a day - safe to
// run on overlapping schedules.
//
// Auth: Bearer <CRON_SECRET> env var. Set CRON_SECRET in production .env
// and configure an external scheduler (PM2 / systemd / cloud scheduler) to
// hit this once daily, e.g. 9:30 AM IST after IBJA publishes morning rates:
//   30 9 * * * curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" \
//     https://admin.rayalaseemanews.com/api/cron/fetch-precious-metals
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return screenPatchstackResponse((NextResponse.json({ error: "CRON_SECRET not configured on server" }, { status: 503 })), req, psProtection);
  }
  const auth = req.headers.get("authorization") || "";
  if (!timingSafeBearerMatch(auth, secret)) {
    return screenPatchstackResponse((NextResponse.json({ error: "Unauthorized" }, { status: 401 })), req, psProtection);
  }
  const result = await fetchAndWritePreciousMetalRates();
  if (!result.ok) return screenPatchstackResponse((NextResponse.json(result, { status: 502 })), req, psProtection);
  return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
}

// GET - lightweight diagnostics, no auth (returns nothing sensitive).
export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  return screenPatchstackResponse((NextResponse.json({
    description: "POST with Authorization: Bearer $CRON_SECRET to refresh per-city gold/silver from goldprice.org.",
  })), psRequest, psProtection);
}
