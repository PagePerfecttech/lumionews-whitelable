
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { getPlanMeta, normalizeTenantFeatures } from "@/lib/saas-license";
import { maskSecret } from "@/lib/crypto/secrets";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const { id } = await context.params;
    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Publisher not found." }, { status: 404 })), req, psProtection);
    }

    const [users, recentContent, invoices, mediaAgg, auditLogs, reporterCount] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          userCode: true,
          active: true,
          mustChangePassword: true,
          createdAt: true,
        },
      }),
      prisma.content.findMany({
        where: { tenantId: id, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          viewCount: true,
          publishedAt: true,
          createdAt: true,
        },
      }),
      prisma.invoice.findMany({
        where: { tenantId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.media.aggregate({
        where: { tenantId: id },
        _sum: { size: true },
        _count: { id: true },
      }),
      prisma.auditLog.findMany({
        where: { tenantId: id },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { actor: { select: { name: true, email: true } } },
      }),
      prisma.user.count({ where: { tenantId: id, role: "REPORTER" } }),
    ]);

    const meta = getPlanMeta(tenant.planId);

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      detail: {
        tenant: {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          customDomain: tenant.customDomain,
          customDomainVerified: tenant.customDomainVerified,
          ownerName: tenant.ownerName,
          ownerEmail: tenant.ownerEmail,
          ownerPhone: tenant.ownerPhone,
          status: tenant.status,
          planId: meta.id,
          planName: meta.name,
          amount: meta.amountInr,
          validUntil: tenant.validUntil ? tenant.validUntil.toISOString() : null,
          features: normalizeTenantFeatures(tenant.planId, tenant.features),
          onesignalAppId: tenant.onesignalAppId,
          onesignalApiKey: maskSecret(tenant.onesignalApiKey),
          r2AccountId: tenant.r2AccountId,
          r2BucketName: tenant.r2BucketName,
          r2PublicUrl: tenant.r2PublicUrl,
          r2SecretAccessKey: maskSecret(tenant.r2SecretAccessKey),
          aiProvider: tenant.aiProvider,
          aiApiKey: maskSecret(tenant.aiApiKey),
          googleAdsenseId: tenant.googleAdsenseId,
          googleAnalyticsId: tenant.googleAnalyticsId,
          razorpayKeyId: tenant.razorpayKeyId,
          razorpayKeySecret: maskSecret(tenant.razorpayKeySecret),
          createdAt: tenant.createdAt.toISOString(),
        },
        users,
        recentContent,
        invoices,
        mediaStats: {
          count: mediaAgg._count?.id || 0,
          bytes: mediaAgg._sum?.size || 0,
        },
        reporterCount,
        auditLogs: auditLogs.map((l) => ({
          id: l.id,
          action: l.action,
          entityType: l.resource,
          entityId: l.resourceId,
          createdAt: l.createdAt,
          user: l.actor ?? (l.actorEmail ? { name: "System", email: l.actorEmail } : null),
        })),
      },
    })), req, psProtection);
  } catch (err: any) {
    console.error("[SuperAdmin Tenant Detail GET Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
