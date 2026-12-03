
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// POST /api/menu-builder/menus/[location]/publish - promote draft → live
// (Spec #3 D1). Snapshots a MenuVersion before promoting, invalidates the
// web cache via revalidateTag('menu').
import { NextRequest, NextResponse } from "next/server";
import { prisma, MenuLocation, safeValidateMenuItems, Prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { revalidateTenantCache } from "@/lib/revalidate-web";
import { menuTag } from "@/lib/cache-utils";

function parseLocation(slug: string): MenuLocation | null {
  const upper = slug.toUpperCase();
  if (upper === "HEADER" || upper === "FOOTER" || upper === "MOBILE") return upper as MenuLocation;
  return null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ location: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { location: slug } = await params;
    const location = parseLocation(slug);
    if (!location) return screenPatchstackResponse((NextResponse.json({ error: "Invalid location" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const menu = await prisma.menu.findFirst({ where: { location, tenantId } });
    if (!menu) return screenPatchstackResponse((NextResponse.json({ error: "Menu not found" }, { status: 404 })), req, psProtection);

    const itemsToPublish = menu.draftItems ?? menu.items;
    const validated = safeValidateMenuItems(itemsToPublish);
    if (!validated.success) {
      return screenPatchstackResponse((NextResponse.json({
        error: "Cannot publish: draft items fail validation",
        fieldErrors: validated.error.flatten().fieldErrors,
      }, { status: 400 })), req, psProtection);
    }

    await prisma.menuVersion.create({
      data: {
        menuId: menu.id,
        items: menu.items as any,
        editedById: session.user.id,
        editNote: null,
      },
    });

    const updated = await prisma.menu.update({
      where: { id: menu.id },
      data: {
        items: validated.data as any,
        draftItems: Prisma.DbNull,
        isPublished: true,
        publishedAt: new Date(),
      },
    });

    revalidateTenantCache({
      tenantSlug,
      tags: ["menu", menuTag(tenantSlug)],
    });

    return screenPatchstackResponse((NextResponse.json({ ok: true, publishedAt: updated.publishedAt })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
