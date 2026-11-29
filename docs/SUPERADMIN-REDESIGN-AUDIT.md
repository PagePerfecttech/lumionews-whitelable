# NewsLinks Super Admin — Redesign Gap Audit (Milestone 1)

**Target:** `/superadmin` (`apps/web/src/app/superadmin/page.tsx` & `apps/web/src/components/superadmin/superadmin-dashboard.tsx`)

## Gap Analysis Against Enterprise Specification
1. **Design System & Shell:** Current UI is a 2,800-line monolithic dark-slate component with top tabs instead of a collapsible charcoal sidebar + clean light enterprise workspace (Linear/Stripe/Vercel style), breadcrumbs, global search, and quick actions.
2. **Overview & Analytics:** Missing ARR, expiring-soon count, reporter count, storage usage (`Media.size`), verified domain count, real DB revenue/growth charts, and operational widgets (recent payments, expiring subscriptions, recent leads, admin activity).
3. **Publisher Detail Workspace:** No per-tenant detail view showing that tenant's users, content, reporters, domains, storage, billing, and activity logs.
4. **Lead-to-Publisher Conversion:** Leads CRM supports status updates, but lacks one-click atomic **Convert to Publisher** (`convertedTenantId` guard against duplicate tenants).
5. **Platform Health & Security Center:** Health card was static; needs real DB connectivity/size check, integration configuration status, and real `AuditLog` trail for all Super Admin mutations.
