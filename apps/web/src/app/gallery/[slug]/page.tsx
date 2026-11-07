// /gallery/[slug] - PHOTO_GALLERY Content type detail page (Spec #1 #111).
//
// The gallery renders as an inline magazine flipbook on the page,
// with a fullscreen toggle for immersive reading. Crawlers see the
// full <noscript> masonry grid with every <img> + caption so the
// photos stay SEO-indexable and reachable for users with JS off.
import "@/styles/route-gallery-slug-page.css";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ShareBar } from "@/components/share-bar";
import { GalleryFlipbook } from "@/components/gallery-flipbook";
import { getPhotoGalleryBySlug, getSiteConfig, incrementViewCount } from "@/lib/db-queries";

import { getTenantConfig } from "@rayalaseema/config";

const SITE_URL = process.env.SITE_URL || getTenantConfig().siteUrl || "https://lumionews.in";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [gallery, config] = await Promise.all([
    getPhotoGalleryBySlug(slug),
    getSiteConfig().catch(() => ({} as any)),
  ]);
  if (!gallery) return { title: "Not found" };
  const tenant = getTenantConfig();
  const siteName = config.site_title_local || config.site_title || tenant.nameLocal || tenant.name || "LumiNews";
  const url = `${SITE_URL}/gallery/${slug}`;
  const ogImage = gallery.coverImage || gallery.featuredImage || `${SITE_URL}/api/og/${slug}`;
  return {
    title: `${gallery.title} | ${siteName}`,
    description: gallery.summary || `${gallery._count.photos} photos`,
    alternates: { canonical: url },
    openGraph: { title: gallery.title, url, type: "article", locale: "te_IN", images: ogImage ? [{ url: ogImage }] : undefined },
  };
}

export default async function GalleryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [gallery, config] = await Promise.all([getPhotoGalleryBySlug(slug), getSiteConfig()]);
  if (!gallery) return notFound();
  incrementViewCount(gallery.id).catch(() => {});

  const photos = gallery.photos as Array<{ url: string; caption?: string }>;

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "16px 12px 48px" }}>
        <h1 style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 28, fontWeight: 800, color: "#111", marginBottom: 8 }}>
          {gallery.title}
        </h1>
        <p style={{ fontSize: 14, color: "#666", marginBottom: 16 }}>
          {gallery._count.photos} {gallery._count.photos === 1 ? "photo" : "photos"}
          {gallery.summary && <> · {gallery.summary}</>}
        </p>

        {photos.length === 0 && gallery.coverImage && (
          <img src={gallery.coverImage} alt={gallery.title} style={{ width: "100%", borderRadius: 8 }} />
        )}

        {/* Inline magazine flipbook. The user can drag corners to flip
          pages right on the page; a fullscreen toggle expands the
          book to a full-viewport overlay. */}
        <GalleryFlipbook photos={photos} title={gallery.title} />

        {/* SEO + no-JS fallback: every photo + caption rendered as
          static HTML so crawlers and zero-JS visitors see the full
          gallery. Hidden visually for JS clients (the inline flipbook
          above covers them). */}
        <noscript>
          <div style={{ columnCount: 3, columnGap: 12 }} className="gallery-cols">
            {photos.map((photo, i) => (
              <a key={i} href={photo.url} target="_blank" rel="noopener noreferrer"
                style={{ display: "block", breakInside: "avoid", marginBottom: 12 }}>
                <img src={photo.url} alt={photo.caption || `Photo ${i + 1}`}
                  style={{ width: "100%", display: "block", borderRadius: 6 }}
                  loading="lazy" />
                {photo.caption && (
                  <p style={{ marginTop: 4, fontSize: 12, color: "#666", fontFamily: "var(--font-telugu-body), sans-serif" }}>
                    {photo.caption}
                  </p>
                )}
              </a>
            ))}
          </div>
        </noscript>

        <div style={{ marginTop: 24 }}>
          <ShareBar title={gallery.title} articleUrl={`${SITE_URL}/gallery/${slug}`} />
        </div>
      </main>


      <SiteFooter config={config} />
    </div>
  );
}
