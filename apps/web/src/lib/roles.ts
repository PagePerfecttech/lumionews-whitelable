// Single source of truth for the role hierarchy and what each role gets to
// see in the admin portal. The four roles match the Postgres `Role` enum:
//
//   ADMIN       - full access (HR, payments, settings, every editorial action)
//   EDITOR      - Sub Editor + Approve / Publish + breaking news + ePaper
//   SUB_EDITOR  - Pick up review, Reject; cannot Approve / Publish
//   REPORTER    - Write own articles, view earnings, edit profile (sandboxed)
//
// `roles` arrays on each sidebar item declare visibility. API-side
// `requireAuth([...])` checks remain the authoritative server-side gate;
// the sidebar filtering is just so a reporter doesn't see fourteen admin
// items that would 403 if clicked.

export type Role = "ADMIN" | "EDITOR" | "SUB_EDITOR" | "REPORTER";

// Where each role lands after login. In the merged web app, staff dashboard lives under /admin.
export function landingFor(role: Role | string | undefined): string {
  switch (role) {
    case "REPORTER":
      return "/admin/reporter";
    case "SUB_EDITOR":
      return "/admin/review";
    case "EDITOR":
    case "ADMIN":
    default:
      return "/admin";
  }
}

// Coarse-grained "can this role hit this top-level area?" check used by
// the root-page redirect. Doesn't replace API-level requireAuth - that
// stays the source of truth for what mutations a role can perform.
export function canVisit(role: Role | string | undefined, pathname: string): boolean {
  const withoutTenant = pathname.replace(/^\/(?!admin\/|reporter\/|superadmin\/)[a-z0-9-]+(?=\/(?:admin|reporter)(?:\/|$))/i, "");
  const normalized = withoutTenant.replace(/^\/admin/, "") || "/";
  if (
    normalized === "/change-password" ||
    withoutTenant === "/admin/change-password" ||
    withoutTenant === "/admin/logout" ||
    withoutTenant === "/logout"
  ) {
    return true;
  }
  if (role === "ADMIN") return true;
  if (role === "REPORTER") {
    // Reporter web portal mirrors the Expo app - everything lives under
    // /reporter (home), /reporter/articles, /reporter/earnings, /reporter/profile.
    // Anything else bounces to /reporter.
    if (normalized === "/login" || normalized.startsWith("/api/")) return true;
    return normalized === "/reporter" || normalized.startsWith("/reporter/");
  }
  // SUB_EDITOR + EDITOR: blocked from the HR/finance/settings/monetization/BYOK cluster.
  const adminOnly = [
    "/users",
    "/payments",
    "/settings",
    "/subscription",
    "/categories",
    "/desks",
    "/ads",
    "/epaper-templates",
    "/setup-portal",
  ];
  if (role === "SUB_EDITOR") {
    // Sub editor: focused editorial & review cluster
    const editorOnly = [
      "/analytics",
      "/assignments",
      "/breaking-news",
      "/videos",
      "/gallery",
      "/stories",
      "/reels",
      "/cartoons",
      "/news-feed",
      "/rss-import",
      "/mandi",
      "/precious-metals",
      "/polls",
      "/comments",
      "/app-comments",
      "/push",
      "/epaper",
      "/epaper-ads",
      "/epaper-images",
      "/epaper-analytics",
      "/profile-requests",
      "/audit-log",
      "/page-builder",
      "/menu-builder",
      "/redirects",
      "/seo",
    ];
    if (adminOnly.some((p) => normalized === p || normalized.startsWith(p + "/"))) return false;
    if (editorOnly.some((p) => normalized === p || normalized.startsWith(p + "/"))) return false;
    return true;
  }
  // EDITOR: only blocked from the admin-only cluster.
  return !adminOnly.some((p) => normalized === p || normalized.startsWith(p + "/"));
}
