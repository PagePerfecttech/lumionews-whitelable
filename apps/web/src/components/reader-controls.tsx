"use client";

import { useState, useEffect } from "react";
import { MessageCircle } from "lucide-react";

interface ReaderControlsProps {
  title: string;
  articleUrl: string;
}

export function ReaderControls({ title, articleUrl }: ReaderControlsProps) {
  const [fontSize, setFontSize] = useState<"sm" | "base" | "lg">("base");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("rsn-article-font-size") as "sm" | "base" | "lg" | null;
      if (saved && ["sm", "base", "lg"].includes(saved)) {
        setFontSize(saved);
        applyFontSize(saved);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const applyFontSize = (size: "sm" | "base" | "lg") => {
    const el = document.querySelector(".article-body") as HTMLElement | null;
    if (!el) return;
    if (size === "sm") {
      el.style.fontSize = "15px";
      el.style.lineHeight = "1.7";
    } else if (size === "lg") {
      el.style.fontSize = "20px";
      el.style.lineHeight = "1.85";
    } else {
      el.style.fontSize = "17.5px";
      el.style.lineHeight = "1.75";
    }
  };

  const handleSizeChange = (size: "sm" | "base" | "lg") => {
    setFontSize(size);
    applyFontSize(size);
    try {
      localStorage.setItem("rsn-article-font-size", size);
    } catch {
      // ignore
    }
  };

  const handleWhatsAppShare = () => {
    const text = `${title}\n\nపూర్తి వివరాలు చదవండి: ${articleUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <>
      {/* Inline Reader Font-Size Adjuster */}
      <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold select-none">
        <span className="text-[11px] text-muted-foreground px-1.5 hidden sm:inline">అక్షరాల పరిమాణం:</span>
        <button
          type="button"
          onClick={() => handleSizeChange("sm")}
          className={`px-2 py-1 rounded transition-colors ${
            fontSize === "sm"
              ? "bg-white dark:bg-gray-700 text-red-600 dark:text-red-400 shadow-sm"
              : "text-gray-600 dark:text-gray-300 hover:text-gray-900"
          }`}
          title="చిన్న అక్షరాలు (Small font)"
        >
          A<sub className="text-[9px] -bottom-0.5">-</sub>
        </button>
        <button
          type="button"
          onClick={() => handleSizeChange("base")}
          className={`px-2 py-1 rounded transition-colors ${
            fontSize === "base"
              ? "bg-white dark:bg-gray-700 text-red-600 dark:text-red-400 shadow-sm"
              : "text-gray-600 dark:text-gray-300 hover:text-gray-900"
          }`}
          title="సాధారణ అక్షరాలు (Normal font)"
        >
          A
        </button>
        <button
          type="button"
          onClick={() => handleSizeChange("lg")}
          className={`px-2 py-1 rounded transition-colors ${
            fontSize === "lg"
              ? "bg-white dark:bg-gray-700 text-red-600 dark:text-red-400 shadow-sm"
              : "text-gray-600 dark:text-gray-300 hover:text-gray-900"
          }`}
          title="పెద్ద అక్షరాలు (Large font)"
        >
          A<sup className="text-[9px] -top-0.5">+</sup>
        </button>
      </div>

      {/* Floating Mobile WhatsApp Quick Share Button */}
      <div className="fixed bottom-20 right-4 z-40 md:hidden animate-in fade-in slide-in-from-bottom-2 duration-200">
        <button
          type="button"
          onClick={handleWhatsAppShare}
          className="flex items-center justify-center size-12 bg-[#25D366] text-white rounded-full shadow-2xl hover:bg-[#20ba59] transition-transform active:scale-95 cursor-pointer border-2 border-white"
          aria-label="వాట్సాప్‌లో షేర్ చేయండి (Share to WhatsApp)"
          title="వాట్సాప్‌లో షేర్ చేయండి"
        >
          <MessageCircle className="size-6 fill-white stroke-none" />
        </button>
      </div>
    </>
  );
}

