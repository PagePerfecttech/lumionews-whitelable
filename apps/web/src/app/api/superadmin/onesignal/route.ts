
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/onesignal
 * Triggers a live or test push notification via OneSignal REST API.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const { appId, apiKey, title, message, url } = await req.json();

    const targetAppId = appId || process.env.ONESIGNAL_APP_ID;
    const targetApiKey = apiKey || process.env.ONESIGNAL_REST_API_KEY;

    if (!targetAppId) {
      return screenPatchstackResponse((NextResponse.json(
        { success: false, error: "OneSignal App ID is required." },
        { status: 400 }
      )), req, psProtection);
    }

    if (!targetApiKey) {
      // In local testing without REST key, simulate success
      return screenPatchstackResponse((NextResponse.json({
        success: true,
        simulated: true,
        recipients: 1,
        message: "OneSignal App ID configured. (Simulated test delivery)",
      })), req, psProtection);
    }

    const payload = {
      app_id: targetAppId,
      included_segments: ["Total Subscriptions"],
      headings: { en: title || "Breaking News Alert" },
      contents: { en: message || "New update published." },
      url: url || "https://newslinks.in",
    };

    const osRes = await fetch("https://onesignal.com/api/v1/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${targetApiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const osData = await osRes.json().catch(() => ({}));

    if (!osRes.ok) {
      return screenPatchstackResponse((NextResponse.json({
        success: false,
        error: osData?.errors?.[0] || "OneSignal API rejected notification request.",
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      id: osData.id,
      recipients: osData.recipients || 1,
      message: "OneSignal push notification broadcasted successfully.",
    })), req, psProtection);
  } catch (err: any) {
    console.error("[OneSignal API Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    )), req, psProtection);
  }
}
