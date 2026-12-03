
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import {
  assertMobileApiAllowed,
  authNotConfiguredResponse,
  isMobileAuthConfigured,
  signMobileToken,
  upsertAppUser,
  verifyGoogleIdToken,
} from "@/lib/mobile-auth";
import { resolveRequestTenant } from "@/lib/request-tenant";

// POST /api/mobile/auth/google  { idToken } -> { token, user }
// Reader app sign-in: verify the Google ID token, upsert the AppUser by its
// `sub` claim and hand back a 30-day HS256 session JWT.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const notAllowed = await assertMobileApiAllowed();
  if (notAllowed) return screenPatchstackResponse((notAllowed), req, psProtection);
  // Token verification hits Google on every call, so cap sign-in attempts per
  // IP. In-memory + per-process: with more than one server instance the
  // effective limit is 5/min *per instance*, which is fine as abuse control.
  const limited = await rateLimit(req, { maxRequests: 5, windowMs: 60_000, prefix: "mobile-auth", failMode: "fail-closed" });
  if (limited) return screenPatchstackResponse((limited), req, psProtection);

  if (!isMobileAuthConfigured()) return screenPatchstackResponse((authNotConfiguredResponse()), req, psProtection);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return screenPatchstackResponse((NextResponse.json({ error: "invalid JSON body" }, { status: 400 })), req, psProtection);
  }

  const idToken = (body as { idToken?: unknown })?.idToken;
  if (typeof idToken !== "string" || !idToken.trim()) {
    return screenPatchstackResponse((NextResponse.json({ error: "idToken is required" }, { status: 400 })), req, psProtection);
  }

  const verified = await verifyGoogleIdToken(idToken.trim());
  if (!verified.ok) return screenPatchstackResponse((NextResponse.json({ error: verified.error }, { status: 401 })), req, psProtection);

  const reqTenant = await resolveRequestTenant();
  const user = await upsertAppUser(verified.profile, reqTenant.tenantId);
  if (user.blocked) return screenPatchstackResponse((NextResponse.json({ error: "account blocked" }, { status: 403 })), req, psProtection);

  const token = await signMobileToken(user.id);
  if (!token) return screenPatchstackResponse((authNotConfiguredResponse()), req, psProtection);

  return screenPatchstackResponse((NextResponse.json(
    {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  )), req, psProtection);
}
