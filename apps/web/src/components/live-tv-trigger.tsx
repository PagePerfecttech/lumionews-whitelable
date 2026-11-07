"use client";

import { openLiveTV } from "./live-tv-player";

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
          <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
            <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
            <circle cx="12" cy="12" r="2" fill="#dc2626" />
            <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
            <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
          </svg>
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
        className={`masthead-tile masthead-tile-live cursor-pointer ${className}`}
        style={{
          background: "#fff5f5",
          borderColor: "#fecaca",
          color: "#dc2626",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "2px",
          width: "74px",
          minHeight: "44px",
          padding: "4px 8px",
          borderRadius: "6px",
          border: "1px solid #fecaca",
          visibility: "visible",
          opacity: 1,
        }}
        aria-label="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
        title="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
      >
        <div className="relative flex items-center justify-center" style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: "20px", height: "20px" }}>
          <span style={{ position: "absolute", top: "-2px", right: "-3px", display: "flex", width: 8, height: 8 }}>
            <span className="animate-ping" style={{ position: "absolute", display: "inline-flex", height: "100%", width: "100%", borderRadius: "9999px", background: "#f87171", opacity: 0.75 }}></span>
            <span style={{ position: "relative", display: "inline-flex", borderRadius: "9999px", height: 8, width: 8, background: "#dc2626" }}></span>
          </span>
          <svg
            style={{ width: "20px", height: "20px", color: "#dc2626" }}
            fill="none"
            stroke="#dc2626"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            viewBox="0 0 24 24"
          >
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
            <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
            <circle cx="12" cy="12" r="2" fill="#dc2626" />
            <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
            <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
          </svg>
        </div>
        <span
          className="masthead-tile-label"
          style={{
            color: "#dc2626",
            fontFamily: "var(--font-sans, system-ui)",
            fontSize: "11px",
            fontWeight: 700,
            letterSpacing: "0.02em",
            lineHeight: 1.2,
            display: "block",
            visibility: "visible",
            opacity: 1,
          }}
        >
          Live
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500/20 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/30 dark:border-red-500/40 dark:text-red-400 transition-colors cursor-pointer ${className}`}
      aria-label="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
      title="ప్రత్యక్ష ప్రసారం (Watch Live TV)"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
      </span>
      <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
        <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
        <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
      </svg>
      <span className="text-[11px] font-bold tracking-tight">LIVE TV</span>
    </button>
  );
}

