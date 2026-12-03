
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(_req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"], { allowSuspendedTenant: true });
  if (isAuthError(session)) return screenPatchstackResponse((session), _req, psProtection);

  const { id } = await params;
  const tenantId = (session.user as any)?.tenantId as string | undefined;
  const role = (session.user as any)?.role as string | undefined;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { tenant: { select: { name: true, slug: true, ownerEmail: true } } },
  });

  if (!invoice || (role !== "SUPER_ADMIN" && invoice.tenantId !== tenantId)) {
    return screenPatchstackResponse((NextResponse.json({ error: "Invoice not found" }, { status: 404 })), _req, psProtection);
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const draw = (text: string, x: number, y: number, size = 11, bold = false) => {
    page.drawText(text, {
      x,
      y,
      size,
      font: bold ? fontBold : fontReg,
      color: rgb(0.08, 0.1, 0.14),
    });
  };

  draw("TAX INVOICE", 50, 780, 20, true);
  draw("NewsLinks SaaS Platform", 50, 758, 11, true);
  draw(`Invoice No: ${invoice.invoiceNumber}`, 50, 720, 11, true);
  draw(`Date: ${invoice.createdAt.toISOString().slice(0, 10)}`, 50, 702);
  draw(`Status: ${invoice.status}`, 50, 684);

  draw("Billed To:", 50, 646, 11, true);
  draw(invoice.tenant.name, 50, 628);
  if (invoice.tenant.ownerEmail) draw(invoice.tenant.ownerEmail, 50, 610);

  draw("Description", 50, 560, 11, true);
  draw("Amount (INR)", 440, 560, 11, true);
  draw(`${invoice.planName} (${invoice.billingPeriod})`, 50, 536);
  draw(`Rs. ${invoice.amount - invoice.gstAmount}`, 440, 536);

  draw("GST (18% Inclusive)", 50, 514);
  draw(`Rs. ${invoice.gstAmount}`, 440, 514);

  draw("Total Paid", 50, 484, 12, true);
  draw(`Rs. ${invoice.amount}`, 440, 484, 12, true);

  if (invoice.razorpayPaymentId) {
    draw(`Payment Ref: ${invoice.razorpayPaymentId}`, 50, 440, 10);
  }

  const pdfBytes = await pdfDoc.save();
  return screenPatchstackResponse((new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })), _req, psProtection);
}
