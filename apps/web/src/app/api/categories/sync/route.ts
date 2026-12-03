
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { ensureTenantCategories } from "@/lib/seed-tenant-starter";
import { categoriesTag } from "@/lib/cache-utils";
import { pingWebRevalidate } from "@/lib/revalidate-web";

/**
 * POST /api/categories/sync
 * Idempotently restores any missing standard news categories for the signed-in tenant (or platform default).
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const tenantId: string | null = session.user.tenantId ?? null;
    const tenant = tenantId
      ? await prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { slug: true, primaryColor: true },
        })
      : null;

    const { categoryIds, created } = await ensureTenantCategories(tenantId, {
      tenantSlug: tenant?.slug ?? req.headers.get("x-tenant-slug"),
      primaryColor: tenant?.primaryColor,
    });

    const slugForTag = tenant?.slug ?? req.headers.get("x-tenant-slug");
    pingWebRevalidate([], slugForTag, [categoriesTag(slugForTag)]);

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      created,
      total: categoryIds.length,
    })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
