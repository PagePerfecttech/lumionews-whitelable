import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaClient } from "@prisma/client";

const tenantStorage = new AsyncLocalStorage<string | null>();

/**
 * Execute a callback with an active tenantId bound to AsyncLocalStorage.
 * Every Prisma query on TENANT_SCOPED_MODELS inside `fn` automatically
 * injects `tenantId` into reads, counts, updates, deletes, and creates.
 */
export function runWithTenant<T>(tenantId: string | null, fn: () => T): T {
  return tenantStorage.run(tenantId, fn);
}

/** Returns the active AsyncLocalStorage tenantId, or null if unscoped. */
export function getCurrentTenantId(): string | null {
  return tenantStorage.getStore() ?? null;
}

/**
 * Execute a callback inside a PostgreSQL transaction with BOTH:
 * 1) `SET LOCAL app.current_tenant_id` (enforced by PostgreSQL RLS)
 * 2) `AsyncLocalStorage` Prisma query scoping (`runWithTenant`)
 */
export async function withTenantTransaction<T>(
  tenantId: string,
  fn: (tx: Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
    return runWithTenant(tenantId, () => fn(tx));
  });
}

const TENANT_SCOPED_MODELS = new Set([
  "Content",
  "Category",
  "Ad",
  "EpaperEdition",
  "EpaperTemplate",
  "EpaperMaster",
  "EpaperAdAsset",
  "EpaperImageAsset",
  "EpaperRenderJob",
  "User",
  "SiteConfig",
  "Media",
  "MediaMirror",
  "Comment",
  "AppUser",
  "AppComment",
  "Poll",
  "Menu",
  "Template",
  "TemplateAssignment",
  "CompositeBlock",
  "VisualPage",
  "VisualBlock",
  "Redirect",
  "AuditLog",
  "Invoice",
  "Desk",
  "PressCard",
  "PaymentConfig",
  "ContentPayment",
  "PayoutBatch",
  "VideoOptimization",
  "MandiPrice",
  "PreciousMetalRate",
]);

function injectTenantScope(model: string | undefined, operation: string, args: any): any {
  const tenantId = getCurrentTenantId();
  if (!tenantId || !model || !TENANT_SCOPED_MODELS.has(model)) return args;

  const next = args ? { ...args } : {};
  if (["findMany", "findFirst", "count", "aggregate", "groupBy", "updateMany", "deleteMany"].includes(operation)) {
    const where = next.where ?? {};
    if (where.tenantId === undefined) {
      next.where = { ...where, tenantId };
    }
  } else if (operation === "create") {
    const data = next.data ?? {};
    if (data.tenantId === undefined) {
      next.data = { ...data, tenantId };
    }
  } else if (operation === "createMany" && Array.isArray(next.data)) {
    next.data = next.data.map((row: any) => (row?.tenantId === undefined ? { ...row, tenantId } : row));
  }
  return next;
}

