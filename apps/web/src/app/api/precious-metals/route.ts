
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// GET /api/precious-metals
// Returns the most recent active + inactive rows so the admin page can
// render Active / Inactive / All views off one fetch. The public ticker
// in apps/web filters to active itself.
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
    const rates = await prisma.preciousMetalRate.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
      orderBy: [{ date: "desc" }, { city: "asc" }, { metal: "asc" }, { purity: "asc" }],
      take: 250,
    });
    return screenPatchstackResponse((NextResponse.json(rates)), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}

// POST /api/precious-metals
// Creates a new rate row. The /gold-rate page + the homepage ticker read
// the latest row per (city, metal, purity), so adding a new row supersedes
// the previous one for that combination on the next request.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const b = await req.json();
    if (!b.city || typeof b.city !== "string") {
      return screenPatchstackResponse((NextResponse.json({ error: "City is required" }, { status: 400 })), req, psProtection);
    }
    if (b.metal !== "GOLD" && b.metal !== "SILVER" && b.metal !== "PLATINUM") {
      return screenPatchstackResponse((NextResponse.json({ error: "Metal must be GOLD, SILVER or PLATINUM" }, { status: 400 })), req, psProtection);
    }
    const price = Number(b.pricePerGram);
    if (!Number.isFinite(price) || price <= 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "pricePerGram must be a positive number" }, { status: 400 })), req, psProtection);
    }
    // Gold rows require a purity (22K/24K). Silver typically has no purity.
    if (b.metal === "GOLD" && !b.purity) {
      return screenPatchstackResponse((NextResponse.json({ error: "Gold rows require a purity (22K or 24K)" }, { status: 400 })), req, psProtection);
    }
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const created = await prisma.preciousMetalRate.create({
      data: {
        city: b.city.trim(),
        cityTe: b.cityTe ? String(b.cityTe).trim() : null,
        metal: b.metal,
        purity: b.purity ? String(b.purity).trim() : null,
        pricePerGram: price,
        unit: b.unit || "per gram",
        source: b.source ? String(b.source).trim() : null,
        active: b.active === undefined ? true : !!b.active,
        tenantId,
      },
    });
    return screenPatchstackResponse((NextResponse.json(created, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
