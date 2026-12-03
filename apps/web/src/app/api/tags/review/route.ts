
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// /api/tags/review - topic-tagging candidate review queue (Task 3).
//
// GET returns CANDIDATE tags ordered by articleCount desc, for the
// apps/admin (dashboard)/tags/review page. POST applies an editorial
// decision (approve / reject / merge). ContentTag rows with
// source=MANUAL are never touched here - merge only repoints tagId,
// it doesn't alter source/confidence.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tags = await prisma.tag.findMany({
      where: { status: "CANDIDATE", ...(tenantId ? { tenantId } : { tenantId: null }) },
      orderBy: { articleCount: "desc" },
      select: {
        id: true,
        name: true,
        nameEn: true,
        kind: true,
        articleCount: true,
        aliases: { select: { alias: true } },
      },
    });

    return screenPatchstackResponse((NextResponse.json({
      tags: tags.map((t) => ({
        id: t.id,
        name: t.name,
        nameEn: t.nameEn,
        kind: t.kind,
        articleCount: t.articleCount,
        aliases: t.aliases.map((a) => a.alias),
      })),
    })), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}

interface ReviewBody {
  tagId: string;
  action: "approve" | "reject" | "merge";
  mergeIntoTagId?: string;
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantFilter = tenantId ? { tenantId } : { tenantId: null };
    const body = (await req.json()) as ReviewBody;
    const { tagId, action, mergeIntoTagId } = body;
    if (!tagId || !action) {
      return screenPatchstackResponse((NextResponse.json({ error: "tagId and action are required" }, { status: 400 })), req, psProtection);
    }

    const tag = await prisma.tag.findFirst({ where: { id: tagId, ...tenantFilter } });
    if (!tag) {
      return screenPatchstackResponse((NextResponse.json({ error: "Tag not found" }, { status: 404 })), req, psProtection);
    }

    if (action === "approve") {
      const updated = await prisma.tag.update({ where: { id: tagId }, data: { status: "APPROVED" } });
      return screenPatchstackResponse((NextResponse.json({ tag: updated })), req, psProtection);
    }

    if (action === "reject") {
      const updated = await prisma.tag.update({ where: { id: tagId }, data: { status: "REJECTED" } });
      return screenPatchstackResponse((NextResponse.json({ tag: updated })), req, psProtection);
    }

