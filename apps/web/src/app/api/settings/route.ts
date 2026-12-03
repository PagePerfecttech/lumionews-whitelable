
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getPresetHomepageLayout } from "@/lib/preset-layouts";
import { sanitizeCustomDomain } from "@/lib/domain-verify";

const SECRET_CONFIG_KEYS = new Set([
  "r2_secret_access_key",
  "onesignal_api_key",
  "razorpay_key_secret",
  "gemini_api_key",
  "openai_api_key",
]);

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);
  try {
    const tenantId = session.user.tenantId;
    const configs = await prisma.siteConfig.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
    });
    const map: Record<string, string> = {};
    const prefix = tenantId ? `${tenantId}:` : "";
    configs.forEach((c) => {
      const cleanKey = prefix && c.key.startsWith(prefix) ? c.key.slice(prefix.length) : c.key;
      if (SECRET_CONFIG_KEYS.has(cleanKey) && c.value) {
        map[cleanKey] = "••••••••";
      } else {
        map[cleanKey] = c.value;
      }
    });

    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } }).catch(() => null);
      if (tenant) {
        if (tenant.name && !map.site_title) map.site_title = tenant.name;
        if (tenant.nameLocal && !map.site_title_local) map.site_title_local = tenant.nameLocal;
        if (tenant.logoUrl && !map.logo_url) map.logo_url = tenant.logoUrl;
        if (tenant.primaryColor && !map.brand_color) {
          map.brand_color = tenant.primaryColor;
          map.primary_color = tenant.primaryColor;
        }
        if (tenant.tagline) {
          if (!map.tagline) map.tagline = tenant.tagline;
          if (!map.site_tagline) map.site_tagline = tenant.tagline;
        }
        if (tenant.r2AccountId && !map.r2_account_id) map.r2_account_id = tenant.r2AccountId;
        if (tenant.r2BucketName && !map.r2_bucket_name) map.r2_bucket_name = tenant.r2BucketName;
        if (tenant.r2AccessKeyId && !map.r2_access_key_id) map.r2_access_key_id = tenant.r2AccessKeyId;
        if (tenant.r2SecretAccessKey && !map.r2_secret_access_key) map.r2_secret_access_key = "••••••••";
        if (tenant.r2PublicUrl && !map.r2_public_url) map.r2_public_url = tenant.r2PublicUrl;
        if (tenant.onesignalAppId && !map.onesignal_app_id) map.onesignal_app_id = tenant.onesignalAppId;
        if (tenant.onesignalApiKey && !map.onesignal_api_key) map.onesignal_api_key = "••••••••";
        if (tenant.googleAdsenseId) {
          if (!map.google_adsense_id) map.google_adsense_id = tenant.googleAdsenseId;
          if (!map.google_adsense_client) map.google_adsense_client = tenant.googleAdsenseId;
        }
        if (tenant.googleAnalyticsId && !map.google_analytics_id) map.google_analytics_id = tenant.googleAnalyticsId;
        if (tenant.razorpayKeyId && !map.razorpay_key_id) map.razorpay_key_id = tenant.razorpayKeyId;
        if (tenant.razorpayKeySecret && !map.razorpay_key_secret) map.razorpay_key_secret = "••••••••";
        if (tenant.aiApiKey && !map.gemini_api_key) map.gemini_api_key = "••••••••";
        if (tenant.customDomain) {
          map.custom_domain = tenant.customDomain;
          map.custom_domain_status = tenant.customDomainVerified
            ? "Active (DNS Verified)"
            : "Pending DNS verification";
        } else if (!map.custom_domain_status) {
          map.custom_domain_status = "Not configured";
        }
        if (!map.cname_instructions) {
          map.cname_instructions = "cname.newslinks.in (Point A/CNAME @ or www)";
        }
      }
    }

    return screenPatchstackResponse((NextResponse.json(map)), psRequest, psProtection);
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

  return screenPatchstackResponse((PUT(req)), req, psProtection);
}

