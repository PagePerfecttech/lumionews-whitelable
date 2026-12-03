
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { heartbeat, getPresence, subscribe } from "@/lib/epaper/presence";

// POST /api/epaper/edition/[id]/presence - body { pageId? }
// Sent as a periodic heartbeat from the editor (every 10 s) + on page change.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    const body = await req.json().catch(() => ({}));
    heartbeat(id, session.user.id, session.user.name || session.user.email || "Editor", body?.pageId || null);
    return screenPatchstackResponse((NextResponse.json({ peers: getPresence(id) })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}

// GET /api/epaper/edition/[id]/presence - Server-Sent Events stream that
// pushes a fresh presence snapshot every time a peer heartbeats.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  const { id } = await params;
  const tenantId: string | null = (session.user as any)?.tenantId ?? null;
  const edition = await prisma.epaperEdition.findFirst({
    where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true },
  });
  if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);

  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder();
      const send = (payload: unknown) => {
        controller.enqueue(enc.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };
      // Initial snapshot
      send(getPresence(id));
      const unsubscribe = subscribe(id, (peers) => send(peers));
      // Keep-alive every 25 s so proxies don't kill the connection
      const ka = setInterval(() => controller.enqueue(enc.encode(": ka\n\n")), 25_000);
      req.signal.addEventListener("abort", () => {
        clearInterval(ka);
        unsubscribe();
        try { controller.close(); } catch {}
      });
    },
  });
  return screenPatchstackResponse((new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
    },
  })), req, psProtection);
}
