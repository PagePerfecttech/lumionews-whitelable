
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, isAuthError, apiError, zodErrorResponse } from "@/lib/api-utils";
import { revokePressCard, PressCardIssueError, issueErrorStatus } from "@/lib/press-card/service";

const schema = z.object({ note: z.string().trim().min(3).max(200) }).strict();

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
  try {
    const staffRole = (session.user as any)?.role;
    const staffTenantId = staffRole === "SUPER_ADMIN" ? undefined : ((session.user as any)?.tenantId ?? null);
    return screenPatchstackResponse((NextResponse.json(await revokePressCard(id, parsed.data.note, staffTenantId))), req, psProtection);
  } catch (e) {
    if (e instanceof PressCardIssueError) return screenPatchstackResponse((NextResponse.json({ error: e.message, code: e.code }, { status: issueErrorStatus(e.code) })), req, psProtection);
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
