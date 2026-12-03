
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, Prisma } from "@rayalaseema/db";
import { blockedResponse, getAppUser, unauthorizedResponse, assertMobileApiAllowed } from "@/lib/mobile-auth";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
  const owned = await prisma.appComment.findFirst({
    where: { id, content: getTenantContentWhere(reqTenant) },
    select: { id: true },
  });
  if (!owned) return screenPatchstackResponse((NextResponse.json({ error: "comment not found" }, { status: 404 })), req, psProtection);
  const key = { commentId_userId: { commentId: id, userId: me.id } };

  let result: { liked: boolean; likeCount: number } | null;
  try {
    result = await toggle(id, me.id, key);
  } catch (err) {
    // Read-committed still lets two simultaneous taps both decide "not liked
    // yet" (P2002 on insert) or both decide "liked" (P2025 on delete). Either
    // way the user's intent is already recorded, so answer idempotently with
    // the committed state instead of a 500.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      (err.code === "P2002" || err.code === "P2025")
    ) {
      const [like, comment] = await Promise.all([
        prisma.appCommentLike.findUnique({ where: key, select: { commentId: true } }),
        prisma.appComment.findUnique({ where: { id }, select: { likeCount: true } }),
      ]);
      if (!comment) return screenPatchstackResponse((NextResponse.json({ error: "comment not found" }, { status: 404 })), req, psProtection);
      return screenPatchstackResponse((NextResponse.json(
        { liked: !!like, likeCount: Math.max(comment.likeCount, 0) },
        { headers: { "Cache-Control": "no-store" } },
      )), req, psProtection);
    }
    throw err;
  }

  if (!result) return screenPatchstackResponse((NextResponse.json({ error: "comment not found" }, { status: 404 })), req, psProtection);

  return screenPatchstackResponse((NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })), req, psProtection);
}

type LikeKey = { commentId_userId: { commentId: string; userId: string } };

function toggle(id: string, userId: string, key: LikeKey) {
  return prisma.$transaction(async (tx) => {
    const comment = await tx.appComment.findUnique({
      where: { id },
      select: { id: true, hidden: true },
    });
    if (!comment || comment.hidden) return null;

    const existing = await tx.appCommentLike.findUnique({
      where: key,
      select: { commentId: true },
    });

    if (existing) {
      await tx.appCommentLike.delete({ where: key });
      const updated = await tx.appComment.update({
        where: { id },
        data: { likeCount: { decrement: 1 } },
        select: { likeCount: true },
      });
      return { liked: false, likeCount: Math.max(updated.likeCount, 0) };
    }

    await tx.appCommentLike.create({ data: { commentId: id, userId } });
    const updated = await tx.appComment.update({
      where: { id },
      data: { likeCount: { increment: 1 } },
      select: { likeCount: true },
    });
    return { liked: true, likeCount: Math.max(updated.likeCount, 0) };
  });
}
