import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireSuperAdmin } from "@/lib/superadmin-guard";

export const dynamic = "force-dynamic";

/**
 * GET /api/superadmin/billing/invoices
 * Lists all generated GST Tax Invoices across all client publications.
 */
export async function GET(req: NextRequest) {
  const denied = await requireSuperAdmin(req);
  if (denied) return denied;

  try {
    const invoices = await prisma.invoice.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            ownerName: true,
            ownerEmail: true,
            ownerPhone: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      invoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        tenantId: inv.tenantId,
        tenantName: inv.tenant?.name || "Unknown Publication",
        tenantSlug: inv.tenant?.slug || "general",
        customerName: inv.tenant?.ownerName || "Publisher Admin",
        customerEmail: inv.tenant?.ownerEmail || "-",
        customerPhone: inv.tenant?.ownerPhone || "-",
        amount: inv.amount,
        gstAmount: inv.gstAmount,
        currency: inv.currency,
        status: inv.status,
        planName: inv.planName,
        billingPeriod: inv.billingPeriod,
        paymentMethod: inv.paymentMethod || "RAZORPAY_UPI",
        razorpayPaymentId: inv.razorpayPaymentId,
        createdAt: inv.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    console.error("[Superadmin Invoices GET Error]:", err?.message);
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
