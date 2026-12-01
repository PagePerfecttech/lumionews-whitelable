import { prisma } from "@rayalaseema/db";
import { ALL_TELUGU_DISTRICTS } from "@rayalaseema/config";

let ensureDone = false;
let inFlight: Promise<{ districtsCreated: number; constituenciesCreated: number }> | null = null;

/**
 * Ensures all 59 Andhra Pradesh (26) + Telangana (33) districts and at least one
 * real DB Constituency per district exist in Postgres so location selectors,
 * footer links, district grids, and article FKs always resolve reliably.
 */
export async function ensureAllTeluguDistricts(force = false): Promise<{
  districtsCreated: number;
  constituenciesCreated: number;
}> {
  if (ensureDone && !force) {
    return { districtsCreated: 0, constituenciesCreated: 0 };
  }
  if (inFlight && !force) {
    return inFlight;
  }

  inFlight = (async () => {
    let districtsCreated = 0;
    let constituenciesCreated = 0;

    const existingDistricts = await prisma.district.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        nameEn: true,
        _count: { select: { constituencies: true } },
      },
    });
    const bySlug = new Map(existingDistricts.map((d) => [d.slug.toLowerCase(), d]));

    // 1. Create any missing districts from the 59 AP + TG catalog
    for (let idx = 0; idx < ALL_TELUGU_DISTRICTS.length; idx++) {
      const td = ALL_TELUGU_DISTRICTS[idx];
      if (!bySlug.has(td.slug.toLowerCase())) {
        try {
          const created = await prisma.district.create({
            data: {
              name: td.nameLocal,
              nameEn: td.name,
              slug: td.slug,
              sortOrder: 100 + idx,
              active: true,
            },
            select: {
              id: true,
              slug: true,
              name: true,
              nameEn: true,
              _count: { select: { constituencies: true } },
            },
          });
          bySlug.set(created.slug.toLowerCase(), created);
          districtsCreated++;
        } catch {
          // Concurrent create race or slug conflict: ignore and proceed
          const refetched = await prisma.district.findUnique({
            where: { slug: td.slug },
            select: {
              id: true,
              slug: true,
              name: true,
              nameEn: true,
              _count: { select: { constituencies: true } },
            },
          });
          if (refetched) {
            bySlug.set(refetched.slug.toLowerCase(), refetched);
          }
        }
      }
    }

    // 2. Ensure every district has at least one real DB constituency so saving
    //    content.constituencyId never fails a foreign-key constraint.
    const allDistricts = Array.from(bySlug.values());
    for (const d of allDistricts) {
      if (d._count.constituencies > 0) continue;
      const constSlug = `${d.slug}-hq`;
      const existingConst = await prisma.constituency.findFirst({
        where: { OR: [{ slug: constSlug }, { districtId: d.id }] },
        select: { id: true },
      });
      if (!existingConst) {
        try {
          await prisma.constituency.create({
            data: {
              name: d.name,
              nameEn: `${d.nameEn} (District)`,
              slug: constSlug,
              type: "ASSEMBLY",
              districtId: d.id,
              sortOrder: 1,
              active: true,
            },
          });
          constituenciesCreated++;
        } catch {
          // Ignore unique slug conflict in parallel requests
        }
      }
    }

    ensureDone = true;
    return { districtsCreated, constituenciesCreated };
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
