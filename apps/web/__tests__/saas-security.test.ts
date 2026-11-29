import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import {
  getDefaultFeaturesForPlan,
  getPlanMeta,
  normalizePlanId,
  normalizeTenantFeatures,
} from "../src/lib/saas-license";
import { decryptSecret, encryptSecret, maskSecret } from "../src/lib/crypto/secrets";
import { calculateInclusiveGst, verifyRazorpaySignature } from "../src/lib/razorpay";

describe("SaaS Package & Entitlements Engine", () => {
  it("normalizes canonical and legacy plan IDs", () => {
    expect(normalizePlanId("basic")).toBe("basic");
    expect(normalizePlanId("website_basic")).toBe("basic");
    expect(normalizePlanId("pro")).toBe("pro");
    expect(normalizePlanId("website_pro")).toBe("pro");
    expect(normalizePlanId("bundle")).toBe("bundle");
    expect(normalizePlanId("web_app_bundle")).toBe("bundle");
  });

  it("enforces strict module defaults per package", () => {
    const basic = getDefaultFeaturesForPlan("basic");
    expect(basic.enableWebPortal).toBe(true);
    expect(basic.enableEpaper).toBe(false);
    expect(basic.enableYouTubeSync).toBe(false);
    expect(basic.enableMobileApi).toBe(false);

    const pro = getDefaultFeaturesForPlan("pro");
    expect(pro.enableEpaper).toBe(true);
    expect(pro.enableYouTubeSync).toBe(true);
    expect(pro.enableMandiRates).toBe(true);
    expect(pro.enableMobileApi).toBe(false);

    const bundle = getDefaultFeaturesForPlan("bundle");
    expect(bundle.enableEpaper).toBe(true);
    expect(bundle.enableMobileApi).toBe(true);
  });

  it("normalizes legacy feature keys and respects overrides", () => {
    const normalized = normalizeTenantFeatures("basic", { epaper: true, mobileApi: false });
    expect(normalized.enableEpaper).toBe(true);
    expect(normalized.enableMobileApi).toBe(false);
    expect(getPlanMeta("pro").amountInr).toBe(1499);
  });
});

describe("BYOK Secret Encryption", () => {
  it("encrypts and decrypts secrets with AES-256-GCM", () => {
    const raw = "r2_secret_test_value_12345";
    const encrypted = encryptSecret(raw);
    expect(encrypted).toBeTruthy();
    expect(encrypted!.startsWith("enc:v1:")).toBe(true);
    expect(encrypted).not.toContain(raw);
    expect(decryptSecret(encrypted)).toBe(raw);
  });

  it("gracefully returns legacy plaintext values and masks secrets", () => {
    expect(decryptSecret("legacy-plaintext-key")).toBe("legacy-plaintext-key");
    expect(maskSecret("enc:v1:abc")).toBe("••••••••••••••••");
    expect(maskSecret(null)).toBeNull();
  });
});

describe("Razorpay GST & Webhook Signature Verification", () => {
  it("calculates 18% inclusive GST consistently", () => {
    const gst = calculateInclusiveGst(1499);
    expect(gst.totalAmount).toBe(1499);
    expect(gst.baseAmount + gst.gstAmount).toBe(1499);
    expect(gst.cgst + gst.sgst).toBe(gst.gstAmount);
  });

  it("verifies valid HMAC-SHA256 webhook signatures and rejects tampering", () => {
    const secret = "whsec_test_secret";
    const body = JSON.stringify({ event: "payment.captured" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyRazorpaySignature(body, sig, secret)).toBe(true);
    expect(verifyRazorpaySignature(body + "tamper", sig, secret)).toBe(false);
    expect(verifyRazorpaySignature(body, "", secret)).toBe(false);
  });
});
