import { prisma } from "@rayalaseema/db";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";

interface StarterTenantInfo {
  id: string;
  slug: string;
  name: string;
  nameLocal?: string | null;
  primaryColor?: string | null;
}

export const STANDARD_CATEGORIES = [
  { key: "politics", name: "రాజకీయాలు", nameEn: "Politics", color: "#DC2626", sortOrder: 1 },
  { key: "local", name: "స్థానిక వార్తలు", nameEn: "Local News", color: "#0284C7", sortOrder: 2 },
  { key: "entertainment", name: "సినిమా", nameEn: "Entertainment", color: "#DB2777", sortOrder: 3 },
  { key: "sports", name: "క్రీడలు", nameEn: "Sports", color: "#16A34A", sortOrder: 4 },
  { key: "crime", name: "నేరాలు", nameEn: "Crime", color: "#7C3AED", sortOrder: 5 },
  { key: "business", name: "బిజినెస్", nameEn: "Business", color: "#2563EB", sortOrder: 6 },
  { key: "education", name: "విద్య", nameEn: "Education", color: "#0891B2", sortOrder: 7 },
  { key: "agriculture", name: "వ్యవసాయం", nameEn: "Agriculture", color: "#65A30D", sortOrder: 8 },
  { key: "district-news", name: "జిల్లా వార్తలు", nameEn: "District News", color: "#EA580C", sortOrder: 9 },
  { key: "national", name: "జాతీయం", nameEn: "National", color: "#4F46E5", sortOrder: 10 },
  { key: "international", name: "అంతర్జాతీయం", nameEn: "International", color: "#0D9488", sortOrder: 11 },
  { key: "technology", name: "టెక్నాలజీ", nameEn: "Technology", color: "#6366F1", sortOrder: 12 },
  { key: "health", name: "ఆరోగ్యం", nameEn: "Health", color: "#EC4899", sortOrder: 13 },
  { key: "devotional", name: "భక్తి", nameEn: "Devotional", color: "#F59E0B", sortOrder: 14 },
  { key: "rasi-phalalu", name: "రాశి ఫలాలు", nameEn: "Horoscope", color: "#8B5CF6", sortOrder: 15 },
  { key: "jobs", name: "ఉద్యోగాలు", nameEn: "Jobs", color: "#14B8A6", sortOrder: 16 },
  { key: "movie-reviews", name: "సినిమా రివ్యూలు", nameEn: "Movie Reviews", color: "#F43F5E", sortOrder: 17 },
  { key: "exam-results", name: "పరీక్షా ఫలితాలు", nameEn: "Exam Results", color: "#0EA5E9", sortOrder: 18 },
  { key: "weather", name: "వాతావరణం", nameEn: "Weather", color: "#64748B", sortOrder: 19 },
  { key: "nri", name: "NRI వార్తలు", nameEn: "NRI News", color: "#A855F7", sortOrder: 20 },
  { key: "real-estate", name: "రియల్ ఎస్టేట్", nameEn: "Real Estate", color: "#D97706", sortOrder: 21 },
  { key: "editorial", name: "సంపాదకీయం", nameEn: "Editorial", color: "#374151", sortOrder: 22 },
  { key: "andhra-pradesh", name: "ఆంధ్రప్రదేశ్", nameEn: "Andhra Pradesh", color: "#0891B2", sortOrder: 23 },
  { key: "telangana", name: "తెలంగాణ", nameEn: "Telangana", color: "#DC2626", sortOrder: 24 },
  { key: "features", name: "ఫీచర్ పేజీలు", nameEn: "Features", color: "#7C3AED", sortOrder: 25 },
  { key: "reader-letters", name: "పాఠకుల లేఖలు", nameEn: "Reader Letters", color: "#475569", sortOrder: 26 },
  { key: "obituaries", name: "శ్రద్ధాంజలి", nameEn: "Obituaries & Birthdays", color: "#475569", sortOrder: 27 },
];

/**
 * Ensures all standard news categories exist for a tenant (or platform default if tenantId is null).
 * Idempotent: skips any slug already present.
 */
