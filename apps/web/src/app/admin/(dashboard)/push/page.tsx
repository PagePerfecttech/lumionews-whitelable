"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Bell, Send, CheckCircle2, AlertTriangle } from "lucide-react";
import { useTenantPaths } from "@/lib/use-tenant-paths";

interface RecentArticle {
  id: string;
  title: string;
  slug: string | null;
  summary: string | null;
  featuredImage: string | null;
}

interface PushLog {
  id: string;
  createdAt: string;
  meta: { title?: string; url?: string; recipients?: number } | null;
  actor: { name: string } | null;
}

export default function PushNotificationsPage() {
  const { adminHref } = useTenantPaths();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [appId, setAppId] = useState<string | null>(null);
  const [articles, setArticles] = useState<RecentArticle[]>([]);
  const [history, setHistory] = useState<PushLog[]>([]);
  const [selectedArticleId, setSelectedArticleId] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [sending, setSending] = useState(false);

  const loadData = async () => {
    try {
      const r = await fetch("/api/admin/push");
      const d = await r.json();
      setConfigured(Boolean(d.configured));
      setAppId(d.appId || null);
      setArticles(Array.isArray(d.recentArticles) ? d.recentArticles : []);
      setHistory(Array.isArray(d.history) ? d.history : []);
    } catch {
      setConfigured(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSelectArticle = (id: string) => {
    setSelectedArticleId(id);
    const art = articles.find((a) => a.id === id);
    if (art) {
      setTitle(art.title);
      setMessage(art.summary || "");
      setImageUrl(art.featuredImage || "");
      setUrl("");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a notification headline");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          url: url || undefined,
          imageUrl: imageUrl || undefined,
          articleId: selectedArticleId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to send push notification");
      } else {
        toast.success(`Push broadcast sent${data.recipients !== undefined ? ` (${data.recipients} recipients)` : ""}`);
        setTitle("");
        setMessage("");
        setUrl("");
        setSelectedArticleId("");
        await loadData();
      }
    } catch {
      toast.error("Network error sending push notification");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <Bell size={22} /> Push Notifications (OneSignal)
            </h1>
            <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
              Send breaking alerts directly to web & mobile subscribers using your publication&apos;s OneSignal credentials.
            </p>
          </div>
          <Link
            href={adminHref("/admin/setup-portal")}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              background: "#fff",
              border: "1px solid #cbd5e1",
              color: "#0f172a",
              fontSize: 13,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            OneSignal BYOK Settings →
          </Link>
        </div>

        {configured === false && (
          <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "14px 18px", marginBottom: 20, display: "flex", alignItems: "center", gap: 10, color: "#92400e", fontSize: 13 }}>
            <AlertTriangle size={18} />
            <div>
              <strong>OneSignal not configured yet.</strong> Add your OneSignal App ID and REST API key in{" "}
              <Link href={adminHref("/admin/setup-portal")} style={{ color: "#b45309", fontWeight: 700 }}>
                Integrations & BYOK
              </Link>{" "}
              to enable live broadcasts.
            </div>
          </div>
        )}

        {configured === true && (
          <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px 16px", marginBottom: 20, display: "flex", alignItems: "center", gap: 8, color: "#166534", fontSize: 13, fontWeight: 600 }}>
            <CheckCircle2 size={16} /> OneSignal Connected (App ID: {appId})
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(260px, 1fr)", gap: 18, alignItems: "start" }}>
          <form onSubmit={handleSend} style={{ background: "#fff", borderRadius: 10, padding: 20, border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: 0 }}>Compose Broadcast</h2>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Pre-fill from Published Article (optional)
              </label>
              <select
                value={selectedArticleId}
                onChange={(e) => handleSelectArticle(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              >
                <option value="">-- Custom Announcement --</option>
                {articles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Headline *
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Breaking News headline..."
                required
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Message Body
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                placeholder="Short summary (up to 160 chars)..."
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Target URL (defaults to publication homepage or selected article)
              </label>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              />
            </div>

            <button
              type="submit"
              disabled={sending || configured === false}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "10px 18px",
                borderRadius: 8,
                border: "none",
                background: sending || configured === false ? "#94a3b8" : "#dc2626",
                color: "#fff",
                fontSize: 14,
                fontWeight: 700,
                cursor: sending || configured === false ? "not-allowed" : "pointer",
              }}
            >
              <Send size={15} /> {sending ? "Sending Broadcast..." : "Send Push Broadcast"}
            </button>
          </form>

          <section style={{ background: "#fff", borderRadius: 10, padding: 20, border: "1px solid #e2e8f0" }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "0 0 12px" }}>Recent Push Dispatches</h2>
            {history.length === 0 ? (
              <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>No push broadcasts sent yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {history.map((h) => (
                  <div key={h.id} style={{ paddingBottom: 10, borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                    <div style={{ fontWeight: 700, color: "#0f172a" }}>{h.meta?.title || "Broadcast"}</div>
                    <div style={{ fontSize: 11, color: "#64748b", marginTop: 3 }}>
                      {new Date(h.createdAt).toLocaleString()} · By {h.actor?.name || "Editor"}
                      {typeof h.meta?.recipients === "number" ? ` · ${h.meta.recipients} recipients` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
