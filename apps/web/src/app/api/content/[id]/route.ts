
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// /api/content/[id] - single content row CRUD (Spec #1, issue #107).
// Mirrors /api/articles/[id] behaviour: PUT snapshots a revision before
// applying changes; DELETE is admin-only hard delete; PIB gate enforced
// on publish.
import { NextRequest, NextResponse } from "next/server";
import {
  prisma,
  ContentType,
  safeValidatePayload,
  contentUpdateSchema,
} from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { canSetStatus } from "@/lib/permissions";
import { rehostDataUrlFields, rehostBodyImages } from "@/lib/rehost-data-url";
import { ensureBlobHosted } from "@/lib/blob";
import { requireKyc } from "@/lib/kyc-guard";
import { logAudit, diffSummary } from "@/lib/audit";
import { buildSlugFromTitle, isPlaceholderSlug, sanitizeSlug } from "@/lib/slug";
import { resolveDeskId } from "@/lib/desk-resolver";
import { pickLeastLoadedReviewer } from "@/lib/reviewer-assignment";
import { pingIndexNow, pingWebSub } from "@/lib/indexnow";
import { pingWebRevalidate } from "@/lib/revalidate-web";
import { tagContentLocations } from "@/lib/location-ner-hook";
import { tagContentEntities } from "@/lib/tag-ner-hook";
import { injectInternalLinks } from "@/lib/internal-linker";
import { sendOneSignalPush } from "@/lib/push-service";

// Build the canonical article URL the same way articleHref() does in apps/web.
// Kept inline here so admin doesn't take a cross-app import.
//
// This previously emitted /<district>/<constituency>/<slug>-<id8> and
// /news/<slug>-<id8>. Neither is a real URL any more: canonical articles live
// under /telugu-news/... with NO id suffix. Every IndexNow submission and every
// ISR revalidation was therefore aimed at a path that 404s or 301s - which is
// worse than useless, because it teaches Bing that our submitted URLs are junk.
function buildArticlePath(
  slug: string,
  districtSlug: string | null,
  constituencySlug: string | null,
  categorySlug: string | null,
): string {
  if (districtSlug && constituencySlug) {
    // Eponymous district-HQ constituency collapses to one segment, exactly as
    // articleHref() does, otherwise the URL 301s to the collapsed form.
    if (districtSlug === constituencySlug) return `/telugu-news/${districtSlug}/${slug}`;
    return `/telugu-news/${districtSlug}/${constituencySlug}/${slug}`;
  }
  if (categorySlug) return `/telugu-news/${categorySlug}/${slug}`;
  return `/telugu-news/${slug}`;
}

async function pingArticlePublish(contentId: string, slug: string) {
  try {
    const row = await prisma.content.findUnique({
      where: { id: contentId },
      select: {
        id: true,
        publishedAt: true,
        category: { select: { slug: true } },
        constituency: { select: { slug: true, district: { select: { slug: true } } } },
      },
    });
    const siteUrl = process.env.SITE_URL || "https://rayalaseemanews.com";
    const districtSlug = row?.constituency?.district.slug ?? null;
    const constituencySlug = row?.constituency?.slug ?? null;
    const categorySlug = row?.category?.slug ?? null;
    const articlePath = buildArticlePath(slug, districtSlug, constituencySlug, categorySlug);

    // Hub slugs are bare-root now (/kurnool, /business); /district/<slug> and
    // /constituency/<slug> both 301, so submitting them wasted the ping.
    const paths = [articlePath, "/"];
    if (districtSlug) paths.push(`/${districtSlug}`);
    if (constituencySlug && districtSlug) paths.push(`/${districtSlug}/${constituencySlug}`);
    if (categorySlug) paths.push(`/${categorySlug}`);
    // The month archive page that now permanently holds this article.
    const stamp = row?.publishedAt ?? new Date();
    const month = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
    })
      .format(stamp)
      .slice(0, 7);
    paths.push(`/archive/${month}`);

    await pingIndexNow([...paths.map((p) => `${siteUrl}${p === "/" ? "" : p}`), `${siteUrl}/news-sitemap.xml`]);

    // WebSub push so Google fetches the RSS feed now instead of on its next
    // poll - the only push channel Google honors for content freshness.
    void pingWebSub();

    // Bust apps/web's ISR page cache for the pages that surface this article so
    // it appears immediately rather than after the page's TTL.
    pingWebRevalidate(paths);
  } catch (err) {
    console.warn("[content publish] IndexNow ping failed (non-fatal):", (err as Error).message);
  }
}

