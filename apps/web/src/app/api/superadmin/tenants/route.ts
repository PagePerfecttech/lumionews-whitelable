
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { normalizeEmail } from "@/lib/email";
import { generateUniqueUserCode } from "@/lib/user-code";
import { seedTenantStarterData } from "@/lib/seed-tenant-starter";
import {
  getDefaultFeaturesForPlan,
  getPlanMeta,
  normalizeTenantFeatures,
} from "@/lib/saas-license";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { encryptSecret, maskSecret } from "@/lib/crypto/secrets";
import { logSuperAdminAction } from "@/lib/superadmin-audit";

export const dynamic = "force-dynamic";

/**
 * GET /api/superadmin/tenants
 * Lists all registered tenant publications, their stats, storage, and API settings.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    let tenants = await prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            contents: true,
            invoices: true,
          },
        },
      },
    });

    // If table is completely empty, auto-seed defaults so UI is never blank
    if (tenants.length === 0) {
      const origin = req.nextUrl.origin;
      await fetch(`${origin}/api/setup/seed-tenants`).catch(() => null);
      tenants = await prisma.tenant.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              contents: true,
              invoices: true,
            },
          },
        },
      });
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        nameLocal: t.nameLocal,
        slug: t.slug,
        customDomain: t.customDomain,
        customDomainVerified: t.customDomainVerified,
        ownerName: t.ownerName,
        ownerEmail: t.ownerEmail,
        ownerPhone: t.ownerPhone,
        status: t.status,
        planId: getPlanMeta(t.planId).id,
        planName: getPlanMeta(t.planId).name,
        amount: getPlanMeta(t.planId).amountInr,
        features: normalizeTenantFeatures(t.planId, t.features),
        validUntil: t.validUntil ? t.validUntil.toISOString() : null,
        articleCount: t._count.contents,
        invoiceCount: t._count.invoices,
        // API & Storage Vault Fields
        onesignalAppId: t.onesignalAppId,
        onesignalApiKey: maskSecret(t.onesignalApiKey),
        googleAdsenseId: t.googleAdsenseId,
        googleAnalyticsId: t.googleAnalyticsId,
        r2AccountId: t.r2AccountId,
        r2AccessKeyId: t.r2AccessKeyId,
        r2SecretAccessKey: maskSecret(t.r2SecretAccessKey),
        r2BucketName: t.r2BucketName,
        r2PublicUrl: t.r2PublicUrl,
        aiApiKey: maskSecret(t.aiApiKey),
        aiProvider: t.aiProvider || "gemini",
        razorpayKeyId: t.razorpayKeyId,
        razorpayKeySecret: maskSecret(t.razorpayKeySecret),
        createdAt: t.createdAt.toISOString(),
      })),
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Superadmin Tenants GET Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}

/**
 * POST /api/superadmin/tenants
 * Handles tenant onboarding, status toggling, and API/Storage Vault updates.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const body = await req.json();
    const { action, id } = body;

    // 1. Toggle status
    if (action === "toggle-status" && id) {
      const existing = await prisma.tenant.findUnique({ where: { id } });
      if (!existing) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
      }

      const nextStatus = existing.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
      const updated = await prisma.tenant.update({
        where: { id },
        data: { status: nextStatus },
      });

      await logSuperAdminAction({
        action: nextStatus === "SUSPENDED" ? "TENANT_SUSPENDED" : "TENANT_ACTIVATED",
        entityType: "Tenant",
        entityId: id,
        tenantId: id,
        details: { slug: existing.slug, nextStatus },
      });

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        tenant: updated,
        message: `Tenant status updated to ${nextStatus}.`,
      })), req, psProtection);
    }

    // 1b. Update Plan & Module Features for a Tenant
    if (action === "update-plan" && id) {
      const existing = await prisma.tenant.findUnique({ where: { id } });
      if (!existing) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
      }
      const nextPlanMeta = getPlanMeta(body.planId || existing.planId);
      const nextFeatures =
        body.features && typeof body.features === "object"
          ? normalizeTenantFeatures(nextPlanMeta.id, body.features)
          : getDefaultFeaturesForPlan(nextPlanMeta.id);

      const updated = await prisma.tenant.update({
        where: { id },
        data: {
          planId: nextPlanMeta.id,
          features: nextFeatures,
          ...(body.status ? { status: body.status } : {}),
        },
      });
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        tenant: updated,
        message: `Updated ${existing.name} to ${nextPlanMeta.name}.`,
      })), req, psProtection);
    }

    // 1c. Edit Publisher Details
    if (action === "update-tenant" && id) {
      const existing = await prisma.tenant.findUnique({ where: { id } });
      if (!existing) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
      }
      const { name: nextName, ownerName: nextOwnerName, ownerEmail: nextOwnerEmail, ownerPhone: nextOwnerPhone, customDomain: nextDomain, validUntil: nextValidUntil } = body;
      const updated = await prisma.tenant.update({
        where: { id },
        data: {
          ...(nextName !== undefined ? { name: String(nextName).trim() || existing.name } : {}),
          ...(nextOwnerName !== undefined ? { ownerName: nextOwnerName || null } : {}),
          ...(nextOwnerEmail !== undefined ? { ownerEmail: nextOwnerEmail ? normalizeEmail(String(nextOwnerEmail)) : null } : {}),
          ...(nextOwnerPhone !== undefined ? { ownerPhone: nextOwnerPhone || null } : {}),
          ...(nextDomain !== undefined ? { customDomain: nextDomain ? String(nextDomain).toLowerCase().trim() : null } : {}),
          ...(nextValidUntil !== undefined ? { validUntil: nextValidUntil ? new Date(nextValidUntil) : null } : {}),
        },
      });
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        tenant: updated,
        message: `Updated details for ${updated.name}.`,
      })), req, psProtection);
    }

    // 1d. Reset / Change Client Admin Password
    if (action === "reset-client-password" && id) {
      const tenant = await prisma.tenant.findUnique({ where: { id } });
      if (!tenant) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "Tenant not found." }, { status: 404 })), req, psProtection);
      }

      const rawPassword = typeof body.newPassword === "string" ? body.newPassword.trim() : "";
      if (rawPassword && rawPassword.length < 8) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "Password must be at least 8 characters." },
          { status: 400 },
        )), req, psProtection);
      }

      const nextPassword = rawPassword || randomBytes(6).toString("base64url");
      const forceChange = body.forceChange !== false;
      const passwordHash = await hash(nextPassword, 12);

      let adminUser = await prisma.user.findFirst({
        where: { tenantId: tenant.id, role: "ADMIN" },
        orderBy: { createdAt: "asc" },
      });

      if (adminUser) {
        adminUser = await prisma.user.update({
          where: { id: adminUser.id },
          data: {
            passwordHash,
            mustChangePassword: forceChange,
            active: true,
          },
        });
      } else {
        const email = tenant.ownerEmail ? normalizeEmail(tenant.ownerEmail) : `admin@${tenant.slug}.newslinks.in`;
        const userCode = await generateUniqueUserCode("ADMIN");
        adminUser = await prisma.user.create({
          data: {
            email,
            name: tenant.ownerName || `${tenant.name} Admin`,
            passwordHash,
            role: "ADMIN",
            tenantId: tenant.id,
            userCode,
            phone: tenant.ownerPhone || null,
            active: true,
            mustChangePassword: forceChange,
          },
        });
      }

      await logSuperAdminAction({
        action: "CLIENT_PASSWORD_RESET",
        entityType: "User",
        entityId: adminUser.id,
        tenantId: tenant.id,
        details: { email: adminUser.email, forceChange },
      });

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        credentials: {
          email: adminUser.email,
          password: nextPassword,
          loginCode: adminUser.userCode || "",
          mustChangePassword: forceChange,
        },
        message: `Password updated for ${adminUser.email}.`,
      })), req, psProtection);
    }

    // 2. Update API & Storage Vault for a Tenant
    if (action === "update-vault" && id) {
      const {
        r2AccountId,
        r2AccessKeyId,
        r2SecretAccessKey,
        r2BucketName,
        r2PublicUrl,
        onesignalAppId,
        onesignalApiKey,
        aiApiKey,
        aiProvider,
        googleAdsenseId,
        googleAnalyticsId,
        razorpayKeyId,
        razorpayKeySecret,
      } = body;

      const updateData: any = {};
      if (r2AccountId !== undefined) updateData.r2AccountId = r2AccountId || null;
      if (r2AccessKeyId !== undefined) updateData.r2AccessKeyId = r2AccessKeyId || null;
      if (r2SecretAccessKey && !r2SecretAccessKey.startsWith("••••")) {
        updateData.r2SecretAccessKey = encryptSecret(r2SecretAccessKey);
      }
      if (r2BucketName !== undefined) updateData.r2BucketName = r2BucketName || null;
      if (r2PublicUrl !== undefined) updateData.r2PublicUrl = r2PublicUrl || null;

      if (onesignalAppId !== undefined) updateData.onesignalAppId = onesignalAppId || null;
      if (onesignalApiKey !== undefined && !onesignalApiKey.startsWith("••••")) {
        updateData.onesignalApiKey = encryptSecret(onesignalApiKey);
      }

      if (aiApiKey !== undefined && !aiApiKey.startsWith("••••")) {
        updateData.aiApiKey = encryptSecret(aiApiKey);
      }
      if (aiProvider !== undefined) updateData.aiProvider = aiProvider || "gemini";

      if (googleAdsenseId !== undefined) updateData.googleAdsenseId = googleAdsenseId || null;
      if (googleAnalyticsId !== undefined) updateData.googleAnalyticsId = googleAnalyticsId || null;

      if (razorpayKeyId !== undefined) updateData.razorpayKeyId = razorpayKeyId || null;
      if (razorpayKeySecret !== undefined && !razorpayKeySecret.startsWith("••••")) {
        updateData.razorpayKeySecret = encryptSecret(razorpayKeySecret);
      }

      const updated = await prisma.tenant.update({
        where: { id },
        data: updateData,
      });

      const maskedUpdated = {
        ...updated,
        r2SecretAccessKey: updated.r2SecretAccessKey ? "••••••••" : null,
        aiApiKey: updated.aiApiKey ? "••••••••" : null,
        razorpayKeySecret: updated.razorpayKeySecret ? "••••••••" : null,
        onesignalApiKey: updated.onesignalApiKey ? "••••••••" : null,
      };
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        tenant: maskedUpdated,
        message: `API & Storage credentials for ${updated.name} updated successfully!`,
      })), req, psProtection);
    }

    // 3. Otherwise onboard a new publication
    const { name, slug, customDomain, ownerName, ownerEmail, ownerPhone, planId } = body;

    if (!name || !slug) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "Publication Name and Path Slug are required." },
        { status: 400 }
      )), req, psProtection);
    }

    const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, "");

    const existingSlug = await prisma.tenant.findUnique({ where: { slug: cleanSlug } });
    if (existingSlug) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: `Slug '${cleanSlug}' is already taken.` },
        { status: 400 }
      )), req, psProtection);
    }

    const planMeta = getPlanMeta(planId);
    const plan = planMeta.id;
    const amount = planMeta.amountInr;
    const cleanEmail = ownerEmail ? normalizeEmail(String(ownerEmail)) : null;

    let credentials: { email: string; tempPassword: string; loginCode: string } | null = null;

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name,
          slug: cleanSlug,
          customDomain: customDomain ? customDomain.toLowerCase().trim() : null,
          ownerName: ownerName || "Publisher Admin",
          ownerEmail: cleanEmail,
          ownerPhone: ownerPhone || null,
          planId: plan,
          status: "ACTIVE",
          validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          features: getDefaultFeaturesForPlan(plan),
        },
      });

      if (cleanEmail && cleanEmail.includes("@")) {
        const existingUser = await tx.user.findUnique({ where: { email: cleanEmail } });
        if (!existingUser) {
          const tempPassword = randomBytes(6).toString("base64url");
          const passwordHash = await hash(tempPassword, 12);
          const userCode = await generateUniqueUserCode("ADMIN");
          await tx.user.create({
            data: {
              email: cleanEmail,
              name: ownerName || `${name} Admin`,
              passwordHash,
              role: "ADMIN",
              tenantId: tenant.id,
              userCode,
              phone: ownerPhone || null,
              active: true,
              mustChangePassword: true,
            },
          });
          credentials = { email: cleanEmail, tempPassword, loginCode: userCode };
        }
      }

      await tx.invoice.create({
        data: {
          invoiceNumber: `NL-2026-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`,
          tenantId: tenant.id,
          amount,
          gstAmount: Math.round(amount * 0.18),
          currency: "INR",
          status: "PAID",
          planName: plan === "bundle" ? "Mobile Bundle Plan" : plan === "basic" ? "Basic Portal Plan" : "Pro Publisher Plan",
          billingPeriod: "Monthly Subscription (30 Days)",
          paymentMethod: "RAZORPAY_UPI",
          razorpayPaymentId: `pay_new_${Date.now()}`,
        },
      });

      return tenant;
    });

    await seedTenantStarterData(created).catch((err) =>
      console.warn("[Superadmin Tenants] Starter seed warning:", err?.message),
    );

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      tenant: created,
      credentials,
      message: `Publication ${name} onboarded successfully at newslinks.in/${cleanSlug}`,
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Superadmin Tenants POST Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
