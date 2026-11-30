/**
 * Database query caching utilities using Next.js unstable_cache.
 * 
 * This layer caches frequently-accessed static queries (categories, desks, config)
 * to reduce database round-trips. All cached queries use server-side caching with
 * revalidation tags so admin edits automatically invalidate the cache.
 * 
 * Pattern:
 *   const data = await cachedQuery(
 *     ['categories-active'],  // cache key + revalidation tag
 *     () => prisma.category.findMany({ where: { active: true } }),
 *     { revalidate: 3600 }    // 1 hour TTL
 *   );
 */

import { unstable_cache } from 'next/cache';

type CacheKey = string | (string | number)[];
type CacheFunction<T> = () => Promise<T>;

interface CacheOptions {
  /**
   * Cache time-to-live in seconds. Default: 3600 (1 hour).
   * Public list queries: 300–3600s (5min–1hr)
   * Admin config: 3600s (1hr)
   * Tag-based revalidation preferred over TTL when possible.
   */
  revalidate?: number | false;
  
  /**
   * Revalidation tag for on-demand cache invalidation.
   * Use when you need to bust cache on updates (e.g., editing a category).
   * Pattern: revalidatePath() or revalidateTag() in mutation handlers.
   * Example: tags: ['categories'] busted by revalidateTag('categories') in POST/PUT/DELETE
   */
  tags?: string[];
}

/**
 * Cache a database query using Next.js unstable_cache.
 * 
 * Usage:
 * ```ts
 * // Cache categories for 1 hour, invalidated by 'categories' tag
 * const categories = await cachedQuery(
 *   ['categories', 'active'],
 *   () => prisma.category.findMany({ where: { active: true } }),
 *   { revalidate: 3600, tags: ['categories'] }
 * );
 * ```
 * 
 * @param key Cache key (string or array, will be serialized)
 * @param fn Async function that fetches data
 * @param options Cache TTL and revalidation tags
 * @returns Cached result
 */
export async function cachedQuery<T>(
  key: CacheKey,
  fn: CacheFunction<T>,
  options: CacheOptions = {}
): Promise<T> {
  const { revalidate = 3600, tags = [] } = options;
  
  const cacheKey = Array.isArray(key) ? key.join(':') : key;
  
  const cached = unstable_cache(fn, [cacheKey], {
    revalidate,
    tags,
  });

  return cached();
}

/**
 * Helper to generate a revalidation tag for a resource.
 * Usage: 
 *   - Tag: `categoryTag('sports')` → 'category:sports'
 *   - Invalidate: `revalidateTag(categoryTag('sports'))`
 */
function normalizeTenantScope(tenantSlug?: string | null): string {
  const clean = (tenantSlug || '').trim().toLowerCase();
  return clean || 'global';
}

export const categoryTag = (slug: string, tenantSlug?: string | null) =>
  `category:${normalizeTenantScope(tenantSlug)}:${slug}`;
export const deskTag = (slug: string, tenantSlug?: string | null) =>
  `desk:${normalizeTenantScope(tenantSlug)}:${slug}`;
export const configTag = (tenantSlug?: string | null) =>
  `config:${normalizeTenantScope(tenantSlug)}`;
export const categoriesTag = (tenantSlug?: string | null) =>
  `categories:${normalizeTenantScope(tenantSlug)}`;
export const desksTag = (tenantSlug?: string | null) =>
  `desks:${normalizeTenantScope(tenantSlug)}`;
export const menuTag = (tenantSlug?: string | null) =>
  `menu:${normalizeTenantScope(tenantSlug)}`;
export const pageBuilderTag = (tenantSlug?: string | null) =>
  `page-builder:${normalizeTenantScope(tenantSlug)}`;

/**
 * Typed cache wrapper for common queries.
 * These follow established patterns and are reused across routes.
 */

import { prisma } from '@rayalaseema/db';

/**
 * Fetch all active categories for a tenant, cached for 1 hour.
 * Invalidated when categories are created/updated/deleted.
 */
export async function getCachedActiveCategories(tenantId?: string | null, tenantSlug?: string | null) {
  const scope = normalizeTenantScope(tenantSlug || tenantId);
  return cachedQuery(
    ['categories', 'active', scope],
    () => prisma.category.findMany({
      where: {
        active: true,
        ...(tenantId ? { tenantId } : { tenantId: null }),
      },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { contents: true } } },
    }),
    { revalidate: 3600, tags: [categoriesTag(tenantSlug)] }
  );
}

/**
 * Fetch all desks by branch for a tenant, cached for 1 hour.
 * Invalidated when desks are created/updated/deleted.
 */
export async function getCachedDesksByBranch(
  branch?: string,
  tenantId?: string | null,
  tenantSlug?: string | null
) {
  const scope = normalizeTenantScope(tenantSlug || tenantId);
  return cachedQuery(
    ['desks', branch || 'all', scope],
    () => prisma.desk.findMany({
      where: {
        ...(branch ? { branch: branch as any } : {}),
        ...(tenantId ? { tenantId } : { tenantId: null }),
      },
      include: { _count: { select: { contents: true } } },
      orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    { revalidate: 3600, tags: [desksTag(tenantSlug)] }
  );
}

/**
 * Fetch site configuration for a tenant, cached for 1 hour.
 * Invalidated when config is updated.
 */
export async function getCachedSiteConfig(tenantId?: string | null, tenantSlug?: string | null) {
  const scope = normalizeTenantScope(tenantSlug || tenantId);
  return cachedQuery(
    ['config', 'site', scope],
    () => prisma.siteConfig.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
    }),
    { revalidate: 3600, tags: [configTag(tenantSlug)] }
  );
}
