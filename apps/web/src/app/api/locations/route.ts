import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { ALL_TELUGU_DISTRICTS } from "@rayalaseema/config";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { cachedJson } from "@/lib/http-cache";

// GET /api/locations[?limit=200] - district + nested constituency + mandal
// tree. Ensures all 59 districts of Andhra Pradesh (26) and Telangana (33)
// are always present, with their state tag and bilingual Telugu names.
export async function GET(req: NextRequest) {
  const session = await requireAuth();
  if (isAuthError(session)) return session;
  try {
    const limit = Math.min(
      Math.max(parseInt(new URL(req.url).searchParams.get("limit") || "200"), 1),
      500,
    );
    const dbDistricts = await prisma.district.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      take: limit,
      select: {
        id: true,
        name: true,
        nameEn: true,
        slug: true,
        constituencies: {
          where: { active: true },
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            name: true,
            nameEn: true,
            mandals: {
              where: { active: true },
              orderBy: { sortOrder: "asc" },
              select: { id: true, name: true, nameEn: true },
            },
          },
        },
      },
    });

    const existingSlugs = new Set(dbDistricts.map((d) => d.slug.toLowerCase()));

    // Attach state ("AP" | "TG") to each existing database district
    const enrichedDbDistricts = dbDistricts.map((d) => {
      const match = ALL_TELUGU_DISTRICTS.find(
        (td) => td.slug.toLowerCase() === d.slug.toLowerCase() || td.name.toLowerCase() === d.nameEn.toLowerCase()
      );
      const state = match?.state || "AP";
      const constituencies = (d.constituencies && d.constituencies.length > 0)
        ? d.constituencies
        : [
            {
              id: `${d.id}-default`,
              name: d.name,
              nameEn: `${d.nameEn} (District)`,
              mandals: [],
            },
          ];
      return {
        ...d,
        state,
        constituencies,
      };
    });

    // Merge any missing districts from the 59 Telugu districts catalog (AP + TG)
    const missingDistricts = ALL_TELUGU_DISTRICTS
      .filter((td) => !existingSlugs.has(td.slug.toLowerCase()))
      .map((td, idx) => ({
        id: `telugu-dist-${td.slug}`,
        name: td.nameLocal,
        nameEn: td.name,
        slug: td.slug,
        state: td.state,
        sortOrder: 100 + idx,
        constituencies: [
          {
            id: `const-${td.slug}`,
            name: td.nameLocal,
            nameEn: `${td.name} (District)`,
            mandals: [],
          },
        ],
      }));

    const allDistricts = [...enrichedDbDistricts, ...missingDistricts];

    // Sort: AP first, then TG, alphabetically by English name within state
    allDistricts.sort((a, b) => {
      if (a.state !== b.state) return a.state.localeCompare(b.state);
      return a.nameEn.localeCompare(b.nameEn);
    });

    // 30s fresh + 5min SWR
    return cachedJson(req, allDistricts, { maxAge: 30, staleWhileRevalidate: 300 });
  } catch (error) {
    return apiError(error);
  }
}
