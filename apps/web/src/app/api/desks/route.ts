
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, deskCreateSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { cachedJson } from "@/lib/http-cache";
import { desksTag, getCachedDesksByBranch } from "@/lib/cache-utils";
import { pingWebRevalidate } from "@/lib/revalidate-web";

// GET /api/desks[?branch=…&limit=500] - list all desks scoped strictly to caller's tenant.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch"); // optional filter
    const limit = Math.min(
      Math.max(parseInt(searchParams.get("limit") || "500"), 1),
      1000,
    );

    const desks = await getCachedDesksByBranch(branch || undefined, tenantId, tenantSlug);
    const limited = desks.slice(0, limit);

    return screenPatchstackResponse((cachedJson(req, limited, { maxAge: 5, staleWhileRevalidate: 60 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}

// POST /api/desks - create a new tenant-scoped desk (admins/editors)
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const rawBody = await req.json();
    const parsed = deskCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )), req, psProtection);
    }
    const { name, nameEn, slug, branch, parentId, categoryId, districtId, constituencyId, sortOrder, active } = parsed.data;

    const desk = await prisma.desk.create({
      data: {
        name: String(name).trim(),
        nameEn: String(nameEn).trim(),
        slug: String(slug).trim(),
        branch,
        parentId: parentId || null,
        categoryId: categoryId || null,
        districtId: districtId || null,
        constituencyId: constituencyId || null,
        tenantId,
        sortOrder: typeof sortOrder === "number" ? sortOrder : 0,
        active: active !== false,
      },
    });

    pingWebRevalidate([], tenantSlug, [desksTag(tenantSlug)]);

    return screenPatchstackResponse((NextResponse.json(desk, { status: 201 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
