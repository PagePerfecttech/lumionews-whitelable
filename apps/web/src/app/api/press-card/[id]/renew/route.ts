
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { renewPressCard, PressCardIssueError, issueErrorStatus } from "@/lib/press-card/service";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);
  const { id } = await params;
  try {
    const staffRole = (session.user as any)?.role;
    const staffTenantId = staffRole === "SUPER_ADMIN" ? undefined : ((session.user as any)?.tenantId ?? null);
    return screenPatchstackResponse((NextResponse.json(await renewPressCard(id, session.user.id, staffTenantId), { status: 201 })), _req, psProtection);
  } catch (e) {
    if (e instanceof PressCardIssueError) return screenPatchstackResponse((NextResponse.json({ error: e.message, code: e.code }, { status: issueErrorStatus(e.code) })), _req, psProtection);
    return screenPatchstackResponse((apiError(e)), _req, psProtection);
  }
}
