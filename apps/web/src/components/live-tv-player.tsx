"use client";

import { useState, useEffect } from "react";
import { X, Minimize2, Maximize2, Radio } from "lucide-react";

interface LiveTVPlayerProps {
  initialVideoId?: string;
  channelTitle?: string;
}

export function extractYouTubeId(urlOrId?: string): string {
  if (!urlOrId) return "";
  const cleaned = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(cleaned)) return cleaned;
  const shortMatch = cleaned.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];
  const longMatch = cleaned.match(/[?&]v=([a-zA-Z0-9_-]{11})|\/live\/([a-zA-Z0-9_-]{11})|\/embed\/([a-zA-Z0-9_-]{11})/);
  if (longMatch) return longMatch[1] || longMatch[2] || longMatch[3];
  return cleaned;
}

export function LiveTVPlayer({
  initialVideoId = "",
  channelTitle = "ప్రత్యక్ష ప్రసారం | 24x7 Live TV",
}: LiveTVPlayerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const parsedInitialId = extractYouTubeId(initialVideoId) || "5qap5aO4i9A";
  const [videoId, setVideoId] = useState(parsedInitialId);

  useEffect(() => {
    if (initialVideoId) {
      const extracted = extractYouTubeId(initialVideoId);
      if (extracted) setVideoId(extracted);
    }
  }, [initialVideoId]);

  useEffect(() => {
    const handleOpen = (e: CustomEvent<{ videoId?: string }>) => {
      if (e.detail?.videoId) {
        const extracted = extractYouTubeId(e.detail.videoId);
        setVideoId(extracted || e.detail.videoId);
      }
      setIsOpen(true);
      setIsMinimized(false);
    };

    window.addEventListener("open-live-tv" as any, handleOpen as any);
    return () => {
      window.removeEventListener("open-live-tv" as any, handleOpen as any);
    };
  }, []);

  if (!isOpen) return null;

  if (isMinimized) {
    return (
      <div className="fixed bottom-16 right-4 md:bottom-6 md:right-6 z-50 animate-in fade-in slide-in-from-bottom-3 duration-200">
        <button
          onClick={() => setIsMinimized(false)}
          className="flex items-center gap-2.5 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-full shadow-2xl border-2 border-white/20 transition-all transform hover:scale-105 cursor-pointer font-bold text-xs"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
          </span>
          <span>🔴 LIVE TV</span>
          <Maximize2 className="size-3.5 opacity-80" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-16 right-4 md:bottom-6 md:right-6 z-50 w-[320px] sm:w-[380px] bg-slate-950 text-white rounded-xl shadow-2xl border border-white/10 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      {/* Mini-player Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-900 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
          </span>
          <Radio className="size-3.5 text-red-500 shrink-0" />
          <span className="text-xs font-semibold truncate text-slate-100">
            {channelTitle}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setIsMinimized(true)}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="కనిష్టీకరించు (Minimize)"
            aria-label="Minimize Live TV"
          >
            <Minimize2 className="size-3.5" />
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-white/10 transition-colors"
            title="మూసివేయి (Close)"
            aria-label="Close Live TV"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Video Iframe */}
      <div className="relative aspect-video w-full bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&modestbranding=1&rel=0`}
          title="Live TV Stream"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="w-full h-full border-0"
        />
      </div>

      {/* Footer bar */}
      <div className="px-3 py-1.5 bg-slate-900/90 text-[11px] text-slate-400 flex items-center justify-between">
        <span className="text-[10px] text-red-400 font-bold tracking-wider">● LIVE STREAM</span>
        <button
          onClick={() => {
            const url = `https://www.youtube.com/watch?v=${videoId}`;
            window.open(url, "_blank");
          }}
          className="text-white hover:underline text-[10px]"
        >
          YouTube లో చూడండి &rarr;
        </button>
      </div>
    </div>
  );
}

export function openLiveTV(videoId?: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("open-live-tv", {
        detail: { videoId },
      })
    );
  }
}

