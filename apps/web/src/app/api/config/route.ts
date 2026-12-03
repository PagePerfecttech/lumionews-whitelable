
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { getCachedSiteConfig } from "@/lib/cache-utils";
import { resolveRequestTenant } from "@/lib/request-tenant";

// Only expose public-safe branding, display, navigation, social, and client-side telemetry keys.
// Private API keys (gemini_api_key, news_api_key, indexnow_key, sentry_dsn_admin, saas_license_cache,
// telegram_bot_token, onesignal_rest_key, etc.) must never be served on this unauthenticated endpoint.
const PUBLIC_SITE_CONFIG_KEYS = new Set([
  "site_title",
  "site_title_local",
  "site_description",
  "brand_color",
  "logo_url",
  "footer_logo_url",
  "favicon_url",
  "theme_template",
  "publisher_legal_name",
  "publisher_brand_name",
  "publisher_rni",
  "publisher_gst",
  "contact_email",
  "editorial_email",
  "ads_email",
  "contact_phone",
  "contact_address",
  "footer_about",
  "developer_name",
  "developer_url",
  "facebook_url",
  "twitter_url",
  "instagram_url",
  "youtube_url",
  "whatsapp_number",
  "telegram_url",
  "android_app_url",
  "ios_app_url",
  "ticker_speed",
  "regional_label",
  "live_tv_enabled",
  "live_tv_youtube_id",
  "live_tv_title",
  "google_adsense_id",
  "adsense_enabled",
  "adsense_slot_header",
  "adsense_slot_banner_mid",
  "adsense_slot_sidebar",
  "adsense_slot_sidebar_sticky",
  "adsense_slot_in_feed",
  "adsense_slot_in_article",
  "adsense_slot_mobile_anchor",
  "onesignal_app_id",
  "onesignal_safari_id",
  "clarity_project_id",
  "google_site_verification",
]);

// GET /api/config - fetch public-safe site config (tenant-scoped)
export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const configs = await getCachedSiteConfig(reqTenant.tenantId, reqTenant.slug);
  const configMap: Record<string, string> = {};
  for (const c of configs) {
    if (PUBLIC_SITE_CONFIG_KEYS.has(c.key)) {
      configMap[c.key] = c.value;
    }
  }
  if (reqTenant.pathPrefix) {
    configMap.tenant_prefix = reqTenant.pathPrefix;
  }
  return screenPatchstackResponse((NextResponse.json(configMap, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
      Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
    },
  })), psRequest, psProtection);
}
