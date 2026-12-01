// /archive/YYYY-MM/page/N - pages 2..N of a month archive.

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArchiveList } from "@/components/archive-list";
import { MONTH_PATTERN, getMonthArticles, monthLabel } from "@/lib/archive";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ month: string; n: string }> };

function parsePage(n: string): number | null {
  if (!/^\d{1,4}$/.test(n)) return null;
  const page = Number(n);
  return page >= 1 ? page : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { month, n } = await params;
  const page = parsePage(n);
  if (!MONTH_PATTERN.test(month) || page === null) return {};
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const siteName = reqTenant.name || config.site_title || "News";
  const siteNameLocal = reqTenant.nameLocal || config.site_title_local || siteName;
  const canonical = tenantCanonicalUrl(reqTenant, `/archive/${month}/page/${page}`);
  return {
    title: `${monthLabel(month)} వార్తలు - పేజీ ${page} | ${siteName}`,
    description: `${monthLabel(month)} నెలలో ${siteNameLocal} ప్రచురించిన కథనాలు, పేజీ ${page} - ${siteName} archive ${month}, page ${page}.`,
    alternates: { canonical },
  };
}

export default async function ArchiveMonthPagedPage({ params }: Params) {
  const { month, n } = await params;
  const page = parsePage(n);
  if (!MONTH_PATTERN.test(month) || page === null) return notFound();

  if (page === 1) return notFound();

  const { articles, total, pages } = await getMonthArticles(month, page);
  if (total === 0 || page > pages) return notFound();

  return <ArchiveList month={month} page={page} pages={pages} total={total} articles={articles} />;
}
