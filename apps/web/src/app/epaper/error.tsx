"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Newspaper, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function EpaperError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[epaper-error-boundary]", error);
  }, [error]);

  return (
    <div
      style={{
        minHeight: "80vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f9fafb",
        padding: "24px 16px",
      }}
    >
      <div
        style={{
          background: "#fff",
          border: "1px solid #fee2e2",
          borderRadius: 16,
          padding: "48px 32px",
          maxWidth: 480,
          width: "100%",
          textAlign: "center",
          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05)",
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: "50%",
            background: "#fef2f2",
            color: "#dc2626",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 20px",
          }}
        >
          <Newspaper size={32} />
        </div>
        <h2
          style={{
            fontFamily: "var(--font-telugu-heading, serif)",
            fontSize: 22,
            fontWeight: 800,
            color: "#111827",
            margin: "0 0 10px",
          }}
        >
          ఈ-పేపర్ లోడ్ కాలేదు
        </h2>
        <p
          style={{
            fontSize: 14,
            color: "#6b7280",
            margin: "0 0 24px",
            lineHeight: 1.6,
          }}
        >
          ఈ-పేపర్ పేజీలను లోడ్ చేయడంలో సర్వర్‌లో సమస్య ఎదురైంది. దయచేసి రీలోడ్ చేసి మళ్లీ ప్రయత్నించండి.
        </p>

        {error?.digest && (
          <div
            style={{
              background: "#f3f4f6",
              padding: "6px 12px",
              borderRadius: 6,
              fontSize: 11,
              fontFamily: "monospace",
              color: "#6b7280",
              marginBottom: 20,
            }}
          >
            Ref: {error.digest}
          </div>
        )}

        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <Button
            onClick={() => reset()}
            style={{
              background: "var(--brand, #B91414)",
              color: "#fff",
              fontWeight: 700,
              gap: 8,
            }}
          >
            <RefreshCw size={16} />
            మళ్లీ ప్రయత్నించండి
          </Button>
          <Button
            asChild
            variant="outline"
            style={{ fontWeight: 600, gap: 8 }}
          >
            <Link href="/">
              <Home size={16} />
              హోమ్‌పేజీకి వెళ్లండి
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

