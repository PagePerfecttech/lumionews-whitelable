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

    // Persist registration into SiteConfig or Tenant table
    const registrationRecord = {
      publicationName,
      slug: cleanSlug,
      customDomain: customDomain?.trim() || null,
      language: language || "Telugu",
      ownerName,
      ownerEmail,
      ownerPhone,
      planId: planId || "pro",
      status: "PENDING_APPROVAL",
      registeredAt: new Date().toISOString(),
    };

    // Save as dynamic site config entry so super-admin can review or activate immediately
    const key = `saas_tenant_reg_${cleanSlug}`;
    await prisma.siteConfig.upsert({
      where: { key },
      update: { value: JSON.stringify(registrationRecord) },
      create: { key, value: JSON.stringify(registrationRecord) },
    });

    return NextResponse.json({
      success: true,
      message: "Publication registration submitted successfully",
      slug: cleanSlug,
      portalUrl: `https://newslinks.in/${cleanSlug}`,
    });
  } catch (err: any) {
    console.error("[SaaS Registration Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
