
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "DEMO_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "CONVERTED",
  "REJECTED",
] as const;

const patchLeadSchema = z.object({
  id: z.string().min(1),
  status: z.enum(ALLOWED_STATUSES).optional(),
  notes: z.string().max(4000).optional().nullable(),
  followUpDate: z.string().optional().nullable(),
  convertedTenantId: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const status = req.nextUrl.searchParams.get("status")?.trim();
    const q = req.nextUrl.searchParams.get("q")?.trim();

    const leads = await prisma.lead.findMany({
      where: {
        ...(status && status !== "ALL" ? { status } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { organization: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return screenPatchstackResponse((NextResponse.json({ success: true, leads })), req, psProtection);
  } catch (err: any) {
    console.error("[Superadmin Leads GET Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}

export async function PATCH(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const raw = await req.json().catch(() => ({}));
    const parsed = patchLeadSchema.safeParse(raw);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Invalid lead update payload." }, { status: 400 })), req, psProtection);
    }

    const { id, status, notes, followUpDate, convertedTenantId } = parsed.data;
    const updated = await prisma.lead.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(notes !== undefined ? { notes } : {}),
        ...(followUpDate !== undefined
          ? { followUpDate: followUpDate ? new Date(followUpDate) : null }
          : {}),
        ...(convertedTenantId !== undefined ? { convertedTenantId } : {}),
      },
    });

    return screenPatchstackResponse((NextResponse.json({ success: true, lead: updated })), req, psProtection);
  } catch (err: any) {
    console.error("[Superadmin Leads PATCH Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
