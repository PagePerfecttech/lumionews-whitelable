// /gallery/[slug] - PHOTO_GALLERY Content type detail page (Spec #1 #111).
import "@/styles/route-gallery-slug-page.css";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ShareBar } from "@/components/share-bar";
import { GalleryFlipbook } from "@/components/gallery-flipbook";
import { getPhotoGalleryBySlug, getSiteConfig, incrementViewCount } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [gallery, config] = await Promise.all([
    getPhotoGalleryBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!gallery) return { title: "Not found" };
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title_local || config.site_title || "News";
  const url = `${reqTenant.siteUrl}/gallery/${slug}`;
  const ogImage = gallery.coverImage || gallery.featuredImage || `${reqTenant.siteUrl}/api/og/${slug}`;
  return {
    title: `${gallery.title} | ${siteName}`,
    description: gallery.summary || `${gallery._count.photos} photos`,
    alternates: { canonical: url },
    openGraph: { title: gallery.title, url, type: "article", locale: "te_IN", images: ogImage ? [{ url: ogImage }] : undefined },
  };
}

export default async function GalleryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [gallery, config] = await Promise.all([
    getPhotoGalleryBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!gallery) return notFound();
  incrementViewCount(gallery.id).catch(() => {});

  const dateValue = gallery.publishedAt || gallery.createdAt;
  const dateLabel = dateValue ? new Date(dateValue).toLocaleDateString("te-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }) : "";

  const rawPhotos = (gallery.photos || []) as Array<Record<string, any>>;
  const photos = rawPhotos.map((p) => ({
    url: String(p.url || p.imageUrl || ""),
    caption: p.caption ? String(p.caption) : undefined,
  }));

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "16px 12px 48px" }}>
        <h1
          style={{
            fontFamily: "var(--font-telugu-heading), serif",
            fontSize: 30,
            fontWeight: 800,
            color: "#111",
            marginBottom: 4,
          }}
        >
          {gallery.title}
        </h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 20 }}>
          {dateLabel ? `${dateLabel} · ` : ""}{photos.length} ఫోటోలు
        </p>

        {gallery.summary && (
          <p
            style={{
              fontFamily: "var(--font-telugu-body), sans-serif",
              fontSize: 16,
              color: "#444",
              lineHeight: 1.7,
              marginBottom: 24,
            }}
          >
            {gallery.summary}
          </p>
        )}

        {/* Interactive flipbook for readers */}
        <GalleryFlipbook photos={photos} title={gallery.title} />

        {/* Crawlers / JS-disabled fallback */}
        <noscript>
          <div className="gal-grid" style={{ marginTop: 24 }}>
            {photos.map((p, idx) => (
              <figure key={idx} className="gal-fig">
                <img src={p.url} alt={p.caption || gallery.title} loading="lazy" />
                {p.caption && <figcaption className="gal-cap">{p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </noscript>

        <div style={{ marginTop: 32 }}>
          <ShareBar title={gallery.title} articleUrl={`${reqTenant.siteUrl}/gallery/${slug}`} />
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
