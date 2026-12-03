
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { enrichKeywords } from "@/lib/video-iq/keywords";
import { buildDfs } from "@/lib/video-iq/deps";
import { repriceRun } from "@/lib/video-iq/reprice";

// POST /api/video-iq/[id]/reprice
// Re-prices the run's keyword terms with DataForSEO (for runs analysed while
// the IP was not whitelisted) and re-scores the row. Spends DataForSEO
// credit, no YouTube quota.
type Ctx = { params: Promise<{ id: string }> };
export const maxDuration = 60;

export async function POST(_req: NextRequest, ctx: Ctx) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(auth)) return screenPatchstackResponse((auth), _req, psProtection);
  try {
    const { id } = await ctx.params;
    const tenantId = auth.user.tenantId ?? null;
    const row = await prisma.videoOptimization.findUnique({ where: { id } });
    if (!row || row.tenantId !== tenantId) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    if (!["READY", "APPROVED", "APPLIED"].includes(row.status)) return screenPatchstackResponse((NextResponse.json({ error: `run is ${row.status}; wait for READY` }, { status: 409 })), _req, psProtection);
    const dfs = buildDfs();
    if (!dfs) return screenPatchstackResponse((NextResponse.json({ error: "DataForSEO is not configured on this server" }, { status: 503 })), _req, psProtection);
    const r = await repriceRun(row, { prisma, enrichKeywords, dfs });
    return screenPatchstackResponse((NextResponse.json(r)), _req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
