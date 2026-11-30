import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { resolveTenantOneSignalCredentials, sendTenantOneSignalPush } from "@/lib/push-service";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { articleHref } from "@/lib/article-href";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
    const [creds, recentArticles, history] = await Promise.all([
      resolveTenantOneSignalCredentials(tenantId),
      prisma.content.findMany({
        where: { ...tenantWhere, type: "ARTICLE", status: "PUBLISHED", deletedAt: null },
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          featuredImage: true,
          category: { select: { slug: true } },
          constituency: { select: { slug: true, district: { select: { slug: true } } } },
        },
        orderBy: { publishedAt: "desc" },
        take: 25,
      }),
      prisma.auditLog.findMany({
        where: {
          action: "push.send",
          ...(tenantId ? { actor: { tenantId } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { actor: { select: { name: true, email: true } } },
      }),
    ]);

    return NextResponse.json({
      configured: Boolean(creds),
      appId: creds?.appId ? `${creds.appId.slice(0, 8)}...` : null,
      recentArticles,
      history,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const body = await req.json();
    const title = String(body.title || "").trim();
    const message = String(body.message || "").trim();
    let targetUrl = String(body.url || "").trim();
    const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
    const articleId = body.articleId ? String(body.articleId) : null;

    if (!title) {
      return NextResponse.json({ error: "Notification title is required" }, { status: 400 });
    }

    const reqTenant = await resolveRequestTenant();

    if (articleId && !targetUrl) {
      const art = await prisma.content.findFirst({
        where: { id: articleId, ...(tenantId ? { tenantId } : {}) },
        select: {
          slug: true,
          category: { select: { slug: true } },
          constituency: { select: { slug: true, district: { select: { slug: true } } } },
        },
      });
      if (art?.slug) {
        const href = articleHref({ slug: art.slug, category: art.category, constituency: art.constituency });
        targetUrl = `${reqTenant.siteUrl}${href}`;
      }
    }

    if (!targetUrl) {
      targetUrl = reqTenant.siteUrl;
    }

    const result = await sendTenantOneSignalPush({
      title,
      summary: message || title,
      url: targetUrl,
      imageUrl,
      tenantId,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error || "Push delivery failed" }, { status: 400 });
    }

    await logAudit({
      action: "push.send",
      resource: "notification",
      resourceId: result.id || articleId || "custom",
      meta: { title, url: targetUrl, recipients: result.recipients ?? null },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
