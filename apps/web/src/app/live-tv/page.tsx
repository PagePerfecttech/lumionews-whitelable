import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, getTenantContentWhere, tenantCanonicalUrl } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

function extractYoutubeEmbedUrl(raw?: string | null, channelId?: string | null): string | null {
  if (raw) {
    const trimmed = raw.trim();
    const ytMatch = trimmed.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (ytMatch) {
      return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&rel=0`;
    }
    if (trimmed.startsWith("https://www.youtube.com/embed/")) {
      return trimmed;
    }
  }
  if (channelId && channelId.trim()) {
    return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelId.trim())}`;
  }
  return null;
}

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const config = await getSiteConfig(reqTenant.slug || undefined);
  const brand = config.site_title || reqTenant.name || "News Portal";
  const canonical = tenantCanonicalUrl(reqTenant, "/live-tv");
  return {
    title: `లైవ్ టీవీ | Live TV - ${brand}`,
    description: `${brand} Live TV stream, breaking news bulletins, and latest video coverage.`,
    alternates: { canonical },
  };
}

export default async function LiveTvPage() {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const [config, videos] = await Promise.all([
    getSiteConfig(reqTenant.slug || undefined),
    prisma.content.findMany({
      where: { type: "VIDEO", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      take: 12,
      select: { id: true, title: true, slug: true, featuredImage: true, publishedAt: true, payload: true },
    }),
  ]);

  const liveUrl = config.live_tv_url || config.youtube_live_url || "";
  const channelId = config.youtube_channel_id || "";
  const embedSrc = extractYoutubeEmbedUrl(liveUrl, channelId);
  const isDirectHlsOrMp4 =
    !embedSrc && Boolean(liveUrl && (liveUrl.endsWith(".m3u8") || liveUrl.endsWith(".mp4")));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      <div>
        <SiteHeader config={config} />
        <main className="max-w-6xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Live
              </span>
              <h1 className="text-2xl md:text-3xl font-black text-white">లైవ్ టీవీ · Live TV</h1>
            </div>
            <Link
              href={ph("/videos")}
              className="text-sm font-semibold text-red-400 hover:text-red-300"
            >
              అన్ని వీడియోలు →
            </Link>
          </div>

          {embedSrc ? (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-800 shadow-2xl">
              <iframe
                src={embedSrc}
                title="Live TV Stream"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : isDirectHlsOrMp4 ? (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-800">
              <video src={liveUrl} controls autoPlay playsInline className="w-full h-full" />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center">
              <h2 className="text-xl font-bold text-white mb-2">
                ప్రస్తుతం లైవ్ ప్రసారం అందుబాటులో లేదు
              </h2>
              <p className="text-sm text-slate-400 max-w-lg mx-auto mb-5">
                Live TV stream URL is not configured yet for this portal. Watch our latest video bulletins below or check breaking news updates.
              </p>
              <Link
                href={ph("/breaking-news")}
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold hover:bg-red-700"
              >
                బ్రేకింగ్ న్యూస్ చూడండి
              </Link>
            </div>
          )}

          {videos.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-bold text-white mb-4">తాజా వీడియో బులెటిన్‌లు</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {videos.map((v) => (
                  <Link
                    key={v.id}
                    href={ph(`/videos/${v.slug}`)}
                    className="group rounded-lg overflow-hidden bg-slate-900 border border-slate-800 hover:border-red-500/60 transition-colors"
                  >
                    <div className="aspect-video bg-slate-800 overflow-hidden">
                      {v.featuredImage ? (
                        <img
                          src={v.featuredImage}
                          alt={v.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div className="p-3">
                      <h3 className="text-sm font-semibold text-slate-100 line-clamp-2 group-hover:text-red-400">
                        {v.title}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
      <SiteFooter config={config} />
    </div>
  );
}
