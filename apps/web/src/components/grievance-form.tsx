"use client";

import { useState } from "react";

export function GrievanceForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [articleUrl, setArticleUrl] = useState("");
  const [category, setCategory] = useState("FACTUAL_ERROR");
  const [objection, setObjection] = useState("");
  const [declaration, setDeclaration] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ trackingId: string; message: string } | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declaration) {
      setError("Please confirm the statutory truthfulness declaration.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch("/api/grievance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          articleUrl,
          category,
          objection,
          declaration,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || (data.issues ? data.issues.join(". ") : "Submission failed"));
      }

      setResult({ trackingId: data.trackingId, message: data.message });
      setName("");
      setEmail("");
      setPhone("");
      setArticleUrl("");
      setObjection("");
      setDeclaration(false);
    } catch (err: any) {
      setError(err.message || "Failed to submit grievance. Please try again or email directly.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "28px 24px", marginTop: 28, boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
      <h3 style={{ fontSize: 20, fontWeight: 800, color: "#111827", margin: "0 0 8px 0" }}>
        📝 Online Grievance Submission Portal
      </h3>
      <p style={{ fontSize: 13, color: "#6b7280", margin: "0 0 20px 0" }}>
        Submit a formal editorial objection under Rule 11 of the IT Rules 2021. You will receive an immediate statutory tracking ID.
      </p>

      {result ? (
        <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", padding: 20, borderRadius: 8, color: "#065f46" }}>
          <h4 style={{ fontSize: 16, fontWeight: 800, margin: "0 0 6px 0" }}>✅ Grievance Registered Successfully</h4>
          <p style={{ fontSize: 14, margin: "0 0 10px 0", fontWeight: 700 }}>
            Tracking ID: <span style={{ fontFamily: "monospace", fontSize: 16, background: "#d1fae5", padding: "2px 6px", borderRadius: 4 }}>{result.trackingId}</span>
          </p>
          <p style={{ fontSize: 13, margin: 0, lineHeight: 1.6 }}>{result.message}</p>
          <button
            type="button"
            onClick={() => setResult(null)}
            style={{ marginTop: 14, padding: "8px 16px", background: "#059669", color: "#fff", border: "none", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}
          >
            Submit Another Grievance
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {error && (
            <div style={{ background: "#fef2f2", border: "1px solid #fecaca", padding: "10px 14px", borderRadius: 6, color: "#b91c1c", fontSize: 13 }}>
              {error}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
                Complainant Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Legal Name"
                style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
                Contact Phone Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box" }}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
                Verified Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@example.com"
                style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
                Grievance Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box" }}
              >
                <option value="FACTUAL_ERROR">Factual Inaccuracy / Misleading Claim</option>
                <option value="DEFAMATION">Defamation / Reputation Damage</option>
                <option value="PRIVACY_VIOLATION">Privacy Violation / Personal Data</option>
                <option value="COPYRIGHT_INFRINGEMENT">Copyright / Intellectual Property</option>
                <option value="OBSCENITY_HARASSMENT">Hate Speech / Obscenity / Harassment</option>
                <option value="OTHER">Other Editorial Concern</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
              Article or Video URL *
            </label>
            <input
              type="url"
              required
              value={articleUrl}
              onChange={(e) => setArticleUrl(e.target.value)}
              placeholder="https://example.com/article/slug-title"
              style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 4 }}>
              Detailed Grounds of Objection & Requested Redressal *
            </label>
            <textarea
              required
              rows={5}
              value={objection}
              onChange={(e) => setObjection(e.target.value)}
              placeholder="State the exact paragraphs or statements objected to, explain why they are inaccurate or objectionable, and provide any corroborating evidence..."
              style={{ width: "100%", padding: "10px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14, boxSizing: "border-box", resize: "vertical" }}
            />
          </div>

          <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", fontSize: 13, color: "#374151" }}>
            <input
              type="checkbox"
              required
              checked={declaration}
              onChange={(e) => setDeclaration(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              I hereby solemnly declare that all statements made above are true and complete to the best of my knowledge, and I am submitting this grievance in good faith under Rule 11 of the Information Technology Rules, 2021.
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "12px 24px",
              background: "#dc2626",
              color: "#ffffff",
              border: "none",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 700,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.7 : 1,
              alignSelf: "flex-start",
            }}
          >
            {loading ? "Registering Grievance…" : "Submit Formal Grievance →"}
          </button>
        </form>
      )}
    </div>
  );
}

