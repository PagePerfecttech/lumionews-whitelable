
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { resolveTenantOneSignalCredentials, sendTenantOneSignalPush } from "@/lib/push-service";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { articleHref } from "@/lib/article-href";
import { logAudit } from "@/lib/audit";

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

    return screenPatchstackResponse((NextResponse.json({
      configured: Boolean(creds),
      appId: creds?.appId ? `${creds.appId.slice(0, 8)}...` : null,
      recentArticles,
      history,
    })), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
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
    const body = await req.json();
    const title = String(body.title || "").trim();
    const message = String(body.message || "").trim();
    let targetUrl = String(body.url || "").trim();
    const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
    const articleId = body.articleId ? String(body.articleId) : null;

    if (!title) {
      return screenPatchstackResponse((NextResponse.json({ error: "Notification title is required" }, { status: 400 })), req, psProtection);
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
      return screenPatchstackResponse((NextResponse.json({ error: result.error || "Push delivery failed" }, { status: 400 })), req, psProtection);
    }

    await logAudit({
      action: "push.send",
      resource: "notification",
      resourceId: result.id || articleId || "custom",
      meta: { title, url: targetUrl, recipients: result.recipients ?? null },
      actor: { id: session.user.id, email: session.user.email, role: (session.user as any).role },
      req,
    });

    return screenPatchstackResponse((NextResponse.json({ success: true, ...result })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
