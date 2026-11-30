"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, Image as ImageIcon, Loader2, Newspaper, Send, Upload } from "lucide-react";

interface SyndicateTenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  adminName: string;
  adminEmail: string;
}

interface SyndicateResult {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  authorName: string;
  contentId: string;
  url: string;
}

const CATEGORIES = [
  { slug: "general", name: "General / వార్తలు" },
  { slug: "politics", name: "Politics / రాజకీయాలు" },
  { slug: "business", name: "Business / వ్యాపారం" },
  { slug: "sports", name: "Sports / క్రీడలు" },
  { slug: "cinema", name: "Cinema / సినిమా" },
  { slug: "technology", name: "Technology / టెక్నాలజీ" },
  { slug: "education", name: "Education / విద్య" },
];

export function SuperAdminSyndicateView({
  onToast,
}: {
  onToast?: (msg: string, type?: "success" | "error") => void;
}) {
  const [tenants, setTenants] = useState<SyndicateTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [featuredImage, setFeaturedImage] = useState("");
  const [categorySlug, setCategorySlug] = useState("general");
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("PUBLISHED");
  const [featured, setFeatured] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<SyndicateResult[]>([]);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/superadmin/syndicate");
      const d = await res.json();
      if (d.success) {
        setTenants(d.tenants || []);
        setRecentLogs(d.recentLogs || []);
      }
    } catch {
      onToast?.("Failed to load target publishers", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filteredTenants = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.adminName.toLowerCase().includes(q)
    );
  }, [tenants, filter]);

  const toggleTenant = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFiltered = () => {
    const ids = filteredTenants.map((t) => t.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "media");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Upload failed");
      setFeaturedImage(d.url);
      onToast?.("Image uploaded to Cloudflare R2", "success");
    } catch (err: any) {
      onToast?.(err?.message || "Image upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      onToast?.("Select at least one publisher tenant", "error");
      return;
    }
    setSubmitting(true);
    setResults([]);
    try {
      const catObj = CATEGORIES.find((c) => c.slug === categorySlug);
      const res = await fetch("/api/superadmin/syndicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          body,
          featuredImage: featuredImage || null,
          categorySlug,
          categoryName: catObj?.name || "General",
          tenantIds: selectedIds,
          status,
          featured,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Publish failed");
      setResults(d.results || []);
      onToast?.(`Published to ${d.publishedCount} publisher portal(s)`, "success");
      setTitle("");
      setSummary("");
      setBody("");
      setFeaturedImage("");
      void load();
    } catch (err: any) {
      onToast?.(err?.message || "Failed to publish news", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Newspaper className="w-5 h-5 text-indigo-600" />
          Syndicate News to Selected Publishers
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Compose a news article once and publish it directly onto selected publisher websites under each tenant&apos;s own Admin author name.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={handlePublish} className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Headline *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter breaking or featured news headline..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "PUBLISHED" | "DRAFT")}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PUBLISHED">Publish Immediately</option>
                <option value="DRAFT">Save as Draft</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Mark as Featured Hero
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Featured Image (Cloudflare R2)</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={featuredImage}
                onChange={(e) => setFeaturedImage(e.target.value)}
                placeholder="https://... or upload to R2"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Upload R2
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadImage} disabled={uploading} />
              </label>
            </div>
            {featuredImage && (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span className="truncate max-w-md">{featuredImage}</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Summary / Dek</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short 1-2 line summary for cards and SEO..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Article Body *</label>
            <textarea
              rows={8}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the full article content (plain text paragraphs or HTML)..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-sans"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Selected targets: <strong>{selectedIds.length}</strong> publisher(s)
            </span>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Post to Selected Tenants
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Target Publishers</h2>
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={selectAllFiltered} className="text-indigo-600 font-semibold hover:underline">
                Select All
              </button>
              <button type="button" onClick={() => setSelectedIds([])} className="text-slate-500 hover:underline">
                Clear
              </button>
            </div>
          </div>

          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by publisher or admin name..."
            className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
          />

          <div className="flex-1 max-h-[420px] overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading publishers...</div>
            ) : filteredTenants.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No active publishers found.</div>
            ) : (
              filteredTenants.map((t) => {
                const checked = selectedIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex items-start gap-2.5 p-2.5 cursor-pointer hover:bg-slate-50 ${
                      checked ? "bg-indigo-50/50" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTenant(t.id)}
                      className="mt-1 rounded border-slate-300"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Author: <span className="font-semibold text-slate-700">{t.adminName}</span> · /{t.slug}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>

      {results.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-sm font-bold text-emerald-900 flex items-center gap-2 mb-2">
            <Check className="w-4 h-4" /> Published to {results.length} tenant(s)
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {results.map((r) => (
              <a
                key={r.contentId}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs hover:border-emerald-400"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{r.tenantName}</div>
                  <div className="text-slate-500 truncate">By {r.authorName}</div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {recentLogs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Recent Syndicated Distributions</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {recentLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="py-2 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900">{log.meta?.title || "Article"}</span>
                  <span className="ml-2 text-slate-500">
                    ({log.meta?.tenantCount || 0} publishers · {log.meta?.status || "PUBLISHED"})
                  </span>
                </div>
                <span className="text-slate-400 shrink-0">
                  {new Date(log.createdAt).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
