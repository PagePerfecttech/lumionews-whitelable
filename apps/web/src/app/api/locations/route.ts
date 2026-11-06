import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { ALL_TELUGU_DISTRICTS } from "@rayalaseema/config";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { cachedJson } from "@/lib/http-cache";

// GET /api/locations[?limit=200] - district + nested constituency + mandal
// tree. Limit caps districts at 200 (max 500) since the nested includes
// can balloon the response if districts grow uncontrolled. Shape stays a
// bare array - consumers (article editor + admin pages) rely on it.
export async function GET(req: NextRequest) {
  const session = await requireAuth();
  if (isAuthError(session)) return session;
  try {
    const limit = Math.min(
      Math.max(parseInt(new URL(req.url).searchParams.get("limit") || "200"), 1),
      500,
    );
    const districts = await prisma.district.findMany({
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
    // If database has no districts yet, fallback to comprehensive Telugu states catalog
    if (!districts || districts.length === 0) {
      const fallbackList = ALL_TELUGU_DISTRICTS.map((d, idx) => ({
        id: `telugu-dist-${d.slug}`,
        name: d.nameLocal,
        nameEn: d.name,
        slug: d.slug,
        constituencies: [
          {
            id: `fallback-const-${d.slug}`,
            name: d.nameLocal,
            nameEn: `${d.name} (District)`,
            mandals: [],
          },
        ],
        sortOrder: idx + 1,
      }));
      return cachedJson(req, fallbackList, { maxAge: 30, staleWhileRevalidate: 300 });
    }

    // Ensure every district across Andhra Pradesh and Telangana has a valid constituency entry
    const enrichedDistricts = await Promise.all(
      districts.map(async (d) => {
        if (!d.constituencies || d.constituencies.length === 0) {
          try {
            const constSlug = `${d.slug}-district`;
            const c = await prisma.constituency.upsert({
              where: { slug: constSlug },
              update: { name: d.name, nameEn: `${d.nameEn} (District)`, districtId: d.id },
              create: {
                name: d.name,
                nameEn: `${d.nameEn} (District)`,
                slug: constSlug,
                districtId: d.id,
                active: true,
              },
              select: {
                id: true,
                name: true,
                nameEn: true,
                mandals: { select: { id: true, name: true, nameEn: true } },
              },
            });
            return { ...d, constituencies: [c] };
          } catch {
            return {
              ...d,
              constituencies: [
                {
                  id: d.id,
                  name: d.name,
                  nameEn: `${d.nameEn} (District)`,
                  mandals: [],
                },
              ],
            };
          }
        }
        return d;
      })
    );

    // Districts/constituencies/mandals are essentially static - change
    // maybe once a year. 30s fresh + 5min SWR.
    return cachedJson(req, enrichedDistricts, { maxAge: 30, staleWhileRevalidate: 300 });
  } catch (error) {
    return apiError(error);
  }
}
