import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { normalizeEmail } from "@/lib/email";
import { generateUniqueUserCode } from "@/lib/user-code";
import { seedTenantStarterData } from "@/lib/seed-tenant-starter";
import { rateLimit } from "@/lib/rate-limit";
import { sendPublisherWelcomeEmail } from "@/lib/saas-email";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const blocked = await rateLimit(req, {
      maxRequests: 10,
      windowMs: 60 * 60 * 1000,
      prefix: "saas_register",
    });
    if (blocked) return blocked;
    const body = await req.json();
    const {
      publicationName,
      slug,
      customDomain,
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

    if (!cleanSlug || cleanSlug.length < 2) {
      return NextResponse.json(
        { success: false, error: "URL slug must be at least 2 alphanumeric characters." },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(String(ownerEmail));
    if (!cleanEmail.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid owner email address." },
        { status: 400 }
      );
    }

    // Check if slug or owner email is already taken
    const [existingTenant, existingUser] = await Promise.all([
      prisma.tenant.findUnique({ where: { slug: cleanSlug } }),
      prisma.user.findUnique({ where: { email: cleanEmail } }),
    ]);

    if (existingTenant) {
      return NextResponse.json(
        { success: false, error: `The URL slug '${cleanSlug}' is already taken. Please pick another one.` },
        { status: 400 }
      );
    }

    if (existingUser) {
      return NextResponse.json(
        { success: false, error: `An account with email '${cleanEmail}' already exists. Please use a different email or sign in.` },
        { status: 400 }
      );
    }

    const plan = planId || "pro";
    const amount = plan === "bundle" ? 2999 : plan === "pro" ? 1499 : 499;

    // Generate cryptographically random temporary password + unique branded login code
    const tempPassword = randomBytes(6).toString("base64url");
    const passwordHash = await hash(tempPassword, 12);
    const userCode = await generateUniqueUserCode("ADMIN");

    // Create Tenant, Admin User, and Initial Invoice atomically
    const { createdTenant, adminUser, invoice } = await prisma.$transaction(async (tx) => {
      const createdTenant = await tx.tenant.create({
        data: {
          name: publicationName,
          slug: cleanSlug,
          customDomain: customDomain?.trim() || null,
          ownerName: ownerName || "Publisher Admin",
          ownerEmail: cleanEmail,
          ownerPhone: ownerPhone || null,
          planId: plan,
          status: "ACTIVE",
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

      const adminUser = await tx.user.create({
        data: {
          email: cleanEmail,
          name: ownerName || `${publicationName} Admin`,
          passwordHash,
          role: "ADMIN",
          tenantId: createdTenant.id,
          userCode,
          phone: ownerPhone || null,
          active: true,
          mustChangePassword: true,
        },
      });

      const createdInvoice = await tx.invoice.create({
        data: {
          invoiceNumber: `NL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          tenantId: createdTenant.id,
          amount,
          gstAmount: Math.round(amount * 0.18),
          currency: "INR",
          status: "PAID",
          planName: plan === "bundle" ? "Mobile Bundle Plan" : plan === "basic" ? "Basic Portal Plan" : "Pro Publisher Plan",
          billingPeriod: "Initial 14-Day Onboarding Trial",
          paymentMethod: "PROMO_TRIAL",
        },
      });

      return { createdTenant, adminUser, invoice: createdInvoice };
    });

    // Seed starter categories & sample articles so the new portal is immediately populated
    await seedTenantStarterData(createdTenant, adminUser.id).catch((err) =>
      console.warn("[SaaS Register] Starter seed warning:", err?.message),
    );

    const portalUrl = `https://newslinks.in/${cleanSlug}`;
    const adminUrl = `https://newslinks.in/${cleanSlug}/admin/login`;

    const emailResult = await sendPublisherWelcomeEmail({
      to: cleanEmail,
      ownerName: ownerName || "Publisher Admin",
      publicationName,
      slug: cleanSlug,
      portalUrl,
      adminUrl,
      tempPassword,
      loginCode: userCode,
      invoiceNumber: invoice.invoiceNumber,
    });

    return NextResponse.json({
      success: true,
      message: "Publication onboarded successfully! Your portal and admin account are live.",
      slug: cleanSlug,
      portalUrl,
      adminUrl,
      emailSent: emailResult.sent,
      credentials: {
        email: cleanEmail,
        tempPassword,
        loginCode: userCode,
      },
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
