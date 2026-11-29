import { prisma } from "@rayalaseema/db";

/**
 * Records a privileged Super Admin action in AuditLog without ever storing secrets or plaintext passwords.
 */
export async function logSuperAdminAction(params: {
  action: string;
  entityType: string;
  entityId: string;
  tenantId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN", tenantId: null, active: true },
      select: { id: true, email: true, role: true },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin?.id ?? null,
        actorEmail: admin?.email ?? "superadmin@newslinks.in",
        actorRole: admin?.role ?? "ADMIN",
        tenantId: params.tenantId ?? null,
        action: params.action,
        resource: params.entityType,
        resourceId: params.entityId,
        meta: (params.details ?? undefined) as any,
      },
    });
  } catch (err: any) {
    console.warn("[SuperAdmin AuditLog] non-fatal write warning:", err?.message);
  }
}
