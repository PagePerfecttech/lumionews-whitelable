"use client";

import { extractYouTubeId, openLiveTV } from "./live-tv-player";
import { Radio, ExternalLink, Maximize2 } from "lucide-react";

interface LiveTVBannerProps {
  videoId?: string;
  title?: string;
}

export function LiveTVBanner({
  videoId = "5qap5aO4i9A",
  title = "ప్రత్యక్ష ప్రసారం | 24x7 Live TV News",
}: LiveTVBannerProps) {
  const cleanId = extractYouTubeId(videoId) || "5qap5aO4i9A";

  return (
    <section className="w-full bg-slate-950 text-white border-y border-red-600/30 py-3 px-4 mb-4">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
            </span>
            <span className="bg-red-600 text-white text-[11px] font-black px-2 py-0.5 rounded tracking-wider flex items-center gap-1">
              <Radio className="size-3" />
              LIVE TV
            </span>
            <h2 className="text-xs sm:text-sm font-bold text-white truncate max-w-md">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openLiveTV(cleanId)}
              className="text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded transition-colors"
              title="Open in floating picture-in-picture player"
            >
              <Maximize2 className="size-3 text-red-400" />
              <span>Pop-up Player</span>
            </button>
            <a
              href={`https://www.youtube.com/watch?v=${cleanId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-slate-400 hover:text-white hidden sm:flex items-center gap-1"
            >
              <ExternalLink className="size-3" />
              <span>YouTube</span>
            </a>
          </div>
        </div>

        {/* 16:9 Broadcast Container */}
        <div className="relative aspect-video max-w-4xl mx-auto rounded-lg overflow-hidden bg-black shadow-2xl border border-white/10">
          <iframe
            src={`https://www.youtube.com/embed/${cleanId}?autoplay=1&mute=1&playsinline=1&modestbranding=1&rel=0`}
            title="Live TV Broadcast"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </section>
  );
}

