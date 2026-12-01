// /videos - the whole video section, newest first, both bulletins and shorts.
// Reads Content (type=VIDEO | REEL); the standalone Video model was dropped in
// Spec #1 A1C #189.

import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { VideoCardGrid } from "@/components/video-card-grid";
import { getSiteConfig } from "@/lib/db-queries";
import { getVideos, countVideos } from "@/lib/video-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import "@/styles/video-index.css";

export const dynamic = "force-dynamic";

const PER_PAGE = 24;

export async function generateMetadata(): Promise<Metadata> {
  const reqTenant = await resolveRequestTenant();
  const brand = reqTenant.nameLocal || reqTenant.name || "News";
  const canonical = `${reqTenant.siteUrl}/videos`;

  return {
    title: `వీడియోలు | ${brand}`,
    description:
      `తాజా వీడియోలు - రోజువారీ బులెటిన్‌లు, గ్రౌండ్ రిపోర్ట్‌లు, ఇంటర్వ్యూలు, షార్ట్స్ మరియు ప్రత్యేక వార్తా కథనాలు - ${brand}.`,
    alternates: { canonical },
    openGraph: {
      title: `వీడియోలు | ${brand}`,
      description: `తాజా వీడియోలు - రోజువారీ బులెటిన్‌లు, గ్రౌండ్ రిపోర్ట్‌లు, షార్ట్స్ - ${brand}.`,
      url: canonical,
      siteName: brand,
      type: "website",
    },
  };
}

export default async function VideosPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const sp = (await searchParams) || {};
  const raw = Number(sp.page ?? 1);
  const page = Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;

  const reqTenant = await resolveRequestTenant();
  const prefix = reqTenant.pathPrefix;

  const [config, total] = await Promise.all([
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
    countVideos("all"),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const current = Math.min(page, totalPages);
  const items = await getVideos({ take: PER_PAGE, skip: (current - 1) * PER_PAGE });

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main className="vidx">
        <h1 className="vidx-title">వీడియోలు</h1>
        <p className="vidx-intro">
          రోజువారీ బులెటిన్‌లు, గ్రౌండ్ రిపోర్ట్‌లు, ఇంటర్వ్యూలు.
        </p>

        <nav className="vidx-tabs">
          <span className="vidx-tab vidx-tab--active">అన్నీ</span>
          <Link className="vidx-tab" href={`${prefix}/videos/bulletins`}>బులెటిన్‌లు</Link>
          <Link className="vidx-tab" href={`${prefix}/videos/shorts`}>షార్ట్స్</Link>
        </nav>

        {items.length > 0 ? (
          <VideoCardGrid items={items} />
        ) : (
          <p className="vidx-empty">వీడియోలు త్వరలో…</p>
        )}

        {totalPages > 1 && (
          <nav className="vidx-pager" aria-label="పేజీలు">
            {current > 1 && (
              <Link href={current === 2 ? `${prefix}/videos` : `${prefix}/videos?page=${current - 1}`}>మునుపటి</Link>
            )}
            <span>
              {current} / {totalPages}
            </span>
            {current < totalPages && <Link href={`${prefix}/videos?page=${current + 1}`}>తదుపరి</Link>}
          </nav>
        )}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
