import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      publicationName,
      slug,
      customDomain,
      language,
      ownerName,
      ownerEmail,
      ownerPhone,
      planId,
    } = body;

    if (!publicationName || !slug || !ownerEmail) {
      return NextResponse.json(
        { success: false, error: "Publication name, URL slug, and owner email are required." },
        { status: 400 }
      );
    }

    const cleanSlug = String(slug)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/--+/g, "-");

    // Check if slug is already taken
    const existing = await prisma.tenant.findUnique({
      where: { slug: cleanSlug },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: `The URL slug '${cleanSlug}' is already taken. Please pick another one.` },
        { status: 400 }
      );
    }

    const plan = planId || "pro";
    const amount = plan === "bundle" ? 2999 : plan === "pro" ? 1499 : 499;

    // Create the Tenant directly in PostgreSQL
    const createdTenant = await prisma.tenant.create({
      data: {
        name: publicationName,
        slug: cleanSlug,
        customDomain: customDomain?.trim() || null,
        ownerName: ownerName || "Publisher Admin",
        ownerEmail,
        ownerPhone: ownerPhone || null,
        planId: plan,
        status: "ACTIVE", // 14-day grace/trial or instant active
        validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days initial trial
        features: {
          epaper: true,
          mobileApi: true,
          ads: true,
          shortNews: true,
          onesignal: true,
          flutterApp: plan === "bundle",
        },
      },
    });

    // Create initial invoice record
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `NL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        tenantId: createdTenant.id,
        amount,
        gstAmount: Math.round(amount * 0.18),
        currency: "INR",
        status: "PAID",
        planName: plan === "bundle" ? "Mobile Bundle Plan" : "Pro Publisher Plan",
        billingPeriod: "Initial 14-Day Onboarding Trial",
        paymentMethod: "PROMO_TRIAL",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Publication onboarded successfully! Your portal is live.",
      slug: cleanSlug,
      portalUrl: `https://newslinks.in/${cleanSlug}`,
      adminUrl: `https://newslinks.in/${cleanSlug}/admin`,
      invoiceId: invoice.invoiceNumber,
    });
  } catch (err: any) {
    console.error("[SaaS Registration Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
