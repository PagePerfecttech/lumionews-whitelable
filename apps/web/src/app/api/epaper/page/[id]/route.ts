
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

interface Block {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  articleId?: string | null;
  locked?: boolean;
  content?: string;
  href?: string;
  targetPage?: number;
}

// PATCH /api/epaper/page/[id]
// Body shapes accepted:
//   - { blocks: Block[] }                           replace whole layout
//   - { setArticle: { blockId, articleId } }        swap a single block's article
//   - { setLocked:  { blockId, locked } }           flip lock flag
//
// All shapes accept an optional `expectedVersion: number` field. When present,
// the server compares it to the page's current `version` and returns 409 with
// the current version if they disagree - that's the conflict signal the
// editor uses to prompt a reload.
//
// On a successful write the response always includes the NEW `version` so the
// client can keep tracking it.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const body = await req.json();

    const page = await prisma.epaperPage.findUnique({
      where: { id },
      include: { edition: { select: { tenantId: true } } },
    });
    if (!page) return screenPatchstackResponse((NextResponse.json({ error: "Page not found" }, { status: 404 })), req, psProtection);

    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    if (userRole !== "SUPER_ADMIN" && page.edition.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }

    // Optimistic concurrency check. If the client passes `expectedVersion` and
    // it doesn't match the current row, refuse the write - somebody else has
    // edited the page since this client last read it.
    if (typeof body?.expectedVersion === "number" && body.expectedVersion !== page.version) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Conflict",
          code: "STALE_VERSION",
          message: `Page was edited by another user. Your version: ${body.expectedVersion}, current: ${page.version}.`,
          currentVersion: page.version,
        },
        { status: 409 },
      )), req, psProtection);
    }

    const layout = (page.layout as unknown as { coordSystem?: string; masterSlug?: string; columns?: number; blocks: Block[] }) ?? { blocks: [] };

    // v2 editor sends coordSystem + (optionally) masterSlug so we tag the
    // layout JSON and the renderer takes the mm-v2 path on next read.
    if (body?.coordSystem === "mm-v2" || body?.coordSystem === "grid-v1") {
      layout.coordSystem = body.coordSystem;
    }
    if (typeof body?.masterSlug === "string" || body?.masterSlug === null) {
      layout.masterSlug = body.masterSlug ?? undefined;
    }
    // Newspaper column preset (2..6): persisted on the layout so the column
    // guides + snapping survive a reload. Can be sent on its own.
    const hasColumns = typeof body?.columns === "number";
    if (hasColumns) {
      layout.columns = Math.max(1, Math.min(6, Math.round(body.columns)));
    }

    if (Array.isArray(body?.blocks)) {
      layout.blocks = body.blocks;
    } else if (body?.setArticle) {
      const { blockId, articleId } = body.setArticle as { blockId: string; articleId: string | null };
      const b = layout.blocks.find((x) => x.id === blockId);
      if (!b) return screenPatchstackResponse((NextResponse.json({ error: "Block not found" }, { status: 404 })), req, psProtection);
      b.articleId = articleId || undefined;
    } else if (body?.setLocked) {
      const { blockId, locked } = body.setLocked as { blockId: string; locked: boolean };
      const b = layout.blocks.find((x) => x.id === blockId);
      if (!b) return screenPatchstackResponse((NextResponse.json({ error: "Block not found" }, { status: 404 })), req, psProtection);
      b.locked = !!locked;
    } else if (!hasColumns) {
      return screenPatchstackResponse((NextResponse.json({ error: "Provide blocks | setArticle | setLocked | columns" }, { status: 400 })), req, psProtection);
    }

    // ATOMIC version-gated update: only succeeds if version still matches.
    // If two writes arrive simultaneously, the second will see version mismatch
    // and fail with 409, forcing the client to retry.
    const expectedVersion = typeof body?.expectedVersion === "number" ? body.expectedVersion : page.version;
    const updated = await prisma.epaperPage.updateMany({
      where: {
        id,
        version: expectedVersion, // Atomic gate - fails if version changed
      },
      data: {
        layout: layout as any,
        version: { increment: 1 },
      },
    });

    // Check if the update actually happened (count > 0) or was rejected due to version mismatch
    if (updated.count === 0) {
      // Version mismatch - fetch current version for client
      const current = await prisma.epaperPage.findUnique({ where: { id } });
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Conflict",
          code: "STALE_VERSION",
          message: `Page was edited by another user. Your version: ${expectedVersion}, current: ${current?.version}.`,
          currentVersion: current?.version,
        },
        { status: 409 },
      )), req, psProtection);
    }

    // Fetch updated page to return new version
    const result = await prisma.epaperPage.findUnique({ where: { id } });
    return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

// GET /api/epaper/page/[id] - full page with resolved article titles for the editor
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const page = await prisma.epaperPage.findUnique({
      where: { id },
      include: { edition: { select: { tenantId: true } } },
    });
    if (!page) return screenPatchstackResponse((NextResponse.json({ error: "Page not found" }, { status: 404 })), _, psProtection);

    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    if (userRole !== "SUPER_ADMIN" && page.edition.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), _, psProtection);
    }

    const layout = (page.layout as unknown as { blocks: Block[] }) ?? { blocks: [] };
    const ids = Array.from(new Set(layout.blocks.map((b) => b.articleId).filter((x): x is string => !!x)));
    const articles = ids.length
      ? await prisma.content.findMany({
          where: { type: "ARTICLE", id: { in: ids } },
          select: {
            id: true, slug: true, title: true, featuredImage: true,
            category: { select: { name: true, slug: true } },
            desk: { select: { name: true } },
          },
        })
      : [];

    return screenPatchstackResponse((NextResponse.json({ page, articles })), _, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _, psProtection);
  }
}
