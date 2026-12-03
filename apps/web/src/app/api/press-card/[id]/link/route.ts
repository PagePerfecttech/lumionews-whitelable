
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, zodErrorResponse } from "@/lib/api-utils";
import { getUserPressCard } from "@/lib/press-card/service";
const schema = z.object({ userId: z.string().min(1) }).strict();
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return screenPatchstackResponse((zodErrorResponse(parsed.error)), req, psProtection);
  const staffRole = (session.user as any)?.role;
  const staffTenantId = (session.user as any)?.tenantId ?? null;
  const card = await prisma.pressCard.findUnique({ where: { id }, select: { userId: true, tenantId: true } });
  if (!card) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
  if (staffRole !== "SUPER_ADMIN" && card.tenantId !== staffTenantId) {
    return screenPatchstackResponse((NextResponse.json({ error: "Forbidden" }, { status: 403 })), req, psProtection);
  }
  if (card.userId) return screenPatchstackResponse((NextResponse.json({ error: "Card already linked" }, { status: 409 })), req, psProtection);
  const user = await prisma.user.findUnique({ where: { id: parsed.data.userId }, select: { active: true, tenantId: true } });
  if (!user || !user.active) return screenPatchstackResponse((NextResponse.json({ error: "User not found" }, { status: 404 })), req, psProtection);
  if (staffRole !== "SUPER_ADMIN" && user.tenantId !== staffTenantId) {
    return screenPatchstackResponse((NextResponse.json({ error: "Forbidden" }, { status: 403 })), req, psProtection);
  }
  const current = await getUserPressCard(parsed.data.userId);
  if (current?.liveStatus === "ACTIVE") {
    return screenPatchstackResponse((NextResponse.json({ error: "User already has an active card", code: "ALREADY_ACTIVE" }, { status: 409 })), req, psProtection);
  }
  await prisma.pressCard.update({ where: { id }, data: { userId: parsed.data.userId } });
  return screenPatchstackResponse((NextResponse.json({ ok: true })), req, psProtection);
}
