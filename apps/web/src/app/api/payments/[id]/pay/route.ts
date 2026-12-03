
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
// /api/payments/[id]/pay - admin flips an APPROVED payment to PAID after the
// real bank transfer has gone out. Captures the transactionId + paymentMethod
// for the reporter to see ("Settled - paid on 2026-05-26 via UPI · txn123").
//
// Admin-only. Atomic conditional update - only flips APPROVED → PAID, so
// trying to pay a CANCELLED or already-PAID row returns 409 cleanly.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

const VALID_METHODS = ["UPI", "BANK", "CHEQUE"] as const;
type PaymentMethod = (typeof VALID_METHODS)[number];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const { id: paymentId } = await params;
    const body = await req.json().catch(() => ({}));
    const paymentMethod = body.paymentMethod as PaymentMethod | undefined;
    const transactionId: string | undefined = body.transactionId?.toString().trim() || undefined;

    if (!paymentMethod || !VALID_METHODS.includes(paymentMethod)) {
      return screenPatchstackResponse((NextResponse.json(
        { error: `paymentMethod required (one of: ${VALID_METHODS.join(", ")})` },
        { status: 400 },
      )), req, psProtection);
    }

    const userId = session.user.id;
    const tenantId = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };

    const result = await prisma.$transaction(async (tx) => {
      // Atomic flip - only succeeds if currently APPROVED within caller's tenant.
      const claim = await tx.contentPayment.updateMany({
        where: { id: paymentId, status: "APPROVED", ...tenantWhere },
        data: {
          status: "PAID",
          paidAt: new Date(),
          paymentMethod,
          transactionId,
        },
      });
      if (claim.count === 0) {
        const err: any = new Error(
          "Payment not found or not in APPROVED state",
        );
        err.status = 409;
        throw err;
      }

      const updated = await tx.contentPayment.findUnique({ where: { id: paymentId } });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          tenantId,
          action: "content.payment.pay",
          resource: "content_payment",
          resourceId: paymentId,
          meta: {
            paymentMethod,
            transactionId: transactionId || null,
            amount: updated?.totalAmount ?? null,
          },
        },
      });

      return updated;
    });

    return screenPatchstackResponse((NextResponse.json(result)), req, psProtection);
  } catch (error: any) {
    if (error?.status) {
      return screenPatchstackResponse((NextResponse.json({ error: error.message }, { status: error.status })), req, psProtection);
    }
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
