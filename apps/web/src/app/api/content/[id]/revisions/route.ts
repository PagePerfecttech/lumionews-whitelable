import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";

// GET /api/content/[id]/revisions - fetch revision history for a tenant-owned content row
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR", "REPORTER"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const content = await prisma.content.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      select: { id: true, authorId: true },
    });
    if (!content) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (session.user.role === "REPORTER" && content.authorId !== session.user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const revisions = await prisma.contentRevision.findMany({
      where: { contentId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        editedBy: { select: { id: true, name: true, role: true } },
      },
    });
    return NextResponse.json({ revisions });
  } catch (error) {
    return apiError(error);
  }
}

// POST /api/content/[id]/revisions - restore a snapshot onto the current content row
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const { revisionId } = (await req.json().catch(() => ({}))) as { revisionId?: string };
    if (!revisionId) {
      return NextResponse.json({ error: "revisionId is required" }, { status: 400 });
    }

    const [content, rev] = await Promise.all([
      prisma.content.findFirst({
        where: { id, ...(tenantId ? { tenantId } : {}) },
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          body: true,
          featuredImage: true,
          categoryId: true,
          status: true,
          payload: true,
          tenantId: true,
        },
      }),
      prisma.contentRevision.findFirst({
        where: { id: revisionId, contentId: id },
      }),
    ]);
    if (!content || !rev) {
      return NextResponse.json({ error: "Revision not found" }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.contentRevision.create({
        data: {
          contentId: id,
          title: content.title,
          slug: content.slug,
          summary: content.summary,
          body: content.body,
          featuredImage: content.featuredImage,
          categoryId: content.categoryId,
          status: content.status,
          payload: content.payload as any,
          editedById: session.user.id,
          editNote: `Snapshot before restore to revision ${rev.id.slice(0, 8)}`,
        },
      });
      return tx.content.update({
        where: { id },
        data: {
          title: rev.title,
          summary: rev.summary,
          body: rev.body,
          featuredImage: rev.featuredImage,
          categoryId: rev.categoryId,
          payload: rev.payload as any,
        },
      });
    });

    await logAudit({
      action: "content.revision.restore",
      resource: "content",
      resourceId: id,
      meta: { revisionId: rev.id, tenantId: content.tenantId },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return NextResponse.json({ success: true, content: updated });
  } catch (error) {
    return apiError(error);
  }
}
