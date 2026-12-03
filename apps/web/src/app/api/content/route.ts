
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
// /api/content - unified content CRUD (Spec #1, issue #107).
// Replaces /api/articles + /api/videos + /api/reels + /api/stories +
// /api/galleries + /api/cartoons + /api/breaking-news once those are
// retired in Phase H (#131, #133).
//
// Validation: per-type payload Zod schemas live in @rayalaseema/db
// (packages/db/src/payload-schemas.ts). Bad payload → 400 with the
// field-level ZodError flattened.
import { NextRequest, NextResponse } from "next/server";
import {
  prisma,
  ContentType,
  safeValidatePayload,
  contentCreateSchema,
} from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { canSetStatus } from "@/lib/permissions";
import { rehostDataUrlFields, rehostBodyImages } from "@/lib/rehost-data-url";
import { ensureBlobHosted } from "@/lib/blob";
import { requireKyc } from "@/lib/kyc-guard";
import { logAudit } from "@/lib/audit";
import { pingWebRevalidate } from "@/lib/revalidate-web";
import { sanitizeSlug } from "@/lib/slug";
import { resolveDeskId } from "@/lib/desk-resolver";

const VALID_TYPES = Object.values(ContentType) as string[];

// GET /api/content - list with filters (type, status, category, search) + pagination
// GET /api/content - list with filters + pagination.
//
// Two pagination modes:
//
//   1. CURSOR (preferred, constant-time) - pass `?cursor=<id>&limit=15`.
//      Returns `nextCursor` (or null when done) and `hasMore`. Forward-only.
//      No `total` unless `?includeTotal=1` is also passed, because the count()
//      is what makes large pages slow in the first place.
//
//   2. OFFSET (legacy fallback) - pass `?page=2&limit=15` like before.
//      Returns `total` + `page` + `limit`. Cost grows with page number.
//      Use only for "jump to page N" UX - and even then, expensive past
//      page 50 on a multi-thousand-row table.
//
// The /content table page still uses offset today; switching it to cursor is
// a separate frontend PR (TanStack Query) so this route ships
// backward-compatibly.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor") || "";
    const page = parseInt(searchParams.get("page") || "1");
    // Default 10 matches the admin's standard per-page size across every
    // paginated table - callers can still override via ?limit=N up to 200.
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10"), 1), 200);
    const includeTotal = searchParams.get("includeTotal") === "1" || !cursor;
    const search = searchParams.get("search") || "";
    const type = searchParams.get("type") || "";
    const status = searchParams.get("status") || "";
    const category = searchParams.get("category") || "";

    const sessionTenantId: string | null = (session.user as any)?.tenantId ?? null;

    // `?ids=a,b,c` short-circuits - returns just those rows (lookup helper).
    const idsParam = searchParams.get("ids");
    if (idsParam) {
      const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 500);
      const items = await prisma.content.findMany({
        where: { id: { in: ids }, deletedAt: null, ...(sessionTenantId ? { tenantId: sessionTenantId } : {}) },
        select: { id: true, type: true, title: true, slug: true, summary: true, featuredImage: true },
      });
      return screenPatchstackResponse((NextResponse.json({ items, total: items.length, hasMore: false, nextCursor: null })), req, psProtection);
    }

    // Safety-net cleanup: soft-delete never-touched placeholder drafts scoped to this tenant
    if (page === 1 && !cursor && !search && sessionTenantId) {
      prisma.content.updateMany({
        where: {
          tenantId: sessionTenantId,
          status: "DRAFT",
          title: { startsWith: "Untitled " },
          featuredImage: null,
          deletedAt: null,
          createdAt: { lt: new Date(Date.now() - 60 * 60 * 1000) },
          OR: [{ body: null }, { body: "" }],
        },
        data: { deletedAt: new Date() },
      }).catch(() => {});
    }

    const where: any = {};
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { summary: { contains: search, mode: "insensitive" } },
      ];
    }
    if (type) {
      if (!VALID_TYPES.includes(type)) {
        return screenPatchstackResponse((NextResponse.json({ error: `Invalid type '${type}'. Must be one of: ${VALID_TYPES.join(", ")}` }, { status: 400 })), req, psProtection);
      }
      where.type = type;
    }
    if (status) where.status = status;
    if (category) where.categoryId = category;

    // Visibility:
    //   REPORTER   - only their own rows.
    //   SUB_EDITOR - rows in their assigned categories OR rows they authored.
    //                Mirrors /api/review's strict-assignment scope so a SE
    //                doesn't see sports articles when they only cover crime.
    //   EDITOR / ADMIN - everything (editor is the cross-
    //                category super-reviewer in this newsroom).
    if (session.user.role === "REPORTER") {
      where.authorId = session.user.id;
    } else if (session.user.role === "SUB_EDITOR") {
      const assignments = await prisma.userCategory.findMany({
        where: { userId: session.user.id },
        select: { categoryId: true },
      });
      const categoryIds = assignments.map((a) => a.categoryId);
      // OR clause merges with any existing search OR - wrap in AND so search
      // (title-contains) and scope (own-or-in-my-categories) both apply.
      const scopeOr = [
        { authorId: session.user.id },
        ...(categoryIds.length > 0 ? [{ categoryId: { in: categoryIds } }] : []),
      ];
      if (where.OR) {
        const existingOr = where.OR;
        delete where.OR;
        where.AND = [{ OR: existingOr }, { OR: scopeOr }];
      } else {
        where.OR = scopeOr;
      }
    }

    // Soft-delete: hide trashed rows by default. `?trash=1` (admin/editor)
    // returns ONLY trashed rows. Reporters never see trash; the soft-deleted
    // row simply disappears from their list.
    const trash = searchParams.get("trash") === "1";
    if (trash) {
      const role = session.user.role;
      if (role !== "ADMIN" && role !== "EDITOR") {
        return screenPatchstackResponse((NextResponse.json({ error: "Forbidden" }, { status: 403 })), req, psProtection);
      }
      where.deletedAt = { not: null };
    } else {
      where.deletedAt = null;
    }

    // Tenant Isolation: tenant-scoped users only see their own tenant's content
    const tenantSlug = searchParams.get("tenant") || req.headers.get("x-tenant-slug");
    let resolvedTenantId = sessionTenantId;
    if (!resolvedTenantId && tenantSlug) {
      const t = await prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true } });
      if (t) resolvedTenantId = t.id;
    }

    if (sessionTenantId) {
      where.tenantId = sessionTenantId;
    } else if (resolvedTenantId) {
      where.tenantId = resolvedTenantId;
    } else if (tenantSlug) {
      where.tenant = { slug: tenantSlug };
    }

    // Stable ordering for cursor pagination - createdAt alone isn't unique
    // enough (two rows can share a timestamp), so we add `id` as the secondary
    // key. Both columns indexed together is the right shape for the composite
    // index we'll add in PR 14.
    const orderBy = [{ createdAt: "desc" as const }, { id: "desc" as const }];

    // Cursor mode - fetch one extra row to detect `hasMore` cheaply, then
    // slice it off before returning. `skip: 1` tells Prisma the cursor row
    // is the EXCLUSIVE boundary (the last item of the previous page),
    // not part of this page.
    if (cursor) {
      const findArgs: any = {
        where,
        include: {
          category: { select: { name: true, nameEn: true, slug: true, color: true } },
          author: { select: { name: true } },
        },
        orderBy,
        take: limit + 1,
        cursor: { id: cursor },
        skip: 1,
      };
      const [rows, total] = await Promise.all([
        prisma.content.findMany(findArgs),
        includeTotal ? prisma.content.count({ where }) : Promise.resolve(null),
      ]);
      const hasMore = rows.length > limit;
      const items = hasMore ? rows.slice(0, limit) : rows;
      const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
      return screenPatchstackResponse((NextResponse.json({ items, hasMore, nextCursor, total, limit })), req, psProtection);
    }

    // Offset mode (legacy). Kept so the existing /content UI works unchanged
    // until it migrates to cursor in the TanStack Query PR.
    const offset = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      prisma.content.findMany({
        where,
        include: {
          category: { select: { name: true, nameEn: true, slug: true, color: true } },
          author: { select: { name: true } },
        },
        orderBy,
        take: limit + 1,
        skip: offset,
      }),
      prisma.content.count({ where }),
    ]);
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
    return screenPatchstackResponse((NextResponse.json({ items, total, page, limit, hasMore, nextCursor })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// POST /api/content - create new content row.
// Required: type, title.
// Optional everything else (slug, body, category, payload, etc.).
// Per-type defaults: BREAKING_NEWS starts SUBMITTED (skips Draft step); all
// other types default to DRAFT. Payload is Zod-validated against the chosen
// type's schema if provided.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const authorId = session.user.id;
    // Rehost any base64 data: image fields to a hosted URL before validation
    // so a pasted/auto-fetched data URL doesn't trip the 2048-char URL cap.
    let rawBody = await rehostDataUrlFields(await req.json());
    // Also rehost images pasted INLINE into the article body - otherwise a
    // single base64 photo blows the 200k body cap ("Invalid request body").
    if (rawBody && typeof rawBody === "object" && typeof (rawBody as any).body === "string") {
      rawBody = { ...rawBody, body: await rehostBodyImages((rawBody as any).body) };
    }

    // Zod validation at the boundary - every field is shape-checked +
    // length-capped before we run any DB queries. Failures surface as
    // structured `fieldErrors` so clients can render per-field messages.
    const parsed = contentCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )), req, psProtection);
    }
    const {
      type,
      title,
      slug,
      summary,
      body: contentBody,
      featuredImage,
      payload,
      categoryId,
      constituencyId,
      deskId,
      status,
      featured,
      breaking,
      indexTier,
      scheduledAt,
      sourceUrl,
      tagNames,
      needsPibApproval,
      additionalCategoryIds,
    } = parsed.data;

    // KYC gate. ADMINs bypass; every other role must be VERIFIED to
    // create editorial content at any status. Was previously per-status
    // (PUBLISHED/SCHEDULED only, with REPORTER blocked entirely) but
    // editors+sub-editors should be in the same boat - no drafting, no
    // scheduling, no publishing before identity is confirmed.
    {
      const block = await requireKyc(
        { id: session.user.id, role: session.user.role },
        status === "PUBLISHED"
          ? "publish"
          : status === "SCHEDULED"
            ? "schedule"
            : "create articles",
      );
      if (block) return screenPatchstackResponse((block), req, psProtection);
    }

    // Authoritative tenant resolution: NEVER trust client-supplied body.tenantId
    const sessionTenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantSlug = req.headers.get("x-tenant-slug");
    let resolvedTenantId = sessionTenantId;
    if (!resolvedTenantId && tenantSlug) {
      const t = await prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true } });
      if (t) resolvedTenantId = t.id;
    }

    // Slug optional for BREAKING_NEWS (no public URL); required for everything else.
    // Sanitize + uniqueness check scoped strictly to resolvedTenantId.
    let cleanSlug: string | null = null;
    if (slug && slug.trim()) {
      cleanSlug = sanitizeSlug(slug);
      if (!cleanSlug) return screenPatchstackResponse((NextResponse.json({ error: "Slug must contain at least one alphanumeric character" }, { status: 400 })), req, psProtection);
      const existing = await prisma.content.findFirst({
        where: { slug: cleanSlug, tenantId: resolvedTenantId },
        select: { id: true },
      });
      if (existing) return screenPatchstackResponse((NextResponse.json({ error: "Slug already exists" }, { status: 400 })), req, psProtection);
    } else if (type !== ContentType.BREAKING_NEWS) {
      return screenPatchstackResponse((NextResponse.json({ error: "Slug is required for this content type" }, { status: 400 })), req, psProtection);
    }

    // Validate payload shape against per-type Zod schema (if payload supplied).
    if (payload !== undefined && payload !== null) {
      const validation = safeValidatePayload(type as ContentType, payload);
      if (!validation.success) {
        return screenPatchstackResponse((NextResponse.json({
          error: "Invalid payload shape",
          fieldErrors: validation.error.flatten().fieldErrors,
        }, { status: 400 })), req, psProtection);
      }
    }

    // Scheduling: future scheduledAt + status=SCHEDULED keeps content hidden until cron flips it.
    const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledDate && isNaN(scheduledDate.getTime())) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid scheduledAt date" }, { status: 400 })), req, psProtection);
    }

    // Per-type default status & RBAC status check.
    let finalStatus = status || (type === ContentType.BREAKING_NEWS ? "SUBMITTED" : "DRAFT");
    if (scheduledDate && scheduledDate.getTime() > Date.now()) {
      finalStatus = "SCHEDULED";
    } else if (finalStatus === "SCHEDULED" && (!scheduledDate || scheduledDate.getTime() <= Date.now())) {
      return screenPatchstackResponse((NextResponse.json({ error: "SCHEDULED status requires a future scheduledAt date" }, { status: 400 })), req, psProtection);
    }
    if (!canSetStatus(session.user.role, finalStatus)) {
      return screenPatchstackResponse((NextResponse.json(
        { error: `Role ${session.user.role} cannot set status ${finalStatus}` },
        { status: 403 },
      )), req, psProtection);
    }

    const resolvedDeskId = await resolveDeskId({
      deskId: deskId || null,
      categoryId: categoryId || null,
      constituencyId: constituencyId || null,
      tenantId: resolvedTenantId,
    });

    const safeFeaturedImage = await ensureBlobHosted(featuredImage?.trim() || null, resolvedTenantId);
    const requestedLang = typeof (rawBody as any)?.language === "string" ? (rawBody as any).language.toUpperCase() : "TELUGU";
    const safeLanguage = ["TELUGU", "ENGLISH", "HINDI"].includes(requestedLang) ? requestedLang : "TELUGU";

    const slugify = (s: string) => s.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").substring(0, 80);
    const content = await prisma.$transaction(async (tx) => {
      const created = await tx.content.create({
        data: {
          type: type as ContentType,
          title: title.trim(),
          slug: cleanSlug,
          summary: summary?.trim() || null,
          body: contentBody || null,
          featuredImage: safeFeaturedImage,
          payload: payload ?? undefined,
          categoryId: categoryId || null,
          authorId,
          deskId: resolvedDeskId,
          constituencyId: constituencyId || null,
          tenantId: resolvedTenantId,
          status: finalStatus as any,
          featured: featured ?? false,
          breaking: breaking ?? false,
          indexTier: indexTier ?? "STANDARD",
          language: safeLanguage as any,
          sourceUrl: sourceUrl?.trim() || null,
          needsPibApproval: needsPibApproval ?? false,
          publishedAt: finalStatus === "PUBLISHED" ? new Date() : null,
          scheduledAt: scheduledDate,
        },
      });

      if (Array.isArray(additionalCategoryIds) && additionalCategoryIds.length > 0) {
        const extras = [...new Set(additionalCategoryIds.filter((id) => id && id !== created.categoryId))];
        if (extras.length > 0) {
          await tx.contentCategory.createMany({
            data: extras.map((cid) => ({ contentId: created.id, categoryId: cid })),
            skipDuplicates: true,
          });
        }
      }

      if (Array.isArray(tagNames) && tagNames.length > 0) {
        const seen = new Set<string>();
        for (const raw of tagNames) {
          const name = String(raw || "").trim();
          if (!name) continue;
          const tagSlug = slugify(name);
          if (!tagSlug || seen.has(tagSlug)) continue;
          seen.add(tagSlug);
          let tag = await tx.tag.findFirst({
            where: { tenantId: resolvedTenantId, OR: [{ name }, { slug: tagSlug }] },
          });
          if (!tag) {
            tag = await tx.tag.create({ data: { name, slug: tagSlug, tenantId: resolvedTenantId } });
          }
          await tx.contentTag.upsert({
            where: { contentId_tagId: { contentId: created.id, tagId: tag.id } },
            update: {},
            create: { contentId: created.id, tagId: tag.id },
          });
        }
      }

      return created;
    });

    await logAudit({
      action: "content.create",
      resource: "content",
      resourceId: content.id,
      meta: { type: content.type, title: content.title, slug: content.slug, status: content.status, scheduledAt: content.scheduledAt, tenantId: resolvedTenantId },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    if (finalStatus === "PUBLISHED") pingWebRevalidate([], tenantSlug);

    return screenPatchstackResponse((NextResponse.json(content, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
