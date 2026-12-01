// Article legacy / alias route. Articles live under /telugu-news/ (see lib/article-href.ts).
// This route ensures any /article/<slug> links (e.g. from menus, bookmarks, or social shares)
// gracefully 301-redirect to their canonical URL instead of returning a 404.

import { notFound, permanentRedirect } from "next/navigation";
import { getArticleBySlug } from "@/lib/db-queries";
import { articleHref } from "@/lib/article-href";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export default async function ArticleRouteRedirect({ params }: { params: Params }) {
  const [{ slug }, reqTenant] = await Promise.all([params, resolveRequestTenant()]);
  if (!slug) return notFound();

  const article = await getArticleBySlug(slug);
  if (!article || !article.slug) return notFound();

  permanentRedirect(tenantPublicHref(articleHref(article as never), reqTenant.pathPrefix));
}

