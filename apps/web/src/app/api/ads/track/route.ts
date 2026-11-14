import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { trackSaaSAdEvent } from "@/lib/saas-ads";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: any = null;
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      body = await req.json();
    } else {
      const text = await req.text();
      try {
        body = JSON.parse(text);
      } catch {
        // Fallback: searchParams
        const sp = req.nextUrl.searchParams;
        body = {
          id: sp.get("id"),
          type: sp.get("type"),
          isSaaS: sp.get("isSaaS") === "true",
        };
      }
    }

    const { id, type, isSaaS } = body || {};
    if (!id || (type !== "impression" && type !== "click")) {
      return NextResponse.json({ success: false, error: "Invalid tracking payload" }, { status: 400 });
    }

    if (isSaaS || id.startsWith("saas-")) {
      await trackSaaSAdEvent(id, type);
    } else {
      // Local publisher ad tracking
      await prisma.ad.update({
        where: { id },
        data: {
          impressions: type === "impression" ? { increment: 1 } : undefined,
          clicks: type === "click" ? { increment: 1 } : undefined,
        },
      }).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch {
    // Analytics/tracking endpoints should fail silently with 200/204 to never disrupt client browsers
    return NextResponse.json({ success: false });
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id");
  const type = sp.get("type");
  const isSaaS = sp.get("isSaaS") === "true";

  if (id && (type === "impression" || type === "click")) {
    if (isSaaS || id.startsWith("saas-")) {
      await trackSaaSAdEvent(id, type as "impression" | "click").catch(() => {});
    } else {
      await prisma.ad.update({
        where: { id },
        data: {
          impressions: type === "impression" ? { increment: 1 } : undefined,
          clicks: type === "click" ? { increment: 1 } : undefined,
        },
      }).catch(() => {});
    }
  }

  // Transparent 1x1 gif beacon response
  const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  return new NextResponse(pixel, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
