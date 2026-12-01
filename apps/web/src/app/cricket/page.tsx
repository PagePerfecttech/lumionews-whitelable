import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@rayalaseema/db";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { fetchCricketScores, getCricketConfig } from "@/lib/cricket-service";
import { CricketScoreClient } from "@/components/cricket-score-client";
import { articleHref } from "@/lib/article-href";
import { cleanHeadline } from "@/lib/slug";
import { Trophy, Flame, ChevronRight, Newspaper } from "lucide-react";
import { resolveRequestTenant, getTenantContentWhere, tenantCanonicalUrl } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = (await getSiteConfig(reqTenant.slug || undefined).catch(() => ({}))) as Record<string, string>;
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title || "NewsLinks";
  const canonical = tenantCanonicalUrl(reqTenant, "/cricket");

  return {
    title: `లైవ్ క్రికెట్ స్కోర్లు | Live Cricket Scores - ${siteName}`,
    description: `రియల్ టైమ్ లైవ్ క్రికెట్ స్కోర్లు, బాల్-బై-బాల్ అప్‌డేట్స్, రాబోయే మ్యాచ్ షెడ్యూల్స్ మరియు క్రికెట్ వార్తలు - ${siteName}.`,
    alternates: { canonical },
    openGraph: {
      title: `Live Cricket Scores & Fixtures | ${siteName}`,
      description: `Live cricket scores, match updates, scorecards and breaking sports news.`,
      url: canonical,
    },
  };
}

export default async function CricketPage() {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const tenantSlug = reqTenant.slug || undefined;

  const [rawConfig, cricketConfig, cricketData] = await Promise.all([
    getSiteConfig(tenantSlug).catch(() => ({})),
    getCricketConfig(reqTenant.tenantId || tenantSlug).catch(() => ({
      enabled: false,
      apiKey: "",
      provider: "cricapi" as const,
      showInTicker: true,
      showWidget: true,
      refreshSeconds: 45,
    })),
    fetchCricketScores(false, reqTenant.tenantId || tenantSlug).catch(() => ({
      enabled: false,
      provider: "cricapi",
      matches: [],
      cached: false,
    })),
  ]);

  const config = rawConfig as Record<string, string>;
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title || "News";

  // Fetch recent sports articles
  const sportsCategory = await prisma.category.findFirst({
    where: { slug: { in: ["sports", "cricket", "kreedalu"] }, ...tenantWhere },
    select: { id: true },
  }).catch(() => null);

  const sportsArticles = await prisma.content.findMany({
    where: {
      type: "ARTICLE",
      status: "PUBLISHED",
      deletedAt: null,
      ...tenantWhere,
      OR: [
        ...(sportsCategory ? [{ categoryId: sportsCategory.id }] : []),
        { title: { contains: "cricket", mode: "insensitive" as const } },
        { title: { contains: "ipl", mode: "insensitive" as const } },
        { title: { contains: "క్రికెట్" } },
      ],
    },
    orderBy: { publishedAt: "desc" },
    take: 6,
    include: {
      category: { select: { name: true, nameEn: true, slug: true, color: true } },
      author: { select: { name: true } },
      constituency: { select: { slug: true, district: { select: { slug: true } } } },
    },
  }).catch(() => []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Hero Bar */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white mb-8 shadow-md relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
            <Trophy className="w-56 h-56 text-white" />
          </div>

          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-black tracking-wide uppercase shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                Live Hub
              </span>
              <span className="text-xs font-semibold text-blue-200">
                {cricketConfig.enabled ? "● Feed Active" : "○ Real-time Cricket Engine"}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white mb-2">
              లైవ్ క్రికెట్ స్కోర్లు &middot; Live Cricket Scores
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
              తాజా క్రికెట్ మ్యాచ్‌లు, బాల్-బై-బాల్ స్కోర్లు, ఐపీఎల్ మరియు అంతర్జాతీయ క్రికెట్ సమగ్ర సమాచారం.
            </p>
          </div>
        </div>

        {/* Live Cricket Scoreboards Component */}
        <section className="mb-12">
          <CricketScoreClient
            initialMatches={cricketData.matches}
            initialEnabled={cricketData.enabled}
            refreshSeconds={cricketConfig.refreshSeconds}
          />
        </section>

        {/* Latest Cricket & Sports News */}
        {sportsArticles.length > 0 && (
          <section className="mt-12 pt-8 border-t border-slate-200">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Newspaper className="h-5 w-5 text-red-600" />
                <h2 className="text-xl font-black text-slate-900">
                  క్రికెట్ & క్రీడా వార్తలు (Sports News)
                </h2>
              </div>
              <Link
                href="/category/sports"
                className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700"
              >
                అన్ని క్రీడా వార్తలు <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {sportsArticles.map((art) => {
                const authorName = art.author?.name || siteName;
                const dateStr = art.publishedAt
                  ? new Date(art.publishedAt).toLocaleDateString("te-IN", {
                      month: "short",
                      day: "numeric",
                    })
                  : "";

                return (
                  <article
                    key={art.id}
                    className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-md transition-all flex flex-col"
                  >
                    {art.featuredImage && (
                      <Link href={articleHref(art as any)} className="block relative aspect-video bg-slate-100 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={art.featuredImage}
                          alt={art.title}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                      </Link>
                    )}
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                          <span>{authorName}</span>
                          <span>&bull;</span>
                          <span>{dateStr}</span>
                        </div>
                        <h3 className="font-bold text-slate-900 text-sm leading-snug hover:text-red-600 transition-colors line-clamp-2">
                          <Link href={articleHref(art as any)}>
                            {cleanHeadline(art.title)}
                          </Link>
                        </h3>
                        {art.summary && (
                          <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                            {art.summary}
                          </p>
                        )}
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <Link href={articleHref(art as any)} className="text-red-600 font-bold hover:underline">
                          చదవండి &rarr;
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
