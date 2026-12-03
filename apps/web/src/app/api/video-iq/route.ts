
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { activeRunExists } from "@/lib/video-iq/worker";

// POST /api/video-iq { contentId }  → queue an optimisation run for a VIDEO/REEL
// GET  /api/video-iq?contentId=     → latest run for that content (204 when none)

const YT_ID = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
const BLOB_HOST = /\.blob\.core\.windows\.net\//;

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(auth)) return screenPatchstackResponse((auth), req, psProtection);
  try {
    const body = await req.json().catch(() => ({}));
    const contentId = typeof body.contentId === "string" ? body.contentId : "";
    if (!contentId) return screenPatchstackResponse((NextResponse.json({ error: "contentId required" }, { status: 400 })), req, psProtection);

    const tenantId = auth.user.tenantId ?? null;
    const c = await prisma.content.findUnique({ where: { id: contentId }, select: { id: true, type: true, payload: true, tenantId: true } });
    if (!c || (tenantId ? c.tenantId !== tenantId : c.tenantId !== null) || (c.type !== "VIDEO" && c.type !== "REEL")) {
      return screenPatchstackResponse((NextResponse.json({ error: "content is not a video" }, { status: 400 })), req, psProtection);
    }
    const p = (c.payload ?? {}) as Record<string, unknown>;
    const url = String(p.videoUrl || p.clipUrl || "");
    const videoId: string | null = typeof p.videoId === "string" ? p.videoId : (url.match(YT_ID)?.[1] ?? null);
    const source = videoId ? "YOUTUBE" : "BLOB";
    if (source === "BLOB" && !BLOB_HOST.test(url)) {
      return screenPatchstackResponse((NextResponse.json({ error: "video must be uploaded to blob storage or be a YouTube URL" }, { status: 400 })), req, psProtection);
    }

    const active = await activeRunExists(prisma, contentId);
    if (active) {
      return screenPatchstackResponse((NextResponse.json({ error: `a run is already in progress (${active.status.toLowerCase()}); wait for it to finish`, id: active.id }, { status: 409 })), req, psProtection);
    }

    const row = await prisma.videoOptimization.create({
      data: { contentId, source, blobUrl: source === "BLOB" ? url : null, videoId, createdById: auth.user.id, tenantId },
    });
    await logAudit({ action: "video_iq.queue", resource: "content", resourceId: contentId, meta: { runId: row.id, source }, actor: auth.user, req });
    return screenPatchstackResponse((NextResponse.json({ id: row.id, status: row.status }, { status: 201 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const auth = await requireAuth();
  if (isAuthError(auth)) return screenPatchstackResponse((auth), req, psProtection);
  const contentId = req.nextUrl.searchParams.get("contentId") || "";
  if (!contentId) return screenPatchstackResponse((NextResponse.json({ error: "contentId required" }, { status: 400 })), req, psProtection);
  const tenantWhere = auth.user.tenantId ? { tenantId: auth.user.tenantId } : { tenantId: null };
  const row = await prisma.videoOptimization.findFirst({ where: { ...tenantWhere, contentId }, orderBy: { createdAt: "desc" } });
  if (!row) return screenPatchstackResponse((new NextResponse(null, { status: 204 })), req, psProtection);
  return screenPatchstackResponse((NextResponse.json(row)), req, psProtection);
}
