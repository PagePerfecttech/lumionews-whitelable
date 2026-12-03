
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// POST /api/upload/video-sas/finalize { blobUrl, contentId?, role?, sizeBytes?, mimeType? }
//
// Companion to POST /api/upload/video-sas - that issues a short-lived
// write-only SAS so the browser can stream a video file directly to
// Azure Blob without going through the Next server (videos are too
// large to route through here). After the client's PUT succeeds, it
// calls this finalize endpoint so the SharePoint mirror can be queued
// with the right article context + role. Without this, videos would
// land in Azure Blob but never make it into SP / MediaMirror.
//
// We don't re-verify the upload - the blob URL is the source of truth
// and queueMirror() fetches it back when running the mirror task.

import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { queueMirror, type MirrorRole } from "@/lib/sharepoint";
import { isUrlSafeToFetch } from "@/lib/ssrf-guard";

const VALID_VIDEO_ROLES = new Set<MirrorRole>(["video", "thumb"]);

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json();
    const { blobUrl, contentId, role, sizeBytes, mimeType } = body as {
      blobUrl?: string;
      contentId?: string;
      role?: string;
      sizeBytes?: number;
      mimeType?: string;
    };
    if (!blobUrl || typeof blobUrl !== "string") {
      return screenPatchstackResponse((NextResponse.json({ error: "blobUrl required" }, { status: 400 })), req, psProtection);
    }
    const urlCheck = await isUrlSafeToFetch(blobUrl);
    if (!urlCheck.safe) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid or disallowed blobUrl" }, { status: 400 })), req, psProtection);
    }
    try {
      const parsedBlob = new URL(blobUrl);
      if (parsedBlob.protocol !== "https:" && process.env.NODE_ENV === "production") {
        return screenPatchstackResponse((NextResponse.json({ error: "blobUrl must use HTTPS" }, { status: 400 })), req, psProtection);
      }
    } catch {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid blobUrl" }, { status: 400 })), req, psProtection);
    }
    const safeRole: MirrorRole = VALID_VIDEO_ROLES.has(role as MirrorRole)
      ? (role as MirrorRole)
      : "video";

    const userTenantId = (session.user as any)?.tenantId ?? null;
    const result = await queueMirror({
      blobUrl,
      contentId: typeof contentId === "string" ? contentId : null,
      role: safeRole,
      mimeType: mimeType || "video/mp4",
      sizeBytes: typeof sizeBytes === "number" ? sizeBytes : 0,
      tenantId: userTenantId,
    });

    return screenPatchstackResponse((NextResponse.json({ ok: true, mirrorId: result?.id || null })), req, psProtection);
  } catch (e: any) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
