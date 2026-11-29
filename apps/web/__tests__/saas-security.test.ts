import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  computeEffectiveTenantStatus,
  getDefaultFeaturesForPlan,
  getPlanMeta,
  normalizePlanId,
  normalizeTenantFeatures,
} from "../src/lib/saas-license";
import { decryptSecret, encryptSecret, maskSecret } from "../src/lib/crypto/secrets";
import {
  calculateInclusiveGst,
  verifyRazorpayPaymentLinkSignature,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../src/lib/razorpay";

describe("SaaS Package & Entitlements Engine", () => {
  it("normalizes canonical and legacy plan IDs", () => {
    assert.equal(normalizePlanId("basic"), "basic");
    assert.equal(normalizePlanId("website_basic"), "basic");
    assert.equal(normalizePlanId("pro"), "pro");
    assert.equal(normalizePlanId("website_pro"), "pro");
    assert.equal(normalizePlanId("bundle"), "bundle");
    assert.equal(normalizePlanId("web_app_bundle"), "bundle");
  });

  it("enforces strict module defaults per package", () => {
    const basic = getDefaultFeaturesForPlan("basic");
    assert.equal(basic.enableWebPortal, true);
    assert.equal(basic.enableEpaper, false);
    assert.equal(basic.enableYouTubeSync, false);
    assert.equal(basic.enableMobileApi, false);

    const pro = getDefaultFeaturesForPlan("pro");
    assert.equal(pro.enableEpaper, true);
    assert.equal(pro.enableYouTubeSync, true);
    assert.equal(pro.enableMandiRates, true);
    assert.equal(pro.enableMobileApi, false);

    const bundle = getDefaultFeaturesForPlan("bundle");
    assert.equal(bundle.enableEpaper, true);
    assert.equal(bundle.enableMobileApi, true);
  });

  it("normalizes legacy feature keys and respects overrides", () => {
    const normalized = normalizeTenantFeatures("basic", { epaper: true, mobileApi: false });
    assert.equal(normalized.enableEpaper, true);
    assert.equal(normalized.enableMobileApi, false);
    assert.equal(getPlanMeta("pro").amountInr, 1499);
  });
});

describe("BYOK Secret Encryption", () => {
  it("encrypts and decrypts secrets with AES-256-GCM", () => {
    const raw = "r2_secret_test_value_12345";
    const encrypted = encryptSecret(raw);
    assert.ok(encrypted);
    assert.equal(encrypted!.startsWith("enc:v1:"), true);
    assert.equal(encrypted!.includes(raw), false);
    assert.equal(decryptSecret(encrypted), raw);
  });

  it("gracefully returns legacy plaintext values and masks secrets", () => {
    assert.equal(decryptSecret("legacy-plaintext-key"), "legacy-plaintext-key");
    assert.equal(maskSecret("enc:v1:abc"), "••••••••••••••••");
    assert.equal(maskSecret(null), null);
  });
});

describe("Razorpay GST & Webhook Signature Verification", () => {
  it("calculates 18% inclusive GST consistently", () => {
    const gst = calculateInclusiveGst(1499);
    assert.equal(gst.totalAmount, 1499);
    assert.equal(gst.baseAmount + gst.gstAmount, 1499);
    assert.equal(gst.cgst + gst.sgst, gst.gstAmount);
  });

  it("verifies valid HMAC-SHA256 webhook signatures and rejects tampering", () => {
    const secret = "whsec_test_secret";
    const body = JSON.stringify({ event: "payment.captured" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");

    assert.equal(verifyRazorpayWebhookSignature(body, sig, secret), true);
    assert.equal(verifyRazorpayWebhookSignature(body + "tamper", sig, secret), false);
    assert.equal(verifyRazorpayWebhookSignature(body, "", secret), false);
  });

  it("verifies Razorpay order & payment link signatures and rejects forged signatures", () => {
    const secret = "rzp_test_key_secret";
    const orderId = "order_12345";
    const paymentId = "pay_67890";
    const orderSig = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

    assert.equal(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature: orderSig, secret }),
      true,
    );
    assert.equal(
      verifyRazorpayPaymentSignature({ orderId: "order_tampered", paymentId, signature: orderSig, secret }),
      false,
    );

    const linkSig = crypto
      .createHmac("sha256", secret)
      .update(`plink_abc|n5news_pro_mo_1|paid|${paymentId}`)
      .digest("hex");
    assert.equal(
      verifyRazorpayPaymentLinkSignature({
        paymentLinkId: "plink_abc",
        referenceId: "n5news_pro_mo_1",
        status: "paid",
        paymentId,
        signature: linkSig,
        secret,
      }),
      true,
    );
    assert.equal(
      verifyRazorpayPaymentLinkSignature({
        paymentLinkId: "plink_abc",
        referenceId: "n5news_pro_mo_1",
        status: "cancelled",
        paymentId,
        signature: linkSig,
        secret,
      }),
      false,
    );
  });

  it("evaluates tenant expiry & 3-day grace window dynamically", () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const expired1DayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const expired5DaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

    assert.equal(computeEffectiveTenantStatus("ACTIVE", tomorrow), "ACTIVE");
    assert.equal(computeEffectiveTenantStatus("TRIAL", tomorrow), "TRIAL");
    assert.equal(computeEffectiveTenantStatus("ACTIVE", expired1DayAgo), "GRACE_PERIOD");
    assert.equal(computeEffectiveTenantStatus("ACTIVE", expired5DaysAgo), "EXPIRED");
    assert.equal(computeEffectiveTenantStatus("SUSPENDED", tomorrow), "SUSPENDED");
  });
});
