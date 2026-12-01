// /story/[slug] - WEB_STORY Content type detail page (Spec #1 #111).
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getWebStoryBySlug, getSiteConfig, incrementViewCount } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [story, config] = await Promise.all([
    getWebStoryBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!story) return { title: "Not found" };
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title_local || config.site_title || "News";
  const url = `${reqTenant.siteUrl}/story/${slug}`;
  const firstSlideImage = story.slides[0] ? (story.slides[0] as { image: string }).image : null;
  const ogImage = story.imageUrl || firstSlideImage || story.featuredImage || `${reqTenant.siteUrl}/api/og/${slug}`;
  return {
    title: `${story.title} | ${siteName}`,
    description: story.summary || story.title,
    alternates: { canonical: url },
    openGraph: { title: story.title, url, type: "article", locale: "te_IN", images: ogImage ? [{ url: ogImage }] : undefined },
  };
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [story, config] = await Promise.all([
    getWebStoryBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!story) return notFound();
  incrementViewCount(story.id).catch(() => {});

  const allSlides = [
    ...(story.imageUrl || story.featuredImage
      ? [{ image: story.imageUrl || story.featuredImage!, caption: story.title }]
      : []),
    ...story.slides,
  ];

  return (
    <div className="min-h-screen" style={{ background: "#0a0a0a", color: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main style={{ maxWidth: 440, margin: "0 auto", padding: "16px 12px 64px" }}>
        <h1 style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 20, fontWeight: 800, marginBottom: 12 }}>
          {story.title}
        </h1>
        {story.summary && (
          <p style={{ fontSize: 13, color: "#aaa", marginBottom: 16 }}>{story.summary}</p>
        )}

        <div
          style={{
            display: "flex",
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            gap: 12,
            paddingBottom: 16,
            WebkitOverflowScrolling: "touch",
          }}
        >
          {allSlides.map((slide, i) => (
            <div
              key={i}
              style={{
                flex: "0 0 100%",
                scrollSnapAlign: "start",
                position: "relative",
                aspectRatio: "9/16",
                borderRadius: 12,
                overflow: "hidden",
                background: "#1a1a1a",
              }}
            >
              {slide.image && (
                <img
                  src={slide.image}
                  alt={slide.caption || `Slide ${i + 1}`}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              )}
              {slide.caption && (
                <div
                  style={{
                    position: "absolute",
                    bottom: 0,
                    insetInline: 0,
                    padding: "24px 16px 20px",
                    background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 70%, transparent 100%)",
                    fontFamily: "var(--font-telugu-body), sans-serif",
                    fontSize: 15,
                    lineHeight: 1.6,
                    color: "#fff",
                  }}
                >
                  {slide.caption}
                </div>
              )}
              <div
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  background: "rgba(0,0,0,0.6)",
                  padding: "4px 8px",
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {i + 1} / {allSlides.length}
              </div>
            </div>
          ))}
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
