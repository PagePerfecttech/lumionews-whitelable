"use client";

import { usePathname } from "next/navigation";
import {
  extractTenantPrefixFromPathname,
  tenantAdminHref,
  tenantPublicHref,
} from "./tenant-links";

/**
 * Client-side hook that derives `tenantPrefix` from the current browser path
 * (`/{slug}/admin/...` on path-hosted NewsLinks, or `""` on custom domains/subdomains)
 * and strips the tenant prefix when checking active routes.
 */
export function useTenantPaths(explicitPrefix?: string | null) {
  const rawPathname = usePathname() || "";
  const detectedPrefix = extractTenantPrefixFromPathname(rawPathname);
  const tenantPrefix = (explicitPrefix !== undefined && explicitPrefix !== null ? explicitPrefix : detectedPrefix).replace(/\/+$/, "");

  const internalPathname =
    tenantPrefix && rawPathname.startsWith(tenantPrefix)
      ? rawPathname.slice(tenantPrefix.length) || "/"
      : rawPathname;

  return {
    tenantPrefix,
    rawPathname,
    internalPathname,
    adminHref: (href: string) => tenantAdminHref(href, tenantPrefix),
    publicHref: (href: string) => tenantPublicHref(href, tenantPrefix),
  };
}
