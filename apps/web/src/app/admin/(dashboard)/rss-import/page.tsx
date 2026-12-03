"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { sanitizeClientPreviewHtml } from "@/lib/url-safety";
import {
  Rss,
  RefreshCw,
  Check,
  Download,
  ExternalLink,
  Eye,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ImageIcon,
  FileText,
  Loader2,
  Globe,
  SlidersHorizontal,
  CheckSquare,
  Square,
  ArrowUpRight,
  Info,
  Calendar,
  Layers,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { useTenantPaths } from "@/lib/use-tenant-paths";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface MediaItem {
  url: string;
  type?: string;
  medium?: "image" | "video" | "audio";
  width?: number;
  height?: number;
  title?: string;
  isPrimary?: boolean;
}

interface RssItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  author?: string;
  summary: string;
  content?: string;
  categories: string[];
  imageUrl: string | null;
  mediaFiles: MediaItem[];
  sourceName?: string;
  alreadyImported?: boolean;
  importedContentId?: string | null;
  importedSlug?: string | null;
  detectedCategory?: { id: string; name: string; slug: string } | null;
  categoryId?: string | null;
  categoryName?: string | null;
  categorySlug?: string | null;
}

interface FeedPreset {
  id: string;
  name: string;
  url: string;
  language: string;
  category: string;
  categorySlug?: string;
}

interface CategoryOption {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
}

