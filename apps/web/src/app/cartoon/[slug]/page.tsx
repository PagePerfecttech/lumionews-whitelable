// /cartoon/[slug] - CARTOON Content type detail page (Spec #1 #111).
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ShareBar } from "@/components/share-bar";
import { getCartoonBySlug, getSiteConfig, incrementViewCount } from "@/lib/db-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [cartoon, config] = await Promise.all([
    getCartoonBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!cartoon) return { title: "Not found" };
  const siteName = reqTenant.nameLocal || reqTenant.name || config.site_title_local || config.site_title || "News";
  const url = `${reqTenant.siteUrl}/cartoon/${slug}`;
  const ogImage = cartoon.imageUrl || cartoon.featuredImage || `${reqTenant.siteUrl}/api/og/${slug}`;
  return {
    title: `${cartoon.title} | ${siteName}`,
    description: cartoon.caption || cartoon.title,
    alternates: { canonical: url },
    openGraph: { title: cartoon.title, description: cartoon.caption || undefined, url, type: "article", locale: "te_IN", images: ogImage ? [{ url: ogImage }] : undefined },
  };
}

export default async function CartoonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const [cartoon, config] = await Promise.all([
    getCartoonBySlug(slug),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as any)),
  ]);
  if (!cartoon) return notFound();
  incrementViewCount(cartoon.id).catch(() => {});

  const dateLabel = cartoon.date.toLocaleDateString("te-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <SiteHeader config={config} breakingNews={[]} />
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "16px 12px 48px" }}>
        <h1 style={{ fontFamily: "var(--font-telugu-heading), serif", fontSize: 28, fontWeight: 800, color: "#111", marginBottom: 4 }}>
          {cartoon.title}
        </h1>
        <p style={{ fontSize: 13, color: "#888", marginBottom: 20 }}>{dateLabel}</p>

        {cartoon.imageUrl && (
          <img
            src={cartoon.imageUrl}
            alt={cartoon.caption || cartoon.title}
            style={{ width: "100%", borderRadius: 8, background: "#f3f4f6" }}
          />
        )}

        {cartoon.caption && (
          <p style={{ marginTop: 16, fontFamily: "var(--font-telugu-body), sans-serif", fontSize: 16, color: "#333", lineHeight: 1.7, fontStyle: "italic" }}>
            {cartoon.caption}
          </p>
        )}

        <div style={{ marginTop: 24 }}>
          <ShareBar title={cartoon.title} articleUrl={`${reqTenant.siteUrl}/cartoon/${slug}`} />
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
