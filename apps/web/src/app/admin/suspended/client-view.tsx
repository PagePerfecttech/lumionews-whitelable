"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { LicenseInfo } from "@/lib/saas-license";

export function SuspendedClientView({
  license,
  siteTitle,
  logoUrl,
  brandColor,
}: {
  license: LicenseInfo;
  siteTitle: string;
  logoUrl?: string;
  brandColor: string;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const formattedAmount = license.amount
    ? `₹${Math.round(license.amount / 100)}`
    : "₹499";

  const handleCheckStatus = async () => {
    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/subscription?refresh=true", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && (data?.license?.status === "ACTIVE" || data?.license?.status === "TRIAL")) {
        const idx = typeof window !== "undefined" ? window.location.pathname.indexOf("/admin") : -1;
        const prefix = idx > 0 ? window.location.pathname.slice(0, idx) : "";
        router.push(`${prefix}/admin`);
        router.refresh();
      } else {
        setErrorMsg("Subscription renewal not yet confirmed. Complete Razorpay checkout or contact support@newslinks.in.");
      }
    } catch {
      setErrorMsg("Failed to verify subscription status. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f172a", padding: 20, fontFamily: "sans-serif" }}>
      <div style={{ maxWidth: 520, width: "100%", background: "#1e293b", border: "1px solid #334155", borderRadius: 16, padding: "36px 32px", color: "#f8fafc", boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)" }}>
        {/* Header Branding */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #334155", paddingBottom: 20, marginBottom: 24 }}>
          {logoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logoUrl} alt={siteTitle} style={{ height: 36, maxWidth: 180, objectFit: "contain" }} />
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ background: brandColor, color: "#fff", fontWeight: 800, padding: "4px 8px", borderRadius: 6, fontSize: 14 }}>
                {siteTitle.slice(0, 2).toUpperCase()}
              </div>
              <span style={{ fontWeight: 700, fontSize: 16, color: "#fff" }}>{siteTitle}</span>
            </div>
          )}
          <span style={{ background: "rgba(239, 68, 68, 0.15)", color: "#f87171", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "4px 10px", borderRadius: 9999, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            CMS Suspended
          </span>
        </div>

        {/* Lock Graphic */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: "50%", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", margin: "0 auto 20px" }}>
          <svg width="32" height="32" fill="none" stroke="#ef4444" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 800, textAlign: "center", margin: "0 0 10px", color: "#fff" }}>
          Admin Portal Suspended
        </h1>
        <p style={{ fontSize: 14, color: "#94a3b8", textAlign: "center", lineHeight: 1.5, margin: "0 0 24px" }}>
          CMS administrative access is currently paused pending subscription renewal.
          Your public news website remains active and accessible to your readers.
        </p>

        {/* Plan & Invoicing Card */}
        <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12, padding: "16px 20px", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>Subscription Plan</span>
            <span style={{ fontSize: 13, color: "#f1f5f9", fontWeight: 700 }}>{license.planName || "Website Basic Plan"}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>Amount Due</span>
            <span style={{ fontSize: 16, color: "#38bdf8", fontWeight: 800 }}>{formattedAmount} / month</span>
          </div>
          {license.validUntil && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>Last Billing Cycle</span>
              <span style={{ fontSize: 13, color: "#94a3b8" }}>{new Date(license.validUntil).toLocaleDateString()}</span>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #1e293b", paddingTop: 10, marginTop: 10 }}>
            <span style={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>Suspension Reason</span>
            <span style={{ fontSize: 12, color: "#fca5a5", fontWeight: 600 }}>
              {license.suspensionReason || "Monthly renewal payment pending"}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", borderRadius: 8, padding: "10px 14px", marginBottom: 18, color: "#fca5a5", fontSize: 13, textAlign: "center" }}>
            {errorMsg}
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {license.paymentUrl ? (
            <a
              href={license.paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", background: "#2563eb", color: "#fff", padding: "12px 0", borderRadius: 8, fontWeight: 700, fontSize: 14, textDecoration: "none", cursor: "pointer", boxSizing: "border-box" }}
            >
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              Pay {formattedAmount} via Razorpay
            </a>
          ) : (
            <div style={{ background: "#334155", color: "#cbd5e1", padding: "12px", borderRadius: 8, fontSize: 13, textAlign: "center", fontWeight: 600 }}>
              Contact Platform Administrator to complete monthly subscription payment
            </div>
          )}

          <button
            onClick={handleCheckStatus}
            disabled={checking}
            style={{ width: "100%", background: "#0f172a", border: "1px solid #475569", color: "#f1f5f9", padding: "11px 0", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: checking ? "not-allowed" : "pointer" }}
          >
            {checking ? "Verifying Subscription..." : "I have paid (Verify & Unlock)"}
          </button>

          <button
            onClick={() => signOut({ callbackUrl: "/admin/login" })}
            style={{ width: "100%", background: "transparent", border: "none", color: "#64748b", padding: "8px 0", fontSize: 12, cursor: "pointer", textDecoration: "underline" }}
          >
            Sign out
          </button>
        </div>

        {/* Footer Support */}
        <div style={{ marginTop: 24, textAlign: "center", borderTop: "1px solid #334155", paddingTop: 16 }}>
          <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
            Powered by NewsLinks SaaS Billing &bull; Instant unlock upon Razorpay verification
          </p>
        </div>
      </div>
    </div>
  );
}