export async function ensureTenantCategories(
  tenantId: string | null,
  opts?: { tenantSlug?: string | null; primaryColor?: string | null },
): Promise<{ categoryIds: string[]; created: number }> {
  const existing = await prisma.category.findMany({
    where: tenantId ? { tenantId } : { tenantId: null },
    select: { id: true, slug: true },
  });
  const bySlug = new Map(existing.map((c) => [c.slug, c.id]));

  const categoryIds: string[] = [];
  let created = 0;

  for (const cat of STANDARD_CATEGORIES) {
    const legacySlug = opts?.tenantSlug ? `${opts.tenantSlug}-${cat.key}` : null;
    const aliasSlug = cat.key === "entertainment" ? "cinema" : null;
    const existingId =
      bySlug.get(cat.key) ??
      (legacySlug ? bySlug.get(legacySlug) : undefined) ??
      (aliasSlug ? bySlug.get(aliasSlug) : undefined);

    if (existingId) {
      categoryIds.push(existingId);
      continue;
    }

    const row = await prisma.category.create({
      data: {
        name: cat.name,
        nameEn: cat.nameEn,
        slug: cat.key,
        color: cat.sortOrder <= 4 && opts?.primaryColor ? opts.primaryColor : cat.color,
        sortOrder: cat.sortOrder,
        active: true,
        tenantId,
      },
      select: { id: true, slug: true },
    });
    bySlug.set(row.slug, row.id);
    categoryIds.push(row.id);
    created++;
  }

  return { categoryIds, created };
}

/**
 * Seeds starter categories, featured articles, and breaking news for a tenant
 * if that tenant currently has zero content rows. Idempotent.
 */
