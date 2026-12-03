
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { computePanchangam, getFestivals, computeMuhurthams } from "@/lib/panchang";
import { resolveRequestTenant } from "@/lib/request-tenant";

// Fully offline panchangam feed - no third-party API, no keys, no credits.
// Computes tithi/nakshatra/yoga/karana/masa + sunrise/sunset/rahu-kalam
// locally and serves curated festivals + derived shubha muhurthams.
// Tenant-aware branding.

export const revalidate = 3600; // recompute hourly

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const [reqTenant, now] = await Promise.all([
      resolveRequestTenant(),
      Promise.resolve(new Date()),
    ]);
    const today = computePanchangam(now);
    const { items: festivals } = getFestivals(now);
    const muhurthams = computeMuhurthams(now);

    let brandLabel = reqTenant.nameLocal ? `${reqTenant.nameLocal} పంచాంగం` : (reqTenant.name ? `${reqTenant.name} Panchangam` : "పంచాంగం");
    try {
      const s = await prisma.siteConfig.findFirst({
        where: {
          tenantId: reqTenant.tenantId,
          key: "site_title_local",
        },
      });
      if (s?.value) brandLabel = `${s.value} పంచాంగం`;
    } catch { }

    return screenPatchstackResponse((NextResponse.json(
      {
        today,
        festivals: { thisMonth: festivals, nextMonth: [] },
        muhurthams,
        monthName: now.toLocaleDateString("te-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }),
        source: brandLabel,
        tenant: reqTenant.slug,
      },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
    )), psRequest, psProtection);
  } catch (e: any) {
    console.error("Panchangam error:", e?.message);
    return screenPatchstackResponse((NextResponse.json({ today: {}, festivals: { thisMonth: [] }, muhurthams: [], monthName: "" })), psRequest, psProtection);
  }
}
