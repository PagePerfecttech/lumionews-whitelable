"use client";

import { useState } from "react";
import { proxyImg } from "@/lib/img";

const LOGO = "/placeholder-news.svg";

// Same image, three delivery attempts - so the website shows whatever the
// mobile app shows:
//   1. Next image optimizer (/_next/image) - smaller AVIF/WebP, server-fetched.
//   2. On error, the RAW original URL loaded directly by the browser - exactly
//      what the native app does. This rescues images whose host isn't in the
//      next.config `images.remotePatterns` allowlist, or that the optimizer's
//      server can't fetch/transform.
//   3. On a second error (genuinely dead image), the brand logo placeholder.
//
// Drop-in replacement for `<img src={proxyImg(url, w)} .../>`: pass the RAW url
// as `src` plus the same width/quality used with proxyImg.
interface SmartImgProps {
  /** Raw (un-proxied) image URL. */
  src: string | null | undefined;
  alt: string;
  fallbackSrc?: string;
  /** Target render width - mirrors proxyImg's width arg. */
  width?: number;
  /** Optimizer quality - mirrors proxyImg's quality arg. */
  quality?: number;
  className?: string;
  style?: React.CSSProperties;
  loading?: "lazy" | "eager";
  /** Intrinsic HTML width/height attributes (layout stability), if needed. */
  imgWidth?: number;
  imgHeight?: number;
  /** LCP hints, passed through for hero images. */
  fetchPriority?: "high" | "low" | "auto";
  /** CSS display width, e.g. "120px". Lets the browser pick 1x vs 2x. */
  sizes?: string;
  decoding?: "async" | "sync" | "auto";
}

export function SmartImg({ src, alt, fallbackSrc, width = 640, quality, className, style, loading = "lazy", imgWidth, imgHeight, fetchPriority, decoding, sizes }: SmartImgProps) {
  // 0 = optimizer, 1 = raw original, 2 = logo placeholder.
  const [stage, setStage] = useState(0);
  const raw = (src || "").trim();
  const isLegacyAsset =
    raw.toLowerCase().includes("rsn") ||
    raw === "/logo.png" ||
    raw === "/logo-icon.png" ||
    raw.includes("rsn-icon");
  const cleanRaw = isLegacyAsset ? "" : raw;

  const siteLogo = typeof window !== "undefined" ? (window as any).__SITE_LOGO__ : "";
  const effectiveFallback =
    fallbackSrc ||
    (siteLogo &&
    typeof siteLogo === "string" &&
    !siteLogo.toLowerCase().includes("rsn") &&
    siteLogo !== "/logo.png" &&
    siteLogo !== "/logo-icon.png"
      ? siteLogo
      : LOGO);

  const isLogo = !cleanRaw || stage >= 2;
  const currentSrc = !cleanRaw
    ? effectiveFallback
    : stage === 0
      ? proxyImg(cleanRaw, width, quality)
      : stage === 1
        ? cleanRaw
        : effectiveFallback;

  // Retina srcset.
  const srcSet =
    cleanRaw && stage === 0
      ? `${proxyImg(cleanRaw, width, quality)} 1x, ${proxyImg(cleanRaw, width * 2, quality)} 2x`
      : undefined;

  const isPlaceholderSvg =
    typeof currentSrc === "string" &&
    (currentSrc.includes("placeholder-news") || currentSrc.endsWith(".svg"));
  const logoStyle: React.CSSProperties = isLogo
    ? isPlaceholderSvg
      ? { objectFit: "cover", background: "#f1f5f9" }
      : { objectFit: "contain", background: "var(--n-100, #f3f4f6)", padding: "10%" }
    : {};

  return (
    <img
      key={stage}
      src={currentSrc}
      srcSet={stage === 0 ? srcSet : undefined}
      sizes={sizes}
      alt={alt}
      loading={loading}
      width={imgWidth}
      height={imgHeight}
      fetchPriority={fetchPriority}
      decoding={decoding}
      className={className}
      style={{ ...style, ...logoStyle }}
      onError={() => setStage((s) => (s < 2 ? s + 1 : 2))}
    />
  );
}
