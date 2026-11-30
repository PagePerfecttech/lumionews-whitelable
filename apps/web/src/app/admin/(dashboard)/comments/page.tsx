"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useTenantPaths } from "@/lib/use-tenant-paths";

interface CommentRow {
  id: string;
  name: string;
  content: string;
  approved: boolean;
  createdAt: string;
  contentId: string;
  article?: { id: string; title: string; slug: string | null } | null;
}

export default function CommentsPage() {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [filter, setFilter] = useState<"pending" | "approved" | "all">("pending");
  const [loading, setLoading] = useState(true);
  const { adminHref } = useTenantPaths();

  const load = async (status: "pending" | "approved" | "all") => {
    setFilter(status);
    setLoading(true);
    try {
      const res = await fetch(`/api/comments?status=${status}`);
      const data = await res.json();
      setComments(Array.isArray(data) ? data : data.comments || []);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load("pending");
  }, []);

  const setApproval = async (id: string, approved: boolean) => {
    await fetch(`/api/comments/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved }),
    });
    setComments((prev) =>
      filter === "all"
        ? prev.map((c) => (c.id === id ? { ...c, approved } : c))
        : prev.filter((c) => c.id !== id),
    );
  };

  const remove = async (id: string) => {
    await fetch(`/api/comments/${id}`, { method: "DELETE" });
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <main className="admin-main">
        <div style={{ marginBottom: 18 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#0f172a", margin: 0 }}>
            Reader Comments Moderation
          </h1>
          <p style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
            Approve or remove reader comments submitted on your published stories.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          {(["pending", "approved", "all"] as const).map((s) => (
            <button
              key={s}
              onClick={() => load(s)}
              style={{
                padding: "8px 18px",
                borderRadius: 8,
                border: "1px solid #e2e8f0",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                background: filter === s ? "#dc2626" : "#fff",
                color: filter === s ? "#fff" : "#334155",
              }}
            >
              {s === "pending" ? "Pending Review" : s === "approved" ? "Approved" : "All"}
            </button>
          ))}
        </div>

        {loading ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>Loading comments...</p>
        ) : comments.length === 0 ? (
          <div style={{ background: "#fff", borderRadius: 10, padding: 40, textAlign: "center", border: "1px solid #e2e8f0", color: "#64748b" }}>
            No {filter === "all" ? "" : filter} comments found.
          </div>
        ) : (
          comments.map((c) => (
            <div
              key={c.id}
              style={{
                background: "#fff",
                borderRadius: 10,
                padding: 16,
                marginBottom: 10,
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                <div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{c.name}</span>
                  <span style={{ fontSize: 11, color: "#64748b", marginLeft: 10 }}>
                    {new Date(c.createdAt).toLocaleString()}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {!c.approved && (
                    <button
                      onClick={() => setApproval(c.id, true)}
                      style={{
                        padding: "4px 12px",
                        background: "#dcfce7",
                        color: "#166534",
                        border: "none",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Approve
                    </button>
                  )}
                  {c.approved && (
                    <button
                      onClick={() => setApproval(c.id, false)}
                      style={{
                        padding: "4px 12px",
                        background: "#fef3c7",
                        color: "#92400e",
                        border: "none",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Unapprove
                    </button>
                  )}
                  <button
                    onClick={() => remove(c.id)}
                    style={{
                      padding: "4px 10px",
                      background: "#fef2f2",
                      color: "#dc2626",
                      border: "none",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "#334155", lineHeight: 1.6, marginBottom: 8 }}>{c.content}</p>
              <p style={{ fontSize: 12, color: "#64748b", margin: 0 }}>
                Article:{" "}
                {c.article?.id ? (
                  <Link href={adminHref(`/admin/content/${c.article.id}`)} style={{ color: "#2563eb", fontWeight: 600 }}>
                    {c.article.title}
                  </Link>
                ) : (
                  <span>Story #{c.contentId.slice(0, 8)}</span>
                )}
              </p>
            </div>
          ))
        )}
      </main>
    </div>
  );
}
