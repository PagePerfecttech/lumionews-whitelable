import { getSiteConfig } from "@/lib/db-queries";

export const dynamic = "force-dynamic";

export default async function PublicSuspendedPage() {
  const siteConfig: any = await getSiteConfig().catch(() => ({}));
  const siteTitle = siteConfig?.site_title || "Digital Publication";
  const brandColor = siteConfig?.brand_color || "#dc2626";
  const logoUrl = siteConfig?.logo_url || "";

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8fafc", padding: 24, fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: 480, width: "100%", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 16, padding: "40px 32px", textAlign: "center", boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05)" }}>
        {logoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={logoUrl} alt={siteTitle} style={{ height: 44, margin: "0 auto 24px", objectFit: "contain" }} />
        ) : (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
            <div style={{ background: brandColor, color: "#fff", fontWeight: 800, padding: "6px 12px", borderRadius: 6, fontSize: 18 }}>
              {siteTitle.slice(0, 2).toUpperCase()}
            </div>
            <span style={{ fontWeight: 800, fontSize: 20, color: "#0f172a" }}>{siteTitle}</span>
          </div>
        )}

        <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <svg width="28" height="28" fill="none" stroke="#ef4444" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", margin: "0 0 12px" }}>
          Service Temporarily Unavailable
        </h1>

        <p style={{ fontSize: 14, color: "#64748b", lineHeight: 1.6, margin: "0 0 24px" }}>
          This online publication is temporarily unavailable due to administrative maintenance. We apologize for any inconvenience. Please check back shortly.
        </p>

        <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 18, fontSize: 12, color: "#94a3b8" }}>
          For inquiries or assistance, please contact the publication desk.
        </div>
      </div>
    </div>
  );
}

