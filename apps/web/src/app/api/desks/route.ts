import { NextRequest, NextResponse } from "next/server";
import { prisma, deskCreateSchema } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { cachedJson } from "@/lib/http-cache";
import { desksTag, getCachedDesksByBranch } from "@/lib/cache-utils";
import { pingWebRevalidate } from "@/lib/revalidate-web";

// GET /api/desks[?branch=…&limit=500] - list all desks scoped strictly to caller's tenant.
export async function GET(req: NextRequest) {
  const session = await requireAuth();
  if (isAuthError(session)) return session;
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

    return cachedJson(req, limited, { maxAge: 5, staleWhileRevalidate: 60 });
  } catch (e) {
    return apiError(e);
  }
}

// POST /api/desks - create a new tenant-scoped desk (admins/editors)
export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    const rawBody = await req.json();
    const parsed = deskCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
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

    return NextResponse.json(desk, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
