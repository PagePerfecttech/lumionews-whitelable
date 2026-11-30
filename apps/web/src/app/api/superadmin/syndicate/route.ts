import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";
import { revalidateTenantCache } from "@/lib/revalidate-web";
import { articleHref } from "@/lib/article-href";

export const dynamic = "force-dynamic";

function makeSlug(input: string): string {
  const ascii = input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 64);
  const rand = Math.random().toString(36).slice(2, 7);
  return ascii ? `${ascii}-${rand}` : `news-${Date.now().toString(36)}-${rand}`;
}

export async function GET(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const tenants = await prisma.tenant.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL", "GRACE_PERIOD"] } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerName: true,
        ownerEmail: true,
        status: true,
        users: {
          where: { active: true },
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });

    const mapped = tenants.map((t) => {
      const admin =
        t.users.find((u) => u.role === "ADMIN") ||
        t.users.find((u) => u.role === "EDITOR") ||
        t.users[0] ||
        null;
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        status: t.status,
        adminId: admin?.id || null,
        adminName: admin?.name || t.ownerName || `${t.name} Desk`,
        adminEmail: admin?.email || t.ownerEmail || "",
      };
    });

    const recentLogs = await prisma.auditLog.findMany({
      where: { action: "SUPERADMIN_SYNDICATE_NEWS" },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({ success: true, tenants: mapped, recentLogs });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load syndicate targets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const summary = String(body.summary || "").trim();
    const articleBody = String(body.body || "").trim();
    const featuredImage = body.featuredImage ? String(body.featuredImage).trim() : null;
    const categorySlug = String(body.categorySlug || "general").trim().toLowerCase();
    const categoryName = String(body.categoryName || "General").trim();
    const status = body.status === "DRAFT" ? "DRAFT" : "PUBLISHED";
    const featured = Boolean(body.featured);
    const targetMode = body.tenantIds;

    if (!title || title.length < 4) {
      return NextResponse.json({ success: false, error: "Headline is required (min 4 chars)" }, { status: 400 });
    }
    if (!articleBody || articleBody.length < 10) {
      return NextResponse.json({ success: false, error: "Article body is required" }, { status: 400 });
    }

    const whereTenant =
      targetMode === "ALL"
        ? { status: { in: ["ACTIVE", "TRIAL", "GRACE_PERIOD"] } }
        : Array.isArray(targetMode) && targetMode.length > 0
        ? { id: { in: targetMode.map(String) } }
        : null;

    if (!whereTenant) {
      return NextResponse.json({ success: false, error: "Select at least one target tenant" }, { status: 400 });
    }

    const tenants = await prisma.tenant.findMany({
      where: whereTenant,
      select: {
        id: true,
        name: true,
        slug: true,
        ownerName: true,
        ownerEmail: true,
      },
    });

    if (tenants.length === 0) {
      return NextResponse.json({ success: false, error: "No matching tenants found" }, { status: 404 });
    }

    const results: Array<{
      tenantId: string;
      tenantSlug: string;
      tenantName: string;
      authorName: string;
      contentId: string;
      url: string;
    }> = [];

    const batchKey = Date.now().toString(36);

    for (const t of tenants) {
      // 1. Resolve that tenant's ADMIN user (or provision one if tenant has no users yet)
      let author = await prisma.user.findFirst({
        where: { tenantId: t.id, role: "ADMIN", active: true },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      });
      if (!author) {
        author = await prisma.user.findFirst({
          where: { tenantId: t.id, active: true },
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true },
        });
      }
      if (!author) {
        const fallbackEmail = t.ownerEmail || `admin+${t.slug}@newslinks.in`;
        author = await prisma.user.upsert({
          where: { email: fallbackEmail },
          update: { tenantId: t.id, role: "ADMIN", active: true },
          create: {
            email: fallbackEmail,
            name: t.ownerName || `${t.name} Admin`,
            passwordHash: "$2a$12$eX4mPL3DUMMYHASHFORSYNDICATIONONLY...",
            role: "ADMIN",
            active: true,
            mustChangePassword: false,
            tenantId: t.id,
          },
          select: { id: true, name: true },
        });
      }

      // 2. Resolve or create category on that tenant
      let category = await prisma.category.findFirst({
        where: {
          tenantId: t.id,
          OR: [{ slug: categorySlug }, { slug: `${t.slug}-${categorySlug}` }],
        },
        select: { id: true, slug: true },
      });
      if (!category) {
        category = await prisma.category.findFirst({
          where: { tenantId: t.id, active: true },
          orderBy: { sortOrder: "asc" },
          select: { id: true, slug: true },
        });
      }
      if (!category) {
        category = await prisma.category.create({
          data: {
            tenantId: t.id,
            slug: categorySlug,
            name: categoryName,
            nameEn: categoryName,
            active: true,
            sortOrder: 1,
          },
          select: { id: true, slug: true },
        });
      }

      // 3. Create unique slug for this tenant
      const slug = makeSlug(title);
      const htmlBody = articleBody.includes("<")
        ? articleBody
        : articleBody
            .split(/\n{2,}/)
            .map((p) => `<p>${p.trim()}</p>`)
            .join("\n");

      const created = await prisma.content.create({
        data: {
          tenantId: t.id,
          type: "ARTICLE",
          title,
          slug,
          summary: summary || title.slice(0, 180),
          body: htmlBody,
          featuredImage,
          categoryId: category.id,
          authorId: author.id,
          status,
          featured,
          indexTier: "STANDARD",
          publishedAt: status === "PUBLISHED" ? new Date() : null,
          sourceUrl: `superadmin-syndicate://${batchKey}`,
        },
        select: {
          id: true,
          slug: true,
          category: { select: { slug: true } },
        },
      });

      const relHref = articleHref({
        slug: created.slug,
        category: created.category,
        constituency: null,
      });

      if (status === "PUBLISHED") {
        revalidateTenantCache({ tenantSlug: t.slug, paths: ["/", relHref] });
      }

      results.push({
        tenantId: t.id,
        tenantSlug: t.slug,
        tenantName: t.name,
        authorName: author.name,
        contentId: created.id,
        url: `/${t.slug}${relHref}`,
      });
    }

    await prisma.auditLog
      .create({
        data: {
          action: "SUPERADMIN_SYNDICATE_NEWS",
          resource: "Content",
          resourceId: batchKey,
          meta: {
            title,
            status,
            categorySlug,
            tenantCount: results.length,
            tenants: results.map((r) => ({ slug: r.tenantSlug, author: r.authorName, contentId: r.contentId })),
          },
        },
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      publishedCount: results.length,
      results,
    });
  } catch (err: any) {
    console.error("[SuperAdmin Syndicate Error]:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to publish syndicated news" },
      { status: 500 }
    );
  }
}
