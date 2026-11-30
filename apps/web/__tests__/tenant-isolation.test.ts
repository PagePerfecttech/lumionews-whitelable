import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractTenantPrefixFromPathname,
  tenantAdminHref,
  tenantPublicHref,
} from "../src/lib/tenant-links";
import { canVisit } from "../src/lib/roles";
import { getTenantContentWhere } from "../src/lib/request-tenant";

describe("Tenant Link Prefixing", () => {
  it("extracts tenant prefix from path-based admin and public routes", () => {
    assert.equal(extractTenantPrefixFromPathname("/acps/admin/content"), "/acps");
    assert.equal(extractTenantPrefixFromPathname("/n5news/admin"), "/n5news");
    assert.equal(extractTenantPrefixFromPathname("/admin/content"), "");
    assert.equal(extractTenantPrefixFromPathname("/superadmin/tenants"), "");
    assert.equal(extractTenantPrefixFromPathname("/breaking-news"), "");
  });

  it("builds tenant-scoped admin links without double-prefixing", () => {
    assert.equal(tenantAdminHref("/admin/content", "/acps"), "/acps/admin/content");
    assert.equal(tenantAdminHref("/acps/admin/content", "/acps"), "/acps/admin/content");
    assert.equal(tenantAdminHref("/admin", "/n5news"), "/n5news/admin");
    assert.equal(tenantAdminHref("/admin/analytics", ""), "/admin/analytics");
    assert.equal(tenantAdminHref("https://example.com", "/acps"), "https://example.com");
  });

  it("builds tenant-scoped public links without prefixing admin/superadmin/api", () => {
    assert.equal(tenantPublicHref("/", "/acps"), "/acps");
    assert.equal(tenantPublicHref("/breaking-news", "/acps"), "/acps/breaking-news");
    assert.equal(tenantPublicHref("/acps/breaking-news", "/acps"), "/acps/breaking-news");
    assert.equal(tenantPublicHref("/live-tv", ""), "/live-tv");
    assert.equal(tenantPublicHref("/api/config", "/acps"), "/api/config");
  });
});

describe("Tenant Content Isolation Helper", () => {
  it("returns strict tenantId filter for tenants and null filter for root", () => {
    assert.deepEqual(
      getTenantContentWhere({
        tenantId: "tenant_123",
        slug: "acps",
        name: "ACPS",
        nameLocal: null,
        logoUrl: null,
        siteUrl: "https://newslinks.in/acps",
        pathPrefix: "/acps",
        isPlatformHost: false,
        isCustomDomain: false,
      }),
      { tenantId: "tenant_123" },
    );

    assert.deepEqual(
      getTenantContentWhere({
        tenantId: null,
        slug: null,
        name: "NewsLinks",
        nameLocal: null,
        logoUrl: null,
        siteUrl: "https://newslinks.in",
        pathPrefix: "",
        isPlatformHost: true,
        isCustomDomain: false,
      }),
      { tenantId: null },
    );
  });
});

describe("Tenant CMS RBAC (canVisit)", () => {
  it("strips tenant prefix before evaluating role permissions", () => {
    assert.equal(canVisit("REPORTER", "/acps/admin/reporter"), true);
    assert.equal(canVisit("REPORTER", "/acps/admin/reporter/articles"), true);
    assert.equal(canVisit("REPORTER", "/acps/admin/content"), false);
    assert.equal(canVisit("REPORTER", "/acps/admin/users"), false);
    assert.equal(canVisit("REPORTER", "/acps/admin/settings"), false);
    assert.equal(canVisit("REPORTER", "/acps/admin/push"), false);

    assert.equal(canVisit("EDITOR", "/acps/admin/analytics"), true);
    assert.equal(canVisit("EDITOR", "/acps/admin/assignments"), true);
    assert.equal(canVisit("EDITOR", "/acps/admin/push"), true);
    assert.equal(canVisit("EDITOR", "/acps/admin/users"), false);

    assert.equal(canVisit("ADMIN", "/acps/admin/users"), true);
    assert.equal(canVisit("ADMIN", "/acps/admin/settings"), true);
    assert.equal(canVisit("ADMIN", "/acps/admin/push"), true);
  });
});
