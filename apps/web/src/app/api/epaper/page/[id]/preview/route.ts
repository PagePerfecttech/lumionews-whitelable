
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { renderEpaperPageById } from "@/lib/epaper/render-layout";

// GET /api/epaper/page/[id]/preview
// Returns the page's rendered HTML for the live-preview iframe in the editor.
// No Playwright in this path - the browser does the heavy rendering itself,
// so updates are near-instant. The editor cache-busts by appending
// `?v={page.version}` so every PATCH that bumps version invalidates the iframe.
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), _, psProtection);
  try {
    const { id } = await params;
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const page = await prisma.epaperPage.findFirst({
      where: { id, edition: tenantId ? { tenantId } : { tenantId: null } },
      select: { id: true },
    });
    if (!page) {
      return screenPatchstackResponse((new NextResponse(
        `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:30px;text-align:center;color:#666;"><h3>Page not found</h3></body></html>`,
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
      )), _, psProtection);
    }

    let html = await renderEpaperPageById(id);
    const url = new URL(_.url);

    // Editor underlay sharpness: render the page at a reduced size INSIDE the
    // iframe (CSS zoom on <html>) so text is rasterized crisp at that size. The
    // editor then shows the iframe 1:1 - no bitmap downscaling, no soft fonts.
    const zoom = parseFloat(url.searchParams.get("zoom") || "");
    if (zoom > 0 && zoom < 1) {
      html = html.replace("</head>", `<style>html{zoom:${zoom}!important}body{-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}</style></head>`);
    }

    return screenPatchstackResponse((new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        // Don't cache - the editor needs fresh HTML on every PATCH-driven reload.
        "Cache-Control": "no-store",
      },
    })), _, psProtection);
  } catch (e: any) {
    console.error("[epaper-preview-error]", e);
    const errorHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>body{font-family:system-ui,sans-serif;padding:30px;background:#f9fafb;display:flex;align-items:center;justify-content:center;min-height:80vh}.card{background:#fff;border:1px solid #fee2e2;border-radius:12px;padding:24px;max-width:440px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.05)}h3{color:#dc2626;margin:0 0 10px;font-size:16px}p{color:#4b5563;font-size:13px;line-height:1.5;margin:0}</style></head><body><div class="card"><h3>Preview Rendering Notice</h3><p>${e?.message || "Generating preview layout..."}</p></div></body></html>`;
    return screenPatchstackResponse((new NextResponse(errorHtml, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    })), _, psProtection);
  }
}
