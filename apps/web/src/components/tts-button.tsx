"use client";

import { useState, useEffect, useRef } from "react";

const LABELS: Record<string, { play: string; pause: string; resume: string; noVoice: string }> = {
  te: { play: "వినండి", pause: "ఆపండి", resume: "కొనసాగించు", noVoice: "మీ పరికరంలో తెలుగు వాయిస్ లేదు" },
  hi: { play: "सुनें", pause: "रोकें", resume: "जारी रखें", noVoice: "डिवाइस में हिंदी आवाज़ नहीं मिली" },
  ta: { play: "கேட்க", pause: "நிறுத்து", resume: "தொடரவும்", noVoice: "குரல் கிடைக்கவில்லை" },
  en: { play: "Listen", pause: "Stop", resume: "Resume", noVoice: "No voice found on device" },
};

/**
 * Free, browser-native TTS via the Web Speech API (`speechSynthesis`).
 * No server calls, no cloud API cost ($0 forever). Voice quality depends on the user's device:
 *  - Android Chrome: Google Neural voices (built-in)
 *  - Windows / macOS / iOS: System native speech synthesizer
 *
 * Automatically adapts to the tenant's configured locale (NEXT_PUBLIC_DEFAULT_LOCALE).
 */
export function TTSButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "playing" | "paused" | "unsupported">("idle");
  const [voiceReady, setVoiceReady] = useState(false);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  const defaultLocale = process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "te-IN";
  const langPrefix = defaultLocale.split("-")[0].toLowerCase();
  const label = LABELS[langPrefix] || LABELS.en;

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState("unsupported");
      return;
    }
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === defaultLocale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices[0];
      setVoiceReady(!!matchedVoice);
    };
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;

    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [defaultLocale, langPrefix]);

  const handleClick = () => {
    if (state === "unsupported") return;

    if (state === "playing") {
      window.speechSynthesis.pause();
      setState("paused");
      return;
    }
    if (state === "paused") {
      window.speechSynthesis.resume();
      setState("playing");
      return;
    }

    // Fresh play - strip HTML & limit length
    const cleanText = text
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/Source:[\s\S]*$/, "")
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 8000);

    if (cleanText.length < 5) return;

    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = defaultLocale;
    utter.rate = 0.95;
    utter.pitch = 1;
    utter.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === defaultLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (matchedVoice) utter.voice = matchedVoice;

    utter.onend = () => setState("idle");
    utter.onerror = () => setState("idle");

    utterRef.current = utter;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setState("playing");
  };

  if (state === "unsupported") {
    return null;
  }

  const disabled = !voiceReady && state === "idle";

  return (
    <button
      onClick={handleClick}
      disabled={disabled}
      title={disabled ? label.noVoice : ""}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 16px",
        background: state === "playing" ? "#fef2f2" : "#f3f4f6",
        border: "1px solid #e5e7eb",
        borderRadius: 8,
        cursor: disabled ? "not-allowed" : "pointer",
        fontSize: 13,
        fontWeight: 600,
        color: state === "playing" ? "#dc2626" : disabled ? "#bbb" : "#555",
        opacity: disabled ? 0.6 : 1,
        transition: "all 0.15s",
      }}
    >
      {state === "playing" ? (
        <>
          <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
          {label.pause}
        </>
      ) : state === "paused" ? (
        <>
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
          {label.resume}
        </>
      ) : (
        <>
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
          </svg>
          {label.play}
        </>
      )}
    </button>
  );
}