export async function PUT(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();

    const sessionTenantId = session.user.tenantId ?? null;

    // Keep homepage_layout and theme_template synchronized (scoped strictly to caller's tenant)
    const layoutValue = body.homepage_layout || body.theme_template;
    if (layoutValue) {
      body.homepage_layout = String(layoutValue);
      body.theme_template = String(layoutValue);

      try {
        const presetLayout = getPresetHomepageLayout(String(layoutValue));
        const existingTpl = await prisma.template.findFirst({
          where: { slug: "default-homepage", tenantId: sessionTenantId },
          select: { id: true },
        });
        if (existingTpl) {
          await prisma.template.update({
            where: { id: existingTpl.id },
            data: { layout: presetLayout as any },
          });
        }
      } catch (tErr) {
        console.warn("[Settings PUT] Template sync note:", tErr);
      }
    }

    const { encryptSecret } = await import("@/lib/crypto/secrets");

    const COLOR_CONFIG_KEYS = new Set(["brand_color", "primary_color", "theme_color", "accent_color", "brand_color_dark"]);
    for (const [key, value] of Object.entries(body)) {
      if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(key)) continue;
      if (COLOR_CONFIG_KEYS.has(key) && value !== undefined && value !== null && String(value).trim() !== "") {
        if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value).trim())) {
          return screenPatchstackResponse((NextResponse.json({ error: `Invalid color value for ${key}` }, { status: 400 })), req, psProtection);
        }
      }
      if (SECRET_CONFIG_KEYS.has(key)) {
        const strVal = String(value ?? "");
        if (!strVal || strVal.startsWith("••••")) continue;
        const dbKey = sessionTenantId ? `${sessionTenantId}:${key}` : key;
        const encVal = encryptSecret(strVal) || strVal;
        await prisma.siteConfig.upsert({
          where: { key: dbKey },
          update: { value: encVal, tenantId: sessionTenantId ?? null },
          create: { key: dbKey, value: encVal, tenantId: sessionTenantId ?? null },
        });
        continue;
      }
      const dbKey = sessionTenantId ? `${sessionTenantId}:${key}` : key;
      await prisma.siteConfig.upsert({
        where: { key: dbKey },
        update: { value: String(value ?? ""), tenantId: sessionTenantId ?? null },
        create: { key: dbKey, value: String(value ?? ""), tenantId: sessionTenantId ?? null },
      });
    }

    // Sync BYOK Storage, Branding & API Keys to Tenant model (strictly bind to authenticated sessionTenantId)
    let resolvedTenantSlug: string | null = null;

    if (sessionTenantId) {
      const tenant = await prisma.tenant.findUnique({ where: { id: sessionTenantId } });

      if (tenant) {
        resolvedTenantSlug = tenant.slug;
        const updateData: any = {};
        if (body.site_title !== undefined && String(body.site_title).trim()) updateData.name = String(body.site_title).trim();
        if (body.site_title_local !== undefined) updateData.nameLocal = body.site_title_local || null;
        if (body.logo_url !== undefined) updateData.logoUrl = body.logo_url || null;
        if (body.brand_color !== undefined || body.primary_color !== undefined) {
          updateData.primaryColor = body.primary_color || body.brand_color || tenant.primaryColor;
        }
        if (body.theme_color !== undefined) updateData.themeColor = body.theme_color || tenant.themeColor;
        if (body.accent_color !== undefined) updateData.accentColor = body.accent_color || tenant.accentColor;
        if (body.tagline !== undefined || body.site_tagline !== undefined) {
          updateData.tagline = body.tagline ?? body.site_tagline ?? null;
        }
        if (body.tagline_local !== undefined) updateData.taglineLocal = body.tagline_local || null;
        if (body.custom_domain !== undefined) {
          const rawDomain = String(body.custom_domain || "").trim();
          const cleanedDomain = rawDomain ? sanitizeCustomDomain(rawDomain) : null;
          if (rawDomain && !cleanedDomain) {
            return screenPatchstackResponse((NextResponse.json(
              { error: "Invalid custom domain format. Enter a hostname like news.yourdomain.com." },
              { status: 400 },
            )), req, psProtection);
          }
          if (cleanedDomain) {
            const conflict = await prisma.tenant.findFirst({
              where: { customDomain: cleanedDomain, id: { not: tenant.id } },
              select: { id: true },
            });
            if (conflict) {
              return screenPatchstackResponse((NextResponse.json(
                { error: "This custom domain is already assigned to another publication." },
                { status: 409 },
              )), req, psProtection);
            }
          }
          if (cleanedDomain !== tenant.customDomain) {
            updateData.customDomain = cleanedDomain;
            updateData.customDomainVerified = false;
          }
        }
        if (body.r2_bucket_name !== undefined) updateData.r2BucketName = body.r2_bucket_name || null;
        if (body.r2_account_id !== undefined) updateData.r2AccountId = body.r2_account_id || null;
        if (body.r2_access_key_id !== undefined) updateData.r2AccessKeyId = body.r2_access_key_id || null;
        if (body.r2_secret_access_key !== undefined && body.r2_secret_access_key !== "" && !String(body.r2_secret_access_key).startsWith("••••")) {
          updateData.r2SecretAccessKey = encryptSecret(body.r2_secret_access_key);
        }
        if (body.r2_public_url !== undefined) updateData.r2PublicUrl = body.r2_public_url || null;

        if (body.onesignal_app_id !== undefined) updateData.onesignalAppId = body.onesignal_app_id || null;
        if (body.onesignal_api_key !== undefined && body.onesignal_api_key !== "" && !String(body.onesignal_api_key).startsWith("••••")) {
          updateData.onesignalApiKey = encryptSecret(body.onesignal_api_key);
        }

        if (body.gemini_api_key !== undefined && body.gemini_api_key !== "" && !String(body.gemini_api_key).startsWith("••••")) {
          updateData.aiApiKey = encryptSecret(body.gemini_api_key);
          updateData.aiProvider = "gemini";
        } else if (body.openai_api_key !== undefined && body.openai_api_key !== "" && !String(body.openai_api_key).startsWith("••••")) {
          updateData.aiApiKey = encryptSecret(body.openai_api_key);
          updateData.aiProvider = "openai";
        }

        if (body.google_adsense_id !== undefined || body.google_adsense_client !== undefined) {
          updateData.googleAdsenseId = body.google_adsense_id || body.google_adsense_client || null;
        }
        if (body.google_analytics_id !== undefined) updateData.googleAnalyticsId = body.google_analytics_id || null;

        if (body.razorpay_key_id !== undefined) updateData.razorpayKeyId = body.razorpay_key_id || null;
        if (body.razorpay_key_secret !== undefined && body.razorpay_key_secret !== "" && !String(body.razorpay_key_secret).startsWith("••••")) {
          updateData.razorpayKeySecret = encryptSecret(body.razorpay_key_secret);
        }

        if (Object.keys(updateData).length > 0) {
          await prisma.tenant.update({
            where: { id: tenant.id },
            data: updateData,
          });
        }
      }
    }

    try {
      const { pingWebRevalidate } = await import("@/lib/revalidate-web");
      const { configTag, pageBuilderTag } = await import("@/lib/cache-utils");
      pingWebRevalidate(
        [
          "/",
          "/about",
          "/contact",
          "/mission",
          "/editorial-standards",
          "/ethics-policy",
          "/corrections-policy",
          "/feedback-policy",
          "/diversity-policy",
          "/ownership",
          "/privacy",
          "/terms",
          "/grievance",
        ],
        resolvedTenantSlug,
        [configTag(resolvedTenantSlug), pageBuilderTag(resolvedTenantSlug)],
      );
    } catch { }

    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
