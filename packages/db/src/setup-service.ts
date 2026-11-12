import { prisma } from "./index";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { BASELINE_MIGRATION_SQL } from "./baseline-sql";
import { seedConstituencies } from "./constituency-data";

export interface SetupStatus {
  databaseConnected: boolean;
  tablesExist: boolean;
  hasAdmin: boolean;
  setupComplete: boolean;
  databaseHost?: string;
  adminCount?: number;
  error?: string;
}

export interface SetupParams {
  name: string;
  email: string;
  password: string;
  phone?: string;

  // Branding
  siteTitle: string;
  siteTitleLocal?: string;
  siteDescription?: string;
  brandColor?: string;
  logoUrl?: string;
  faviconUrl?: string;
  themeTemplate?: string;

  // Contact & Organization
  publisherLegalName?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactAddress?: string;
  editorialEmail?: string;

  // Social Media
  facebookUrl?: string;
  twitterUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
  whatsappNumber?: string;
  telegramUrl?: string;

  // APIs & Integrations
  geminiApiKey?: string;
  googleAdSenseId?: string;
  adsenseEnabled?: boolean | string;
  onesignalAppId?: string;
  clarityProjectId?: string;
  googleSiteVerification?: string;
}

/**
 * Parses DATABASE_URL safely to extract host for UI status display without leaking credentials.
 */
function extractDatabaseHost(customUrl?: string): string {
  try {
    const raw = customUrl?.trim() || process.env.DATABASE_URL || "";
    if (!raw) return "Not configured";
    const url = new URL(raw);
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "Custom PostgreSQL";
  }
}

function resolveClient(explicitDbUrl?: string): { client: any; isTemp: boolean } {
  if (explicitDbUrl && explicitDbUrl.trim() && explicitDbUrl.trim() !== process.env.DATABASE_URL) {
    return {
      client: new PrismaClient({
        datasources: { db: { url: explicitDbUrl.trim() } },
      }),
      isTemp: true,
    };
  }
  return { client: prisma, isTemp: false };
}

/**
 * Checks the database connection and determines whether the system has been initialized.
 * Guaranteed to return within 3000ms so cloud/Vercel serverless functions never time out.
 */
export async function getSetupStatus(explicitDbUrl?: string): Promise<SetupStatus> {
  const host = extractDatabaseHost(explicitDbUrl);
  let resolved: { client: any; isTemp: boolean };
  try {
    resolved = resolveClient(explicitDbUrl);
  } catch (initErr: any) {
    return {
      databaseConnected: false,
      tablesExist: false,
      hasAdmin: false,
      setupComplete: false,
      databaseHost: host,
      error: `Database configuration error: ${initErr?.message || "Invalid connection URL"}`,
    };
  }
  const { client, isTemp } = resolved;
  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              "Database connection timed out after 3000ms. If running on Vercel, localhost is unreachable; please configure a cloud database (Neon, Supabase, Railway)."
            )
          ),
        3000
      )
    );

    const checkPromise = (async (): Promise<SetupStatus> => {
      // Verify connectivity first so connection/auth errors never look like an empty database.
      await client.$queryRaw`SELECT 1`;

      let tablesExist = false;
      const tables: any[] = await client.$queryRaw`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
          AND LOWER(table_name) IN ('users', 'user', 'site_configs', 'contents')
        LIMIT 1;
      `;
      tablesExist = tables.length > 0;

      // Fallback check by attempting a direct prisma query; only treat missing-table as !tablesExist.
      if (!tablesExist) {
        try {
          await client.user.count();
          tablesExist = true;
        } catch (fallbackErr: any) {
          const code = String(fallbackErr?.code || "");
          const msg = String(fallbackErr?.message || "").toLowerCase();
          if (code === "P2021" || code === "42P01" || msg.includes("does not exist")) {
            tablesExist = false;
          } else {
            throw fallbackErr;
          }
        }
      }

      if (!tablesExist) {
        return {
          databaseConnected: true,
          tablesExist: false,
          hasAdmin: false,
          setupComplete: false,
          databaseHost: host,
          adminCount: 0,
        };
      }

      // Fail closed: do NOT catch/ignore admin count errors and pretend hasAdmin is false.
      const adminCount = await client.user.count({
        where: {
          role: "ADMIN",
          active: true,
        },
      });

      const hasAdmin = adminCount > 0;

      return {
        databaseConnected: true,
        tablesExist: true,
        hasAdmin,
        setupComplete: hasAdmin,
        databaseHost: host,
        adminCount,
      };
    })();

    const result = await Promise.race([checkPromise, timeoutPromise]);
    if (isTemp) {
      await client.$disconnect().catch(() => {});
    }
    return result;
  } catch (err: any) {
    if (isTemp) {
      await client.$disconnect().catch(() => {});
    }
    console.error("[SetupService] Connection check failed:", err.message);
    return {
      databaseConnected: false,
      tablesExist: false,
      hasAdmin: false,
      setupComplete: false,
      databaseHost: host,
      error: err?.message || "Failed to connect to database",
    };
  }
}

