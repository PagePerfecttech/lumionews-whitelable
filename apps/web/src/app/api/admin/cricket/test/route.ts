
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { testCricketApiKey, getCricketConfig } from "@/lib/cricket-service";

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json().catch(() => ({}));
    const { apiKey, provider } = body;

    const result = await testCricketApiKey(apiKey, provider);

    return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), psRequest, psProtection);

  try {
    const tenantId = (session.user as any)?.tenantId ?? null;
    const config = await getCricketConfig(tenantId);
    const result = await testCricketApiKey(config.apiKey, config.provider, tenantId);

    return screenPatchstackResponse((NextResponse.json({
      config: {
        enabled: config.enabled,
        provider: config.provider,
        hasApiKey: Boolean(config.apiKey),
        maskedKey: config.apiKey
          ? `${config.apiKey.slice(0, 4)}••••${config.apiKey.slice(-4)}`
          : "Not set",
        showInTicker: config.showInTicker,
        showWidget: config.showWidget,
        refreshSeconds: config.refreshSeconds,
      },
      diagnostic: result,
    })), psRequest, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), psRequest, psProtection);
  }
}
