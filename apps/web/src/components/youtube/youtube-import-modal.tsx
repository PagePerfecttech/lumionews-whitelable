"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTenantPaths } from "@/lib/use-tenant-paths";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  Loader2,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Video,
  Film,
  Layers,
  ArrowRight,
} from "lucide-react";
import type { YouTubeItemPreview } from "@/lib/youtube-importer";

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

interface YoutubeImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

interface ChannelData {
  channelTitle: string;
  channelAvatar?: string;
  channelUrl: string;
  items: YouTubeItemPreview[];
  videoCount: number;
  shortsCount: number;
}

export function YoutubeImportModal({
  open,
  onOpenChange,
  onSuccess,
}: YoutubeImportModalProps) {
  const router = useRouter();
  const { adminHref } = useTenantPaths();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [publishNow, setPublishNow] = useState(false);
  const [contentType, setContentType] = useState<"VIDEO" | "ARTICLE">("VIDEO");

  // Single video preview
  const [singlePreview, setSinglePreview] = useState<YouTubeItemPreview | null>(null);

  // Channel preview
  const [channelPreview, setChannelPreview] = useState<ChannelData | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [channelTab, setChannelTab] = useState<"all" | "videos" | "shorts">("all");

  // Categories for dropdown
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [targetCategoryId, setTargetCategoryId] = useState<string>("");

  // Result state
  const [importResult, setImportResult] = useState<{
    count: number;
    message: string;
    editUrl?: string;
  } | null>(null);

  // Fetch active categories
  useEffect(() => {
    if (!open) return;
    fetch("/api/categories")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCategories(data);
          const videoCat = data.find(
            (c: any) => c.slug === "videos" || c.name === "వీడియోలు" || c.nameEn === "Videos"
          );
          if (videoCat) setTargetCategoryId(videoCat.id);
          else if (data.length > 0) setTargetCategoryId(data[0].id);
        }
      })
      .catch(() => {});
  }, [open]);

  // Debounced auto-inspect on URL paste or edit
  useEffect(() => {
    const trimmed = url.trim();
    if (!trimmed || trimmed.length < 4) {
      setSinglePreview(null);
      setChannelPreview(null);
      return;
    }

    const timer = setTimeout(async () => {
      setInspecting(true);
      try {
        const res = await fetch(`/api/youtube/import?url=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (res.ok) {
          if (data.kind === "video" && data.item) {
            setSinglePreview(data.item);
            setChannelPreview(null);
          } else if (data.kind === "channel" && Array.isArray(data.items)) {
            setChannelPreview(data);
            setSinglePreview(null);
            // Select all items by default for channel
            setSelectedIds(new Set(data.items.map((i: YouTubeItemPreview) => i.videoId)));
          }
        } else {
          setSinglePreview(null);
          setChannelPreview(null);
        }
      } catch {
        setSinglePreview(null);
        setChannelPreview(null);
      } finally {
        setInspecting(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [url]);

  const handleReset = () => {
    setUrl("");
    setSinglePreview(null);
    setChannelPreview(null);
    setSelectedIds(new Set());
    setImportResult(null);
    setLoading(false);
  };

  // Import single video
  const handleImportSingle = async () => {
    if (!singlePreview) return;
    setLoading(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: singlePreview.url,
          status: publishNow ? "PUBLISHED" : "DRAFT",
          type: contentType,
          categoryId: targetCategoryId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to import video");

      toast.success(data.message || "Video imported successfully!");
      setImportResult({
        count: 1,
        message: data.message,
        editUrl: data.editUrl,
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to import video");
    } finally {
      setLoading(false);
    }
  };

  // Import batch channel videos & shorts
  const handleImportChannel = async () => {
    if (!channelPreview || selectedIds.size === 0) {
      toast.error("Please select at least one video to import");
      return;
    }

    const itemsToImport = channelPreview.items.filter((i) => selectedIds.has(i.videoId));
    setLoading(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: itemsToImport,
          status: publishNow ? "PUBLISHED" : "DRAFT",
          type: contentType,
          categoryId: targetCategoryId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to import channel items");

      toast.success(data.message || `Imported ${itemsToImport.length} items!`);
      setImportResult({
        count: data.importedCount || itemsToImport.length,
        message: data.message,
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to import channel videos");
    } finally {
      setLoading(false);
    }
  };

  const filteredChannelItems = (channelPreview?.items || []).filter((item) => {
    if (channelTab === "videos") return !item.isShort;
    if (channelTab === "shorts") return item.isShort;
    return true;
  });

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      const newSet = new Set(selectedIds);
      filteredChannelItems.forEach((i) => newSet.add(i.videoId));
      setSelectedIds(newSet);
    } else {
      const newSet = new Set(selectedIds);
      filteredChannelItems.forEach((i) => newSet.delete(i.videoId));
      setSelectedIds(newSet);
    }
  };

  const toggleItem = (videoId: string) => {
    const next = new Set(selectedIds);
    if (next.has(videoId)) next.delete(videoId);
    else next.add(videoId);
    setSelectedIds(next);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleReset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col overflow-hidden p-6">
        <DialogHeader className="shrink-0 pb-2 border-b">
          <div className="flex items-center gap-2 text-red-600">
            <YoutubeIcon className="size-6" />
            <DialogTitle className="text-xl">Import YouTube Videos & Shorts</DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Paste any YouTube video link, shorts link, or channel handle (e.g.{" "}
            <span className="font-mono text-foreground">@ChannelName</span> or{" "}
            <span className="font-mono text-foreground">https://youtube.com/@...</span>) to batch import.
          </DialogDescription>
        </DialogHeader>

        {importResult ? (
          <div className="space-y-4 py-8 text-center my-auto">
            <div className="size-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-9" />
            </div>
            <div>
              <h4 className="font-bold text-lg text-foreground">Import Complete!</h4>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{importResult.message}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-3">
              <Button variant="outline" onClick={handleReset}>
                Import More
              </Button>
              {importResult.editUrl ? (
                <Button
                  className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                  onClick={() => {
                    onOpenChange(false);
                    router.push(adminHref(importResult.editUrl!));
                  }}
                >
                  Edit in CMS <ExternalLink className="size-4" />
                </Button>
              ) : (
                <Button
                  className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                  onClick={() => {
                    onOpenChange(false);
                    router.push(adminHref("/admin/content"));
                  }}
                >
                  View Content List <ArrowRight className="size-4" />
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-4 py-3 pr-1">
            {/* Input Bar */}
            <div className="space-y-1.5">
              <Label htmlFor="yt-url" className="text-xs font-semibold">
                YouTube URL, Shorts, or Channel Handle
              </Label>
              <div className="relative">
                <Input
                  id="yt-url"
                  placeholder="e.g. https://youtube.com/@ChannelName or https://youtu.be/..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="pr-10 text-xs sm:text-sm"
                  autoFocus
                />
                {inspecting && (
                  <div className="absolute right-3 top-2.5">
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            </div>

            {/* Target Category & Initial Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-muted/40 rounded-xl border border-muted text-xs">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-muted-foreground">Target Category</Label>
                <select
                  value={targetCategoryId}
                  onChange={(e) => setTargetCategoryId(e.target.value)}
                  className="w-full bg-background border border-input rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-muted-foreground">Publication Status</Label>
                <div className="grid grid-cols-2 gap-1.5 bg-background p-1 rounded-md border text-xs">
                  <button
                    type="button"
                    onClick={() => setPublishNow(false)}
                    className={`py-1 rounded font-medium transition-all ${
                      !publishNow ? "bg-muted text-foreground font-bold shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setPublishNow(true)}
                    className={`py-1 rounded font-medium transition-all ${
                      publishNow ? "bg-emerald-600 text-white font-bold shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Publish
                  </button>
                </div>
              </div>
            </div>

            {/* CHANNEL PREVIEW MODE */}
            {channelPreview && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between p-3 rounded-xl border bg-card">
                  <div className="flex items-center gap-3">
                    {channelPreview.channelAvatar ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={channelPreview.channelAvatar}
                        alt={channelPreview.channelTitle}
                        className="size-11 rounded-full object-cover border"
                      />
                    ) : (
                      <div className="size-11 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold">
                        YT
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                        {channelPreview.channelTitle}
                        <Badge variant="outline" className="text-[10px] font-normal">
                          Channel
                        </Badge>
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {channelPreview.items.length} uploads detected ({channelPreview.videoCount} videos,{" "}
                        {channelPreview.shortsCount} shorts)
                      </p>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    className="bg-red-600 hover:bg-red-700 text-white gap-1.5 font-bold"
                    disabled={loading || selectedIds.size === 0}
                    onClick={handleImportChannel}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      <>Import Selected ({selectedIds.size})</>
                    )}
                  </Button>
                </div>

                {/* Filter Tabs & Select All */}
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setChannelTab("all")}
                      className={`px-2.5 py-1 rounded-full font-medium transition-all ${
                        channelTab === "all" ? "bg-red-600 text-white" : "bg-muted text-muted-foreground hover:bg-muted/80"
                      }`}
                    >
                      <Layers className="size-3 inline mr-1" />
                      All ({channelPreview.items.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannelTab("videos")}
                      className={`px-2.5 py-1 rounded-full font-medium transition-all ${
                        channelTab === "videos" ? "bg-red-600 text-white" : "bg-muted text-muted-foreground hover:bg-muted/80"
                      }`}
                    >
                      <Video className="size-3 inline mr-1" />
                      Videos ({channelPreview.videoCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannelTab("shorts")}
                      className={`px-2.5 py-1 rounded-full font-medium transition-all ${
                        channelTab === "shorts" ? "bg-red-600 text-white" : "bg-muted text-muted-foreground hover:bg-muted/80"
                      }`}
                    >
                      <Film className="size-3 inline mr-1" />
                      Shorts ({channelPreview.shortsCount})
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <Checkbox
                      id="select-all"
                      checked={
                        filteredChannelItems.length > 0 &&
                        filteredChannelItems.every((i) => selectedIds.has(i.videoId))
                      }
                      onCheckedChange={(c) => toggleSelectAll(Boolean(c))}
                    />
                    <label htmlFor="select-all" className="cursor-pointer font-medium text-muted-foreground">
                      Select visible
                    </label>
                  </div>
                </div>

                {/* Grid / List of items */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {filteredChannelItems.map((item) => {
                    const isSelected = selectedIds.has(item.videoId);
                    return (
                      <div
                        key={item.videoId}
                        onClick={() => toggleItem(item.videoId)}
                        className={`flex gap-2.5 p-2 rounded-lg border text-left cursor-pointer transition-all ${
                          isSelected
                            ? "border-red-500 bg-red-50/40 dark:bg-red-950/20"
                            : "border-border hover:border-muted-foreground/40 bg-card"
                        }`}
                      >
                        <div className="relative shrink-0 w-24 h-16 rounded overflow-hidden bg-black">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-1 left-1">
                            <Checkbox checked={isSelected} />
                          </div>
                          {item.isShort && (
                            <Badge className="absolute bottom-1 right-1 text-[9px] px-1 py-0 bg-red-600 text-white font-bold uppercase">
                              Shorts
                            </Badge>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                          <p className="text-xs font-semibold leading-snug line-clamp-2 text-foreground">
                            {item.title}
                          </p>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ID: {item.videoId}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SINGLE VIDEO PREVIEW MODE */}
            {singlePreview && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                  <Sparkles className="size-3.5" />
                  <span>Auto-Detected Video</span>
                </div>
                <div className="flex gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={singlePreview.thumbnail}
                    alt={singlePreview.title}
                    className="w-32 h-20 object-cover rounded-lg border shadow-sm bg-black shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-xs sm:text-sm text-foreground line-clamp-2 leading-snug">
                      {singlePreview.title}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        ID: {singlePreview.videoId}
                      </Badge>
                      {singlePreview.isShort && (
                        <Badge className="text-[10px] bg-red-600 text-white font-bold">
                          Shorts
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    className="bg-red-600 hover:bg-red-700 text-white gap-1.5 font-bold"
                    disabled={loading}
                    onClick={handleImportSingle}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      <>Import to CMS</>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
