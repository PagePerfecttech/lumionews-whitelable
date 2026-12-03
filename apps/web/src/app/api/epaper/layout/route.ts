
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/epaper/layout?date= - edition layout + titles of referenced articles
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  const sp = new URL(req.url).searchParams;
  const dateParam = sp.get("date");
  if (!dateParam) return screenPatchstackResponse((NextResponse.json({ error: "date required" }, { status: 400 })), req, psProtection);
  const editionKey = sp.get("edition") || "main";
  const editionDate = new Date(dateParam);
  editionDate.setHours(0, 0, 0, 0);

  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
    const edition = await prisma.epaperEdition.findFirst({
      where: { date: editionDate, edition: editionKey, ...tenantWhere },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);

    // Resolve referenced article titles for the editor display
    const layout = (edition.layout as any) || { pages: [] };
    const ids = new Set<string>();
    for (const p of layout.pages || []) {
      if (p.slots?.lead) ids.add(p.slots.lead);
      [...(p.slots?.majors || []), ...(p.slots?.secondary || []), ...(p.slots?.briefs || [])].forEach((id: string) => ids.add(id));
    }
    const arts = await prisma.content.findMany({
      where: { type: "ARTICLE", id: { in: [...ids] }, ...tenantWhere },
      select: { id: true, title: true, category: { select: { name: true } } },
    });
    const titles: Record<string, { title: string; category: string }> = {};
    arts.forEach((a) => (titles[a.id] = { title: a.title, category: a.category?.name || "" }));

    return screenPatchstackResponse((NextResponse.json({ status: edition.status, layout, titles })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// PUT /api/epaper/layout?date= - save edited layout
export async function PUT(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  const sp = new URL(req.url).searchParams;
  const dateParam = sp.get("date");
  if (!dateParam) return screenPatchstackResponse((NextResponse.json({ error: "date required" }, { status: 400 })), req, psProtection);
  const editionKey = sp.get("edition") || "main";
  const editionDate = new Date(dateParam);
  editionDate.setHours(0, 0, 0, 0);

  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    if (!body.pages || !Array.isArray(body.pages)) {
      return screenPatchstackResponse((NextResponse.json({ error: "pages array required" }, { status: 400 })), req, psProtection);
    }
    const existing = await prisma.epaperEdition.findFirst({
      where: { date: editionDate, edition: editionKey, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    await prisma.epaperEdition.update({
      where: { id: existing.id },
      data: { layout: { pages: body.pages } as any, status: "draft" },
    });
    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
