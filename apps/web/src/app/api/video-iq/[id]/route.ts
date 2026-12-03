
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { chosenSchema } from "@/lib/video-iq/chosen";
import { scoresForRow } from "@/lib/video-iq/scores";

// GET   /api/video-iq/[id]            → the run
// PATCH /api/video-iq/[id] { chosen } → store the editor's choice (validated)

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth();
  if (isAuthError(auth)) return screenPatchstackResponse((auth), _req, psProtection);
  const { id } = await ctx.params;
  const tenantId = auth.user.tenantId ?? null;
  const row = await prisma.videoOptimization.findUnique({ where: { id } });
  if (!row || row.tenantId !== tenantId) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
  return screenPatchstackResponse((NextResponse.json(row)), _req, psProtection);
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(auth)) return screenPatchstackResponse((auth), req, psProtection);
  try {
    const { id } = await ctx.params;
    const tenantId = auth.user.tenantId ?? null;
    const row = await prisma.videoOptimization.findUnique({ where: { id }, select: { id: true, tenantId: true, status: true, chosen: true, suggestions: true, scores: true, breaking: true } });
    if (!row || row.tenantId !== tenantId) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    if (!["READY", "APPROVED", "FAILED"].includes(row.status)) {
      return screenPatchstackResponse((NextResponse.json({ error: `cannot edit a run in status ${row.status}` }, { status: 409 })), req, psProtection);
    }
    const body = await req.json().catch(() => ({}));
    // Keep an existing admin override; the editor cannot set one through PATCH.
    const existingOverride = (row.chosen as { override?: unknown } | null)?.override;
    const parsed = chosenSchema.safeParse({ ...(body.chosen ?? {}), override: existingOverride });
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid choice", issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 })), req, psProtection);
    }
    // Optional visibility change (public | private | scheduled + publishAt ≥ 5 min ahead).
    const vis = body.visibility as string | undefined;
    const visData: Record<string, unknown> = {};
    if (vis) {
      if (!["public", "private", "scheduled"].includes(vis)) return screenPatchstackResponse((NextResponse.json({ error: "visibility must be public, private or scheduled" }, { status: 400 })), req, psProtection);
      const at = vis === "scheduled" ? Date.parse(String(body.publishAt ?? "")) : NaN;
      if (vis === "scheduled" && (!Number.isFinite(at) || at < Date.now() + 5 * 60_000)) {
        return screenPatchstackResponse((NextResponse.json({ error: "scheduled time must be at least 5 minutes in the future" }, { status: 400 })), req, psProtection);
      }
      visData.visibility = vis;
      visData.publishAt = vis === "scheduled" ? new Date(at) : null;
    }
    const updated = await prisma.videoOptimization.update({
      where: { id },
      // The scorecard follows the saved choice, not the model's best title.
      data: { chosen: parsed.data, ...(row.suggestions ? { scores: scoresForRow({ ...row, chosen: parsed.data }) } : {}), ...visData, ...(row.status === "APPROVED" ? { status: "READY" } : {}) },
    });
    return screenPatchstackResponse((NextResponse.json(updated)), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
