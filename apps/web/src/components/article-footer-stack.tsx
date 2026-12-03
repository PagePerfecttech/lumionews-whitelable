// Eenadu-style article closing stack (owner-approved anatomy, 2026-08-10):
// sign-off credit, "Read latest ..." internal links, follow row, published
// timestamp. Renders after tags, before related - all editorial/navigation
// value ends before any monetization begins.
//
// Self-fetching server component: the article projection carries only slugs,
// and the social URLs live in SiteConfig - both are cached lookups.

import Link from "next/link";
import { cache } from "react";
import { prisma } from "@rayalaseema/db";
import { getSiteConfig } from "@/lib/db-queries";
import { getTenantConfig } from "@rayalaseema/config";
import { safeHref } from "@/lib/url-safety";

const FOLLOW: { name: string; key: string }[] = [
  { name: "Facebook", key: "facebook_url" },
  { name: "Twitter", key: "twitter_url" },
  { name: "Instagram", key: "instagram_url" },
  { name: "YouTube", key: "youtube_url" },
  // Renders only once the admin sets google_news_url in SiteConfig (the
  // publication page URL from Publisher Center). No placeholder link.
  { name: "Google News", key: "google_news_url" },
];

const getGeoNames = cache(async (districtSlug: string, constituencySlug?: string | null) => {
  const district = await prisma.district.findUnique({
    where: { slug: districtSlug },
    select: { name: true },
  });
  const constituency = constituencySlug
    ? await prisma.constituency.findFirst({ where: { slug: constituencySlug }, select: { name: true } })
    : null;
  return { districtName: district?.name ?? null, constituencyName: constituency?.name ?? null };
});

export async function ArticleFooterStack({
  authorName,
  deskName,
  districtSlug,
  constituencySlug,
  categoryName,
  categorySlug,
  publishedAt,
}: {
  authorName: string;
  deskName?: string | null;
  districtSlug?: string | null;
  constituencySlug?: string | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  publishedAt: Date | null;
}) {
  const { resolveRequestTenant } = await import("@/lib/request-tenant");
  const { tenantPublicHref } = await import("@/lib/tenant-links");
  const reqTenant = await resolveRequestTenant();
  const ph = (p: string) => tenantPublicHref(p, reqTenant.pathPrefix);
  const config = (await getSiteConfig(reqTenant.slug || undefined)) as Record<string, string | undefined>;
  const geo = districtSlug ? await getGeoNames(districtSlug, constituencySlug) : null;

  const follows = FOLLOW.filter((f) => !!config[f.key]);
  // Geo articles read-latest into their district; others into their category.
  const readLatest = districtSlug && geo?.districtName
    ? { href: ph(`/${districtSlug}`), label: `${geo.districtName} జిల్లా వార్తలు` }
    : categorySlug
      ? { href: ph(`/${categorySlug}`), label: `${categoryName} వార్తలు` }
      : null;

  return (
    <div style={{ marginTop: 24, borderTop: "1px solid #eee", paddingTop: 14 }}>
      {/* Sign-off: desk/reporter + place, right-aligned - the hyperlocal
          authenticity stamp. Real data only (author/desk + constituency). */}
      <p style={{ textAlign: "right", fontSize: 14, fontWeight: 700, color: "#333", marginBottom: 14 }}>
        - {deskName || authorName}
        {geo?.constituencyName ? `, ${geo.constituencyName}` : ""}
      </p>

      <div style={{ fontSize: 14, lineHeight: 2 }}>
        {readLatest && (
          <p style={{ margin: 0 }}>
            ▸ తాజా{" "}
            <Link href={readLatest.href} style={{ color: "var(--color-brand)", fontWeight: 700, textDecoration: "none" }}>
              {readLatest.label}
            </Link>
            {" "}మరియు{" "}
            <Link href={ph("/latest-news-list")} style={{ color: "var(--color-brand)", fontWeight: 700, textDecoration: "none" }}>
              తెలుగు వార్తలు
            </Link>{" "}
            చదవండి.
          </p>
        )}
        {follows.length > 0 && (
          <p style={{ margin: 0 }}>
            ▸ Follow us on{" "}
            {follows
              .map((f) => ({
                ...f,
                href: safeHref(
                  f.key === "whatsapp_number"
                    ? `https://wa.me/${String(config[f.key] || "").replace(/\D/g, "")}`
                    : config[f.key]
                ),
              }))
              .filter((f) => Boolean(f.href))
              .map((f, i, arr) => (
                <span key={f.key}>
                  {i > 0 && (i === arr.length - 1 ? " & " : ", ")}
                  <a
                    href={f.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--color-brand)", fontWeight: 700, textDecoration: "none" }}
                  >
                    {f.name}
                  </a>
                </span>
              ))}
            .
          </p>
        )}
      </div>

      {publishedAt && (
        <p style={{ fontSize: 12, color: "#888", marginTop: 12, borderLeft: "3px solid var(--color-brand)", paddingLeft: 8 }}>
          Published : {new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kolkata",
            day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
          }).format(publishedAt)}{" "}IST
        </p>
      )}

      {/* గమనిక small-print (anatomy #7): the compliance/liability note that
          closes the editorial stack before any monetization. */}
      <p
        style={{
          fontSize: 11.5, color: "#8a5200", background: "#fff8ec", border: "1px solid #f2e2c4",
          padding: "8px 10px", marginTop: 14, lineHeight: 1.6,
        }}
      >
        <strong>గమనిక:</strong> ఈ కథనంలోని అభిప్రాయాలు, వ్యాఖ్యలు సంబంధిత వ్యక్తులవి.
        ప్రకటనలు/వాణిజ్య సమాచారం విషయంలో పాఠకులు తగిన జాగ్రత్త వహించాలి; వాటి
        నాణ్యత లేదా లోపాలకు {config.site_title_local || config.site_title || reqTenant.nameLocal || reqTenant.name || "News Portal"} యాజమాన్యం బాధ్యత వహించదు. సవరణల కోసం{" "}
        <Link href={ph("/corrections-policy")} style={{ color: "#8a5200", fontWeight: 700 }}>సవరణల విధానం</Link> చూడండి.
      </p>
    </div>
  );
}
