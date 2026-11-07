"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, CheckCircle2, ExternalLink, Sparkles } from "lucide-react";

function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  );
}

interface YoutubeImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const YT_REGEX = /(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

export function YoutubeImportModal({
  open,
  onOpenChange,
  onSuccess,
}: YoutubeImportModalProps) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [publishNow, setPublishNow] = useState(false);
  const [contentType, setContentType] = useState<"VIDEO" | "ARTICLE">("VIDEO");
  const [preview, setPreview] = useState<{ title: string; thumbnail: string; videoId: string } | null>(null);
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [importResult, setImportResult] = useState<{
    contentId: string;
    title: string;
    editUrl: string;
  } | null>(null);

  // Auto-detect YouTube URL and fetch live preview
  const handleUrlChange = async (val: string) => {
    setUrl(val);
    const match = val.match(YT_REGEX);
    if (match && match[1]) {
      const videoId = match[1];
      setFetchingPreview(true);
      try {
        const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
        if (res.ok) {
          const data = await res.json();
          setPreview({
            title: data.title || "YouTube Video",
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            videoId,
          });
        }
      } catch {
        // fallback
        setPreview({
          title: "YouTube Video",
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          videoId,
        });
      } finally {
        setFetchingPreview(false);
      }
    } else {
      setPreview(null);
    }
  };

  const handleImport = async () => {
    if (!url.trim()) {
      toast.error("Please enter a YouTube video URL");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          status: publishNow ? "PUBLISHED" : "DRAFT",
          type: contentType,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to import video");
      }

      toast.success(data.message || "Video imported successfully!");
      setImportResult({
        contentId: data.contentId,
        title: data.title || preview?.title || "Imported Video",
        editUrl: data.editUrl,
      });

      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to import YouTube video");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setUrl("");
    setPreview(null);
    setImportResult(null);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleReset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-red-600">
            <YoutubeIcon className="size-6" />
            <DialogTitle className="text-xl">Import YouTube Video / Shorts</DialogTitle>
          </div>
          <DialogDescription>
            Paste any YouTube URL or Shorts link to auto-fetch video title, HD thumbnail, and create a CMS post.
          </DialogDescription>
        </DialogHeader>

        {importResult ? (
          <div className="space-y-4 py-4 text-center">
            <div className="size-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-8" />
            </div>
            <div>
              <h4 className="font-bold text-base text-foreground">Video Imported Successfully!</h4>
              <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{importResult.title}</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={handleReset}
              >
                Import Another
              </Button>
              <Button
                className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                onClick={() => {
                  onOpenChange(false);
                  router.push(importResult.editUrl);
                }}
              >
                Edit in CMS <ExternalLink className="size-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="yt-url" className="text-xs font-semibold">
                YouTube URL or Shorts Link
              </Label>
              <div className="relative">
                <Input
                  id="yt-url"
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  value={url}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  className="pr-10"
                />
                {fetchingPreview && (
                  <div className="absolute right-3 top-2.5">
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            </div>

            {/* Live Preview Card */}
            {preview && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                  <Sparkles className="size-3.5" />
                  <span>Auto-Detected Metadata</span>
                </div>
                <div className="flex gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview.thumbnail}
                    alt={preview.title}
                    className="w-28 h-18 object-cover rounded-lg border shadow-sm bg-black shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-foreground line-clamp-2 leading-snug">
                      {preview.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                      ID: {preview.videoId}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Import As</Label>
                <div className="grid grid-cols-2 gap-1.5 bg-muted p-1 rounded-lg text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setContentType("VIDEO")}
                    className={`py-1.5 rounded transition-all cursor-pointer ${
                      contentType === "VIDEO" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentType("ARTICLE")}
                    className={`py-1.5 rounded transition-all cursor-pointer ${
                      contentType === "ARTICLE" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Article
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Initial Status</Label>
                <div className="grid grid-cols-2 gap-1.5 bg-muted p-1 rounded-lg text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setPublishNow(false)}
                    className={`py-1.5 rounded transition-all cursor-pointer ${
                      !publishNow ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setPublishNow(true)}
                    className={`py-1.5 rounded transition-all cursor-pointer ${
                      publishNow ? "bg-background text-emerald-600 font-bold shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    Publish
                  </button>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                onClick={handleImport}
                disabled={loading || !url.trim()}
                className="bg-red-600 hover:bg-red-700 text-white gap-2 font-semibold"
              >
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <YoutubeIcon className="size-4" />
                    Import Video
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

