
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { getSiteConfig } from "@/lib/db-queries";
import { resolveRequestTenant, tenantCanonicalUrl } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";

// POST /api/epaper/publish - body { editionId }
// On PUBLISHED state transition, fire:
//   1. Update web/epaper to point to this edition (already auto - newest active edition wins)
//   2. WhatsApp blast with PDF link (Twilio API or wa-bot)
//   3. OneSignal push notification to subscribers
//   4. Tweet edition link
//
// For now we do step 1 only and stub the rest. Each integration ships when
// the relevant API key + opt-in list are ready.
// Tracking issue: #72.

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const body = await req.json();
    const editionId = body?.editionId as string;
    if (!editionId) return screenPatchstackResponse((NextResponse.json({ error: "editionId required" }, { status: 400 })), req, psProtection);

    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const edition = await prisma.epaperEdition.findFirst({
      where: { id: editionId, ...(tenantId ? { tenantId } : { tenantId: null }) },
    });
    if (!edition) return screenPatchstackResponse((NextResponse.json({ error: "Edition not found" }, { status: 404 })), req, psProtection);
    if (!edition.pdfUrl) return screenPatchstackResponse((NextResponse.json({ error: "Render the edition first (no pdfUrl yet)" }, { status: 400 })), req, psProtection);

    const reqTenant = await resolveRequestTenant();
    const tenantSlug = reqTenant.slug || (edition.tenantId ? (await prisma.tenant.findUnique({ where: { id: edition.tenantId }, select: { slug: true } }))?.slug : undefined);
    if (!(await isFeatureAllowed("enableEpaper", tenantSlug))) {
      return screenPatchstackResponse((NextResponse.json({ error: "Digital ePaper publishing is not enabled on your current plan.", code: "FEATURE_LOCKED" }, { status: 403 })), req, psProtection);
    }

    // Step 1: flip workflow + active. Web /epaper picks the newest active+ready
    // automatically - no other change needed for web release.
    await prisma.epaperEdition.update({
      where: { id: editionId },
      data: { active: true, workflowState: "PUBLISHED", status: "ready" },
    });

    const tenantSlugForCfg = reqTenant.slug || (edition.tenantId ? (await prisma.tenant.findUnique({ where: { id: edition.tenantId }, select: { slug: true } }))?.slug : undefined);
    const siteCfg = await getSiteConfig(tenantSlugForCfg);
    const brandTitle = siteCfg.site_title || reqTenant.nameLocal || reqTenant.name || "న్యూస్";
    const headline = `${brandTitle} - ${edition.date.toLocaleDateString("te-IN", { day: "numeric", month: "long", year: "numeric" })} ఎడిషన్ విడుదలైంది`;
    const editionUrl = tenantCanonicalUrl(reqTenant, `/epaper?date=${edition.date.toISOString().slice(0, 10)}`);

    const dispatched: Record<string, boolean> = { web: true, whatsapp: false, push: false, tweet: false };
    const skippedReason: Record<string, string> = {};
    const errors: Record<string, string> = {};

    // OneSignal web push - gated on app id + rest key.
    if (process.env.ONESIGNAL_APP_ID && process.env.ONESIGNAL_REST_KEY) {
      try {
        const r = await fetch("https://api.onesignal.com/notifications", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Key ${process.env.ONESIGNAL_REST_KEY}`,
          },
          body: JSON.stringify({
            app_id: process.env.ONESIGNAL_APP_ID,
            headings: { en: headline, te: headline },
            contents: { en: "Tap to read today's ePaper", te: "ఈ రోజు ఈ-పేపర్ చదవండి" },
            url: editionUrl,
            included_segments: ["All"],
          }),
        });
        dispatched.push = r.ok;
        if (!r.ok) errors.push = `HTTP ${r.status}`;
      } catch (e) { errors.push = String((e as Error).message || e); }
    } else {
      skippedReason.push = "Set ONESIGNAL_APP_ID + ONESIGNAL_REST_KEY";
    }

    // X / Twitter v2 - bearer token must hold tweet.write scope.
    if (process.env.X_BEARER_TOKEN) {
      try {
        const r = await fetch("https://api.twitter.com/2/tweets", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.X_BEARER_TOKEN}`,
          },
          body: JSON.stringify({ text: `${headline}\n${editionUrl}` }),
        });
        dispatched.tweet = r.ok;
        if (!r.ok) errors.tweet = `HTTP ${r.status}`;
      } catch (e) { errors.tweet = String((e as Error).message || e); }
    } else {
      skippedReason.tweet = "Set X_BEARER_TOKEN with tweet.write scope";
    }

    // WhatsApp via Twilio Conversations - broadcasts to E.164 opt-in list
    // stored in TWILIO_WHATSAPP_TO (comma-separated). Replace with DB table
    // when subscriber opt-in flow ships.
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM && process.env.TWILIO_WHATSAPP_TO) {
      try {
        const toList = process.env.TWILIO_WHATSAPP_TO.split(",").map((s) => s.trim()).filter(Boolean);
        const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
        const msgBody = `${headline}\n${editionUrl}\n${edition.pdfUrl}`;
        let okCount = 0;
        for (const to of toList) {
          const form = new URLSearchParams({
            From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
            To: `whatsapp:${to}`,
            Body: msgBody,
          });
          const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${auth}` },
            body: form.toString(),
          });
          if (r.ok) okCount++;
        }
        dispatched.whatsapp = okCount > 0;
        if (okCount < toList.length) errors.whatsapp = `${okCount}/${toList.length} delivered`;
      } catch (e) { errors.whatsapp = String((e as Error).message || e); }
    } else {
      skippedReason.whatsapp = "Set TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_WHATSAPP_FROM + TWILIO_WHATSAPP_TO (comma-list)";
    }

    return screenPatchstackResponse((NextResponse.json({ ok: true, dispatched, skippedReason, errors, pdfUrl: edition.pdfUrl })), req, psProtection);
  } catch (e) { return screenPatchstackResponse((apiError(e)), req, psProtection); }
}
