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

const STARTER_CATEGORIES = [
  { key: "politics", name: "రాజకీయాలు", nameEn: "Politics", color: "#DC2626", sortOrder: 1 },
  { key: "local", name: "స్థానిక వార్తలు", nameEn: "Local News", color: "#0284C7", sortOrder: 2 },
  { key: "cinema", name: "సినిమా", nameEn: "Cinema", color: "#7C3AED", sortOrder: 3 },
  { key: "sports", name: "క్రీడలు", nameEn: "Sports", color: "#059669", sortOrder: 4 },
];

/**
 * Seeds starter categories, featured articles, and breaking news for a tenant
 * if that tenant currently has zero content rows. Idempotent.
 */
export async function seedTenantStarterData(
  tenant: StarterTenantInfo,
  preferredAuthorId?: string,
): Promise<{ seededArticles: number }> {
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

  // Create tenant-scoped starter categories (use clean per-tenant slugs now that Category @@unique([tenantId, slug]) exists)
  const categoryIds: string[] = [];
  for (const cat of STARTER_CATEGORIES) {
    const legacySlug = `${tenant.slug}-${cat.key}`;
    const existingCat = await prisma.category.findFirst({
      where: {
        tenantId: tenant.id,
        slug: { in: [cat.key, legacySlug] },
      },
      select: { id: true },
    });
    if (existingCat) {
      categoryIds.push(existingCat.id);
    } else {
      const createdCat = await prisma.category.create({
        data: {
          name: cat.name,
          nameEn: cat.nameEn,
          slug: cat.key,
          color: tenant.primaryColor || cat.color,
          sortOrder: cat.sortOrder,
          active: true,
          tenantId: tenant.id,
        },
      });
      categoryIds.push(createdCat.id);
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
