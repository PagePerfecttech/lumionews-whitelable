
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/**
 * Indic Transliteration Endpoint
 * Converts phonetic English typing into Telugu (or other Indic languages)
 * Powered by Google Input Tools with fallback.
 */
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  const { searchParams } = new URL(req.url);
  const text = (searchParams.get("text") || "").trim();
  const lang = searchParams.get("lang") || "te"; // 'te' for Telugu

  if (!text) {
    return screenPatchstackResponse((NextResponse.json({ success: true, text: "", candidates: [] })), req, psProtection);
  }

  try {
    const itc = `${lang}-t-i0-und`;
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(text)}&itc=${itc}&num=5`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return screenPatchstackResponse((NextResponse.json({ success: false, text, candidates: [text] })), req, psProtection);
    }

    const data = await res.json();
    if (Array.isArray(data) && data[0] === "SUCCESS" && Array.isArray(data[1])) {
      // Map candidates: each element is [word, [candidates...]]
      const words = data[1];
      const primaryResult = words.map((w: any) => w?.[1]?.[0] || w?.[0]).join(" ");
      const candidates = words[0]?.[1] || [primaryResult];

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        text,
        result: primaryResult,
        candidates,
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ success: false, text, candidates: [text] })), req, psProtection);
  } catch (error: any) {
    return screenPatchstackResponse((NextResponse.json({
      success: false,
      text,
      candidates: [text],
      error: error?.message || "Transliteration unavailable",
    })), req, psProtection);
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

  try {
    const body = await req.json();
    const text = (body.text || "").trim();
    const lang = body.lang || "te";

    if (!text) {
      return screenPatchstackResponse((NextResponse.json({ success: true, text: "", result: "", candidates: [] })), req, psProtection);
    }

    const itc = `${lang}-t-i0-und`;
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(text)}&itc=${itc}&num=5`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return screenPatchstackResponse((NextResponse.json({ success: false, text, result: text, candidates: [text] })), req, psProtection);
    }

    const data = await res.json();
    if (Array.isArray(data) && data[0] === "SUCCESS" && Array.isArray(data[1])) {
      const words = data[1];
      const primaryResult = words.map((w: any) => w?.[1]?.[0] || w?.[0]).join(" ");
      const candidates = words[0]?.[1] || [primaryResult];

      return screenPatchstackResponse((NextResponse.json({
        success: true,
        text,
        result: primaryResult,
        candidates,
      })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ success: false, text, result: text, candidates: [text] })), req, psProtection);
  } catch (error: any) {
    return screenPatchstackResponse((NextResponse.json({
      success: false,
      text: "",
      result: "",
      error: error?.message || "Transliteration service notice",
    })), req, psProtection);
  }
}

