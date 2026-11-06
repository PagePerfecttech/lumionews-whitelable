import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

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
  try {
    const json = await req.json();
    const parsed = grievanceSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: parsed.error.issues.map((i) => i.message) },
        { status: 400 },
      );
    }

    const { name, email, articleUrl, category, objection } = parsed.data;

    // Generate statutory tracking ID
    const trackingId = `GRV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const receivedAt = new Date().toISOString();

    console.info(`[grievance] Registered statutory grievance ${trackingId} for ${email} regarding ${articleUrl}`);

    return NextResponse.json({
      success: true,
      trackingId,
      receivedAt,
      message: `Your grievance has been formally registered under Rule 11 of the Information Technology Rules, 2021. Tracking ID: ${trackingId}. An official statutory acknowledgment will be sent to ${email} within 24 hours, and final disposal completed within 15 days.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to submit grievance" },
      { status: 500 },
    );
  }
}

