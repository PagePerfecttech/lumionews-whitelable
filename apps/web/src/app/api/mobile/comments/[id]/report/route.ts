
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { blockedResponse, getAppUser, unauthorizedResponse, assertMobileApiAllowed } from "@/lib/mobile-auth";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

const MAX_REASON = 500;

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

  let payload: unknown = null;
  try {
    payload = await req.json();
  } catch {
    // Reason is optional - an empty body is a valid report.
  }
  const raw = (payload as { reason?: unknown } | null)?.reason;
  const reason =
    typeof raw === "string" && raw.trim() ? raw.trim().slice(0, MAX_REASON) : null;

  const comment = await prisma.appComment.findFirst({
    where: { id, content: getTenantContentWhere(reqTenant) },
    select: { id: true },
  });
  if (!comment) return screenPatchstackResponse((NextResponse.json({ error: "comment not found" }, { status: 404 })), req, psProtection);

  await prisma.appCommentReport.upsert({
    where: { commentId_userId: { commentId: id, userId: me.id } },
    create: { commentId: id, userId: me.id, reason },
    update: { reason },
  });

  return screenPatchstackResponse((NextResponse.json({ reported: true }, { headers: { "Cache-Control": "no-store" } })), req, psProtection);
}
