
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { createSnapshot } from "@/lib/epaper/snapshots";

// POST /api/epaper/pages
// Body: { editionId, templateSlug, insertAfter?: pageNumber, label? }
// Inserts a new page seeded from a template at the given position. Pages at or
// after the insertion point get their pageNumber bumped by 1 (temp-negative
// scratch trick keeps the [editionId,pageNumber] unique constraint happy).
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const { editionId, templateSlug, insertAfter, label, blank } = body as {
      editionId: string; templateSlug?: string; insertAfter?: number | null; label?: string; blank?: boolean;
    };
    if (!editionId) {
      return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);
    }
    const userRole = (session.user as any)?.role;
    const userTenantId: string | null = (session.user as any)?.tenantId ?? null;
    const editionCheck = await prisma.epaperEdition.findUnique({
      where: { id: editionId },
      select: { id: true, tenantId: true },
    });
    if (!editionCheck) {
      return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    }
    if (userRole !== "SUPER_ADMIN" && editionCheck.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }
    let template: { slug: string; layout: unknown; defaultLabel?: string | null; name: string } | null = null;
    if (blank) {
      template = { slug: "blank", layout: { blocks: [] }, defaultLabel: "Blank page", name: "Blank page" };
    } else {
      if (!templateSlug) return screenPatchstackResponse((NextResponse.json({ error: "templateSlug or blank:true required" }, { status: 400 })), req, psProtection);
      template = await prisma.epaperTemplate.findFirst({
        where: { slug: templateSlug, tenantId: editionCheck.tenantId ?? null },
      }) || await prisma.epaperTemplate.findFirst({
        where: { slug: templateSlug, tenantId: null },
      });
      if (!template) return screenPatchstackResponse((NextResponse.json({ error: "Template not found" }, { status: 404 })), req, psProtection);
    }

    await createSnapshot(editionId, "manual", { note: "Auto: before page insert", snappedById: session.user.id });

    const existing = await prisma.epaperPage.findMany({
      where: { editionId },
      orderBy: { pageNumber: "asc" },
      select: { id: true, pageNumber: true },
    });
    const insertAt = typeof insertAfter === "number" ? insertAfter + 1 : existing.length + 1;

    // Shift downstream pages up by 1 - write to temp negative slot first to
    // dodge the unique constraint.
    const downstream = existing.filter((p) => p.pageNumber >= insertAt);
    for (const p of downstream) {
      await prisma.epaperPage.update({ where: { id: p.id }, data: { pageNumber: -p.pageNumber } });
    }
    for (const p of downstream) {
      await prisma.epaperPage.update({ where: { id: p.id }, data: { pageNumber: p.pageNumber + 1 } });
    }

    const page = await prisma.epaperPage.create({
      data: {
        editionId,
        pageNumber: insertAt,
        label: label || template.defaultLabel || template.name,
        templateSlug: template.slug,
        layout: template.layout as any,
        imageUrl: "",
      },
    });
    await prisma.epaperEdition.update({
      where: { id: editionId },
      data: { pageCount: { increment: 1 }, status: "draft" },
    });
    return screenPatchstackResponse((NextResponse.json(page, { status: 201 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

// PATCH /api/epaper/pages
// Body: { editionId, order: pageId[] }
// Bulk-reorder: array order becomes the new pageNumber sequence (1..N).
export async function PATCH(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const { editionId, order } = body as { editionId: string; order: string[] };
    if (!editionId || !Array.isArray(order) || order.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "editionId + order required" }, { status: 400 })), req, psProtection);
    }

    const editionCheck = await prisma.epaperEdition.findUnique({
      where: { id: editionId },
      select: { id: true, tenantId: true },
    });
    if (!editionCheck) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    if (userRole !== "SUPER_ADMIN" && editionCheck.tenantId !== userTenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Forbidden: cross-tenant access denied" }, { status: 403 })), req, psProtection);
    }

    await createSnapshot(editionId, "manual", { note: "Auto: before page reorder", snappedById: session.user.id });

    // Two-pass to dodge unique constraint.
    for (let i = 0; i < order.length; i++) {
      await prisma.epaperPage.update({ where: { id: order[i] }, data: { pageNumber: -(i + 1) } });
    }
    for (let i = 0; i < order.length; i++) {
      await prisma.epaperPage.update({ where: { id: order[i] }, data: { pageNumber: i + 1 } });
    }
    return screenPatchstackResponse((NextResponse.json({ ok: true })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
