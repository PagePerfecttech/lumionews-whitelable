import { NextRequest, NextResponse } from "next/server";
import { prisma, seedEpaperTemplates } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const ALLOWED_TYPES = ["FRONT", "DISTRICT", "SECTION", "BACK"] as const;

export async function GET(req: NextRequest) {
  const session = await requireAuth();
  if (isAuthError(session)) return session;
  try {
    const userRole = (session.user as any)?.role;
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.nextUrl.searchParams.get("tenant") || req.headers.get("x-tenant-slug");

    let tenantWhere: any = {};
    if (userRole === "SUPER_ADMIN" && tenantSlug) {
      tenantWhere = { tenant: { slug: tenantSlug } };
    } else if (userRole === "SUPER_ADMIN" && !tenantSlug) {
      tenantWhere = {};
    } else {
      tenantWhere = userTenantId ? { OR: [{ tenantId: userTenantId }, { tenantId: null }] } : { tenantId: null };
    }

    let templates = await prisma.epaperTemplate.findMany({
      where: tenantWhere,
      orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
    });
    if (templates.length === 0) {
      try {
        await seedEpaperTemplates(prisma);
        templates = await prisma.epaperTemplate.findMany({
          where: tenantWhere,
          orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
        });
      } catch (seedErr) {
        console.warn("[epaper/templates] auto-seed notice:", seedErr);
      }
    }
    return NextResponse.json(templates);
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const action = req.nextUrl.searchParams.get("action");
    const body = await req.json().catch(() => ({}));
    if (action === "seed" || body?.action === "seed") {
      const res = await seedEpaperTemplates(prisma);
      return NextResponse.json({
        success: true,
        count: res.count,
        message: `${res.count} broadsheet templates seeded successfully.`,
      });
    }

    const { slug, name, type, defaultLabel, fillRules, layout, sortOrder, active } = body;
    if (!slug || !name || !type || !layout) {
      return NextResponse.json({ error: "slug, name, type, layout required" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.includes(type)) {
      return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    }
    const userTenantId = (session.user as any)?.tenantId ?? null;
    const t = await prisma.epaperTemplate.create({
      data: {
        slug, name, type,
        tenantId: userTenantId,
        defaultLabel: defaultLabel || null,
        fillRules: fillRules || null,
        layout,
        sortOrder: typeof sortOrder === "number" ? sortOrder : 0,
        active: active !== false,
      },
    });
    return NextResponse.json(t, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
