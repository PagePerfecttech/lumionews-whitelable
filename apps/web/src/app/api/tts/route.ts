
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { requireAuth, isAuthError } from "@/lib/api-utils";

const SPEECH_KEY = process.env.AZURE_SPEECH_KEY;
const SPEECH_REGION = process.env.AZURE_SPEECH_REGION || "centralindia";
const VOICE = process.env.AZURE_SPEECH_VOICE || "te-IN-MohanNeural"; // Male Telugu voice

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const limited = await rateLimit(req, { maxRequests: 5, windowMs: 60_000, prefix: "tts" }); if (limited) return screenPatchstackResponse((limited), req, psProtection);
  if (!SPEECH_KEY) return screenPatchstackResponse((NextResponse.json({ error: "TTS service not configured" }, { status: 503 })), req, psProtection);
  try {
    const { text } = await req.json();
    if (!text || text.length < 5) {
      return screenPatchstackResponse((NextResponse.json({ error: "Text too short" }, { status: 400 })), req, psProtection);
    }

    // Clean text - remove HTML, limit to 5000 chars (Azure limit per request)
    const cleanText = text
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/Source:[\s\S]*$/, "") // Remove source attribution
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 5000);

    if (cleanText.length < 10) {
      return screenPatchstackResponse((NextResponse.json({ error: "No readable text" }, { status: 400 })), req, psProtection);
    }

    // Telugu neural voices: te-IN-ShrutiNeural (F), te-IN-MohanNeural (M).
    // express-as styles only work for voices that publish them; te-IN doesn't list any
    // supported styles as of the 2026 voice catalog - sending an unsupported style
    // silently returns 200 + empty audio. Use plain <voice> only.
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="te-IN">
      <voice name="${VOICE}">${escapeXml(cleanText)}</voice>
    </speak>`;

    const res = await fetch(
      `https://${SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": SPEECH_KEY,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
          "User-Agent": "news-tts",
        },
        body: ssml,
      }
    );

    // Diagnostic mode (?diag=1) - emits Azure status + headers WITHOUT leaking the key,
    // so we can debug "200 empty body" cases from the browser.
    const url = new URL(req.url);
    if (url.searchParams.get("diag") === "1") {
      const diagAuth = await requireAuth(["ADMIN"]);
      if (isAuthError(diagAuth)) return screenPatchstackResponse(diagAuth, req, psProtection);
      const headersOut: Record<string, string> = {};
      res.headers.forEach((v, k) => { headersOut[k] = v; });
      const buf = await res.arrayBuffer();
      return screenPatchstackResponse((NextResponse.json({
        azure_status: res.status,
        azure_headers: headersOut,
        azure_body_bytes: buf.byteLength,
        speech_region: SPEECH_REGION,
        voice: VOICE,
        ssml_len: ssml.length,
      })), req, psProtection);
    }

    if (!res.ok) {
      const err = await res.text();
      console.error(`[TTS] Azure ${res.status}: ${err.slice(0, 400)}`);
      return screenPatchstackResponse((NextResponse.json({ error: "TTS generation failed" }, { status: 502 })), req, psProtection);
    }

    const audioBuffer = await res.arrayBuffer();

    // Don't cache an empty body - earlier deploys returned 200 + 0 bytes and the 24h
    // public cache-control froze that empty response in nginx/CDN for everyone.
    if (audioBuffer.byteLength === 0) {
      const azureReqId = res.headers.get("x-requestid") || res.headers.get("x-microsoft-cognitiveservices-tts-request-id");
      console.error(`[TTS] Azure returned 200 with empty body. azure-request-id=${azureReqId}, voice=${VOICE}, region=${SPEECH_REGION}, ssml-len=${ssml.length}`);
      return screenPatchstackResponse((NextResponse.json({ error: "TTS returned empty audio", azureRequestId: azureReqId }, { status: 502 })), req, psProtection);
    }

    return screenPatchstackResponse((new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, immutable",
      },
    })), req, psProtection);
  } catch (e: any) {
    console.error("TTS error:", e.message);
    return screenPatchstackResponse((NextResponse.json({ error: "TTS generation failed" }, { status: 500 })), req, psProtection);
  }
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