export async function seedTenantStarterData(
  tenant: StarterTenantInfo,
  preferredAuthorId?: string,
): Promise<{ seededArticles: number }> {
  // Always make sure standard categories exist for the tenant
  const { categoryIds } = await ensureTenantCategories(tenant.id, {
    tenantSlug: tenant.slug,
    primaryColor: tenant.primaryColor,
  });

  const existingCount = await prisma.content.count({
    where: { tenantId: tenant.id },
  });
  if (existingCount > 0) {
    return { seededArticles: 0 };
  }

  // Resolve an authorId for this tenant
  let authorId = preferredAuthorId;
  if (!authorId) {
    const tenantUser = await prisma.user.findFirst({
      where: { tenantId: tenant.id },
      select: { id: true },
    });
    if (tenantUser) {
      authorId = tenantUser.id;
    } else {
      const anyUser = await prisma.user.findFirst({ select: { id: true } });
      if (anyUser) {
        authorId = anyUser.id;
      } else {
        const passwordHash = await hash(randomBytes(12).toString("hex"), 10);
        const created = await prisma.user.create({
          data: {
            email: `desk@${tenant.slug}.newslinks.in`,
            name: `${tenant.name} Desk`,
            passwordHash,
            role: "ADMIN",
            tenantId: tenant.id,
            active: true,
          },
        });
        authorId = created.id;
      }
    }
  }

  const brand = tenant.nameLocal || tenant.name;
  const now = Date.now();

  const starterArticles = [
    {
      slug: `${tenant.slug}-welcome-launch-${now}`,
      title: `${brand} డిజిటల్ న్యూస్ పోర్టల్ ప్రారంభం — తాజా వార్తలు మీ చేతిలో!`,
      summary: `${tenant.name} అధికారిక డిజిటల్ న్యూస్ పోర్టల్ అందుబాటులోకి వచ్చింది. ప్రాంతీయ, జాతీయ, సినిమా, క్రీడా వార్తలను తక్షణమే చదవండి.`,
      body: `<p><strong>${tenant.name}</strong> డిజిటల్ వార్తా వేదికకు స్వాగతం. మీ ప్రాంతానికి సంబంధించిన తాజా వార్తలు, ప్రత్యేక కథనాలు, వీడియోలు మరియు ఈ-పేపర్ ఎడిషన్‌లను ఇక్కడ చదవవచ్చు.</p><p>మీరు <strong>/${tenant.slug}/admin</strong> ద్వారా కొత్త వార్తలను ప్రచురించవచ్చు మరియు పోర్టల్ బ్రాండింగ్‌ను మార్చుకోవచ్చు.</p>`,
      featured: true,
      breaking: true,
      categoryId: categoryIds[1] || categoryIds[0],
    },
    {
      slug: `${tenant.slug}-regional-roundup-${now}`,
      title: `${tenant.name} ప్రత్యేక కథనం: నేటి ప్రధాన రాజకీయ పరిణామాలు`,
      summary: `${tenant.name} ఎడిటోరియల్ డెస్క్ నుండి తాజా రాజకీయ విశ్లేషణలు మరియు ముఖ్యమైన అప్‌డేట్స్.`,
      body: `<p>${tenant.name} పాఠకుల కోసం ప్రత్యేకంగా సిద్ధం చేసిన రాజకీయ విశ్లేషణ. మీ అడ్మిన్ డ్యాష్‌బోర్డ్ నుండి ఈ కథనాన్ని ఎడిట్ చేయవచ్చు లేదా తొలగించవచ్చు.</p>`,
      featured: true,
      breaking: false,
      categoryId: categoryIds[0],
    },
    {
      slug: `${tenant.slug}-entertainment-buzz-${now}`,
      title: `${brand} సినిమా డెస్క్: ఈ వారం విడుదలవుతున్న కొత్త చిత్రాలు`,
      summary: `టాలీవుడ్ మరియు పాన్-ఇండియా సినిమాలకు సంబంధించిన తాజా కబుర్లు మరియు రివ్యూలు.`,
      body: `<p>${tenant.name} సినిమా విభాగం నుండి తాజా వినోద వార్తలు. మీ రిపోర్టర్లు మరియు ఎడిటర్లు కొత్త కథనాలను ఇక్కడ జోడించవచ్చు.</p>`,
      featured: false,
      breaking: false,
      categoryId: categoryIds[2] || categoryIds[0],
    },
    {
      slug: `${tenant.slug}-sports-highlights-${now}`,
      title: `${brand} క్రీడా వార్తలు: రాబోయే సిరీస్‌పై క్రికెట్ విశ్లేషకుల అంచనాలు`,
      summary: `భారత జట్టు ప్రదర్శన మరియు తాజా క్రీడా విశేషాలు ${tenant.name}లో.`,
      body: `<p>${tenant.name} క్రీడా విభాగం ద్వారా లైవ్ స్కోర్లు మరియు విశ్లేషణలను అందించండి.</p>`,
      featured: false,
      breaking: false,
      categoryId: categoryIds[3] || categoryIds[0],
    },
  ];

  for (let i = 0; i < starterArticles.length; i++) {
    const a = starterArticles[i];
    await prisma.content.create({
      data: {
        type: "ARTICLE",
        title: a.title,
        slug: a.slug,
        summary: a.summary,
        body: a.body,
        categoryId: a.categoryId,
        authorId,
        tenantId: tenant.id,
        status: "PUBLISHED",
        featured: a.featured,
        breaking: a.breaking,
        indexTier: "STANDARD",
        language: "TELUGU",
        publishedAt: new Date(now - i * 10 * 60 * 1000),
      },
    });
  }

  // Two breaking ticker items
  await prisma.content.createMany({
    data: [
      {
        type: "BREAKING_NEWS",
        title: `${brand}: తాజా మరియు నిష్పక్షపాత వార్తల కోసం ${tenant.name} ను అనుసరించండి`,
        authorId,
        tenantId: tenant.id,
        status: "PUBLISHED",
        breaking: true,
        publishedAt: new Date(now),
      },
      {
        type: "BREAKING_NEWS",
        title: `${tenant.name} అడ్మిన్ పోర్టల్ (/${tenant.slug}/admin) ద్వారా తక్షణమే వార్తలు ప్రచురించండి`,
        authorId,
        tenantId: tenant.id,
        status: "PUBLISHED",
        breaking: true,
        publishedAt: new Date(now - 5 * 60 * 1000),
      },
    ],
  });

  return { seededArticles: starterArticles.length };
}
