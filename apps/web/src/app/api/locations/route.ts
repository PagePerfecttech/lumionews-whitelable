import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { ALL_TELUGU_DISTRICTS } from "@rayalaseema/config";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { ensureAllTeluguDistricts } from "@/lib/ensure-locations";
import { sanitizeSlug } from "@/lib/slug";

export const dynamic = "force-dynamic";

// GET /api/locations[?limit=200&includeInactive=1] - district + nested constituency + mandal tree.
// Ensures all 59 districts of Andhra Pradesh (26) and Telangana (33) and real DB
// constituencies are always present so location pickers and FK saves work reliably.
export async function GET(req: NextRequest) {
  const session = await requireAuth();
  if (isAuthError(session)) return session;

  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(
      Math.max(parseInt(searchParams.get("limit") || "200", 10) || 200, 1),
      500,
    );
    const includeInactive = searchParams.get("includeInactive") === "1";

    const selectShape = {
      id: true,
      name: true,
      nameEn: true,
      slug: true,
      active: true,
      sortOrder: true,
      constituencies: {
        where: includeInactive ? undefined : { active: true },
        orderBy: { sortOrder: "asc" as const },
        select: {
          id: true,
          name: true,
          nameEn: true,
          slug: true,
          active: true,
          mandals: {
            where: includeInactive ? undefined : { active: true },
            orderBy: { sortOrder: "asc" as const },
            select: { id: true, name: true, nameEn: true },
          },
        },
      },
    };

    let dbDistricts = await prisma.district.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: { sortOrder: "asc" },
      take: limit,
      select: selectShape,
    });

    if (
      dbDistricts.length < ALL_TELUGU_DISTRICTS.length ||
      dbDistricts.some((d) => d.constituencies.length === 0)
    ) {
      await ensureAllTeluguDistricts();
      dbDistricts = await prisma.district.findMany({
        where: includeInactive ? undefined : { active: true },
        orderBy: { sortOrder: "asc" },
        take: limit,
        select: selectShape,
      });
    }

    const enrichedDistricts = dbDistricts.map((d) => {
      const match = ALL_TELUGU_DISTRICTS.find(
        (td) =>
          td.slug.toLowerCase() === d.slug.toLowerCase() ||
          td.name.toLowerCase() === d.nameEn.toLowerCase(),
      );
      const state = match?.state || "AP";
      return {
        ...d,
        state,
      };
    });

    // Sort: AP first, then TG, alphabetically by English name within state
    enrichedDistricts.sort((a, b) => {
      if (a.state !== b.state) return a.state.localeCompare(b.state);
      return a.nameEn.localeCompare(b.nameEn);
    });

    return NextResponse.json(enrichedDistricts);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "sync") {
      const stats = await ensureAllTeluguDistricts(true);
      return NextResponse.json({ success: true, ...stats });
    }

    if (action === "toggle_district") {
      const id = String(body.id || "");
      const active = Boolean(body.active);
      if (!id) return NextResponse.json({ error: "District id required" }, { status: 400 });
      const updated = await prisma.district.update({
        where: { id },
        data: { active },
        select: { id: true, active: true },
      });
      return NextResponse.json({ success: true, district: updated });
    }

    if (action === "add_constituency") {
      const districtId = String(body.districtId || "");
      const name = String(body.name || "").trim();
      const nameEn = String(body.nameEn || "").trim() || name;
      if (!districtId || !name) {
        return NextResponse.json(
          { error: "districtId and Telugu/display name are required" },
          { status: 400 },
        );
      }
      const district = await prisma.district.findUnique({
        where: { id: districtId },
        select: { id: true, slug: true },
      });
      if (!district) {
        return NextResponse.json({ error: "District not found" }, { status: 404 });
      }
      const baseSlug = sanitizeSlug(`${district.slug}-${nameEn || name}`) || `${district.slug}-${Date.now()}`;
      const existing = await prisma.constituency.findUnique({ where: { slug: baseSlug }, select: { id: true } });
      const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

      const created = await prisma.constituency.create({
        data: {
          districtId: district.id,
          name,
          nameEn,
          slug,
          type: "ASSEMBLY",
          active: true,
        },
      });
      return NextResponse.json({ success: true, constituency: created }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return apiError(error);
  }
}
