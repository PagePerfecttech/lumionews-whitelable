// Legacy article route. Articles now live at /telugu-news/<category>/<slug>
// (see lib/article-href.ts). This old /news/<slug>-<id8> path stays only to
// 301-redirect already-indexed / shared links to the new canonical URL.

import { notFound, permanentRedirect } from "next/navigation";
import { getArticleBySlug } from "@/lib/db-queries";
import { articleHref, parseSlugId } from "@/lib/article-href";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

type Params = Promise<{ slugid: string }>;

// Old URLs carried a trailing -<id8> suffix; strip it to get the slug. Fall
// back to treating the whole segment as the slug (defensive).
async function findArticle(slugid: string) {
  const parsed = parseSlugId(slugid);
  if (parsed) {
    const a = await getArticleBySlug(parsed.slug);
    if (a?.slug) return a;
  }
  const a2 = await getArticleBySlug(slugid);
  return a2?.slug ? a2 : null;
}

export default async function LegacyNewsRedirect({ params }: { params: Params }) {
  const [{ slugid }, reqTenant] = await Promise.all([params, resolveRequestTenant()]);
  const article = await findArticle(slugid);
  if (!article) return notFound();
  permanentRedirect(tenantPublicHref(articleHref(article as never), reqTenant.pathPrefix));
}
