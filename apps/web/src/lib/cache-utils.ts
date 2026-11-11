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
export const categoryTag = (slug: string) => `category:${slug}`;
export const deskTag = (slug: string) => `desk:${slug}`;
export const configTag = () => 'config';
export const categoriesTag = () => 'categories';
export const desksTag = () => 'desks';

/**
 * Typed cache wrapper for common queries.
 * These follow established patterns and are reused across routes.
 */

import { prisma } from '@rayalaseema/db';

/**
 * Fetch all active categories, cached for 1 hour.
 * Invalidated when categories are created/updated/deleted.
 */
export async function getCachedActiveCategories() {
  return cachedQuery(
    ['categories', 'active'],
    () => prisma.category.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { contents: true } } },
    }),
    { revalidate: 3600, tags: [categoriesTag()] }
  );
}

/**
 * Fetch all desks by branch, cached for 1 hour.
 * Invalidated when desks are created/updated/deleted.
 */
export async function getCachedDesksByBranch(branch?: string) {
  return cachedQuery(
    ['desks', branch || 'all'],
    () => prisma.desk.findMany({
      where: branch ? { branch: branch as any } : undefined,
      include: { _count: { select: { contents: true } } },
      orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
    { revalidate: 3600, tags: [desksTag()] }
  );
}

/**
 * Fetch site configuration, cached for 1 hour.
 * Invalidated when config is updated.
 */
export async function getCachedSiteConfig() {
  return cachedQuery(
    ['config', 'site'],
    () => prisma.siteConfig.findMany(),
    { revalidate: 3600, tags: [configTag()] }
  );
}
