/**
 * Shared tenant URL helpers for both Multi-Tenant Path mode (`newslinks.in/{slug}/...`)
 * and Custom Domain / Subdomain mode (`publisher.com/...`, `{slug}.newslinks.in/...`).
 *
 * Notice all functions are pure string operations so they work identically in
 * Server Components, API route handlers, and Client Components.
 */

export function extractTenantPrefixFromPathname(pathname?: string | null): string {
  if (!pathname) return "";
  const m = pathname.match(/^\/([a-z0-9-]+)\/(?:admin|reporter)(?:\/|$)/i);
  if (m && m[1].toLowerCase() !== "superadmin") {
    return `/${m[1].toLowerCase()}`;
  }
  return "";
}

/**
 * Ensures an admin/reporter CMS path preserves the active tenant slug prefix
 * (`/{tenantSlug}/admin/...`) without losing query parameters or double-prefixing.
 */
export function tenantAdminHref(href: string, tenantPrefix?: string | null): string {
  if (!href) return tenantPrefix ? `${tenantPrefix}/admin` : "/admin";
  if (/^https?:\/\//i.test(href)) return href;
  const prefix = (tenantPrefix || "").replace(/\/+$/, "");
  if (!prefix) return href;
  if (href === prefix || href.startsWith(`${prefix}/`)) return href;
  if (href.startsWith("/")) return `${prefix}${href}`;
  return `${prefix}/${href}`;
}

/**
 * Ensures a public news website path preserves `tenantPrefix` when running on
 * `newslinks.in/{slug}`, while staying root-relative on custom domains/subdomains.
 */
export function tenantPublicHref(href: string, tenantPrefix?: string | null): string {
  if (!href) return tenantPrefix || "/";
  if (/^(?:https?:|mailto:|tel:|#)/i.test(href)) return href;
  if (/^\/(?:api|admin|superadmin)(?:\/|$)/i.test(href)) return href;
  const prefix = (tenantPrefix || "").replace(/\/+$/, "");
  if (!prefix) return href;
  if (href === "/") return prefix;
  if (href === prefix || href.startsWith(`${prefix}/`)) return href;
  if (href.startsWith("/")) return `${prefix}${href}`;
  return `${prefix}/${href}`;
}
