import { auth } from "@/lib/auth";

/**
 * Returns the authenticated user's tenantId from the session JWT.
 * Throws if not authenticated. Returns null tenantId for platform-level
 * admins (users with no tenantId).
 */
export async function getSessionTenant(): Promise<{
  userId: string;
  tenantId: string | null;
  role: string;
}> {
  const session = await auth();
  if (!session?.user) {
    throw new Error("UNAUTHENTICATED");
  }
  const user = session.user as any;
  return {
    userId: user.id,
    tenantId: user.tenantId || null,
    role: user.role || "REPORTER",
  };
}
