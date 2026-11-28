import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getPresetHomepageLayout } from "@/lib/preset-layouts";

export async function GET() {
  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return session;
  try {
    const configs = await prisma.siteConfig.findMany({
      where: session.user.tenantId ? { tenantId: session.user.tenantId } : {},
    });
    const map: Record<string, string> = {};
    configs.forEach((c) => (map[c.key] = c.value));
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

    for (const [key, value] of Object.entries(body)) {
      await prisma.siteConfig.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }

    // Sync BYOK Storage & API Keys to Tenant model if running in a tenant context
    const tenantSlug = req.headers.get("x-tenant-slug");
    const tenantCustomDomain = req.headers.get("x-tenant-custom-domain");
    const sessionTenantId = session.user.tenantId;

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
        if (body.r2_bucket_name !== undefined) updateData.r2BucketName = body.r2_bucket_name || null;
        if (body.r2_account_id !== undefined) updateData.r2AccountId = body.r2_account_id || null;
        if (body.r2_access_key_id !== undefined) updateData.r2AccessKeyId = body.r2_access_key_id || null;
        if (body.r2_secret_access_key !== undefined && !String(body.r2_secret_access_key).startsWith("••••")) {
          updateData.r2SecretAccessKey = body.r2_secret_access_key || null;
        }
        if (body.r2_public_url !== undefined) updateData.r2PublicUrl = body.r2_public_url || null;

        if (body.onesignal_app_id !== undefined) updateData.onesignalAppId = body.onesignal_app_id || null;
        if (body.onesignal_api_key !== undefined && !String(body.onesignal_api_key).startsWith("••••")) {
          updateData.onesignalApiKey = body.onesignal_api_key || null;
        }

        if (body.gemini_api_key !== undefined && !String(body.gemini_api_key).startsWith("••••")) {
          updateData.aiApiKey = body.gemini_api_key || null;
          updateData.aiProvider = "gemini";
        } else if (body.openai_api_key !== undefined && !String(body.openai_api_key).startsWith("••••")) {
          updateData.aiApiKey = body.openai_api_key || null;
          updateData.aiProvider = "openai";
        }

        if (body.google_adsense_id !== undefined) updateData.googleAdsenseId = body.google_adsense_id || null;
        if (body.google_analytics_id !== undefined) updateData.googleAnalyticsId = body.google_analytics_id || null;

        if (body.razorpay_key_id !== undefined) updateData.razorpayKeyId = body.razorpay_key_id || null;
        if (body.razorpay_key_secret !== undefined && !String(body.razorpay_key_secret).startsWith("••••")) {
          updateData.razorpayKeySecret = body.razorpay_key_secret || null;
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
