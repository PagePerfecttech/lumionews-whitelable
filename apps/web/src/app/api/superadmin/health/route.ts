
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  const started = Date.now();
  let dbConnected = false;
  let dbLatencyMs = 0;
  let dbSizeBytes: number | null = null;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
    dbLatencyMs = Date.now() - started;
    const sizeRows = await prisma
      .$queryRaw<Array<{ size: bigint }>>`SELECT pg_database_size(current_database())::bigint AS size`
      .catch(() => [] as Array<{ size: bigint }>);
    if (sizeRows[0]?.size !== undefined) {
      dbSizeBytes = Number(sizeRows[0].size);
    }
  } catch {
    dbConnected = false;
  }

  const [auditLogs, platformAdmins] = await Promise.all([
    prisma.auditLog
      .findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        include: { actor: { select: { name: true, email: true } } },
      })
      .then((rows) =>
        rows.map((r) => ({
          ...r,
          user: r.actor,
        }))
      )
      .catch(() => []),
    prisma.user
      .findMany({
        where: { role: "ADMIN", tenantId: null },
        select: { id: true, name: true, email: true, active: true, createdAt: true },
      })
      .catch(() => []),
  ]);

  return screenPatchstackResponse((NextResponse.json({
    success: true,
    health: {
      dbConnected,
      dbLatencyMs,
      dbSizeBytes,
      integrations: {
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        razorpayWebhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
        r2Configured: Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY),
        onesignalConfigured: Boolean(process.env.ONESIGNAL_APP_ID && process.env.ONESIGNAL_REST_API_KEY),
        cloudflareConfigured: Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ZONE_ID),
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
      },
      security: {
        nextAuthSecretConfigured: Boolean(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
        encryptionKeyConfigured: Boolean(process.env.KYC_ENCRYPTION_KEY),
        cronSecretConfigured: Boolean(process.env.CRON_SECRET),
        superAdminPasswordConfigured: Boolean(process.env.SUPERADMIN_PASSWORD),
      },
    },
    platformAdmins,
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      entityType: l.resource,
      entityId: l.resourceId,
      tenantId: l.tenantId,
      details: l.meta ? JSON.stringify(l.meta) : null,
      actorName: l.actor?.name || "System",
      actorEmail: l.actor?.email || l.actorEmail || "",
      createdAt: l.createdAt.toISOString(),
    })),
  })), req, psProtection);
}
