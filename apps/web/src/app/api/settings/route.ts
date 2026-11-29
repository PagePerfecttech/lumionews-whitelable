import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getPresetHomepageLayout } from "@/lib/preset-layouts";

export async function GET() {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const tenantId = session.user.tenantId;
    const configs = await prisma.siteConfig.findMany({
      where: tenantId ? { tenantId } : { tenantId: null },
    });
    const map: Record<string, string> = {};
    const prefix = tenantId ? `${tenantId}:` : "";
    configs.forEach((c) => {
      const cleanKey = prefix && c.key.startsWith(prefix) ? c.key.slice(prefix.length) : c.key;
      map[cleanKey] = c.value;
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
        if (tenant.tagline && !map.tagline) map.tagline = tenant.tagline;
      }
    }

    return NextResponse.json(map);
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(req: NextRequest) {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const body = await req.json();

    // Keep homepage_layout and theme_template synchronized
    const layoutValue = body.homepage_layout || body.theme_template;
    if (layoutValue) {
      body.homepage_layout = String(layoutValue);
      body.theme_template = String(layoutValue);

      // Also update default-homepage template in DB so Page Builder reflects the selected preset
      try {
        const presetLayout = getPresetHomepageLayout(String(layoutValue));
        await prisma.template.updateMany({
          where: { slug: "default-homepage" },
          data: { layout: presetLayout as any },
        });
      } catch (tErr) {
        console.warn("[Settings PUT] Template sync note:", tErr);
      }
    }

    const sessionTenantId = session.user.tenantId;

    for (const [key, value] of Object.entries(body)) {
      const dbKey = sessionTenantId ? `${sessionTenantId}:${key}` : key;
      await prisma.siteConfig.upsert({
        where: { key: dbKey },
        update: { value: String(value), tenantId: sessionTenantId ?? null },
        create: { key: dbKey, value: String(value), tenantId: sessionTenantId ?? null },
      });
    }

    // Sync BYOK Storage, Branding & API Keys to Tenant model if running in a tenant context
    const tenantSlug = req.headers.get("x-tenant-slug");
    const tenantCustomDomain = req.headers.get("x-tenant-custom-domain");

    if (sessionTenantId || tenantSlug || tenantCustomDomain) {
      const tenant = await prisma.tenant.findFirst({
        where: {
          OR: [
            ...(sessionTenantId ? [{ id: sessionTenantId }] : []),
            ...(tenantSlug ? [{ slug: tenantSlug }] : []),
            ...(tenantCustomDomain ? [{ customDomain: tenantCustomDomain }] : []),
          ],
        },
      });

      if (tenant) {
        const updateData: any = {};
        if (body.site_title !== undefined && String(body.site_title).trim()) updateData.name = String(body.site_title).trim();
        if (body.site_title_local !== undefined) updateData.nameLocal = body.site_title_local || null;
        if (body.logo_url !== undefined) updateData.logoUrl = body.logo_url || null;
        if (body.brand_color !== undefined || body.primary_color !== undefined) {
          updateData.primaryColor = body.primary_color || body.brand_color || tenant.primaryColor;
        }
        if (body.theme_color !== undefined) updateData.themeColor = body.theme_color || tenant.themeColor;
        if (body.accent_color !== undefined) updateData.accentColor = body.accent_color || tenant.accentColor;
        if (body.tagline !== undefined) updateData.tagline = body.tagline || null;
        if (body.tagline_local !== undefined) updateData.taglineLocal = body.tagline_local || null;
        if (body.r2_bucket_name !== undefined) updateData.r2BucketName = body.r2_bucket_name || null;
        if (body.r2_account_id !== undefined) updateData.r2AccountId = body.r2_account_id || null;
        if (body.r2_access_key_id !== undefined) updateData.r2AccessKeyId = body.r2_access_key_id || null;
        const { encryptSecret } = await import("@/lib/crypto/secrets");
        if (body.r2_secret_access_key !== undefined && !String(body.r2_secret_access_key).startsWith("••••")) {
          updateData.r2SecretAccessKey = encryptSecret(body.r2_secret_access_key);
        }
        if (body.r2_public_url !== undefined) updateData.r2PublicUrl = body.r2_public_url || null;

        if (body.onesignal_app_id !== undefined) updateData.onesignalAppId = body.onesignal_app_id || null;
        if (body.onesignal_api_key !== undefined && !String(body.onesignal_api_key).startsWith("••••")) {
          updateData.onesignalApiKey = encryptSecret(body.onesignal_api_key);
        }

        if (body.gemini_api_key !== undefined && !String(body.gemini_api_key).startsWith("••••")) {
          updateData.aiApiKey = encryptSecret(body.gemini_api_key);
          updateData.aiProvider = "gemini";
        } else if (body.openai_api_key !== undefined && !String(body.openai_api_key).startsWith("••••")) {
          updateData.aiApiKey = encryptSecret(body.openai_api_key);
          updateData.aiProvider = "openai";
        }

        if (body.google_adsense_id !== undefined) updateData.googleAdsenseId = body.google_adsense_id || null;
        if (body.google_analytics_id !== undefined) updateData.googleAnalyticsId = body.google_analytics_id || null;

        if (body.razorpay_key_id !== undefined) updateData.razorpayKeyId = body.razorpay_key_id || null;
        if (body.razorpay_key_secret !== undefined && !String(body.razorpay_key_secret).startsWith("••••")) {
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
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/about");
      revalidatePath("/contact");
      revalidatePath("/mission");
      revalidatePath("/editorial-standards");
      revalidatePath("/ethics-policy");
      revalidatePath("/corrections-policy");
      revalidatePath("/feedback-policy");
      revalidatePath("/diversity-policy");
      revalidatePath("/ownership");
      revalidatePath("/privacy");
      revalidatePath("/terms");
      revalidatePath("/grievance");
    } catch {}

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
