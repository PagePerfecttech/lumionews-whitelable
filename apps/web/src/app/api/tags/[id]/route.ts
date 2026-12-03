
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";

const TAG_KINDS = ["PERSON", "PARTY", "ORG", "SCHEME", "EVENT", "FILM", "PLACE", "OTHER"] as const;

// PATCH /api/tags/[id] - currently only supports re-classifying `kind`.
// Used by the topic-candidate review queue's editable Kind column
// (apps/admin/src/app/(dashboard)/tags/review) so an editor can correct
// the seeding script's provisional PERSON/PARTY/ORG/... guess before
// approving.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const body = await req.json().catch(() => ({}));
    const { kind } = body as { kind?: string };
    if (!kind || !TAG_KINDS.includes(kind as (typeof TAG_KINDS)[number])) {
      return screenPatchstackResponse((NextResponse.json({ error: `kind must be one of ${TAG_KINDS.join(", ")}` }, { status: 400 })), req, psProtection);
    }
    const existing = await prisma.tag.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    const updated = await prisma.tag.update({
      where: { id },
      data: { kind: kind as (typeof TAG_KINDS)[number] },
    });
    return screenPatchstackResponse((NextResponse.json({ tag: updated })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// DELETE /api/tags/[id]
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
    const existing = await prisma.tag.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    await prisma.tag.delete({ where: { id } });
    await logAudit({
      action: "tag.delete",
      resource: "tag",
      resourceId: id,
      meta: { name: existing.name, slug: existing.slug },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });
    return screenPatchstackResponse((NextResponse.json({ ok: true })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