// GET - single content row with relations the editor needs (category,
// author, tags). Returns 404 if not found.
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const content = await prisma.content.findUnique({
      where: { id },
      include: {
        category: true,
        author: { select: { id: true, name: true } },
        tags: { include: { tag: true } },
        // Cross-listed categories - editor renders these as the "Also list
        // under" multi-select selection.
        additionalCategories: { select: { categoryId: true } },
      },
    });
    if (!content) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _, psProtection);
    // Tenant isolation: tenant-scoped users cannot read another tenant's content.
    if (session.user.tenantId && content.tenantId !== session.user.tenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _, psProtection);
    }
    // REPORTERs can only read their own rows. Return 404 (not 403) so they
    // can't probe for existence of admin drafts by id.
    if (session.user.role === "REPORTER" && content.authorId !== session.user.id) {
      return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), _, psProtection);
    }
    // Flatten additionalCategories to a simple string[] for the editor.
    const { additionalCategories, ...rest } = content;
    return screenPatchstackResponse((NextResponse.json({
      ...rest,
      additionalCategoryIds: additionalCategories.map((x) => x.categoryId),
    })), _, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), _, psProtection);
  }
}

// PUT - update mutable fields. Snapshots ContentRevision before applying
// changes when content actually changes. Re-validates payload via Zod if
// payload changed. Same PIB gate as articles.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id } = await params;
    // Rehost any base64 data: image fields to a hosted URL before validation
    // so a pasted/auto-fetched data URL doesn't trip the 2048-char URL cap.
    let rawBody = await rehostDataUrlFields(await req.json());
    // Also rehost images pasted INLINE into the article body - otherwise a
    // single base64 photo blows the 200k body cap ("Invalid request body").
    if (rawBody && typeof rawBody === "object" && typeof (rawBody as any).body === "string") {
      rawBody = { ...rawBody, body: await rehostBodyImages((rawBody as any).body) };
    }

    // Zod validation at the boundary. Every field is shape-checked +
    // length-capped before any DB query runs; bad payloads return 400 with
    // structured fieldErrors instead of a Prisma 500. PUT uses the partial
    // schema so omitted fields are left alone.
    const parsed = contentUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        {
          error: "Invalid request body",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )), req, psProtection);
    }
    // `body` retained as the alias for downstream code that still reads
    // raw fields (editNote, deskId-undefined check, etc.) without going
    // through the typed allowlist.
    const body = parsed.data as Record<string, any>;
    const data: any = {};
    
    // Validate title length if provided
    if (body.title !== undefined && body.title !== null) {
      const titleStr = String(body.title).trim();
      if (titleStr.length > 300) {
        return screenPatchstackResponse((NextResponse.json({ error: "Title too long (max 300 characters)" }, { status: 400 })), req, psProtection);
      }
    }
    
    const UPDATABLE = [
      "title", "slug", "summary", "body", "categoryId", "featuredImage",
      "payload", "status", "featured", "breaking", "indexTier", "language", "constituencyId", "deskId",
      "sourceUrl", "needsPibApproval",
    ] as const;
    for (const key of UPDATABLE) {
      if (body[key] !== undefined) data[key] = body[key];
    }
    if (data.constituencyId === "") data.constituencyId = null;

    // Auto-rehost any non-blob featuredImage URL the editor pasted.
    // Same guard the create endpoint runs (see ensureBlobHosted).
    if (typeof data.featuredImage === "string") {
      data.featuredImage = await ensureBlobHosted(data.featuredImage, session.user.tenantId ?? null);
    }

    // KYC gate - ANY edit/save by a non-ADMIN with unverified KYC is
    // blocked. ADMINs bypass (see lib/kyc-guard.ts). Previously this only
    // fired on PUBLISH/SCHEDULE transitions, but editors+sub-editors
    // shouldn't be mutating editorial content at all before they're
    // verified. The UI surfaces the 403 + kycRequired flag as a red toast
    // with a "Complete KYC" action.
    {
      const block = await requireKyc(
        { id: session.user.id, role: session.user.role },
        "edit articles",
      );
      if (block) return screenPatchstackResponse((block), req, psProtection);
    }

    if (session.user.tenantId) {
      const ownerCheck = await prisma.content.findUnique({
        where: { id },
        select: { tenantId: true },
      });
      if (!ownerCheck || ownerCheck.tenantId !== session.user.tenantId) {
        return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
      }
    }

    // Manual reviewer assignment was removed - auto-assignment on submit
    // (lib/reviewer-assignment.ts) + category pool fallback is the only
    // mechanism now. Ignore any `assignedReviewerId` passed by clients so a
    // stale UI or scripted call can't override the algorithm.

    // Re-resolve desk if category/constituency touched or if editor passed deskId.
    const needsDeskResolve =
      body.deskId !== undefined ||
      body.categoryId !== undefined ||
      body.constituencyId !== undefined;
    if (needsDeskResolve) {
      const cur = await prisma.content.findUnique({
        where: { id },
        select: { categoryId: true, constituencyId: true, deskId: true },
      });
      const effectiveCategoryId = data.categoryId ?? cur?.categoryId ?? null;
      const effectiveConstituencyId = data.constituencyId ?? cur?.constituencyId ?? null;
      const effectiveDeskId = body.deskId === undefined ? cur?.deskId ?? null : body.deskId;
      data.deskId = await resolveDeskId({
        deskId: effectiveDeskId,
        categoryId: effectiveCategoryId,
        constituencyId: effectiveConstituencyId,
        tenantId: session.user.tenantId ?? null,
      });
    }

    // Snapshot current state into ContentRevision BEFORE applying update (only
    // when something content-shaped actually changed).
    const current = await prisma.content.findUnique({
      where: { id },
      select: {
        type: true, title: true, slug: true, summary: true, body: true,
        featuredImage: true, categoryId: true, status: true, payload: true,
        needsPibApproval: true, pibApprovedAt: true, authorId: true, tenantId: true,
      },
    });
    if (!current) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    if (session.user.tenantId && current.tenantId !== session.user.tenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    }
    // REPORTERs may only edit their own rows.
    if (session.user.role === "REPORTER" && current.authorId !== session.user.id) {
      return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    }

    // Backend safety net for the auto-slug feature
    if (data.slug !== undefined && isPlaceholderSlug(String(data.slug ?? ""))) {
      const fromData = typeof data.title === "string" ? data.title.trim() : "";
      const titleForSlug = fromData || current.title || "";
      if (titleForSlug && !/^untitled\b/i.test(titleForSlug)) {
        data.slug = buildSlugFromTitle(titleForSlug);
      }
    }

    // Sanitize slug if present in update payload & check collision strictly within tenant.
    if (data.slug !== undefined && data.slug !== null) {
      const clean = sanitizeSlug(String(data.slug));
      if (!clean) return screenPatchstackResponse((NextResponse.json({ error: "Slug must contain at least one alphanumeric character" }, { status: 400 })), req, psProtection);
      const other = await prisma.content.findFirst({
        where: { slug: clean, tenantId: current.tenantId ?? null },
        select: { id: true },
      });
      if (other && other.id !== id) return screenPatchstackResponse((NextResponse.json({ error: "Slug already exists" }, { status: 400 })), req, psProtection);
      data.slug = clean;
    }

    // Re-validate payload if changed.
    if (data.payload !== undefined && data.payload !== null) {
      const validation = safeValidatePayload(current.type as ContentType, data.payload);
      if (!validation.success) {
        return screenPatchstackResponse((NextResponse.json({
          error: "Invalid payload shape",
          fieldErrors: validation.error.flatten().fieldErrors,
        }, { status: 400 })), req, psProtection);
      }
    }

    const willChangeContent =
      (data.title !== undefined && data.title !== current.title) ||
      (data.slug !== undefined && data.slug !== current.slug) ||
      (data.summary !== undefined && data.summary !== current.summary) ||
      (data.body !== undefined && data.body !== current.body) ||
      (data.featuredImage !== undefined && data.featuredImage !== current.featuredImage) ||
      (data.categoryId !== undefined && data.categoryId !== current.categoryId) ||
      (data.payload !== undefined && JSON.stringify(data.payload) !== JSON.stringify(current.payload));

    if (willChangeContent) {
      await prisma.contentRevision.create({
        data: {
          contentId: id,
          title: current.title,
          slug: current.slug,
          summary: current.summary,
          body: current.body,
          featuredImage: current.featuredImage,
          categoryId: current.categoryId,
          payload: current.payload ?? undefined,
          status: current.status,
          editedById: session.user.id,
          editNote: body.editNote || null,
          bodyLength: current.body?.length || 0,
        },
      });
    }

    // Scheduling: future scheduledAt → SCHEDULED; cron flips it later.
    if (body.scheduledAt !== undefined) {
      const scheduledDate = body.scheduledAt ? new Date(body.scheduledAt) : null;
      if (scheduledDate && isNaN(scheduledDate.getTime())) {
        return screenPatchstackResponse((NextResponse.json({ error: "Invalid scheduledAt date" }, { status: 400 })), req, psProtection);
      }
      data.scheduledAt = scheduledDate;
      if (scheduledDate && scheduledDate.getTime() > Date.now()) {
        data.status = "SCHEDULED";
      }
    }
    if (data.status === "SCHEDULED") {
      const effectiveScheduled = data.scheduledAt ?? null;
      if (!effectiveScheduled || new Date(effectiveScheduled).getTime() <= Date.now()) {
        return screenPatchstackResponse((NextResponse.json({ error: "SCHEDULED status requires a future scheduledAt date" }, { status: 400 })), req, psProtection);
      }
    }

    // Workflow role gate (authoritative). A role may only move content INTO a
    // status it's permitted to set (see STATUS_PERMISSION in permissions.ts):
    // Reporter → DRAFT/SUBMITTED; Sub-Editor → + IN_REVIEW/APPROVED/REJECTED;
    // Editor/Admin → SCHEDULED/PUBLISHED/ARCHIVED. The editor dropdown mirrors
    // this, but this is the gate that actually blocks a crafted request.
    if (data.status && data.status !== current.status && !canSetStatus(session.user.role, data.status)) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Your role can't move this content to that status." },
        { status: 403 },
      )), req, psProtection);
    }

    // PIB approval gate - same logic as articles. Flagged + not approved → block publish.
    if (data.status === "PUBLISHED") {
      if (current.needsPibApproval && !current.pibApprovedAt) {
        return screenPatchstackResponse((NextResponse.json({
          error: "PIB approval required",
          detail: "This content was flagged for press-bureau review. An ADMIN must approve it via /api/content/[id]/pib-approve before publish.",
        }, { status: 403 })), req, psProtection);
      }
      data.publishedAt = new Date();

      // Byline: auto-imported wire copy is created under the org-named system
      // account. On first publish, reassign authorship to the human editor
      // hitting publish - Google News strongly favours real named bylines,
      // and the editor is the person editorially accountable for the piece.
      // Articles already owned by a real reporter are left untouched.
      if (current.status !== "PUBLISHED" && data.authorId === undefined) {
        const orgNames = ["rayalaseema news", "రాయలసీమ న్యూస్", "rayalaseema express"];
        const currentAuthor = await prisma.user.findUnique({
          where: { id: current.authorId },
          select: { name: true },
        });
        if (
          currentAuthor &&
          orgNames.includes(currentAuthor.name.trim().toLowerCase()) &&
          session.user.id !== current.authorId
        ) {
          data.authorId = session.user.id;
        }
      }
    }

    // Auto-assign on every DRAFT/REJECTED → SUBMITTED transition so admin-web
    // submissions reach a sub-editor (or the category pool) without a manual
    // step. The reporter app + /api/review already do this; this closes the
    // gap for status changes coming through this route.
    if (data.status === "SUBMITTED" && current.status !== "SUBMITTED" && current.status !== "IN_REVIEW") {
      const effectiveCategoryId = data.categoryId ?? current.categoryId ?? null;
      data.assignedReviewerId = await pickLeastLoadedReviewer(prisma, effectiveCategoryId, {
        tenantId: current.tenantId ?? null,
      });
    }

    // Atomic write: content.update + cross-listed categories + tags all
    // succeed together, or none of them do. Without the transaction, a
    // mid-loop tag insert failure leaves the content row updated but with
    // partial tags - silent corruption.
    //
    // Unicode-safe slugify. The old `[^\w\s-]` regex stripped every Telugu
    // character (JS `\w` is ASCII-only), so Telugu tag names always produced
    // an empty slug → silently skipped → ContentTag rows never written.
    // `\p{L}` matches any Unicode letter, `\p{N}` any digit - Telugu now
    // round-trips. Empty result falls through to a timestamp-suffixed slug
    // so we never insert "" into Tag.slug (unique constraint).
    const slugify = (s: string) => {
      const cleaned = s
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s-]+/gu, "")
        .replace(/\s+/g, "-")
        .slice(0, 80);
      return cleaned || `tag-${Date.now()}`;
    };
    const content = await prisma.$transaction(async (tx) => {
      const updated = await tx.content.update({ where: { id }, data });

      // Additional categories: replace-all when array provided. Editor sends
      // the full desired set; we wipe + re-create. Skipping the array entirely
      // leaves cross-listing untouched.
      if (Array.isArray(body.additionalCategoryIds)) {
        await tx.contentCategory.deleteMany({ where: { contentId: id } });
        const primaryId = (data.categoryId ?? current.categoryId) || null;
        const extras = [...new Set(body.additionalCategoryIds.filter((cid: string) => cid && cid !== primaryId))];
        if (extras.length > 0) {
          await tx.contentCategory.createMany({
            data: extras.map((cid) => ({ contentId: id, categoryId: cid as string })),
            skipDuplicates: true,
          });
        }
      }

      // Tags: replace-all semantics when tagNames provided - but only for
      // editor-managed (source: MANUAL) rows. GAZETTEER rows are owned by
      // the NER hook (tagContentEntities below); wiping them here with no
      // source filter would silently un-tag published articles from their
      // topic hubs on every routine edit and leave Tag.articleCount
      // stale-high (nothing here re-recounts them).
      if (Array.isArray(body.tagNames)) {
        const tagNames = [...new Set(
          body.tagNames
            .map((raw: any) => String(raw || "").trim())
            .filter(Boolean)
        )];

        if (tagNames.length > 0) {
          // Optimized batch tag operations: fetch all existing tags once,
          // then batch create missing ones, then batch upsert all links.
          // Before: ~25 queries (1 delete + 3 ops per tag × 8 tags)
          // After: ~4 queries (1 delete + 1 fetch-existing + 1 batch-create + 1 batch-upsert)
          
          // Phase 1: Fetch all existing tags by name in ONE query (scoped by tenantId)
          const contentTenantId = current.tenantId ?? null;
          const existingTags = await tx.tag.findMany({
            where: { tenantId: contentTenantId, name: { in: tagNames } },
            select: { id: true, name: true }
          });
          const byName = new Map(existingTags.map(t => [t.name, t.id]));

          // Phase 2: Create missing tags in a batch
          const toCreate = tagNames.filter(name => !byName.has(name));
          if (toCreate.length > 0) {
            await tx.tag.createMany({
              data: toCreate.map(name => ({ name, slug: slugify(name), tenantId: contentTenantId })),
              skipDuplicates: true
            });
            // Re-fetch created tags to map by name (createMany doesn't return IDs)
            const refetch = await tx.tag.findMany({
              where: { tenantId: contentTenantId, name: { in: toCreate } },
              select: { id: true, name: true }
            });
            refetch.forEach(t => byName.set(t.name, t.id));
          }

          // Phase 3: Delete old manual tags first
          await tx.contentTag.deleteMany({ where: { contentId: id, source: "MANUAL" } });

          // Phase 4: Batch create all new manual tag links
          const tagIds = tagNames.map(name => byName.get(name)).filter(Boolean) as string[];
          if (tagIds.length > 0) {
            await tx.contentTag.createMany({
              data: tagIds.map(tagId => ({ contentId: id, tagId, source: "MANUAL" })),
              skipDuplicates: true
            });
          }
        } else {
          // Empty tag list - just clear manual tags
          await tx.contentTag.deleteMany({ where: { contentId: id, source: "MANUAL" } });
        }
      }

      return updated;
    });

    const changes = diffSummary(current as any, data);
    const action =
      data.status === "PUBLISHED" && current.status !== "PUBLISHED"
        ? "content.publish"
        : data.status === "SCHEDULED" && current.status !== "SCHEDULED"
        ? "content.schedule"
        : "content.update";

    await logAudit({
      action,
      resource: "content",
      resourceId: id,
      meta: { type: content.type, changes, title: content.title, status: content.status },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    // Spec #4 D5 (#218) - fire-and-forget IndexNow ping on publish so Bing /
    // Yandex / Naver pick up the new URL in minutes. Hub URLs also re-ping
    // so their article-list freshens. Failure is non-fatal.
    if (action === "content.publish" && content.type === "ARTICLE" && content.slug) {
      void pingArticlePublish(content.id, content.slug);
      if (body.sendPushNotification || content.breaking) {
        const siteUrl = process.env.NEXTAUTH_URL || "https://newslinks.in";
        void sendOneSignalPush({
          title: content.title,
          summary: content.summary,
          url: `${siteUrl}/telugu-news/${content.slug}`,
          imageUrl: content.featuredImage,
          tenantId: content.tenantId,
        });
      }
    }

    // Spec #4 G2 (#232) - run location NER on publish + write ContentLocation
    // rows. Replace-all semantics so re-publishes converge to the freshest
    // gazetteer pass. Failure is non-fatal - publish still succeeds; the
    // editor can manually re-tag from the admin UI if NER missed something.
    if (action === "content.publish" && content.type === "ARTICLE") {
      // Topic-tagging Task 4 - entity NER against the APPROVED tag
      // gazetteer, fire-and-forget alongside the location NER below.
      // Failure is non-fatal (logged inside the hook itself).
      tagContentEntities(content.id).catch((e) => console.warn("[tag-ner] non-fatal:", e));
      try {
        await tagContentLocations(content.id, content.title, content.body || "");
        // G3 (#233) - inject up to 2 internal links to the primary district +
        // constituency hubs. Reads the just-written ContentLocation rows.
        // Idempotent: no-op if the body already links to the same hubs.
        const newBody = await injectInternalLinks(content.id, content.body || "");
        if (newBody !== content.body) {
          await prisma.content.update({ where: { id: content.id }, data: { body: newBody } });
        }
      } catch (err) {
        console.warn("[content publish] location NER / internal-link failed (non-fatal):", (err as Error).message);
      }
    } else if (content.type === "ARTICLE" && content.status === "PUBLISHED") {
      // Routine edit of an already-published article (not a publish
      // transition, which already re-synced above). Machine tags must
      // re-sync on every edit too - otherwise a body edit that removes the
      // last mention of an entity leaves the article stuck on a stale
      // GAZETTEER tag, and edits never pick up newly-approved gazetteer
      // entries. Non-fatal: logged inside the hook itself.
      tagContentEntities(content.id).catch((e) => console.warn("[tag-ner] non-fatal:", e));
    }

    return screenPatchstackResponse((NextResponse.json(content)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

// DELETE - tiered soft-delete.
//   REPORTER: may soft-delete own rows whose status is DRAFT or SUBMITTED.
//   EDITOR / SUB_EDITOR: same window - DRAFT or SUBMITTED
//     only. Once a sub-editor claims the row (IN_REVIEW) the article is "in
//     the editorial pipeline" and deleting it would orphan payments / audit
//     state; only ADMIN can override after that point.
//   ADMIN: may soft-delete anything, and with `?purge=1` hard-deletes the
//     row (cascade kills tags/revisions/payments per schema).
// Soft-deleted rows stay in DB so admin can restore via POST /restore.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    // KYC gate - same rule as create/edit. Unverified non-ADMINs can't
    // delete editorial content either; the row-level role checks below
    // still apply on top.
    {
      const block = await requireKyc(
        { id: session.user.id, role: session.user.role },
        "delete articles",
      );
      if (block) return screenPatchstackResponse((block), req, psProtection);
    }

    const { id } = await params;
    const url = new URL(req.url);
    const purge = url.searchParams.get("purge") === "1";

    const existing = await prisma.content.findUnique({
      where: { id },
      select: { type: true, title: true, slug: true, status: true, authorId: true, deletedAt: true, tenantId: true },
    });
    if (!existing) return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    if (session.user.tenantId && existing.tenantId !== session.user.tenantId) {
      return screenPatchstackResponse((NextResponse.json({ error: "Not found" }, { status: 404 })), req, psProtection);
    }

    const role = session.user.role;
    if (role !== "ADMIN") {
      // Non-admins (REPORTER / SUB_EDITOR / EDITOR) can delete only their OWN
      // articles, and only before review starts (DRAFT / SUBMITTED). Once an
      // article is IN_REVIEW or further along, payments + review/audit history
      // are tied to it, so only an ADMIN can remove it - and only an ADMIN can
      // ever delete someone else's article.
      if (existing.authorId !== session.user.id) {
        return screenPatchstackResponse((NextResponse.json({ error: "You can only delete your own articles." }, { status: 403 })), req, psProtection);
      }
      if (existing.status !== "DRAFT" && existing.status !== "SUBMITTED") {
        return screenPatchstackResponse((NextResponse.json(
          { error: `Article is ${existing.status} - only an admin can delete it from this point.` },
          { status: 403 },
        )), req, psProtection);
      }
    }

    if (purge) {
      if (role !== "ADMIN") return screenPatchstackResponse((NextResponse.json({ error: "Only ADMIN may purge" }, { status: 403 })), req, psProtection);
      await prisma.content.delete({ where: { id } });
      await logAudit({
        action: "content.purge",
        resource: "content",
        resourceId: id,
        meta: { type: existing.type, title: existing.title, slug: existing.slug, status: existing.status },
        actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
        req,
      });
      return screenPatchstackResponse((NextResponse.json({ success: true, purged: true })), req, psProtection);
    }

    if (existing.deletedAt) return screenPatchstackResponse((NextResponse.json({ success: true, alreadyDeleted: true })), req, psProtection);

    await prisma.content.update({
      where: { id },
      data: { deletedAt: new Date(), deletedById: session.user.id },
    });

    await logAudit({
      action: "content.delete",
      resource: "content",
      resourceId: id,
      meta: { type: existing.type, title: existing.title, slug: existing.slug, status: existing.status, soft: true },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
