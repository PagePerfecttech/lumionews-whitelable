import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * POST /api/superadmin/onesignal
 * Triggers a live or test push notification via OneSignal REST API.
 */
export async function POST(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const { appId, apiKey, title, message, url } = await req.json();

    const targetAppId = appId || process.env.ONESIGNAL_APP_ID;
    const targetApiKey = apiKey || process.env.ONESIGNAL_REST_API_KEY;

    if (!targetAppId) {
      return NextResponse.json(
        { success: false, error: "OneSignal App ID is required." },
        { status: 400 }
      );
    }

    if (!targetApiKey) {
      // In local testing without REST key, simulate success
      return NextResponse.json({
        success: true,
        simulated: true,
        recipients: 1,
        message: "OneSignal App ID configured. (Simulated test delivery)",
      });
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
      return NextResponse.json({
        success: false,
        error: osData?.errors?.[0] || "OneSignal API rejected notification request.",
      });
    }

    return NextResponse.json({
      success: true,
      id: osData.id,
      recipients: osData.recipients || 1,
      message: "OneSignal push notification broadcasted successfully.",
    });
  } catch (err: any) {
    console.error("[OneSignal API Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
