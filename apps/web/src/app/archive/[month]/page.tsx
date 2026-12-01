import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArchiveList } from "@/components/archive-list";
import { MONTH_PATTERN, getMonthArticles, monthLabel } from "@/lib/archive";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ month: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { month } = await params;
  if (!MONTH_PATTERN.test(month)) return {};
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any));
  const siteName = reqTenant.name || config.site_title || "News";
  const siteNameLocal = reqTenant.nameLocal || config.site_title_local || siteName;
  const canonical = tenantCanonicalUrl(reqTenant, `/archive/${month}`);
  return {
    title: `${monthLabel(month)} వార్తలు | ${siteName}`,
    description: `${monthLabel(month)} నెలలో ${siteNameLocal} ప్రచురించిన అన్ని కథనాలు - ${siteName} archive for ${month}.`,
    alternates: { canonical },
  };
}

export default async function ArchiveMonthPage({ params }: Params) {
  const { month } = await params;
  if (!MONTH_PATTERN.test(month)) return notFound();

  const { articles, total, pages } = await getMonthArticles(month, 1);
  if (total === 0) return notFound();

  return <ArchiveList month={month} page={1} pages={pages} total={total} articles={articles} />;
}