// Ensure DATABASE_URL is set so PrismaClient does not crash on instantiation during build prerendering
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://build:build@localhost:5432/build";
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Soft-delete auto-filter (Spec #1 follow-up - see Content.deletedAt).
// Every `content.findMany / findFirst / count / aggregate` call gets
// `deletedAt: null` injected into its where clause unless the caller
// explicitly sets `deletedAt` (e.g. trash view = `deletedAt: { not: null }`).
// findUnique stays untouched so internal flows that lookup by id keep
// working (the route handlers add their own visibility checks).
function injectSoftDeleteFilter(args: any) {
  const where = args?.where ?? {};
  if (where.deletedAt !== undefined) return args;
  return { ...args, where: { ...where, deletedAt: null } };
}

// Models containing strictly sensitive financial, audit, or credentials records.
// Access to these models during build placeholder operations is forbidden.
const STRICT_SECURITY_MODELS = new Set([
  "AuditLog",
  "PaymentConfig",
  "ContentPayment",
]);

// Auth models whose unique lookups represent credential/session validation.
const AUTH_IDENTITY_MODELS = new Set(["User", "AppUser", "ReporterProfile"]);

function isBuildPrerenderFallback(): boolean {
  return (
    process.env.NEXT_PHASE === "phase-production-build" ||
    !process.env.DATABASE_URL ||
    process.env.DATABASE_URL.includes("build:build@localhost:5432/build") === true
  );
}

function buildClient() {
  const base = new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          // If using the dummy build placeholder during static prerender, return immediately without network latency
          if (isBuildPrerenderFallback()) {
            // Strictly sensitive financial and audit models are never accessible during placeholder build
            if (model && STRICT_SECURITY_MODELS.has(model)) {
              throw new Error(
                `[Prisma Security] Access to sensitive model '${model}' is disallowed during build-time placeholder operations.`
              );
            }
            // Auth/Identity unique lookups (sessions/credentials) must fail closed
            if (model && AUTH_IDENTITY_MODELS.has(model) && operation === "findUnique") {
              throw new Error(
                `[Prisma Security] Unique authentication lookup on '${model}' is disallowed during build-time placeholder operations.`
              );
            }
            // All mutating operations during build placeholder must fail
            if (
              operation === "create" ||
              operation === "createMany" ||
              operation === "update" ||
              operation === "updateMany" ||
              operation === "upsert" ||
              operation === "delete" ||
              operation === "deleteMany"
            ) {
              throw new Error(
                `[Prisma Security] Mutation operation '${operation}' on '${model}' is disallowed during build-time placeholder operations.`
              );
            }
            if (operation === "findMany") return [];
            if (operation === "findFirst" || operation === "findUnique") return null;
            if (operation === "count") return 0;
            if (operation === "aggregate") return { _count: 0 };
          }

          // Automatically enforce tenantId scope when executing inside runWithTenant(tenantId, ...)
          const scopedArgs = injectTenantScope(model, operation, args);

          // In all runtime, development, and production operations, execute query directly and allow real errors to surface
          return await query(scopedArgs);
        },
      },
      content: {
        findMany({ args, query }) { return query(injectSoftDeleteFilter(args)); },
        findFirst({ args, query }) { return query(injectSoftDeleteFilter(args)); },
        count({ args, query }) { return query(injectSoftDeleteFilter(args)); },
        aggregate({ args, query }) { return query(injectSoftDeleteFilter(args)); },
        groupBy({ args, query }) {
          const where = args?.where ?? {};
          if (where.deletedAt !== undefined) return query(args);
          return query({ ...args, where: { ...where, deletedAt: null } });
        },
      },
    },
  }) as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? buildClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// Re-export named enums + the `Prisma` namespace from @prisma/client.
//
// We previously used `export * from "@prisma/client"`, but Turbopack can't
// statically analyse a CommonJS module's exports, so every Next.js route
// that imports `@rayalaseema/db` printed an `unexpected export *` warning
// on each compile. Listing names explicitly tells the bundler exactly what
// is re-exported and silences the warning.
//
// Add a name here when a consumer needs to import a new Prisma enum / type
// via `@rayalaseema/db`.
export {
  Prisma,
  PrismaClient,
  Role,
  ArticleStatus,
  Language,
  MediaType,
  EpaperWorkflowState,
  EpaperImageAssetCategory,
  EpaperTemplateType,
  SocialPlatform,
  SocialPostStatus,
  DeskBranch,
  AdPosition,
  KycStatus,
  ProfileUpdateRequestStatus,
  PaymentStatus,
  ContentType,
  MenuLocation,
  MenuItemTargetType,
  PressCardStatus,
} from "@prisma/client";

export * from "./payload-schemas";
export * from "./content-input-schemas";
export * from "./user-input-schemas";
export * from "./taxonomy-input-schemas";
export * from "./menu-schemas";
export * from "./page-builder-schemas";
export * from "./page-builder-pattern";
export * from "./youtube-description";
export * from "./index-tier";
export * from "./press-card";
export * from "./setup-service";
export {
  type BlockType as EpaperBlockType,
  type Block as EpaperBlock,
  type TemplateSpec as EpaperTemplateSpec,
  buildDefaultEpaperTemplates,
  seedEpaperTemplates,
} from "./epaper-seed";
export default prisma;


