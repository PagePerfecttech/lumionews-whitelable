// Shared category-hub rendering, used by BOTH the new root resolver
// (app/[district]/page.tsx, which serves /business etc.) and the legacy
// app/category/[slug]/page.tsx (kept as a fallback; next.config redirects()
// 301s /category/* to the bare slug before it's normally reached).
//
// The browser URL is the bare slug, but TemplateRenderer is still given the
// "/category/<slug>" urlPath so the existing page-builder template assignment
// (pattern "/category/*", plus the higher-priority "/category/movie-reviews")
// keeps resolving unchanged.

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@rayalaseema/db";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TemplateRenderer } from "@/components/blocks/template-renderer";
import { getSiteConfig, getCategoryTrending } from "@/lib/db-queries";
import { buildBreadcrumbListSchema, stringifyJsonLd } from "@rayalaseema/seo-schema";
import { categoryHref } from "@/lib/category-href";
import { SectionHub } from "@/lib/section-hub";
import { OlderStoriesLink } from "@/components/older-stories-link";
import { HUB_PAGE_SIZE, categoryWhere, getHubPageCount } from "@/lib/hub-pagination";
import { metaTitle, metaDescription } from "@/lib/meta-text";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

async function findTenantCategory(slug: string) {
  const reqTenant = await resolveRequestTenant();
  const tenantWhere = getTenantContentWhere(reqTenant);
  const candidates = reqTenant.slug
    ? [slug, `${reqTenant.slug}-${slug}`]
    : [slug];
  const category = await prisma.category.findFirst({
    where: {
      slug: { in: candidates },
      ...tenantWhere,
    },
  });
  return { reqTenant, tenantWhere, category };
}

export async function buildCategoryMetadata(slug: string): Promise<Metadata> {
  const { reqTenant, category: cat } = await findTenantCategory(slug);
  if (!cat) return { title: "Category not found" };
  const baseUrl = reqTenant.siteUrl;
  const href = categoryHref(slug);
  const url = `${baseUrl}${href === "/" ? "" : href}`;
  const brandName = reqTenant.name || "NewsLinks Portal";
  const nameEn = cat.nameEn || cat.name;
  return {
    title: { absolute: metaTitle(`${nameEn} News - ${cat.name}`) },
    description: metaDescription(
      cat.description ||
        `${cat.name} (${nameEn}) latest news, analysis, and special stories from ${brandName}.`,
    ),
    alternates: { canonical: url },
    openGraph: {
      title: cat.name,
      url,
      type: "website",
      locale: "te_IN",
    },
  };
}

export async function CategoryHubView({ slug }: { slug: string }) {
  const { reqTenant, tenantWhere, category } = await findTenantCategory(slug);
  if (!category) return notFound();

  const tenantSlug = reqTenant.slug || undefined;
  const [config, articles, trending] = await Promise.all([
    getSiteConfig(tenantSlug),
    prisma.content.findMany({
      where: { categoryId: category.id, type: "ARTICLE", status: "PUBLISHED", deletedAt: null, ...tenantWhere },
      orderBy: { publishedAt: "desc" },
      take: 30,
      select: { id: true, title: true, slug: true, summary: true, featuredImage: true, category: { select: { name: true, slug: true } } },
    }),
    getCategoryTrending(category.id, 8),
  ]);

  const pages = await getHubPageCount({ ...categoryWhere(category.id), ...tenantWhere }, HUB_PAGE_SIZE.category);

  return (
    <>
      <SectionHub
        config={config}
        slug={slug}
        title={category.name.trim().endsWith("వార్తలు") ? category.name : `${category.name} వార్తలు`}
        breadcrumbName={category.name}
        emptyLabel={category.name}
        articles={articles}
        trending={trending}
        siteUrl={reqTenant.siteUrl}
      />
      <OlderStoriesLink basePath={`${reqTenant.pathPrefix}/${slug}`} pages={pages} />
    </>
  );
}

export async function CategoryView({ slug }: { slug: string }) {
  const { reqTenant, category } = await findTenantCategory(slug);
  if (!category) return notFound();

  const config = await getSiteConfig(reqTenant.slug || undefined);
  const breadcrumbLd = buildBreadcrumbListSchema({
    items: [
      { name: "Home", url: reqTenant.siteUrl },
      { name: category.name },
    ],
  });

  return (
    <div className="min-h-screen" style={{ background: "#fff" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: stringifyJsonLd(breadcrumbLd) }} />
      <SiteHeader config={config} activeSectionSlug={slug} />
      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "18px 12px 48px" }}>
        {/* Spec #4 F4 (#228) - category header with name + description so
            the hub has its own content surface for crawlers. The
            TemplateRenderer-rendered article grid follows below. */}
        <header style={{ marginBottom: 18, paddingBottom: 12, borderBottom: "1px solid #e5e7eb" }}>
          {/* "Telugu - English" on one line. Font sizes unchanged: Telugu big,
              English small/grey, separated by a dash. */}
          <h1 style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 8, margin: 0 }}>
            <span style={{ fontSize: 28, fontWeight: 900, color: "#111" }}>{category.name}</span>
            {category.nameEn && (
              <span style={{ fontSize: 13, fontWeight: 400, color: "#888" }}>- {category.nameEn}</span>
            )}
          </h1>
          {category.description && (
            <p style={{ fontSize: 15, color: "#444", marginTop: 8, lineHeight: 1.7, maxWidth: 720 }}>
              {category.description}
            </p>
          )}
        </header>
        <TemplateRenderer
          urlPath={`/category/${slug}`}
          ctx={{ categorySlug: slug }}
        />
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
