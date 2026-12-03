
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
// PUT /api/menu-builder/menus/[location]/draft - save draftItems (Spec #3 D1).
import { NextRequest, NextResponse } from "next/server";
import { prisma, MenuLocation, safeValidateMenuItems } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

function parseLocation(slug: string): MenuLocation | null {
  const upper = slug.toUpperCase();
  if (upper === "HEADER" || upper === "FOOTER" || upper === "MOBILE") return upper as MenuLocation;
  return null;
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ location: string }> }) {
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
    const body = await req.json();
    const validated = safeValidateMenuItems(body.items);
    if (!validated.success) {
      return screenPatchstackResponse((NextResponse.json({
        error: "Invalid menu shape",
        fieldErrors: validated.error.flatten().fieldErrors,
      }, { status: 400 })), req, psProtection);
    }

    const existing = await prisma.menu.findFirst({
      where: { location, tenantId },
      select: { id: true },
    });
    const menu = existing
      ? await prisma.menu.update({
          where: { id: existing.id },
          data: { draftItems: validated.data as any },
        })
      : await prisma.menu.create({
          data: {
            location,
            tenantId,
            name: location,
            items: [],
            draftItems: validated.data as any,
            isPublished: false,
          },
        });
    return screenPatchstackResponse((NextResponse.json({ ok: true, updatedAt: menu.updatedAt })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
