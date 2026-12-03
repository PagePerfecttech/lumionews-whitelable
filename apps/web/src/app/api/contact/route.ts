
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  organization: z.string().trim().min(2, "Publication / organization name is required").max(160),
  email: z.string().trim().email("Valid email address is required").max(200),
  phone: z.string().trim().min(7, "Valid phone number is required").max(30),
  website: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().max(100).optional().or(z.literal("")),
  publisherType: z.string().trim().max(80).optional().or(z.literal("")),
  requirements: z.string().trim().max(200).optional().or(z.literal("")),
  message: z.string().trim().min(10, "Please share a few details about your requirements").max(2000),
});

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const blocked = await rateLimit(req, {
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
      prefix: "saas_contact",
    });
    if (blocked) return screenPatchstackResponse((blocked), req, psProtection);

    const raw = await req.json().catch(() => ({}));
    const parsed = contactSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid submission";
      return screenPatchstackResponse((NextResponse.json({ success: false, error: firstIssue }, { status: 400 })), req, psProtection);
    }

    const d = parsed.data;
    const lead = await prisma.lead.create({
      data: {
        name: d.name,
        organization: d.organization,
        email: d.email.toLowerCase(),
        phone: d.phone,
        website: d.website || null,
        city: d.city || null,
        publisherType: d.publisherType || "REGIONAL_NEWS",
        requirements: d.requirements || null,
        message: d.message,
        status: "NEW",
        source: "CONTACT_FORM",
      },
      select: { id: true, createdAt: true },
    });

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      leadId: lead.id,
      message: "Thank you! Our team has received your enquiry and will reach out shortly.",
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Contact API Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json(
      { success: false, error: "Could not submit your enquiry. Please try again." },
      { status: 500 },
    )), req, psProtection);
  }
}
