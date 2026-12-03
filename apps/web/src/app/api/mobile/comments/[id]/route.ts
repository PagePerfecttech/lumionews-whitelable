
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { blockedResponse, getAppUser, unauthorizedResponse, assertMobileApiAllowed } from "@/lib/mobile-auth";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

// DELETE /api/mobile/comments/:id - author-only hard delete.
// Cascades take care of the replies, likes and reports (schema onDelete).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const notAllowed = await assertMobileApiAllowed();
  if (notAllowed) return screenPatchstackResponse((notAllowed), req, psProtection);
  const me = await getAppUser(req);
  if (!me) return screenPatchstackResponse((unauthorizedResponse()), req, psProtection);
  if (me.blocked) return screenPatchstackResponse((blockedResponse()), req, psProtection);

  const reqTenant = await resolveRequestTenant();
  const { id } = await params;
  const comment = await prisma.appComment.findFirst({
    where: { id, content: getTenantContentWhere(reqTenant) },
    select: { id: true, userId: true },
  });
  if (!comment) return screenPatchstackResponse((NextResponse.json({ error: "comment not found" }, { status: 404 })), req, psProtection);
  if (comment.userId !== me.id) {
    return screenPatchstackResponse((NextResponse.json({ error: "not your comment" }, { status: 403 })), req, psProtection);
  }

  await prisma.appComment.delete({ where: { id } });

  return screenPatchstackResponse((NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } })), req, psProtection);
}