    if (action === "merge") {
      if (!mergeIntoTagId) {
        return screenPatchstackResponse((NextResponse.json({ error: "mergeIntoTagId is required for merge" }, { status: 400 })), req, psProtection);
      }
      if (mergeIntoTagId === tagId) {
        return screenPatchstackResponse((NextResponse.json({ error: "Cannot merge a tag into itself" }, { status: 400 })), req, psProtection);
      }
      const target = await prisma.tag.findFirst({ where: { id: mergeIntoTagId, ...tenantFilter } });
      if (!target) {
        return screenPatchstackResponse((NextResponse.json({ error: "Merge target tag not found" }, { status: 404 })), req, psProtection);
      }

      // Move the merged tag's own name (+ nameEn, if any) onto the target as
      // aliases, then move every existing TagAlias row across too. Skip any
      // alias string that would collide with the target's existing aliases
      // (or the target's own name) - the @@unique([alias, script]) index
      // would otherwise reject the create.
      const targetAliases = await prisma.tagAlias.findMany({
        where: { tagId: mergeIntoTagId },
        select: { alias: true, script: true },
      });
      const existingKeys = new Set(targetAliases.map((a) => `${a.alias}::${a.script}`));
      existingKeys.add(`${target.name}::${detectScript(target.name)}`);

      const mergedAliases = await prisma.tagAlias.findMany({ where: { tagId } });
      const namesToAdd = [tag.name, ...(tag.nameEn ? [tag.nameEn] : [])];

      await prisma.$transaction(async (tx) => {
        // Repoint existing TagAlias rows from the merged tag onto the target.
        for (const alias of mergedAliases) {
          const key = `${alias.alias}::${alias.script}`;
          if (existingKeys.has(key)) {
            await tx.tagAlias.delete({ where: { id: alias.id } });
          } else {
            await tx.tagAlias.update({ where: { id: alias.id }, data: { tagId: mergeIntoTagId } });
            existingKeys.add(key);
          }
        }

        // Add the merged tag's own name/nameEn as new aliases on the target.
        for (const name of namesToAdd) {
          const script = detectScript(name);
          const key = `${name}::${script}`;
          if (existingKeys.has(key)) continue;
          await tx.tagAlias.create({ data: { tagId: mergeIntoTagId, alias: name, script } });
          existingKeys.add(key);
        }

        // Repoint ContentTag rows. A given content row may already have both
        // the merged tag and the target tag attached (composite PK
        // [contentId, tagId]) - in that case drop the merged row instead of
        // creating a duplicate-key collision on updateMany.
        const merging = await tx.contentTag.findMany({ where: { tagId } });
        for (const ct of merging) {
          const already = await tx.contentTag.findUnique({
            where: { contentId_tagId: { contentId: ct.contentId, tagId: mergeIntoTagId } },
          });
          if (already) {
            // Content already has both the merged tag and the target tag -
            // the merged-side row has to go (composite PK collision), but
            // ContentTag rows with source=MANUAL must never be silently
            // deleted by an automated flow (global invariant). If the
            // merged-side row was MANUAL and the surviving target-side row
            // isn't, upgrade the survivor to MANUAL first so the editor's
            // explicit tagging intent isn't lost in the merge.
            if (ct.source === "MANUAL" && already.source !== "MANUAL") {
              await tx.contentTag.update({
                where: { contentId_tagId: { contentId: ct.contentId, tagId: mergeIntoTagId } },
                data: { source: "MANUAL" },
              });
            }
            await tx.contentTag.delete({ where: { contentId_tagId: { contentId: ct.contentId, tagId } } });
          } else {
            await tx.contentTag.update({
              where: { contentId_tagId: { contentId: ct.contentId, tagId } },
              data: { tagId: mergeIntoTagId },
            });
          }
        }

        // Repoint CategoryTagSuggestion links the same way (unique on
        // [categoryId, tagId]).
        const suggestions = await tx.categoryTagSuggestion.findMany({ where: { tagId } });
        for (const s of suggestions) {
          const already = await tx.categoryTagSuggestion.findUnique({
            where: { categoryId_tagId: { categoryId: s.categoryId, tagId: mergeIntoTagId } },
          });
          if (already) {
            await tx.categoryTagSuggestion.delete({ where: { id: s.id } });
          } else {
            await tx.categoryTagSuggestion.update({ where: { id: s.id }, data: { tagId: mergeIntoTagId } });
          }
        }

        await tx.tag.delete({ where: { id: tagId } });

        // Recount articleCount on the target: distinct Content rows tagged
        // via ContentTag (the durable signal - consistent with how
        // ContentTag drives /tag/[slug] pages elsewhere in the codebase).
        // Caveat: before the topic-tagging backfill has run, most CANDIDATE
        // tags have zero real ContentTag rows, so this recount can drop a
        // tag's count to 0 even though the seeding script's provisional
        // (token-mined) articleCount was nonzero - expected until backfill.
        const distinctCount = await tx.contentTag.count({ where: { tagId: mergeIntoTagId } });
        await tx.tag.update({ where: { id: mergeIntoTagId }, data: { articleCount: distinctCount } });
      });

      const updatedTarget = await prisma.tag.findUnique({ where: { id: mergeIntoTagId } });
      return screenPatchstackResponse((NextResponse.json({ tag: updatedTarget })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ error: "Unknown action" }, { status: 400 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

function detectScript(s: string): string {
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x0c00 && cp <= 0x0c7f) return "te";
  }
  return "en";
}
