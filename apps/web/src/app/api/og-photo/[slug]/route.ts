
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
// GET /api/og-photo/[slug] - the article's featured photo as a 1200x630 JPEG
// for social link previews.
//
// Why this exists (owner-reported, 2026-08-10): og:image pointed at the raw
// blob upload, which is WebP - WhatsApp's preview crawler silently drops
// WebP on many clients, so shares showed no image at all. JPEG is the one
// format every scraper (WhatsApp, Facebook, Twitter, Telegram, iMessage)
// renders. Articles without a photo 302 to the branded text card at /api/og.

import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const { slug } = await params;
  const reqTenant = await resolveRequestTenant();
  const tWhere = getTenantContentWhere(reqTenant);
  const article = await prisma.content.findFirst({
    where: { slug, status: "PUBLISHED", deletedAt: null, ...tWhere },
    select: { featuredImage: true },
  });

  const siteUrl = reqTenant.siteUrl;
  if (!article?.featuredImage) {
    return screenPatchstackResponse((NextResponse.redirect(`${siteUrl}/api/og/${slug}`, 302)), _req, psProtection);
  }

  try {
    const res = await fetch(article.featuredImage, {
      headers: { "user-agent": "rsn-og/1.0" },
      // The blob is our own storage; a hung fetch should fail fast to the card.
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());

    const jpeg = await sharp(buf)
      .resize(1200, 630, { fit: "cover", position: "attention" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();

    return screenPatchstackResponse((new NextResponse(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        // 7 days at the CDN - same policy as the text card. A changed
        // featured image propagates within a week, which is fine for
        // link-preview freshness.
        "Cache-Control": "public, max-age=604800, s-maxage=604800, immutable",
        Vary: "Host, x-tenant-slug, x-tenant-custom-domain",
      },
    })), _req, psProtection);
  } catch {
    // Any conversion/fetch failure degrades to the branded text card rather
    // than a broken preview.
    return screenPatchstackResponse((NextResponse.redirect(`${siteUrl}/api/og/${slug}`, 302)), _req, psProtection);
  }
}
