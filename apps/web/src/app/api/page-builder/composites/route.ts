
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// Page Builder (Spec #2) - composite blocks collection endpoint.
//   GET  → list (any session)
//   POST → create (ADMIN, EDITOR) - body: { name, slug?, description?, blocks? }
//          blocks defaults to [] if omitted; the visual editor (F1) populates it.

import { NextRequest, NextResponse } from "next/server";
import { prisma, compositeBlocksSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const rows = await prisma.compositeBlock.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
      orderBy: { updatedAt: "desc" },
      include: { createdBy: { select: { name: true } } },
    });
    return screenPatchstackResponse((NextResponse.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        blockCount: Array.isArray(r.blocks) ? (r.blocks as unknown[]).length : 0,
        createdBy: r.createdBy?.name || "-",
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
    )), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) return screenPatchstackResponse((NextResponse.json({ error: "Name is required" }, { status: 400 })), req, psProtection);
    const slug = (body.slug ? String(body.slug) : slugify(name)) || `composite-${Date.now()}`;

    if (await prisma.compositeBlock.findFirst({ where: { slug, tenantId }, select: { id: true } })) {
      return screenPatchstackResponse((NextResponse.json({ error: `Slug "${slug}" is already in use` }, { status: 409 })), req, psProtection);
    }

    let blocks: unknown[] = [];
    if (Array.isArray(body.blocks)) {
      const parsed = compositeBlocksSchema.safeParse(body.blocks);
      if (!parsed.success) {
        return screenPatchstackResponse((NextResponse.json(
          { error: "Invalid blocks payload", details: parsed.error.flatten() },
          { status: 400 },
        )), req, psProtection);
      }
      blocks = parsed.data;
    }

    const c = await prisma.compositeBlock.create({
      data: {
        name,
        slug,
        description: body.description ? String(body.description) : null,
        blocks: blocks as object,
        createdById: session.user.id,
        tenantId,
      },
    });
    return screenPatchstackResponse((NextResponse.json(c, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
