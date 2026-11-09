import { headers } from "next/headers";
import { getSiteConfig } from "@/lib/db-queries";

export const dynamic = "force-dynamic";

export default async function UnlicensedPage() {
  const h = await headers();
  const host = h.get("host") || "your-domain.com";

  let siteTitle = "News Publication";
  let brandColor = "#dc2626";
  let logoUrl = "";

  try {
    const config: any = await getSiteConfig();
    if (config?.site_title) siteTitle = config.site_title;
    if (config?.brand_color) brandColor = config.brand_color;
    if (config?.logo_url) logoUrl = config.logo_url;
  } catch {
    // DB fallback
  }

  const hubUrl = process.env.SAAS_HUB_URL || "https://app.smsinfotek.in";

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "radial-gradient(ellipse at 50% 20%, #1e1b4b 0%, #090d16 70%)",
      padding: "24px",
      fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      color: "#f8fafc",
    }}>
      <div style={{
        maxWidth: 580,
        width: "100%",
        background: "rgba(15, 23, 42, 0.85)",
        border: "1px solid rgba(239, 68, 68, 0.35)",
        borderRadius: 20,
        padding: "40px 36px",
        boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.85), 0 0 40px rgba(239, 68, 68, 0.1)",
        backdropFilter: "blur(14px)",
        textAlign: "center",
      }}>
        {/* Brand Header */}
        {logoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={logoUrl}
            alt={siteTitle}
            style={{ height: 44, margin: "0 auto 24px", objectFit: "contain", display: "block" }}
          />
        ) : (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
            <div style={{
              background: brandColor,
              color: "#fff",
              fontWeight: 900,
              padding: "6px 12px",
              borderRadius: 8,
              fontSize: 18,
            }}>
              {siteTitle.slice(0, 2).toUpperCase()}
            </div>
            <span style={{ fontWeight: 800, fontSize: 20, color: "#f8fafc" }}>{siteTitle}</span>
          </div>
        )}

        {/* Warning Icon Badge */}
        <div style={{
          width: 64,
          height: 64,
          borderRadius: "50%",
          background: "rgba(239, 68, 68, 0.15)",
          border: "2px solid rgba(239, 68, 68, 0.4)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 20px",
          color: "#ef4444",
        }}>
          <svg width="32" height="32" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        {/* Status Pill */}
        <div style={{ marginBottom: 12 }}>
          <span style={{
            fontSize: 11,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            background: "rgba(239, 68, 68, 0.15)",
            color: "#f87171",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            padding: "4px 12px",
            borderRadius: 9999,
          }}>
            License Key Not Configured (HTTP 403)
          </span>
        </div>

        <h1 style={{ fontSize: 24, fontWeight: 800, margin: "0 0 10px", color: "#f8fafc", letterSpacing: "-0.01em" }}>
          Platform License Required
        </h1>

        <p style={{ fontSize: 14, color: "#94a3b8", lineHeight: 1.6, margin: "0 0 24px" }}>
          This digital publication instance has not been provisioned with an active license.
          Both the public newspaper portal and the editorial admin CMS are currently locked.
        </p>

        {/* Host Info Box */}
        <div style={{
          background: "#080c14",
          border: "1px solid #1e293b",
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 24,
          textAlign: "left",
          fontSize: 13,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, paddingBottom: 8, borderBottom: "1px solid #131b2e" }}>
            <span style={{ color: "#64748b" }}>Target Domain:</span>
            <strong style={{ color: "#60a5fa", fontFamily: "monospace" }}>{host}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, paddingBottom: 8, borderBottom: "1px solid #131b2e" }}>
            <span style={{ color: "#64748b" }}>Error Code:</span>
            <strong style={{ color: "#f87171", fontFamily: "monospace" }}>ERR_MISSING_LICENSE_KEY</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#64748b" }}>Central SaaS Hub:</span>
            <strong style={{ color: "#a5b4fc", fontFamily: "monospace" }}>{hubUrl.replace(/^https?:\/\//, "")}</strong>
          </div>
        </div>

        {/* Instructions for Site Administrator */}
        <div style={{
          background: "rgba(99, 102, 241, 0.08)",
          border: "1px solid rgba(99, 102, 241, 0.2)",
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 26,
          textAlign: "left",
          fontSize: 12,
          color: "#cbd5e1",
          lineHeight: 1.6,
        }}>
          <div style={{ fontWeight: 700, color: "#a5b4fc", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span>🛠️</span> Instructions for Administrator:
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, color: "#94a3b8" }}>
            <li>Open the SaaS Master Hub at <strong style={{ color: "#f8fafc" }}>{hubUrl}</strong>.</li>
            <li>Register this domain (<code style={{ color: "#60a5fa" }}>{host}</code>) and choose a package.</li>
            <li>Copy the generated <code style={{ color: "#4ade80" }}>SAAS_LICENSE_KEY</code> and <code style={{ color: "#4ade80" }}>SAAS_CLIENT_SECRET</code>.</li>
            <li>Paste into your Vercel Project Settings &rarr; Environment Variables.</li>
            <li>Redeploy or restart your instance to activate.</li>
          </ol>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <a
            href={hubUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)",
              color: "#ffffff",
              padding: "11px 22px",
              borderRadius: 9,
              fontSize: 13,
              fontWeight: 700,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              boxShadow: "0 4px 14px rgba(99, 102, 241, 0.35)",
            }}
          >
            Open SaaS Hub &rarr;
          </a>

          <a
            href="/"
            style={{
              background: "#1e293b",
              color: "#cbd5e1",
              border: "1px solid #334155",
              padding: "11px 20px",
              borderRadius: 9,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Verify Again
          </a>
        </div>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid #1e293b", fontSize: 11, color: "#475569" }}>
          Enforced by Lumio SaaS Security Core • All rights reserved
        </div>
      </div>
    </div>
  );
}

