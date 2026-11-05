import { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export const GET = handlers.GET;

export async function POST(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  if (pathname.includes("/callback/credentials")) {
    const limited = await checkRateLimit(req, {
      max: 10,
      windowMs: 60_000,
      prefix: "web-auth",
      failMode: "fail-closed",
    });
    if (limited) return limited;
  }
  return handlers.POST(req);
}