/**
 * Applies the baseline 0_init schema (all 54 tables, 18 enums, foreign keys, indexes).
 * Fully idempotent: gracefully ignores duplicate_object (42710) and duplicate_table (42P07)
 * errors if types, tables, or constraints already exist.
 */
export async function applyBaselineSchema(explicitDbUrl?: string): Promise<{ statementsExecuted: number }> {
  const { client, isTemp } = resolveClient(explicitDbUrl);
  try {
    const statements = BASELINE_MIGRATION_SQL.split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    let count = 0;
    for (const statement of statements) {
      try {
        await client.$executeRawUnsafe(statement);
        count++;
      } catch (err: any) {
        const msg = String(err?.message || "").toLowerCase();
        const code = String(err?.code || err?.meta?.code || "");
        // Idempotency: Ignore already-existing types, tables, constraints, indexes
        if (
          code === "42710" || // duplicate_object (e.g. type "Role" already exists, constraint already exists)
          code === "42P07" || // duplicate_table (relation/table/index already exists)
          code === "42701" || // duplicate_column
          code === "42P06" || // duplicate_schema
          msg.includes("already exists") ||
          msg.includes("duplicate_object") ||
          msg.includes("duplicate_table")
        ) {
          continue;
        }
        console.error(`[SetupService] Schema execution failed on: ${statement.slice(0, 100)}...`, err);
        throw err;
      }
    }

    try {
      await seedConstituencies(client as any);
    } catch (seedErr: any) {
      console.warn("[SetupService] Constituency seed note:", seedErr.message);
    }

    return { statementsExecuted: count };
  } finally {
    if (isTemp) {
      await client.$disconnect().catch(() => {});
    }
  }
}

/**
 * Seeds initial metadata (default categories, regional districts, basic menus).
 */
