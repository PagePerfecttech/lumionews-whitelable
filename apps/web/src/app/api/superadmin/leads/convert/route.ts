
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { normalizeEmail } from "@/lib/email";
import { generateUniqueUserCode } from "@/lib/user-code";
import { getDefaultFeaturesForPlan, getPlanMeta } from "@/lib/saas-license";
import { seedTenantStarterData } from "@/lib/seed-tenant-starter";
import { logSuperAdminAction } from "@/lib/superadmin-audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const { leadId, slug, planId } = await req.json();
    if (!leadId || !slug) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "leadId and slug are required." },
        { status: 400 },
      )), req, psProtection);
    }

    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 })), req, psProtection);
    }
    if (lead.convertedTenantId || lead.status === "CONVERTED") {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "This lead has already been converted to a publisher." },
        { status: 409 },
      )), req, psProtection);
    }

    const cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9-]/g, "");
    const cleanEmail = normalizeEmail(lead.email);

    const [existingTenant, existingUser] = await Promise.all([
      prisma.tenant.findUnique({ where: { slug: cleanSlug } }),
      prisma.user.findUnique({ where: { email: cleanEmail } }),
    ]);

    if (existingTenant) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: `Slug '${cleanSlug}' is already taken.` },
        { status: 409 },
      )), req, psProtection);
    }
    if (existingUser) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: `Email '${cleanEmail}' already belongs to another user.` },
        { status: 409 },
      )), req, psProtection);
    }

    const planMeta = getPlanMeta(planId || "pro");
    const tempPassword = randomBytes(6).toString("base64url");
    const passwordHash = await hash(tempPassword, 12);
    const userCode = await generateUniqueUserCode("ADMIN");

    const { tenant, adminUser } = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: lead.organization,
          slug: cleanSlug,
          ownerName: lead.name,
          ownerEmail: cleanEmail,
          ownerPhone: lead.phone || null,
          planId: planMeta.id,
          status: "ACTIVE",
          validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          features: getDefaultFeaturesForPlan(planMeta.id),
        },
      });

      const adminUser = await tx.user.create({
        data: {
          email: cleanEmail,
          name: lead.name,
          passwordHash,
          role: "ADMIN",
          tenantId: tenant.id,
          userCode,
          phone: lead.phone || null,
          active: true,
          mustChangePassword: true,
        },
      });

      await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: "CONVERTED",
          convertedTenantId: tenant.id,
        },
      });

      return { tenant, adminUser };
    });

    await seedTenantStarterData(tenant, adminUser.id).catch(() => {});
    await logSuperAdminAction({
      action: "LEAD_CONVERTED_TO_TENANT",
      entityType: "Lead",
      entityId: lead.id,
      tenantId: tenant.id,
      details: { slug: tenant.slug, planId: planMeta.id },
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      tenant,
      credentials: { email: cleanEmail, tempPassword, loginCode: userCode },
      message: `Converted ${lead.organization} into /${tenant.slug}.`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Lead Convert Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
