import { NextResponse } from "next/server";
import { getCachedSiteConfig } from "@/lib/cache-utils";
import { revalidateTag } from "next/cache";

// GET /api/config - fetch all site config
export async function GET() {
  const configs = await getCachedSiteConfig();
  const configMap: Record<string, string> = {};
  for (const c of configs) {
    configMap[c.key] = c.value;
  }
  return NextResponse.json(configMap, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60" },
  });
}
