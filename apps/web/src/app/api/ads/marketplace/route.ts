
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, AdPosition } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { getSaaSAdsConfig } from "@/lib/saas-ads";
import { revalidateTenantCache } from "@/lib/revalidate-web";

export const dynamic = "force-dynamic";

const VALID_POSITIONS = new Set<string>(Object.values(AdPosition));

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);

  const tenantId = session.user.tenantId ?? null;
  const config = await getSaaSAdsConfig();
  const now = new Date();

  const campaigns = config.ads.filter((ad) => {
    if (!ad.active) return false;
    if (ad.marketplaceEnabled === false) return false;
    if (ad.startDate && new Date(ad.startDate) > now) return false;
    if (ad.endDate && new Date(ad.endDate) < now) return false;
    return true;
  });

  const existing = await prisma.ad.findMany({
    where: { ...(tenantId ? { tenantId } : { tenantId: null }) },
    select: { id: true, name: true, linkUrl: true, position: true, active: true, impressions: true, clicks: true },
  });

  const importedMap = new Map<string, { adId: string; active: boolean; impressions: number; clicks: number }>();
  for (const ad of existing) {
    const match = ad.linkUrl?.match(/[?&]nl_mp=([^&]+)/);
    if (match?.[1]) {
      importedMap.set(decodeURIComponent(match[1]), {
        adId: ad.id,
        active: ad.active,
        impressions: ad.impressions,
        clicks: ad.clicks,
      });
    }
  }

  return screenPatchstackResponse((NextResponse.json({
    success: true,
    currency: config.revenueCurrency || "INR",
    campaigns: campaigns.map((c) => {
      const imp = importedMap.get(c.id);
      return {
        ...c,
        revenueSharePct: c.revenueSharePct ?? 60,
        imported: Boolean(imp),
        localAdId: imp?.adId ?? null,
        localActive: imp?.active ?? false,
        localImpressions: imp?.impressions ?? 0,
        localClicks: imp?.clicks ?? 0,
      };
    }),
  })), psRequest, psProtection);
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json();
    const campaignId = String(body.campaignId || "").trim();
    if (!campaignId) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "campaignId is required" }, { status: 400 })), req, psProtection);
    }

    const config = await getSaaSAdsConfig();
    const campaign = config.ads.find((a) => a.id === campaignId && a.active && a.marketplaceEnabled !== false);
    if (!campaign) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "Marketplace campaign not found or inactive" }, { status: 404 })), req, psProtection);
    }

    const tenantId = session.user.tenantId ?? null;
    const tenant = tenantId
      ? await prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true } })
      : null;

    // Prevent duplicate imports
    const existing = await prisma.ad.findFirst({
      where: {
        ...(tenantId ? { tenantId } : { tenantId: null }),
        linkUrl: { contains: `nl_mp=${encodeURIComponent(campaign.id)}` },
      },
    });
    if (existing) {
      return screenPatchstackResponse((NextResponse.json({ success: true, alreadyImported: true, ad: existing })), req, psProtection);
    }

    let trackedLink = campaign.linkUrl || null;
    if (trackedLink) {
      const sep = trackedLink.includes("?") ? "&" : "?";
      trackedLink = `${trackedLink}${sep}nl_mp=${encodeURIComponent(campaign.id)}${
        tenant?.slug ? `&nl_t=${encodeURIComponent(tenant.slug)}` : ""
      }`;
    }

    const position = (VALID_POSITIONS.has(campaign.position) ? campaign.position : "LEADERBOARD") as AdPosition;

    const created = await prisma.ad.create({
      data: {
        tenantId,
        name: `[Marketplace] ${campaign.name}`,
        position,
        imageUrl: campaign.imageUrl || null,
        linkUrl: trackedLink,
        htmlContent: campaign.htmlContent || null,
        bgColor: campaign.bgColor || null,
        textColor: campaign.textColor || null,
        active: true,
        startDate: campaign.startDate ? new Date(campaign.startDate) : null,
        endDate: campaign.endDate ? new Date(campaign.endDate) : null,
      },
    });

    if (tenantId && tenant?.slug) {
      revalidateTenantCache({ tenantSlug: tenant.slug, paths: ["/"] });
    }

    return screenPatchstackResponse((NextResponse.json({ success: true, ad: created }, { status: 201 })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Failed to import marketplace ad" },
      { status: 500 }
    )), req, psProtection);
  }
}

export async function DELETE(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json().catch(() => ({}));
    const campaignId = String(body.campaignId || req.nextUrl.searchParams.get("campaignId") || "").trim();
    const localAdId = String(body.localAdId || req.nextUrl.searchParams.get("localAdId") || "").trim();

    if (!campaignId && !localAdId) {
      return screenPatchstackResponse((NextResponse.json({ success: false, error: "campaignId or localAdId is required" }, { status: 400 })), req, psProtection);
    }

    const tenantId = session.user.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    const where = localAdId
      ? { id: localAdId, ...tenantWhere, linkUrl: { contains: "nl_mp=" } }
      : { ...tenantWhere, linkUrl: { contains: `nl_mp=${encodeURIComponent(campaignId)}` } };

    const result = await prisma.ad.deleteMany({ where });

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true } });
      if (tenant?.slug) revalidateTenantCache({ tenantSlug: tenant.slug, paths: ["/"] });
    }

    return screenPatchstackResponse((NextResponse.json({ success: true, deleted: result.count })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Failed to remove marketplace ad" },
      { status: 500 }
    )), req, psProtection);
  }
}
