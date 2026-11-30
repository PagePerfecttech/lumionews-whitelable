// Fire-and-forget on-demand revalidation of the PUBLIC web app (apps/web).
//
// apps/web is a separate Next.js process with its own ISR page cache, so a
// revalidatePath() here in admin can't reach it. After a publish we POST the
// affected public paths to apps/web's /api/revalidate-content endpoint so they
// refresh immediately instead of waiting out the page's ISR TTL (home = 30s).
//
// Mirrors the proven menu-publish → /api/revalidate-menu pattern. Never throws
// and never blocks the caller: a slow/unreachable web app must not break a
// publish, and the ISR TTL is the safety net (the page still refreshes within
// its window even if this ping is lost).

/**
 * Ping the web app to revalidate the given public paths. The homepage ("/") is
 * always revalidated by the endpoint, so callers only pass the extra paths
 * (article URL, district/constituency/category hubs). Pass nothing to refresh
 * just the homepage.
 */
import { revalidatePath, revalidateTag } from "next/cache";

export interface RevalidateOptions {
  tenantSlug?: string | null;
  paths?: string[];
  tags?: string[];
}

export function buildTenantRevalidationPaths(
  paths: string[] = [],
  tenantSlug?: string | null,
): string[] {
  const cleanPaths = ["/", ...paths].filter(
    (p): p is string => typeof p === "string" && p.startsWith("/"),
  );
  const expanded = new Set<string>(cleanPaths);
  const slug = tenantSlug?.trim().toLowerCase();
  if (slug) {
    for (const p of cleanPaths) {
      if (p === "/") {
        expanded.add(`/${slug}`);
      } else if (!p.startsWith(`/${slug}/`) && p !== `/${slug}`) {
        expanded.add(`/${slug}${p}`);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Revalidate tenant-scoped routes and cache tags directly in the running
 * Next.js process, and optionally notify an external web URL if configured.
 */
export function revalidateTenantCache({
  tenantSlug,
  paths = [],
  tags = [],
}: RevalidateOptions = {}): string[] {
  const allPaths = buildTenantRevalidationPaths(paths, tenantSlug);
  for (const p of allPaths) {
    try {
      revalidatePath(p);
      revalidatePath(p, "layout");
    } catch {
      /* individual bad path must not abort revalidation */
    }
  }
  for (const t of tags) {
    if (!t) continue;
    try {
      revalidateTag(t, "global");
    } catch {
      /* non-fatal */
    }
  }
  return allPaths;
}

/**
 * Backward-compatible revalidation trigger used after content, settings,
 * category, menu, or page-builder mutations.
 */
export function pingWebRevalidate(
  paths: string[] = [],
  tenantSlug?: string | null,
  tags: string[] = [],
): void {
  revalidateTenantCache({ tenantSlug, paths, tags });

  const externalUrl = process.env.EXTERNAL_WEB_REVALIDATE_URL;
  if (!externalUrl) return;

  void fetch(`${externalUrl.replace(/\/+$/, "")}/api/revalidate-content`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-revalidate-secret": process.env.MENU_REVALIDATE_SECRET || "",
    },
    body: JSON.stringify({ paths, tenantSlug, tags }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {
    /* non-fatal */
  });
}
