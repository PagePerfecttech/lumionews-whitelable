import { prisma } from "@rayalaseema/db";
import { decryptSecret } from "@/lib/crypto/secrets";

export interface OneSignalCredentials {
  appId: string;
  restKey: string;
}

export async function resolveTenantOneSignalCredentials(
  tenantId?: string | null,
): Promise<OneSignalCredentials | null> {
  if (tenantId) {
    const tenant = await prisma.tenant
      .findUnique({
        where: { id: tenantId },
        select: { onesignalAppId: true, onesignalApiKey: true },
      })
      .catch(() => null);

    let appId = tenant?.onesignalAppId?.trim() || "";
    let restKey = tenant?.onesignalApiKey
      ? (decryptSecret(tenant.onesignalApiKey) || tenant.onesignalApiKey).trim()
      : "";

    if (!appId || !restKey) {
      const cfgs = await prisma.siteConfig
        .findMany({
          where: {
            tenantId,
            key: {
              in: [
                `${tenantId}:onesignal_app_id`,
                `${tenantId}:onesignal_rest_key`,
                `${tenantId}:onesignal_api_key`,
              ],
            },
          },
        })
        .catch(() => []);
      for (const c of cfgs) {
        if (c.key.endsWith("onesignal_app_id") && !appId) appId = c.value.trim();
        if ((c.key.endsWith("onesignal_rest_key") || c.key.endsWith("onesignal_api_key")) && !restKey) {
          restKey = (decryptSecret(c.value) || c.value).trim();
        }
      }
    }

    if (!appId || !restKey) return null;
    return { appId, restKey };
  }

  const appId = process.env.ONESIGNAL_APP_ID?.trim();
  const restKey = process.env.ONESIGNAL_REST_KEY?.trim();
  if (!appId || !restKey) return null;
  return { appId, restKey };
}

export async function sendTenantOneSignalPush({
  title,
  summary,
  url,
  imageUrl,
  tenantId,
}: {
  title: string;
  summary?: string | null;
  url: string;
  imageUrl?: string | null;
  tenantId?: string | null;
}): Promise<{ ok: boolean; id?: string; recipients?: number; error?: string }> {
  const creds = await resolveTenantOneSignalCredentials(tenantId);
  if (!creds) {
    return {
      ok: false,
      error: tenantId
        ? "OneSignal App ID and REST API key are not configured in Integrations & BYOK."
        : "OneSignal credentials missing.",
    };
  }

  try {
    const res = await fetch("https://api.onesignal.com/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Key ${creds.restKey}`,
      },
      body: JSON.stringify({
        app_id: creds.appId,
        headings: { en: title, te: title },
        contents: {
          en: (summary || title).slice(0, 160),
          te: (summary || title).slice(0, 160),
        },
        url,
        chrome_web_image: imageUrl || undefined,
        big_picture: imageUrl || undefined,
        included_segments: ["All"],
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: Array.isArray(data?.errors) ? data.errors.join(", ") : data?.error || `HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      id: typeof data?.id === "string" ? data.id : undefined,
      recipients: typeof data?.recipients === "number" ? data.recipients : undefined,
    };
  } catch (err: any) {
    console.warn("[onesignal push] dispatch failed:", err);
    return { ok: false, error: err?.message || "Dispatch request failed" };
  }
}

/**
 * Backward-compatible helper used on publish hooks.
 */
export async function sendOneSignalPush({
  title,
  summary,
  url,
  imageUrl,
  tenantId,
}: {
  title: string;
  summary?: string | null;
  url: string;
  imageUrl?: string | null;
  tenantId?: string | null;
}): Promise<boolean> {
  const res = await sendTenantOneSignalPush({ title, summary, url, imageUrl, tenantId });
  return res.ok;
}
