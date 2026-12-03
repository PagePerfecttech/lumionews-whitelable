
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { validateActiveSession } from "@/lib/session-guard";
import { resolveHolderId } from "@/lib/press-card/holder";
import { getPressCardById } from "@/lib/press-card/service";
import { renderPressCardPdf, PressCardRenderError } from "@/lib/press-card/render";
import { verifyDownloadToken } from "@/lib/press-card/download-token";
import { decideAccess } from "@/lib/press-card/access";

export const dynamic = "force-dynamic";

// Who may download: (1) a valid short-lived ?t= token for THIS card,
// (2) an ADMIN / EDITOR session, (3) the holder (bearer token from the app
// or reporter web session). Staff is checked before the holder because
// staff can always pull the PDF for records (never gated by liveStatus),
// while holders are blocked once their card is SEPARATED, REVOKED or
// EXPIRED. See access.ts for the unit-tested decision matrix this route
// just applies.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { id } = await params;
  const card = await getPressCardById(id);
  if (!card) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);

  const t = req.nextUrl.searchParams.get("t");
  const tokenCardId = t ? verifyDownloadToken(t) : null;
  const holderId = await resolveHolderId(req);
  const session = await auth();
  const sessionUid = (session?.user as any)?.id as string | undefined;
  const sessionState = sessionUid ? await validateActiveSession(sessionUid) : null;
  const role = sessionState?.status === "ok" && !sessionState.tenantSuspended ? sessionState.role : undefined;
  const staffTenantId = sessionState?.status === "ok" ? sessionState.tenantId : null;

  const decision = decideAccess({
    cardId: id,
    cardUserId: card.userId,
    liveStatus: card.liveStatus,
    tokenCardId,
    holderId,
    role,
    staffTenantId,
    cardTenantId: card.tenantId,
  });

  if (!decision.allowed) {
    if (decision.reason) {
      return screenPatchstackResponse((NextResponse.json({ error: `Card is ${decision.reason.toLowerCase()}; download is disabled`, code: decision.reason }, { status: 403 })), req, psProtection);
    }
    return screenPatchstackResponse((NextResponse.json({ error: "Forbidden" }, { status: 403 })), req, psProtection);
  }

  const data = { ...card, validFrom: new Date(`${card.validFrom}T00:00:00.000Z`), validTill: new Date(`${card.validTill}T00:00:00.000Z`) };
  let pdf: Buffer | null = null; let lastErr: unknown;
  for (let attempt = 0; attempt < 2 && !pdf; attempt++) {
    try { pdf = await renderPressCardPdf(data); } catch (e) { lastErr = e; }
  }
  if (!pdf) {
    console.error("[press-card] render failed", id, lastErr);
    const msg = lastErr instanceof PressCardRenderError && lastErr.code === "PHOTO_UNREACHABLE" ? "Card photo could not be loaded, try again" : "Card could not be rendered, try again";
    return screenPatchstackResponse((NextResponse.json({ error: msg }, { status: 503 })), req, psProtection);
  }
  return screenPatchstackResponse((new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="press-card-${card.cardNo.replace(/\//g, "-")}.pdf"`,
      "cache-control": "private, no-store",
    },
  })), req, psProtection);
}