export default function RssImportPage() {
  const { adminHref } = useTenantPaths();
  const [presets, setPresets] = useState<FeedPreset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("tv9-telugu");
  const [customUrl, setCustomUrl] = useState<string>("https://tv9telugu.com/feed");
  const [feedTitle, setFeedTitle] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "imported">("all");
  const [feedDescription, setFeedDescription] = useState<string>("");

  const [items, setItems] = useState<RssItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Categories & Settings
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [targetCategoryId, setTargetCategoryId] = useState<string>("auto");
  const [importStatus, setImportStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [importLanguage, setImportLanguage] = useState<"TELUGU" | "ENGLISH">("TELUGU");
  const [saveMedia, setSaveMedia] = useState<boolean>(true);
  const [extractWebArticle, setExtractWebArticle] = useState<boolean>(true);
  const [aiRewrite, setAiRewrite] = useState<boolean>(true);

  // Selection & Import state
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [singleImportingId, setSingleImportingId] = useState<string | null>(null);

  // Preview modal
  const [previewItem, setPreviewItem] = useState<RssItem | null>(null);

  // 1. Fetch Categories
  useEffect(() => {
    fetch("/api/categories")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCategories(data);
        }
      })
      .catch((err) => console.error("Failed to load categories:", err));
  }, []);

  const selectedCategory = useMemo(() => {
    if (targetCategoryId === "auto" || !targetCategoryId) return null;
    return categories.find((c) => c.id === targetCategoryId) || null;
  }, [categories, targetCategoryId]);

  // Handle changing an individual story's category
  const handleItemCategoryChange = (itemId: string, newCatId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const cat = categories.find((c) => c.id === newCatId);
        return {
          ...it,
          categoryId: newCatId,
          categoryName: cat?.name || it.categoryName,
          categorySlug: cat?.slug || it.categorySlug,
        };
      })
    );
  };

  // 2. Fetch Feed Data
  const loadFeed = useCallback(
    async (urlToFetch: string) => {
      const cleanUrl = urlToFetch.trim();
      if (!cleanUrl) return;

      setLoading(true);
      setError("");
      setSelectedItemIds(new Set());

      try {
        const res = await fetch(`/api/rss-import?url=${encodeURIComponent(cleanUrl)}`);
        const data = await res.json();

        if (!res.ok || !data.success) {
          throw new Error(data.error || "Failed to fetch and parse feed");
        }

        if (data.presets && Array.isArray(data.presets)) {
          setPresets(data.presets);
        }

        if (data.categories && Array.isArray(data.categories)) {
          setCategories(data.categories);
        }

        setFeedTitle(data.feed?.title || "RSS Feed");
        setFeedDescription(data.feed?.description || "");
        setItems(data.items || []);

        const availableCount = (data.items || []).filter((i: RssItem) => !i.alreadyImported).length;
        toast.success(`Loaded ${data.items?.length || 0} stories (${availableCount} new)`);
      } catch (err: any) {
        console.error("RSS fetch error:", err);
        setError(err.message || "Failed to parse feed. Verify the URL is valid XML/RSS.");
        toast.error(err.message || "Failed to load RSS feed");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Initial load
  useEffect(() => {
    loadFeed(customUrl);
  }, []);

  const handleSelectPreset = (preset: FeedPreset) => {
    setSelectedPresetId(preset.id);
    setCustomUrl(preset.url);
    if (preset.language.toLowerCase().includes("telugu")) {
      setImportLanguage("TELUGU");
    } else {
      setImportLanguage("ENGLISH");
    }

    // Automatically synchronize target category to match this preset,
    // or keep auto-detection for multi-category feeds (TV9, Sakshi, etc.)
    const isMultiCategoryFeed =
      preset.id.includes("tv9") ||
      preset.id.includes("sakshi") ||
      preset.id.includes("oneindia");

    if (isMultiCategoryFeed) {
      setTargetCategoryId("auto");
    } else if (categories.length > 0) {
      const match = categories.find((c) => {
        if (preset.categorySlug && c.slug.toLowerCase() === preset.categorySlug.toLowerCase()) return true;
        if (preset.category && c.name.toLowerCase() === preset.category.toLowerCase()) return true;
        if (preset.id.includes("cinema") && (c.slug === "entertainment" || c.name.includes("సినిమా"))) return true;
        if (preset.id.includes("politics") && (c.slug === "politics" || c.name.includes("రాజకీయ"))) return true;
        if (preset.id.includes("sports") && (c.slug === "sports" || c.name.includes("క్రీడ"))) return true;
        if (preset.id.includes("crime") && (c.slug === "crime" || c.name.includes("క్రైమ్"))) return true;
        if (preset.id.includes("business") && (c.slug === "business" || c.name.includes("బిజినెస్"))) return true;
        if (preset.id.includes("national") && (c.slug === "national" || c.name.includes("జాతీయం"))) return true;
        return false;
      });
      if (match) {
        setTargetCategoryId(match.id);
      } else {
        setTargetCategoryId("auto");
      }
    }

    loadFeed(preset.url);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedPresetId("");
    loadFeed(customUrl);
  };

  // Selection helpers
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === "new" && item.alreadyImported) return false;
      if (statusFilter === "imported" && !item.alreadyImported) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.summary || "").toLowerCase().includes(q) ||
        (item.categoryName || "").toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, statusFilter]);

  const selectableItems = useMemo(
    () => filteredItems.filter((item) => !item.alreadyImported),
    [filteredItems]
  );

  const toggleSelectItem = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedItemIds.size === selectableItems.length) {
      setSelectedItemIds(new Set());
    } else {
      setSelectedItemIds(new Set(selectableItems.map((i) => i.id)));
    }
  };

  // Perform Import
  const executeImport = async (itemsToImport: RssItem[]) => {
    if (itemsToImport.length === 0) return;

    try {
      const res = await fetch("/api/rss-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: itemsToImport,
          targetCategoryId: targetCategoryId === "auto" ? undefined : targetCategoryId,
          status: importStatus,
          saveMedia,
          extractWebArticle,
          language: importLanguage,
          aiRewrite,
        }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.error || "Failed to import selected stories");
      }

      toast.success(result.message || `Imported ${result.importedCount} articles!`);

      // Update local state to mark them as already imported
      const importedMap = new Map<string, { id: string; slug: string }>();
      for (const imp of result.imported || []) {
        importedMap.set(imp.link, { id: imp.id, slug: imp.slug });
      }

      setItems((prev) =>
        prev.map((item) => {
          const match = importedMap.get(item.link);
          if (match) {
            return {
              ...item,
              alreadyImported: true,
              importedContentId: match.id,
              importedSlug: match.slug,
            };
          }
          return item;
        })
      );

      // Clear imported items from selection
      setSelectedItemIds((prev) => {
        const next = new Set(prev);
        for (const item of itemsToImport) {
          next.delete(item.id);
        }
        return next;
      });

      if (previewItem && importedMap.has(previewItem.link)) {
        const match = importedMap.get(previewItem.link)!;
        setPreviewItem({
          ...previewItem,
          alreadyImported: true,
          importedContentId: match.id,
          importedSlug: match.slug,
        });
      }
    } catch (err: any) {
      console.error("Import error:", err);
      toast.error(err.message || "Failed to import stories");
    }
  };

  const handleImportSelected = async () => {
    const toImport = items.filter((i) => selectedItemIds.has(i.id) && !i.alreadyImported);
    if (toImport.length === 0) {
      toast.info("Please select at least one new story to import");
      return;
    }

    setIsImporting(true);
    await executeImport(toImport);
    setIsImporting(false);
  };

  const handleImportSingle = async (item: RssItem) => {
    setSingleImportingId(item.id);
    await executeImport([item]);
    setSingleImportingId(null);
  };

  const alreadyImportedCount = items.filter((i) => i.alreadyImported).length;
  const newAvailableCount = items.length - alreadyImportedCount;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f3f4f6" }}>
      <main className="admin-main">
        <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400">
              <Rss className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">RSS & Media Wire Importer</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Import Telugu & national stories with their attached media files directly into your CMS catalogue.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadFeed(customUrl)}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Feed
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={adminHref("/admin/content")} className="gap-2">
              <Layers className="h-4 w-4" />
              Content Catalogue
            </Link>
          </Button>
        </div>
      </div>

      {/* Preset Feeds Chips */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          <span>Popular Telugu & Regional Wire Presets</span>
          <span>{presets.length} Presets</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const isSelected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${isSelected
                    ? "bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/20"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/50"
                  }`}
              >
                <Rss className="h-3 w-3" />
                <span>{preset.name}</span>
                <span className="opacity-60 text-[10px]">({preset.language})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom URL Input Bar */}
      <form onSubmit={handleCustomSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="Enter custom RSS or Atom feed URL (e.g. https://.../feed.xml)"
            required
            className="w-full h-10 pl-9 pr-4 rounded-md border border-input bg-background text-sm shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <Button type="submit" disabled={loading} className="gap-2 shrink-0">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Fetch Feed
        </Button>
      </form>

      {/* Settings & Import Controls Bar */}
      <div className="rounded-xl border border-border/60 bg-card p-4 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border/40 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Import Settings & Routing</h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {newAvailableCount} Ready
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-muted-foreground" />
              {alreadyImportedCount} In CMS
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {/* Target Category */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Category Mode (Import Routing)</label>
            <select
              value={targetCategoryId}
              onChange={(e) => setTargetCategoryId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="auto">🎯 Auto-detect category for each story (Recommended)</option>
              <optgroup label="Or Force All Stories to One Category">
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} {cat.nameEn ? `(${cat.nameEn})` : `(${cat.slug})`}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Import Status */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Initial Status</label>
            <select
              value={importStatus}
              onChange={(e) => setImportStatus(e.target.value as any)}
              className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="DRAFT">Draft (Recommended for Editorial Review)</option>
              <option value="PUBLISHED">Published (Instant Live)</option>
            </select>
          </div>

          {/* Language */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Story Language</label>
            <select
              value={importLanguage}
              onChange={(e) => setImportLanguage(e.target.value as any)}
              className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="TELUGU">Telugu (తెలుగు)</option>
              <option value="ENGLISH">English</option>
            </select>
          </div>

          {/* Media & Web scraping toggles */}
          <div className="flex flex-col justify-end space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <input
                type="checkbox"
                checked={aiRewrite}
                onChange={(e) => setAiRewrite(e.target.checked)}
                className="h-4 w-4 rounded border-emerald-500 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-emerald-500" />
                AI Content Rewriter (AdSense Originality Safe)
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={saveMedia}
                onChange={(e) => setSaveMedia(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <span className="font-medium">Download & Re-host Media</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={extractWebArticle}
                onChange={(e) => setExtractWebArticle(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <span className="font-medium">Web Extract Full Body & High-Res</span>
            </label>
          </div>
        </div>

        {/* Bulk Action Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border/40">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSelectAll}
              disabled={selectableItems.length === 0}
              className="gap-2 text-xs h-8"
            >
              {selectedItemIds.size > 0 && selectedItemIds.size === selectableItems.length ? (
                <>
                  <Square className="h-3.5 w-3.5" /> Deselect All
                </>
              ) : (
                <>
                  <CheckSquare className="h-3.5 w-3.5" /> Select All ({selectableItems.length})
                </>
              )}
            </Button>
            <span className="text-xs text-muted-foreground">
              {selectedItemIds.size} of {selectableItems.length} selected
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleImportSelected}
            disabled={selectedItemIds.size === 0 || isImporting}
            className="w-full sm:w-auto gap-2 h-8"
          >
            {isImporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                {targetCategoryId === "auto" || !selectedCategory
                  ? `Import Selected (${selectedItemIds.size}) to Same Categories`
                  : `Import Selected (${selectedItemIds.size}) to ${selectedCategory.name}`}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Feed Information & Quick Filter Bar */}
      {items.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 shadow-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: "all", label: `All (${items.length})` },
                { id: "new", label: `Ready (${newAvailableCount})` },
                { id: "imported", label: `In CMS (${alreadyImportedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
            {feedTitle && (
              <span className="text-xs text-muted-foreground truncate max-w-sm ml-2">
                <strong className="text-foreground">{feedTitle}</strong>
              </span>
            )}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter stories by headline or topic..."
              className="w-full h-8 pl-8 pr-3 rounded-md border border-input bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-border/50 bg-card p-4 space-y-3 animate-pulse"
            >
              <div className="h-44 bg-muted/70 rounded-lg w-full" />
              <div className="h-4 bg-muted/70 rounded w-3/4" />
              <div className="h-3 bg-muted/50 rounded w-full" />
              <div className="h-3 bg-muted/50 rounded w-5/6" />
              <div className="h-8 bg-muted/40 rounded w-full mt-4" />
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center space-y-3">
          <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
          <h3 className="font-semibold text-destructive">Feed Error</h3>
          <p className="text-sm text-destructive/90 max-w-lg mx-auto">{error}</p>
          <Button variant="outline" size="sm" onClick={() => loadFeed(customUrl)}>
            Try Again
          </Button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-border/80 p-12 text-center space-y-3">
          <Rss className="h-10 w-10 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-semibold">No stories found</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            The requested feed did not return any items. Try another preset or verify the feed URL.
          </p>
        </div>
      )}

      {/* Stories Grid */}
      {!loading && !error && filteredItems.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const isSelected = selectedItemIds.has(item.id);
            const isImportingThis = singleImportingId === item.id;
            const hasMedia = !!item.imageUrl || (item.mediaFiles && item.mediaFiles.length > 0);

            return (
              <div
                key={item.id}
                className={`group relative rounded-xl border transition-all flex flex-col bg-card overflow-hidden shadow-sm hover:shadow-md ${item.alreadyImported
                    ? "border-border/40 opacity-75 bg-muted/20"
                    : isSelected
                      ? "border-primary ring-2 ring-primary/20 bg-card"
                      : "border-border/60 hover:border-border"
                  }`}
              >
                {/* Image / Thumbnail Container */}
                <div className="relative aspect-video w-full bg-muted/40 overflow-hidden">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground/50 bg-gradient-to-br from-muted/30 to-muted/70 p-4">
                      <ImageIcon className="h-10 w-10 mb-1 stroke-1" />
                      <span className="text-[11px] font-medium">Text Only Story</span>
                    </div>
                  )}

                  {/* Top Overlay Badges */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                    {/* Checkbox badge */}
                    <div className="pointer-events-auto">
                      {!item.alreadyImported ? (
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item.id)}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border shadow-sm transition-all ${isSelected
                              ? "bg-primary border-primary text-primary-foreground"
                              : "bg-background/90 backdrop-blur-sm border-border/80 text-transparent hover:text-muted-foreground"
                            }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <Badge variant="secondary" className="bg-background/95 backdrop-blur-sm text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" /> In CMS
                        </Badge>
                      )}
                    </div>

                    {/* Media indicator badge */}
                    {hasMedia && (
                      <Badge variant="secondary" className="bg-background/90 backdrop-blur-sm text-[10px] gap-1 shadow-sm font-normal">
                        <ImageIcon className="h-3 w-3 text-orange-500" />
                        {item.mediaFiles?.length > 1 ? `${item.mediaFiles.length} media` : "Media"}
                      </Badge>
                    )}
                  </div>

                  {/* Target category chip at bottom left of image */}
                  {(() => {
                    const itemCat = categories.find((c) => c.id === item.categoryId) || selectedCategory || (item.categoryName ? { id: item.categoryId || "", name: item.categoryName, slug: item.categorySlug || "" } : null);
                    if (!itemCat) return null;
                    return (
                      <div className="absolute bottom-2 left-2 pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-[10px] font-semibold text-white shadow-sm border border-white/10">
                          <Layers className="h-2.5 w-2.5 text-primary" />
                          {itemCat.name}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {/* Content Details */}
                <div className="p-4 flex flex-col flex-1 justify-between space-y-3">
                  <div className="space-y-2">
                    {/* Timestamp & Category selector */}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground gap-2">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "Recent"}
                      </span>
                      {categories.length > 0 && (
                        <select
                          value={item.categoryId || (targetCategoryId !== "auto" ? targetCategoryId : "")}
                          onChange={(e) => handleItemCategoryChange(item.id, e.target.value)}
                          aria-label={`Category for ${item.title}`}
                          className="h-6 text-[10px] font-semibold rounded-md border border-primary/30 bg-primary/5 text-primary px-1.5 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[130px] truncate"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} {c.nameEn ? `(${c.nameEn})` : `(${c.slug})`}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Headline */}
                    <h3 className="font-semibold text-sm line-clamp-2 leading-snug group-hover:text-primary transition-colors">
                      {item.title}
                    </h3>

                    {/* Excerpt */}
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {item.summary || "No summary available in feed."}
                    </p>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setPreviewItem(item)}
                        className="h-8 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </Button>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                        title="Open original story"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>

                    <div>
                      {item.alreadyImported ? (
                        <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                          <Link href={adminHref(`/admin/content/${item.importedContentId || ""}`)}>
                            Edit in CMS <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleImportSingle(item)}
                          disabled={isImportingThis || isImporting}
                          className="h-8 text-xs gap-1.5 hover:bg-primary hover:text-primary-foreground"
                        >
                          {isImportingThis ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          Import to {(() => {
                            const c = categories.find((cat) => cat.id === item.categoryId) || selectedCategory || (item.categoryName ? { name: item.categoryName } : null);
                            return c?.name || "CMS";
                          })()}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Story Preview Dialog */}
      <Dialog open={!!previewItem} onOpenChange={(open) => !open && setPreviewItem(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {previewItem && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  {(() => {
                    const cat = categories.find((c) => c.id === previewItem.categoryId) || selectedCategory || (previewItem.categoryName ? { name: previewItem.categoryName } : null);
                    return cat ? (
                      <Badge variant="outline" className="text-xs border-primary/30 text-primary bg-primary/5">
                        {cat.name}
                      </Badge>
                    ) : null;
                  })()}
                  {previewItem.publishedAt && (
                    <span className="text-xs text-muted-foreground">
                      {new Date(previewItem.publishedAt).toLocaleString()}
                    </span>
                  )}
                  {previewItem.alreadyImported && (
                    <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 text-xs gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Already in CMS
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-lg font-bold leading-snug">
                  {previewItem.title}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="text-xs text-muted-foreground flex items-center justify-between pt-1">
                    <span>
                      Category:{" "}
                      <strong className="text-foreground">
                        {categories.find((c) => c.id === previewItem.categoryId)?.name || selectedCategory?.name || previewItem.categoryName || "News"}
                      </strong>
                    </span>
                    <a
                      href={previewItem.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px]"
                    >
                      Original Wire Story <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </DialogDescription>
              </DialogHeader>

              {/* Preview Image */}
              {previewItem.imageUrl && (
                <div className="rounded-lg overflow-hidden border border-border/60 aspect-video w-full bg-muted/40 my-2">
                  <img
                    src={previewItem.imageUrl}
                    alt={previewItem.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              {/* Detected Media Files Gallery */}
              {previewItem.mediaFiles && previewItem.mediaFiles.length > 0 && (
                <div className="space-y-1.5 my-2">
                  <div className="text-xs font-semibold flex items-center gap-1 text-muted-foreground">
                    <ImageIcon className="h-3.5 w-3.5" /> Detected Media Files ({previewItem.mediaFiles.length})
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {previewItem.mediaFiles.map((m, idx) => (
                      <a
                        key={idx}
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block h-16 w-24 rounded border border-border shrink-0 overflow-hidden bg-muted relative group"
                      >
                        <img src={m.url} alt={m.title || "Media attachment"} className="h-full w-full object-cover" />
                        <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px]">
                          View
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Story Excerpt / Content Body */}
              <div className="space-y-2 py-2">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Story Content Preview
                </div>
                <div className="text-sm leading-relaxed space-y-2 text-foreground/90 max-h-60 overflow-y-auto p-3 rounded-lg bg-muted/30 border border-border/40">
                  {previewItem.content ? (
                    <div
                      dangerouslySetInnerHTML={{
                        __html: sanitizeClientPreviewHtml(
                          previewItem.content
                            .replace(/<p[^>]*class=["']rss-source-credit["'][^>]*>[\s\S]*?<\/p>/gi, "")
                            .replace(/<p[^>]*>\s*<em>\s*Source:[\s\S]*?<\/em>\s*<\/p>/gi, "")
                            .replace(/<p[^>]*>\s*Source:\s*<a[\s\S]*?<\/p>/gi, "")
                        ),
                      }}
                      className="prose prose-sm dark:prose-invert max-w-none"
                    />
                  ) : (
                    <p>{previewItem.summary || "No body content available in feed."}</p>
                  )}
                </div>
              </div>

              <DialogFooter className="flex sm:justify-between items-center gap-2 pt-3 border-t border-border/40">
                <div className="text-xs text-muted-foreground">
                  {saveMedia ? "✓ Media will be uploaded to storage" : "Media hotlinking preserved"}
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setPreviewItem(null)}>
                    Close
                  </Button>
                  {!previewItem.alreadyImported ? (
                    <Button
                      onClick={() => {
                        handleImportSingle(previewItem);
                      }}
                      disabled={singleImportingId === previewItem.id}
                      className="gap-2"
                    >
                      {singleImportingId === previewItem.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Import to {categories.find((c) => c.id === previewItem.categoryId)?.name || selectedCategory?.name || previewItem.categoryName || "Category"}
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href={adminHref(`/admin/content/${previewItem.importedContentId || ""}`)}>
                        Open in CMS
                      </Link>
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
        </div>
      </main>
    </div>
  );
}
