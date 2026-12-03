
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { escapeHtml } from "@/lib/url-safety";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const grievanceSchema = z.object({
  name: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email address is required"),
  phone: z.string().min(10, "Valid 10-digit phone number is required"),
  articleUrl: z.string().url("Please provide the full URL of the published article/video"),
  category: z.enum([
    "FACTUAL_ERROR",
    "DEFAMATION",
    "PRIVACY_VIOLATION",
    "COPYRIGHT_INFRINGEMENT",
    "OBSCENITY_HARASSMENT",
    "OTHER",
  ]),
  objection: z.string().min(20, "Please provide detailed statement of grievance (min 20 characters)"),
  declaration: z.boolean().refine((val) => val === true, "You must accept the truthfulness declaration"),
});

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const blocked = await rateLimit(req, {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
    prefix: "grievance",
  });
  if (blocked) return screenPatchstackResponse((blocked), req, psProtection);
  try {
    const json = await req.json();
    const parsed = grievanceSchema.safeParse(json);
    if (!parsed.success) {
      return screenPatchstackResponse((NextResponse.json(
        { error: "Validation failed", issues: parsed.error.issues.map((i) => i.message) },
        { status: 400 },
      )), req, psProtection);
    }

    const { name, email, articleUrl, category, objection } = parsed.data;

    // Generate statutory tracking ID
    const trackingId = `GRV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const receivedAt = new Date().toISOString();

    await logAudit({
      action: "grievance.submit",
      resource: "grievance",
      resourceId: trackingId,
      meta: { name, email, articleUrl, category, objection: objection.slice(0, 500), receivedAt },
      req,
    }).catch(() => {});

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM?.trim() || "NewsLinks <noreply@newslinks.in>",
          to: [email],
          subject: `Grievance Acknowledgment — ${trackingId}`,
          html: `<p>Dear ${escapeHtml(name)},</p><p>Your statutory grievance (<strong>${escapeHtml(trackingId)}</strong>) regarding <code>${escapeHtml(articleUrl)}</code> has been received on ${escapeHtml(receivedAt)}.</p>`,
        }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => {});
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      trackingId,
      receivedAt,
      message: `Your grievance has been formally registered under Rule 11 of the Information Technology Rules, 2021. Tracking ID: ${trackingId}. An official statutory acknowledgment will be sent to ${email} within 24 hours, and final disposal completed within 15 days.`,
    })), req, psProtection);
  } catch (err: any) {
    return screenPatchstackResponse((NextResponse.json(
      { error: "Failed to submit grievance" },
      { status: 500 },
    )), req, psProtection);
  }
}

