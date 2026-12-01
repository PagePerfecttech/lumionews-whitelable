import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { testCricketApiKey, getCricketConfig } from "@/lib/cricket-service";

export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;

  try {
    const body = await req.json().catch(() => ({}));
    const { apiKey, provider } = body;

    const result = await testCricketApiKey(apiKey, provider);

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}

export async function GET() {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;

  try {
    const tenantId = (session.user as any)?.tenantId ?? null;
    const config = await getCricketConfig(tenantId);
    const result = await testCricketApiKey(config.apiKey, config.provider, tenantId);

    return NextResponse.json({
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
    });
  } catch (error) {
    return apiError(error);
  }
}