export async function seedInitialMetadata(explicitDbUrl?: string) {
  const { client, isTemp } = resolveClient(explicitDbUrl);
  try {
    const defaultCategories = [
      { name: "రాజకీయాలు", nameEn: "Politics", slug: "politics", color: "#DC2626" },
      { name: "క్రైమ్", nameEn: "Crime", slug: "crime", color: "#B91C1C" },
      { name: "సినిమా", nameEn: "Entertainment", slug: "entertainment", color: "#EC4899" },
      { name: "క్రీడలు", nameEn: "Sports", slug: "sports", color: "#10B981" },
      { name: "బిజినెస్", nameEn: "Business", slug: "business", color: "#3B82F6" },
      { name: "భక్తి", nameEn: "Devotional", slug: "devotional", color: "#F59E0B" },
      { name: "రాష్ట్రీయం", nameEn: "Andhra Pradesh", slug: "andhra-pradesh", color: "#8B5CF6" },
      { name: "తెలంగాణ", nameEn: "Telangana", slug: "telangana", color: "#DC2626" },
      { name: "జాతీయం", nameEn: "National", slug: "national", color: "#6366F1" },
      { name: "అంతర్జాతీయం", nameEn: "International", slug: "international", color: "#0EA5E9" },
    ];

    for (const cat of defaultCategories) {
      await client.category.upsert({
        where: { slug: cat.slug },
        update: { name: cat.name, nameEn: cat.nameEn, color: cat.color },
        create: { name: cat.name, nameEn: cat.nameEn, slug: cat.slug, color: cat.color },
      });
    }

    const defaultTags = [
      { name: "తాజా వార్తలు", slug: "breaking-news" },
      { name: "ముఖ్య వార్తలు", slug: "top-stories" },
      { name: "ప్రత్యేకం", slug: "special-coverage" },
    ];

    for (const { name, slug } of defaultTags) {
      await client.tag.upsert({
        where: { slug },
        update: {},
        create: { name, slug },
      });
    }

    const districts = [
      // Andhra Pradesh (26 Districts)
      { name: "అనకాపల్లి", nameEn: "Anakapalli", slug: "anakapalli" },
      { name: "అనంతపురం", nameEn: "Ananthapuramu", slug: "ananthapuramu" },
      { name: "అన్నమయ్య", nameEn: "Annamayya", slug: "annamayya" },
      { name: "అల్లూరి సీతారామరాజు", nameEn: "Alluri Sitharama Raju", slug: "alluri-sitharama-raju" },
      { name: "బాపట్ల", nameEn: "Bapatla", slug: "bapatla" },
      { name: "చిత్తూరు", nameEn: "Chittoor", slug: "chittoor" },
      { name: "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ", nameEn: "Dr. B.R. Ambedkar Konaseema", slug: "konaseema" },
      { name: "తూర్పు గోదావరి", nameEn: "East Godavari", slug: "east-godavari" },
      { name: "ఏలూరు", nameEn: "Eluru", slug: "eluru" },
      { name: "గుంటూరు", nameEn: "Guntur", slug: "guntur" },
      { name: "కాకినాడ", nameEn: "Kakinada", slug: "kakinada" },
      { name: "కృష్ణా", nameEn: "Krishna", slug: "krishna" },
      { name: "కర్నూలు", nameEn: "Kurnool", slug: "kurnool" },
      { name: "నంద్యాల", nameEn: "Nandyal", slug: "nandyal" },
      { name: "ఎన్టీఆర్", nameEn: "NTR", slug: "ntr" },
      { name: "పల్నాడు", nameEn: "Palnadu", slug: "palnadu" },
      { name: "పార్వతీపురం మన్యం", nameEn: "Parvathipuram Manyam", slug: "parvathipuram-manyam" },
      { name: "ప్రకాశం", nameEn: "Prakasam", slug: "prakasam" },
      { name: "నెల్లూరు", nameEn: "SPSR Nellore", slug: "nellore" },
      { name: "శ్రీ సత్యసాయి", nameEn: "Sri Sathya Sai", slug: "sri-sathya-sai" },
      { name: "శ్రీకాకుళం", nameEn: "Srikakulam", slug: "srikakulam" },
      { name: "తిరుపతి", nameEn: "Tirupati", slug: "tirupati" },
      { name: "విశాఖపట్నం", nameEn: "Visakhapatnam", slug: "visakhapatnam" },
      { name: "విజయనగరం", nameEn: "Vizianagaram", slug: "vizianagaram" },
      { name: "పశ్చిమ గోదావరి", nameEn: "West Godavari", slug: "west-godavari" },
      { name: "వైఎస్సార్ కడప", nameEn: "YSR Kadapa", slug: "ysr-kadapa" },

      // Telangana (33 Districts)
      { name: "ఆదిలాబాద్", nameEn: "Adilabad", slug: "adilabad" },
      { name: "భద్రాద్రి కొత్తగూడెం", nameEn: "Bhadradri Kothagudem", slug: "bhadradri-kothagudem" },
      { name: "హనుమకొండ", nameEn: "Hanamkonda", slug: "hanamkonda" },
      { name: "హైదరాబాద్", nameEn: "Hyderabad", slug: "hyderabad" },
      { name: "జగిత్యాల", nameEn: "Jagtial", slug: "jagtial" },
      { name: "జనగామ", nameEn: "Jangaon", slug: "jangaon" },
      { name: "జయశంకర్ భూపాలపల్లి", nameEn: "Jayashankar Bhupalpally", slug: "jayashankar-bhupalpally" },
      { name: "జోగులాంబ గద్వాల", nameEn: "Jogulamba Gadwal", slug: "jogulamba-gadwal" },
      { name: "కామారెడ్డి", nameEn: "Kamareddy", slug: "kamareddy" },
      { name: "కరీంనగర్", nameEn: "Karimnagar", slug: "karimnagar" },
      { name: "ఖమ్మం", nameEn: "Khammam", slug: "khammam" },
      { name: "కొమురం భీమ్ ఆసిఫాబాద్", nameEn: "Kumuram Bheem Asifabad", slug: "asifabad" },
      { name: "మహబూబాబాద్", nameEn: "Mahabubabad", slug: "mahabubabad" },
      { name: "మహబూబ్‌నగర్", nameEn: "Mahabubnagar", slug: "mahabubnagar" },
      { name: "మంచిర్యాల", nameEn: "Mancherial", slug: "mancherial" },
      { name: "మెదక్", nameEn: "Medak", slug: "medak" },
      { name: "మేడ్చల్ మల్కాజ్‌గిరి", nameEn: "Medchal Malkajgiri", slug: "medchal-malkajgiri" },
      { name: "ములుగు", nameEn: "Mulugu", slug: "mulugu" },
      { name: "నాగర్‌కర్నూల్", nameEn: "Nagarkurnool", slug: "nagarkurnool" },
      { name: "నల్గొండ", nameEn: "Nalgonda", slug: "nalgonda" },
      { name: "నారాయణపేట", nameEn: "Narayanpet", slug: "narayanpet" },
      { name: "నిర్మల్", nameEn: "Nirmal", slug: "nirmal" },
      { name: "నిజామాబాద్", nameEn: "Nizamabad", slug: "nizamabad" },
      { name: "పెద్దపల్లి", nameEn: "Peddapalli", slug: "peddapalli" },
      { name: "రాజన్న సిరిసిల్ల", nameEn: "Rajanna Sircilla", slug: "rajanna-sircilla" },
      { name: "రంగారెడ్డి", nameEn: "Ranga Reddy", slug: "ranga-reddy" },
      { name: "సంగారెడ్డి", nameEn: "Sangareddy", slug: "sangareddy" },
      { name: "సిద్దిపేట", nameEn: "Siddipet", slug: "siddipet" },
      { name: "సూర్యాపేట", nameEn: "Suryapet", slug: "suryapet" },
      { name: "వికారాబాద్", nameEn: "Vikarabad", slug: "vikarabad" },
      { name: "వనపర్తి", nameEn: "Wanaparthy", slug: "wanaparthy" },
      { name: "వరంగల్", nameEn: "Warangal", slug: "warangal" },
      { name: "యాదాద్రి భువనగిరి", nameEn: "Yadadri Bhuvanagiri", slug: "yadadri-bhuvanagiri" },
    ];

    for (const d of districts) {
      const dist = await client.district.upsert({
        where: { slug: d.slug },
        update: { name: d.name, nameEn: d.nameEn },
        create: { name: d.name, nameEn: d.nameEn, slug: d.slug },
      });

      // Ensure every district across AP & Telangana has at least one primary constituency for news assignment
      const existingCount = await client.constituency.count({
        where: { districtId: dist.id },
      });
      if (existingCount === 0) {
        const constSlug = `${d.slug}-district`;
        await client.constituency.upsert({
          where: { slug: constSlug },
          update: { name: d.name, nameEn: `${d.nameEn} (District)`, districtId: dist.id },
          create: {
            name: d.name,
            nameEn: `${d.nameEn} (District)`,
            slug: constSlug,
            districtId: dist.id,
            active: true,
          },
        });
      }
    }

    const defaultHeaderItems = [
      { label: "హోమ్", href: "/" },
      { label: "రాజకీయాలు", href: "/category/politics" },
      { label: "సినిమా", href: "/category/entertainment" },
      { label: "క్రీడలు", href: "/category/sports" },
      { label: "బిజినెస్", href: "/category/business" },
      { label: "ఈ-పేపర్", href: "/epaper" },
    ];

    await client.menu.upsert({
      where: { location: "HEADER" },
      update: { items: defaultHeaderItems as any, isPublished: true },
      create: { location: "HEADER", name: "Header Menu", items: defaultHeaderItems as any, isPublished: true },
    });

    await client.menu.upsert({
      where: { location: "FOOTER" },
      update: { isPublished: true },
      create: { location: "FOOTER", name: "Footer Menu", items: [] as any, isPublished: true },
    });
  } finally {
    if (isTemp) {
      await client.$disconnect().catch(() => {});
    }
  }
}

