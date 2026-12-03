
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// Page Builder (Spec #2) - Test URL tool. Given a URL path, returns the
// assignment that would win (or null) using the shared resolver from
// packages/db (priority DESC → pattern length DESC tie-break).
//
//   GET /api/page-builder/assignments/test?url=/category/sports

import { NextRequest, NextResponse } from "next/server";
import { prisma, resolveAssignment } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const url = req.nextUrl.searchParams.get("url") || "";
    if (!url) return screenPatchstackResponse((NextResponse.json({ error: "url query param required" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const rows = await prisma.templateAssignment.findMany({
      where: {
        active: true,
        ...(tenantId ? { tenantId } : { tenantId: null }),
        template: { isPublished: true },
      },
      include: { template: { select: { id: true, name: true, slug: true, isPublished: true } } },
    });
    const winner = resolveAssignment(
      rows.map((r) => ({
        pattern: r.pattern,
        priority: r.priority,
        active: r.active,
        template: { isPublished: r.template.isPublished },
        _row: r,
      })),
      url,
    );
    return screenPatchstackResponse((NextResponse.json({
      url,
      match: winner
        ? {
            id: (winner as { _row: typeof rows[number] })._row.id,
            pattern: winner.pattern,
            priority: winner.priority,
            template: (winner as { _row: typeof rows[number] })._row.template,
          }
        : null,
    })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
