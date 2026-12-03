
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma, AdPosition } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { sanitizeAdHtml, safeHref } from "@/lib/sanitize";

export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth();
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const page = parseInt(req.nextUrl.searchParams.get("page") || "1");
    const limit = parseInt(req.nextUrl.searchParams.get("limit") || "50");
    const validLimit = Math.min(Math.max(1, limit), 100); // 1-100 ads per page
    const offset = (Math.max(1, page) - 1) * validLimit;

    const where = session.user.tenantId ? { tenantId: session.user.tenantId } : { tenantId: null };

    const [ads, total] = await Promise.all([
      prisma.ad.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: validLimit,
        skip: offset,
      }),
      prisma.ad.count({ where }),
    ]);
    return screenPatchstackResponse((NextResponse.json({ ads, total, page: Math.max(1, page), limit: validLimit })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const b = await req.json();
    // One creative can be placed in many slots at once. Accept `positions`
    // (array) or a single `position`; we fan out to one Ad row per slot, all
    // sharing the same image/link/schedule. Reader queries are per-position,
    // so each row lights up its own slot independently.
    const positions: string[] = Array.isArray(b.positions)
      ? b.positions
      : b.position
        ? [b.position]
        : [];
    if (positions.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "At least one slot position is required." }, { status: 400 })), req, psProtection);
    }
    if (b.linkUrl && !safeHref(b.linkUrl)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid ad linkUrl protocol" }, { status: 400 })), req, psProtection);
    }
    if (b.imageUrl && !safeHref(b.imageUrl)) {
      return screenPatchstackResponse((NextResponse.json({ error: "Invalid ad imageUrl protocol" }, { status: 400 })), req, psProtection);
    }
    const shared = {
      name: b.name,
      targetPath: b.targetPath?.trim() || null,
      imageUrl: b.imageUrl ? safeHref(b.imageUrl) || null : null,
      linkUrl: b.linkUrl ? safeHref(b.linkUrl) || null : null,
      htmlContent: typeof b.htmlContent === "string" ? sanitizeAdHtml(b.htmlContent) : b.htmlContent,
      bgColor: b.bgColor,
      textColor: b.textColor,
      active: b.active ?? true,
      startDate: b.startDate ? new Date(b.startDate) : null,
      endDate: b.endDate ? new Date(b.endDate) : null,
      tenantId: session.user.tenantId ?? null,
    };
    const created = await prisma.$transaction(
      positions.map((position) => prisma.ad.create({ data: { ...shared, position: position as AdPosition } })),
    );
    return screenPatchstackResponse((NextResponse.json(created, { status: 201 })), req, psProtection);
  } catch (error) {
    return screenPatchstackResponse((apiError(error)), req, psProtection);
  }
}