/**
 * Completes system initialization, provisions the first administrator, and saves all configuration.
 * Strictly blocked if an administrator account already exists.
 */
export async function completeSetup(params: SetupParams, explicitDbUrl?: string) {
  const status = await getSetupStatus(explicitDbUrl);
  if (!status.databaseConnected || status.error) {
    throw new Error(
      `DATABASE_UNAVAILABLE: ${status.error || "Cannot verify administrator state safely."}`,
    );
  }
  if (status.hasAdmin) {
    throw new Error("SETUP_ALREADY_COMPLETED: An administrator account already exists. Setup is locked.");
  }

  if (!status.tablesExist) {
    await applyBaselineSchema(explicitDbUrl);
  }

  await seedInitialMetadata(explicitDbUrl);

  const { client, isTemp } = resolveClient(explicitDbUrl);
  try {
    const email = params.email.trim().toLowerCase();
    const name = params.name.trim();
    const hashedPassword = await bcrypt.hash(params.password, 12);
    const userCode = Math.floor(100000 + Math.random() * 900000).toString();

    const admin = await client.user.upsert({
      where: { email },
      update: {
        name,
        passwordHash: hashedPassword,
        role: "ADMIN",
        active: true,
      },
      create: {
        email,
        name,
        passwordHash: hashedPassword,
        role: "ADMIN",
        active: true,
        userCode,
        mustChangePassword: false,
      },
    });

    const siteTitle = params.siteTitle?.trim() || "LumioNews";
    const siteTitleLocal = params.siteTitleLocal?.trim() || siteTitle;
    const brandColor = params.brandColor?.trim() || "#C41E3A";
    const logoUrl = params.logoUrl?.trim() || "";
    const themeTemplate = params.themeTemplate?.trim() || "broadsheet";

    const settingsToUpsert = [
      { key: "site_title", value: siteTitle, description: "Publication display name" },
      { key: "site_title_local", value: siteTitleLocal, description: "Publication native name" },
      { key: "site_description", value: params.siteDescription?.trim() || "", description: "Site meta description" },
      { key: "brand_color", value: brandColor, description: "Primary brand color" },
      { key: "logo_url", value: logoUrl, description: "Publication logo URL" },
      { key: "favicon_url", value: params.faviconUrl?.trim() || "", description: "Publication favicon URL" },
      { key: "theme_template", value: themeTemplate, description: "Active newsroom template preset" },
      { key: "publisher_legal_name", value: params.publisherLegalName?.trim() || "", description: "Publisher legal entity name" },
      { key: "publisher_brand_name", value: siteTitle, description: "Publication brand name" },
      { key: "contact_email", value: params.contactEmail?.trim() || email, description: "Contact email" },
      { key: "contact_phone", value: params.contactPhone?.trim() || params.phone?.trim() || "", description: "Contact phone" },
      { key: "contact_address", value: params.contactAddress?.trim() || "", description: "Office physical address" },
      { key: "editorial_email", value: params.editorialEmail?.trim() || params.contactEmail?.trim() || email, description: "Editorial desk email" },
      { key: "facebook_url", value: params.facebookUrl?.trim() || "", description: "Facebook page URL" },
      { key: "twitter_url", value: params.twitterUrl?.trim() || "", description: "Twitter/X URL" },
      { key: "youtube_url", value: params.youtubeUrl?.trim() || "", description: "YouTube channel URL" },
      { key: "instagram_url", value: params.instagramUrl?.trim() || "", description: "Instagram profile URL" },
      { key: "whatsapp_number", value: params.whatsappNumber?.trim() || params.phone?.trim() || "", description: "WhatsApp number / link" },
      { key: "telegram_url", value: params.telegramUrl?.trim() || "", description: "Telegram channel URL" },
      { key: "gemini_api_key", value: params.geminiApiKey?.trim() || "", description: "Google Gemini AI API Key" },
      { key: "google_adsense_id", value: params.googleAdSenseId?.trim() || "", description: "Google AdSense Publisher ID" },
      { key: "adsense_enabled", value: params.adsenseEnabled === true || params.adsenseEnabled === "true" ? "true" : "false", description: "AdSense script enabled" },
      { key: "onesignal_app_id", value: params.onesignalAppId?.trim() || "", description: "OneSignal App ID" },
      { key: "clarity_project_id", value: params.clarityProjectId?.trim() || "", description: "Microsoft Clarity Project ID" },
      { key: "google_site_verification", value: params.googleSiteVerification?.trim() || "", description: "Google Search Console token" },
      { key: "live_tv_enabled", value: "true", description: "Live TV stream toggle" },
      { key: "live_tv_youtube_id", value: "5qap5aO4i9A", description: "Live TV YouTube stream / video ID" },
      { key: "live_tv_title", value: "ప్రత్యక్ష ప్రసారం | 24x7 Live TV", description: "Live TV stream title" },
      { key: "developer_name", value: "LumioVex", description: "Agency or developer credit" },
      { key: "developer_url", value: "https://lumiovex.com", description: "Agency or developer website" },
      { key: "setup_completed_at", value: new Date().toISOString(), description: "Setup completion timestamp" },
    ];

    for (const s of settingsToUpsert) {
      if (s.value !== undefined) {
        await client.siteConfig.upsert({
          where: { key: s.key },
          create: s,
          update: { value: s.value },
        });
      }
    }

    try {
      const homeTemplate = await client.template.upsert({
        where: { slug: "default-homepage" },
        update: { name: `${siteTitle} Homepage` },
        create: {
          slug: "default-homepage",
          name: `${siteTitle} Homepage`,
          description: `Initial homepage layout generated during setup (${themeTemplate})`,
          layout: {
            version: 1,
            blocks: [
              { id: "b_af", type: "AboveFold", config: { districtCount: 8, latestCount: 8 }, mobileVariant: "show" },
              { id: "b_vs", type: "VideoSection", config: { count: 6, featuredOnly: false }, mobileVariant: "show" },
              { id: "b_cb", type: "CinemaBand", config: { leadCount: 1, gridCount: 4, reviewsCount: 8, includeMovieReviews: true }, mobileVariant: "show" },
              { id: "b_sb", type: "SectionBand", config: { brand: "రాజకీయం", brandHref: "/category/politics", categorySlug: "politics", leadCount: 1, gridCount: 6, trendingCount: 5, tabs: [] }, mobileVariant: "show" },
            ],
          },
          isPublished: true,
          publishedAt: new Date(),
          createdById: admin.id,
        },
      });

      await client.templateAssignment.upsert({
        where: {
          pattern_templateId: {
            pattern: "/",
            templateId: homeTemplate.id,
          },
        },
        update: { active: true },
        create: {
          pattern: "/",
          templateId: homeTemplate.id,
          priority: 100,
          active: true,
        },
      });
    } catch (tplErr: any) {
      console.warn("[SetupService] Template bootstrap note:", tplErr?.message);
    }

    try {
      await client.auditLog.create({
        data: {
          actor: { connect: { id: admin.id } },
          actorEmail: admin.email,
          actorRole: "ADMIN",
          action: "SETUP_COMPLETED",
          resource: "system",
          resourceId: "setup",
          meta: {
            siteTitle,
            themeTemplate,
            adminCreated: admin.email,
          },
        },
      });
    } catch (auditErr: any) {
      console.warn("[SetupService] Setup audit log warning:", auditErr?.message);
    }

    return {
      adminId: admin.id,
      adminEmail: admin.email,
      adminName: admin.name,
      adminCode: userCode,
    };
  } finally {
    if (isTemp) {
      await client.$disconnect().catch(() => {});
    }
  }
}
