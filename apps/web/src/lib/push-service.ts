/**
 * OneSignal Web Push Notification Service
 * Broadcasts breaking and newly published articles to web & mobile subscribers.
 */

export async function sendOneSignalPush({
  title,
  summary,
  url,
  imageUrl,
}: {
  title: string;
  summary?: string | null;
  url: string;
  imageUrl?: string | null;
}): Promise<boolean> {
  const appId = process.env.ONESIGNAL_APP_ID;
  const restKey = process.env.ONESIGNAL_REST_KEY;

  if (!appId || !restKey) {
    return false;
  }

  try {
    const res = await fetch("https://api.onesignal.com/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${restKey}`,
      },
      body: JSON.stringify({
        app_id: appId,
        headings: { en: title, te: title },
        contents: { en: (summary || title).slice(0, 160), te: (summary || title).slice(0, 160) },
        url,
        chrome_web_image: imageUrl || undefined,
        big_picture: imageUrl || undefined,
        included_segments: ["All"],
      }),
      signal: AbortSignal.timeout(5000),
    });

    return res.ok;
  } catch (err) {
    console.warn("[onesignal push] dispatch failed:", err);
    return false;
  }
}

