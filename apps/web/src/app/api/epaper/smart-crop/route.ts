
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";

// POST /api/epaper/smart-crop
// Body: { imageUrl: string, aspectRatio?: number }
// Calls Azure Computer Vision "areaOfInterest" to return a crop rectangle
// centered on the detected subject/face. Returns 0..1 fractional rect.
//
// Requires env: AZURE_VISION_ENDPOINT + AZURE_VISION_KEY
// (separate from the OpenAI deployment used elsewhere).
//
// Returns 503 if not configured so the editor can degrade gracefully and
// show a "smart-crop disabled - set AZURE_VISION_KEY" notice instead of a
// silent failure.

const ENDPOINT = process.env.AZURE_VISION_ENDPOINT;
const KEY = process.env.AZURE_VISION_KEY;

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  if (!ENDPOINT || !KEY) {
    return screenPatchstackResponse((NextResponse.json({
      error: "Smart crop disabled",
      detail: "Set AZURE_VISION_ENDPOINT + AZURE_VISION_KEY env vars (separate Azure Computer Vision resource).",
    }, { status: 503 })), req, psProtection);
  }
  try {
    const body = await req.json();
    const imageUrl = body?.imageUrl as string;
    if (!imageUrl) return screenPatchstackResponse((NextResponse.json({ error: "imageUrl required" }, { status: 400 })), req, psProtection);

    // Azure Vision REST: POST /vision/v3.2/areaOfInterest
    // Body: { url: "<image url>" } with Ocp-Apim-Subscription-Key header.
    const url = `${ENDPOINT.replace(/\/$/, "")}/vision/v3.2/areaOfInterest`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": KEY },
      body: JSON.stringify({ url: imageUrl }),
    });
    if (!res.ok) {
      const err = await res.text();
      return screenPatchstackResponse((NextResponse.json({ error: "Azure Vision call failed", azure: res.status, detail: err.slice(0, 300) }, { status: 502 })), req, psProtection);
    }
    const data = await res.json();
    // Azure returns { areaOfInterest: { x, y, w, h }, metadata: { width, height } }
    const aoi = data?.areaOfInterest;
    const meta = data?.metadata;
    if (!aoi || !meta?.width || !meta?.height) {
      return screenPatchstackResponse((NextResponse.json({ error: "Unexpected Azure response" }, { status: 502 })), req, psProtection);
    }
    return screenPatchstackResponse((NextResponse.json({
      crop: {
        x: aoi.x / meta.width,
        y: aoi.y / meta.height,
        w: aoi.w / meta.width,
        h: aoi.h / meta.height,
      },
      meta: { width: meta.width, height: meta.height },
    })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
