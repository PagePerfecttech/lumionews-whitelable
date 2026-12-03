
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { seedTenantStarterData } from "@/lib/seed-tenant-starter";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

const DEFAULT_TENANTS = [
  {
    id: "tenant_acps",
    slug: "acps",
    name: "ACPS News",
    nameLocal: "ఏసీపీఎస్ న్యూస్",
    tagline: "Speed, Accuracy and Truth for Rayalaseema",
    taglineLocal: "వేగం, కచ్చితత్వం, నిజం",
    customDomain: "acps.smsinfotek.in",
    customDomainVerified: true,
    primaryColor: "#C41E3A",
    themeColor: "#0F172A",
    accentColor: "#E11D48",
    defaultLocale: "te-IN",
    planId: "pro",
    status: "ACTIVE",
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    ownerName: "ACPS Editorial Team",
    ownerEmail: "editor@acps.smsinfotek.in",
    ownerPhone: "+91 94400 12345",
    features: {
      epaper: true,
      mobileApi: true,
      ads: true,
      shortNews: true,
      onesignal: true,
    },
  },
  {
    id: "tenant_arjunnews",
    slug: "arjunnews",
    name: "Arjun News",
    nameLocal: "అర్జున్ న్యూస్",
    tagline: "Digital Telugu Daily News Network",
    taglineLocal: "డిజిటల్ తెలుగు దినపత్రిక న్యూస్ నెట్‌వర్క్",
    customDomain: "arjunnews.in",
    customDomainVerified: true,
    primaryColor: "#2563EB",
    themeColor: "#020617",
    accentColor: "#3B82F6",
    defaultLocale: "te-IN",
    planId: "bundle",
    status: "ACTIVE",
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    ownerName: "Arjun Rao",
    ownerEmail: "contact@arjunnews.in",
    ownerPhone: "+91 98855 67890",
    features: {
      epaper: true,
      mobileApi: true,
      ads: true,
      shortNews: true,
      onesignal: true,
      flutterApp: true,
    },
  },
  {
    id: "tenant_rayalaseema",
    slug: "rayalaseema-news",
    name: "Rayalaseema News",
    nameLocal: "రాయలసీమ న్యూస్",
    tagline: "Voice of Kurnool, Kadapa, Anantapur & Chittoor",
    taglineLocal: "సీమ ప్రజల గళం",
    customDomain: "rayalaseemanews.com",
    customDomainVerified: true,
    primaryColor: "#DC2626",
    themeColor: "#0F172A",
    accentColor: "#EF4444",
    defaultLocale: "te-IN",
    planId: "pro",
    status: "ACTIVE",
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    ownerName: "Chief Editor",
    ownerEmail: "editor@rayalaseemanews.com",
    ownerPhone: "+91 94401 23456",
    features: {
      epaper: true,
      mobileApi: true,
      ads: true,
      shortNews: true,
      onesignal: true,
    },
  },
];

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const denied = await requireSuperAdmin(req);
  if (denied) return screenPatchstackResponse((denied), req, psProtection);

  try {
    const seededTenants = [];

    for (const tenantData of DEFAULT_TENANTS) {
      const existing = await prisma.tenant.findUnique({
        where: { slug: tenantData.slug },
      });

      if (!existing) {
        const created = await prisma.tenant.create({
          data: tenantData,
        });
        seededTenants.push(created);

        // Create an initial welcome invoice
        await prisma.invoice.create({
          data: {
            invoiceNumber: `NL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
            tenantId: created.id,
            amount: tenantData.planId === "bundle" ? 2999 : 1499,
            gstAmount: tenantData.planId === "bundle" ? 457 : 228,
            currency: "INR",
            status: "PAID",
            planName: tenantData.planId === "bundle" ? "Mobile Bundle Plan" : "Pro Publisher Plan",
            billingPeriod: "Monthly Subscription (30 Days)",
            paymentMethod: "RAZORPAY_UPI",
            razorpayPaymentId: `pay_seed_${Date.now()}`,
          },
        });
      } else {
        seededTenants.push(existing);
      }
    }

    // Backfill any unassigned Content, Category, EpaperEdition to tenant_acps
    const primaryTenantId = seededTenants[0]?.id || "tenant_acps";
    await prisma.content.updateMany({
      where: { tenantId: null },
      data: { tenantId: primaryTenantId },
    }).catch(() => null);

    await prisma.category.updateMany({
      where: { tenantId: null },
      data: { tenantId: primaryTenantId },
    }).catch(() => null);

    await prisma.epaperEdition.updateMany({
      where: { tenantId: null },
      data: { tenantId: primaryTenantId },
    }).catch(() => null);

    await prisma.ad.updateMany({
      where: { tenantId: null },
      data: { tenantId: primaryTenantId },
    }).catch(() => null);

    // Seed starter categories and sample articles for any tenant that has zero content
    for (const t of seededTenants) {
      await seedTenantStarterData(t).catch((err) =>
        console.warn(`[Seed Tenants] Starter seed warning for ${t.slug}:`, err?.message),
      );
    }

    return screenPatchstackResponse((NextResponse.json({
      success: true,
      message: "Default multi-tenant publishers seeded and backfilled successfully.",
      tenants: seededTenants.map((t) => ({ id: t.id, slug: t.slug, name: t.name })),
    })), req, psProtection);
  } catch (err: any) {
    console.error("[Seed Tenants Error]:", err?.message);
    return screenPatchstackResponse((NextResponse.json({ success: false, error: err?.message }, { status: 500 })), req, psProtection);
  }
}
