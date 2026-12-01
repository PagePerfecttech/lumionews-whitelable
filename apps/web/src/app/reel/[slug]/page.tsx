// /reel/[slug] - REEL Content type detail page (Spec #1 #111).
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ShareBar } from "@/components/share-bar";
import { getReelBySlug, getSiteConfig, incrementViewCount } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [reel, config] = await Promise.all([
    getReelBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!reel) return { title: "Not found" };
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title_local || config.site_title || "News";
  const url = `${reqTenant.siteUrl}/reel/${slug}`;
  const ogImage = reel.thumbnailUrl || reel.featuredImage || `${reqTenant.siteUrl}/api/og/${slug}`;
  return {
    title: `${reel.title} | ${siteName}`,
    description: reel.summary || reel.title,
    alternates: { canonical: url },
    openGraph: { title: reel.title, url, type: "video.other", locale: "te_IN", images: ogImage ? [{ url: ogImage }] : undefined },
  };
}

export default async function ReelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [reel, config] = await Promise.all([
    getReelBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!reel) return notFound();
  incrementViewCount(reel.id).catch(() => {});

  return (
    <div className="min-h-screen" style={{ background: "#000", color: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main style={{ maxWidth: 480, margin: "0 auto", padding: "16px 12px 64px" }}>
        <h1 style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 20, fontWeight: 800, marginBottom: 12 }}>
          {reel.title}
        </h1>
        <div style={{ position: "relative", width: "100%", aspectRatio: "9/16", background: "#111", borderRadius: 12, overflow: "hidden" }}>
          {reel.videoUrl ? (
            <video
              src={reel.videoUrl}
              poster={reel.thumbnailUrl || undefined}
              controls
              playsInline
              loop
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : reel.thumbnailUrl ? (
            <img src={reel.thumbnailUrl} alt={reel.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : null}
        </div>
        {reel.summary && (
          <p style={{ marginTop: 12, fontSize: 14, color: "#ccc", lineHeight: 1.6 }}>
            {reel.summary}
          </p>
        )}
        <div style={{ marginTop: 20 }}>
          <ShareBar title={reel.title} articleUrl={`${reqTenant.siteUrl}/reel/${slug}`} />
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
