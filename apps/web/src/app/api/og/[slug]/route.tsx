import { ImageResponse } from "next/og";
import { prisma } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const tWhere = getTenantContentWhere(reqTenant);
  const [article, config] = await Promise.all([
    prisma.content.findFirst({
      where: { slug, deletedAt: null, ...tWhere },
      select: { title: true, summary: true, type: true, category: { select: { name: true } } },
    }),
    getSiteConfig(reqTenant.slug || undefined).catch(() => ({} as Record<string, string>)),
  ]);
  const brandName = config.site_title_local || config.site_title || reqTenant.nameLocal || reqTenant.name || "NewsLinks";
  const tagline = config.site_tagline || config.tagline || "Digital News Network";
  let domain = "newslinks.in";
  const resolvedUrl = reqTenant.siteUrl || config.site_url;
  if (resolvedUrl) {
    try {
      const u = /^https?:\/\//i.test(resolvedUrl.trim()) ? resolvedUrl.trim() : `https://${resolvedUrl.trim()}`;
      domain = new URL(u).hostname;
    } catch { }
  }
  const title = article?.title || brandName;
  const category = article?.category?.name || "వార్తలు";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          background: "linear-gradient(135deg, #fff 0%, #fef2f2 100%)",
          padding: 60, justifyContent: "space-between",
          fontFamily: "system-ui",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 12, height: 56, background: "#E01B1B", borderRadius: 2 }} />
          <div style={{ fontSize: 28, fontWeight: 800, color: "#E01B1B", letterSpacing: 1 }}>
            {brandName}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{
            fontSize: 18, fontWeight: 700, color: "#fff",
            background: "#E01B1B", padding: "8px 18px", borderRadius: 4,
            alignSelf: "flex-start", textTransform: "uppercase", letterSpacing: 1,
          }}>
            {category}
          </div>
          <div style={{
            fontSize: title.length > 80 ? 48 : 60,
            fontWeight: 900, color: "#111", lineHeight: 1.15,
            maxWidth: 1080,
          }}>
            {title}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 22, color: "#6b6155" }}>
          <span>{tagline.toUpperCase()}</span>
          <span style={{ fontWeight: 700 }}>{domain}</span>
        </div>
      </div>
    ),
    {
      width: 1200, height: 630,
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
        Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
      },
    },
  );
}
