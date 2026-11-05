"use client";

import { openLiveTV } from "./live-tv-player";
import { Radio } from "lucide-react";

export function LiveTVTrigger({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openLiveTV()}
      className={`masthead-tile flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/20 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/30 dark:border-red-500/40 dark:text-red-400 transition-colors cursor-pointer ${className}`}
      aria-label="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
      title="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
      </span>
      <Radio className="size-3.5" />
      <span className="text-[11px] font-bold tracking-tight">LIVE TV</span>
    </button>
  );
}

