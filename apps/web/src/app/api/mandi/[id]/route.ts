
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// PATCH /api/mandi/[id] - edit fields on an existing price row.
// Accepts any subset of { active, price, change } in the body. Used by the
// admin mandi page for:
//   - Eye-icon toggle (active flip → public site hide/show)
//   - Pencil-icon inline edit (price + change correction)
//   - Bulk Activate / Deactivate toolbar buttons (each row hits this in
//     parallel, mirroring how /review fans out bulk actions).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.mandiPrice.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Mandi price not found" }, { status: 404 })), req, psProtection);
    const body = await req.json();
    const data: { active?: boolean; price?: number; change?: number } = {};

    if (typeof body.active === "boolean") data.active = body.active;

    if (body.price !== undefined) {
      const p = Number(body.price);
      if (!Number.isFinite(p) || p <= 0) {
        return screenPatchstackResponse((NextResponse.json({ error: "Price must be a positive number" }, { status: 400 })), req, psProtection);
      }
      data.price = p;
    }

    if (body.change !== undefined) {
      const c = Number(body.change);
      if (!Number.isFinite(c)) {
        return screenPatchstackResponse((NextResponse.json({ error: "Change must be a number" }, { status: 400 })), req, psProtection);
      }
      data.change = c;
    }

    if (Object.keys(data).length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "No editable fields provided" }, { status: 400 })), req, psProtection);
    }

    const updated = await prisma.mandiPrice.update({ where: { id }, data });
    return screenPatchstackResponse((NextResponse.json(updated)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// DELETE /api/mandi/[id] - permanent removal. Editors can deactivate (PATCH
// active: false) for hiding; only ADMINs can hard-delete a row.
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const owner = await prisma.mandiPrice.findFirst({
      where: { id, ...(tenantId ? { tenantId } : { tenantId: null }) },
      select: { id: true },
    });
    if (!owner) return screenPatchstackResponse((NextResponse.json({ error: "Mandi price not found" }, { status: 404 })), _, psProtection);
    await prisma.mandiPrice.delete({ where: { id } });
    return screenPatchstackResponse((NextResponse.json({ success: true })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}
