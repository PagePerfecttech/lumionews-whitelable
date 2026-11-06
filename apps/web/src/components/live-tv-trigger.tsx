"use client";

import { openLiveTV } from "./live-tv-player";
import { Radio } from "lucide-react";

interface LiveTVTriggerProps {
  className?: string;
  variant?: "badge" | "masthead" | "drawer";
  onClickExtra?: () => void;
}

export function LiveTVTrigger({
  className = "",
  variant = "badge",
  onClickExtra,
}: LiveTVTriggerProps) {
  const handleClick = () => {
    openLiveTV();
    if (onClickExtra) onClickExtra();
  };

  if (variant === "drawer") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`flex flex-col items-center gap-1 p-2 rounded-lg cursor-pointer transition-transform hover:scale-105 border-0 ${className}`}
        style={{ background: "#fef2f2" }}
        aria-label="Live TV"
      >
        <div className="relative flex items-center justify-center">
          <span className="relative flex h-2 w-2 absolute -top-0.5 -right-1">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
          </span>
          <Radio className="w-5 h-5 text-red-600" />
        </div>
        <span className="text-[10px] font-bold text-red-600">Live TV</span>
      </button>
    );
  }

  if (variant === "masthead") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`masthead-tile flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer shadow-sm ${className}`}
        aria-label="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
        title="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
        </span>
        <Radio className="size-3.5 text-white" />
        <span className="text-[11px] font-bold tracking-tight text-white">LIVE TV</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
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

