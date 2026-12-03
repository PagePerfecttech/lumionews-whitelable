
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Visual page (GrapesJS) - save draft (projectData + exported html/css) and
// optionally publish. The editor calls this on Save / Publish.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const db = prisma as unknown as {
  visualPage: {
    findFirst: (a: unknown) => Promise<{ id: string } | null>;
    update: (a: unknown) => Promise<{ updatedAt: Date }>;
    delete: (a: unknown) => Promise<unknown>;
  };
};

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await db.visualPage.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: Record<string, unknown> = {};
    if (body?.projectData !== undefined) data.projectData = body.projectData;
    if (typeof body?.html === "string") data.html = body.html;
    if (typeof body?.css === "string") data.css = body.css;
    // `publish` accepts a boolean: true → publish (stamp publishedAt),
    // false → unpublish (clear it). Backward compatible with the old truthy use.
    if (typeof body?.publish === "boolean") {
      data.isPublished = body.publish;
      data.publishedAt = body.publish ? new Date() : null;
    } else if (body?.publish) {
      data.isPublished = true;
      data.publishedAt = new Date();
    }
    const page = await db.visualPage.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json({ ok: true, updatedAt: page.updatedAt })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await db.visualPage.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _req, psProtection);
    await db.visualPage.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), _req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
