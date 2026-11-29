import { prisma } from "../src/index";

const TENANT_TABLES = [
  "contents",
  "users",
  "ads",
  "epaper_editions",
  "media",
  "comments",
  "polls",
  "menus",
  "visual_pages",
  "redirects",
  "audit_logs",
  "Invoice",
];

async function main() {
  console.log("[RLS] Enabling PostgreSQL Row-Level Security on tenant tables...");
  for (const table of TENANT_TABLES) {
    const quoted = `"${table}"`;
    await prisma.$executeRawUnsafe(`ALTER TABLE ${quoted} ENABLE ROW LEVEL SECURITY;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE ${quoted} FORCE ROW LEVEL SECURITY;`);
    await prisma.$executeRawUnsafe(`DROP POLICY IF EXISTS tenant_isolation ON ${quoted};`);
    await prisma.$executeRawUnsafe(`
      CREATE POLICY tenant_isolation ON ${quoted}
      USING (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR "tenantId" = current_setting('app.current_tenant_id', true)
      )
      WITH CHECK (
        NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
        OR "tenantId" = current_setting('app.current_tenant_id', true)
      );
    `);
    console.log(`[RLS] Policy applied on ${quoted}`);
  }
  console.log("[RLS] All tenant tables protected.");
}

main()
  .catch((err) => {
    console.error("[RLS] Error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
