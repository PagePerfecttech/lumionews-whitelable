
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import {
  getSetupStatus,
  applyBaselineSchema,
  seedInitialMetadata,
  completeSetup,
} from "@rayalaseema/db";
import {
  getR2Config,
  isR2Configured,
  isAzureConfigured,
  isStorageConfigured,
  uploadBufferToR2,
} from "@rayalaseema/config";
import { z } from "zod";

export const dynamic = "force-dynamic";

/**
 * GET /api/setup
 * Returns current database connectivity, storage status, and env variable check.
 * Supports optional ?dbUrl=... query parameter to test custom cloud database.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const primaryStatus = await getSetupStatus();
    if (primaryStatus.setupComplete || primaryStatus.hasAdmin) {
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        status: {
          setupComplete: true,
          hasAdmin: true,
          databaseConnected: true,
        },
        branding: { siteTitle: "", logoUrl: "", brandColor: "" },
      })), req, psProtection);
    }

    const dbUrlParam = req.nextUrl.searchParams.get("dbUrl")?.trim() || undefined;
    const status = dbUrlParam ? await getSetupStatus(dbUrlParam) : primaryStatus;
    const r2Config = getR2Config();
    const isR2 = isR2Configured();
    const isAzure = isAzureConfigured();
    const missingR2Vars = [
      !process.env.R2_ACCOUNT_ID && "R2_ACCOUNT_ID",
      !process.env.R2_ACCESS_KEY_ID && "R2_ACCESS_KEY_ID",
      !process.env.R2_SECRET_ACCESS_KEY && "R2_SECRET_ACCESS_KEY",
      !process.env.R2_BUCKET_NAME && "R2_BUCKET_NAME",
      !process.env.R2_PUBLIC_URL && "R2_PUBLIC_URL",
    ].filter(Boolean) as string[];

    const enhancedStatus = {
      ...status,
      storage: {
        configured: isStorageConfigured(),
        isR2,
        isAzure,
        provider: isR2 ? "Cloudflare R2" : isAzure ? "Azure Blob" : "None",
        bucketName: r2Config?.bucketName || null,
        publicUrl: r2Config?.publicUrl || null,
        missingR2Vars,
      },
      env: {
        databaseUrl: !!process.env.DATABASE_URL,
        databaseUrlMasked: process.env.DATABASE_URL
          ? `${process.env.DATABASE_URL.slice(0, 16)}...`
          : null,
        nextAuthSecret: !!(process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET),
        geminiKey: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
        onesignalConfigured: !!(process.env.ONESIGNAL_APP_ID || process.env.ONESIGNAL_REST_KEY),
        adsenseConfigured: !!process.env.GOOGLE_ADSENSE_ID,
      },
    };

    let branding = { siteTitle: "", logoUrl: "", brandColor: "" };
    if (status.tablesExist) {
      try {
        const { prisma } = await import("@rayalaseema/db");
        const tenantParam = req.nextUrl.searchParams.get("tenant")?.trim().toLowerCase()
          || req.headers.get("x-tenant-slug")?.trim().toLowerCase();
        const hostHeader = (req.headers.get("host") || "").toLowerCase().split(":")[0].replace(/^www\./, "");

        const tenant = tenantParam
          ? await prisma.tenant.findUnique({ where: { slug: tenantParam } }).catch(() => null)
          : hostHeader && !hostHeader.includes("newslinks.in") && hostHeader !== "localhost"
            ? await prisma.tenant.findFirst({
                where: { OR: [{ customDomain: hostHeader }, { customDomain: `www.${hostHeader}` }] },
              }).catch(() => null)
            : null;

        if (tenant) {
          branding = {
            siteTitle: tenant.name || tenant.nameLocal || "",
            logoUrl: tenant.logoUrl || "",
            brandColor: tenant.primaryColor || "",
          };
        } else {
          const configs = await prisma.siteConfig.findMany({
            where: {
              tenantId: null,
              key: { in: ["site_title", "site_title_local", "logo_url", "brand_color"] },
            },
          });
          const map: Record<string, string> = {};
          configs.forEach((c) => (map[c.key] = c.value));
          branding = {
            siteTitle: map.site_title || map.site_title_local || "",
            logoUrl: map.logo_url || "",
            brandColor: map.brand_color || "",
          };
        }
      } catch {}
    }

    // Security Hardening: Once setup is completed, redact internal database hostnames,
    // bucket names, and environment variable details from unauthenticated inspection.
    if (status.setupComplete || status.hasAdmin) {
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        status: {
          setupComplete: true,
          hasAdmin: true,
          databaseConnected: true,
        },
        branding,
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ success: true, status: enhancedStatus, branding })), req, psProtection);
  } catch (error: any) {
    return screenPatchstackResponse((NextResponse.json(
      {
        success: false,
        error: error?.message || "Failed to determine setup status",
      },
      { status: 500 }
    )), req, psProtection);
  }
}

const completeSetupSchema = z.object({
  name: z.string().trim().min(2, "Administrator name must be at least 2 characters"),
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().optional(),

  // Branding
  siteTitle: z.string().trim().min(2, "Publication title must be at least 2 characters"),
  siteTitleLocal: z.string().optional(),
  siteDescription: z.string().optional(),
  brandColor: z
    .string()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Invalid hex color code")
    .optional(),
  logoUrl: z.string().optional(),
  faviconUrl: z.string().optional(),
  themeTemplate: z.string().optional(),

  // Contact & Organization
  publisherLegalName: z.string().optional(),
  contactEmail: z.string().optional(),
  contactPhone: z.string().optional(),
  contactAddress: z.string().optional(),
  editorialEmail: z.string().optional(),

  // Social Media
  facebookUrl: z.string().optional(),
  twitterUrl: z.string().optional(),
  youtubeUrl: z.string().optional(),
  instagramUrl: z.string().optional(),
  whatsappNumber: z.string().optional(),
  telegramUrl: z.string().optional(),

  // APIs & Integrations
  googleAdSenseId: z.string().optional(),
  adsenseEnabled: z.union([z.boolean(), z.string()]).optional(),
  onesignalAppId: z.string().optional(),
  clarityProjectId: z.string().optional(),
  googleSiteVerification: z.string().optional(),
});

/**
 * POST /api/setup
 * Executes database initialization, logo upload, seed metadata, and complete system setup.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    // 0. Global Lock: reject setup actions and uploads if an admin account already exists
    // or if the configured database cannot be verified (fail closed).
    const currentStatus = await getSetupStatus();
    if (currentStatus.hasAdmin) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          error: "Setup is permanently locked. An administrator account already exists.",
        },
        { status: 403 }
      )), req, psProtection);
    }
    const hasConfiguredDb = Boolean(
      process.env.DATABASE_URL?.trim() &&
      process.env.DATABASE_URL.trim() !== "postgresql://build:build@localhost:5432/build"
    );
    if (hasConfiguredDb && (!currentStatus.databaseConnected || currentStatus.error)) {
      return screenPatchstackResponse((NextResponse.json(
        {
          success: false,
          error: "Database is temporarily unavailable; refusing setup until administrator state can be verified.",
        },
        { status: 503 }
      )), req, psProtection);
    }

    const contentType = req.headers.get("content-type") || "";

    // 1. Direct Logo File Upload Handler (First-time setup only)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "No file was uploaded." }, { status: 400 })), req, psProtection);
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const mime = file.type || "image/png";

      // File extension and MIME validation
      const allowedMimes = ["image/png", "image/jpeg", "image/webp", "image/avif"];
      const allowedExts = ["png", "jpg", "jpeg", "webp", "avif"];
      if (!allowedMimes.includes(mime) || !allowedExts.includes(ext)) {
        return screenPatchstackResponse((NextResponse.json(
          { success: false, error: "Only image files (PNG, JPEG, WebP, AVIF) are allowed." },
          { status: 400 }
        )), req, psProtection);
      }

      if (buffer.length > 5 * 1024 * 1024) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "File exceeds 5MB limit." }, { status: 400 })), req, psProtection);
      }

      if (isR2Configured()) {
        const url = await uploadBufferToR2(buffer, ext, mime, "branding");
        return screenPatchstackResponse((NextResponse.json({ success: true, url, provider: "Cloudflare R2" })), req, psProtection);
      } else if (isAzureConfigured()) {
        const { uploadBuffer } = await import("@/lib/blob");
        const url = await uploadBuffer(buffer, ext, mime);
        return screenPatchstackResponse((NextResponse.json({ success: true, url, provider: "Azure Blob" })), req, psProtection);
      } else {
        const base64 = buffer.toString("base64");
        const dataUrl = `data:${mime};base64,${base64}`;
        return screenPatchstackResponse((NextResponse.json({
          success: true,
          url: dataUrl,
          provider: "Local/Embedded",
          notice: "R2 is not configured yet; saved as embedded data URL.",
        })), req, psProtection);
      }
    }

    // 2. JSON Actions
    const body = await req.json();
    const action = body?.action;
    const dbUrl = body?.databaseUrl?.trim() || undefined;

    if (action === "test-connection") {
      const testUrl = dbUrl;
      if (!testUrl) {
        return screenPatchstackResponse((NextResponse.json({ success: false, error: "Database URL is required." }, { status: 400 })), req, psProtection);
      }
      try {
        const { PrismaClient } = await import("@prisma/client");
        const tempPrisma = new PrismaClient({
          datasources: { db: { url: testUrl } },
        });
        await tempPrisma.$queryRaw`SELECT 1`;
        await tempPrisma.$disconnect();
        return screenPatchstackResponse((NextResponse.json({
          success: true,
          message: "Database connection successful! Credentials are valid.",
        })), req, psProtection);
      } catch (err: any) {
        return screenPatchstackResponse((NextResponse.json(
          {
            success: false,
            error: "Connection failed: " + (err?.message || "Could not connect to database."),
          },
          { status: 400 }
        )), req, psProtection);
      }
    }

    if (action === "init-db") {
      const result = await applyBaselineSchema(dbUrl);
      await seedInitialMetadata(dbUrl);
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        message: "Database schema and metadata initialized successfully.",
        statementsExecuted: result.statementsExecuted,
      })), req, psProtection);
    }

    if (action === "complete") {
      const parsed = completeSetupSchema.safeParse(body?.data);
      if (!parsed.success) {
        return screenPatchstackResponse((NextResponse.json(
          {
            success: false,
            error:
              "Validation failed: " +
              parsed.error.issues.map((i) => i.message).join(", "),
            issues: parsed.error.issues,
          },
          { status: 400 }
        )), req, psProtection);
      }

      const result = await completeSetup(parsed.data, dbUrl);
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        message: "Setup completed successfully! You can now log in.",
        adminEmail: result.adminEmail,
        adminName: result.adminName,
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: "Invalid action specified." },
      { status: 400 }
    )), req, psProtection);
  } catch (error: any) {
    console.error("[Setup API Error]:", error);
    return screenPatchstackResponse((NextResponse.json(
      {
        success: false,
        error: error?.message || "Internal server error during setup.",
      },
      { status: 500 }
    )), req, psProtection);
  }
}
