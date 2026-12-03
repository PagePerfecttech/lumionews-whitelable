
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { prisma } from "@rayalaseema/db";
import { rateLimit } from "@/lib/rate-limit";
import { requireAuth, isAuthError } from "@/lib/api-utils";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";
import { isFeatureAllowed } from "@/lib/saas-license";

// Fingerprint = sha256(ip + ua). Same NAT means same key, which matches the
// "one vote per device on this Wi-Fi" feel of WhatsApp polls. We never store
// the raw IP/UA, only the hash.
function voterKeyFor(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for") || "";
  const ip = xff.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const ua = req.headers.get("user-agent") || "unknown";
  return createHash("sha256").update(`${ip}|${ua}`).digest("hex");
}

type PollWithOptions = {
  id: string;
  question: string;
  allowMultiple: boolean;
  expiresAt: Date | null;
  options: { id: string; text: string; votes: number }[];
};

function serialise(poll: PollWithOptions, votedOptionIds: Set<string>) {
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
  return {
    id: poll.id,
    question: poll.question,
    allowMultiple: poll.allowMultiple,
    expiresAt: poll.expiresAt ? poll.expiresAt.toISOString() : null,
    totalVotes,
    voted: poll.options.some((o) => votedOptionIds.has(o.id)),
    options: poll.options.map((o) => ({
      id: o.id,
      text: o.text,
      votes: o.votes,
      percentage: totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0,
      youVoted: votedOptionIds.has(o.id),
    })),
  };
}

// GET: every active, non-expired poll, with "voted" markers for this device
// so the widget can render results directly for polls the visitor already
// answered.
export async function GET(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const reqTenant = await resolveRequestTenant();
    const enabled = await isFeatureAllowed("enablePolls", reqTenant.slug || undefined);
    if (!enabled) {
      return screenPatchstackResponse((NextResponse.json([], { headers: { Vary: "Host, x-tenant-slug, x-tenant-custom-domain" } })), req, psProtection);
    }
    const tenantWhere = getTenantContentWhere(reqTenant);
    const polls = await prisma.poll.findMany({
      where: {
        active: true,
        ...tenantWhere,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { options: { orderBy: { id: "asc" } } },
      orderBy: { createdAt: "desc" },
    });

    if (polls.length === 0) {
      return screenPatchstackResponse((NextResponse.json([], { headers: { Vary: "Host, x-tenant-slug, x-tenant-custom-domain" } })), req, psProtection);
    }

    const voterKey = voterKeyFor(req);
    const myVotes = await prisma.pollVote.findMany({
      where: { voterKey, pollId: { in: polls.map((p) => p.id) } },
      select: { pollId: true, optionId: true },
    });
    const votedByPoll = new Map<string, Set<string>>();
    for (const v of myVotes) {
      const set = votedByPoll.get(v.pollId) ?? new Set<string>();
      set.add(v.optionId);
      votedByPoll.set(v.pollId, set);
    }

    return screenPatchstackResponse((NextResponse.json(
      polls.map((p) => serialise(p, votedByPoll.get(p.id) ?? new Set())),
      { headers: { Vary: "Host, x-tenant-slug, x-tenant-custom-domain" } },
    )), req, psProtection);
  } catch (e) {
    console.error("[polls] GET error:", e);
    return screenPatchstackResponse((NextResponse.json([])), req, psProtection);
  }
}

// POST: creates a new poll when authenticated admin/editor sends `{ question, options }`,
// OR casts a public reader vote `{ pollId, optionIds }` / `{ optionId }`.
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  try {
    const body = await req.json();

    // Admin / Editor Poll creation branch
    if (typeof body?.question === "string") {
      const session = await requireAuth(["ADMIN", "EDITOR"]);
      if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
      const tenantId: string | null = (session.user as any)?.tenantId ?? null;
      const reqTenant = await resolveRequestTenant();
      const allowed = await isFeatureAllowed("enablePolls", reqTenant.slug || undefined);
      if (!allowed) {
        return screenPatchstackResponse((NextResponse.json({ error: "Polls feature is not enabled on your plan" }, { status: 403 })), req, psProtection);
      }

      const question = body.question.trim();
      if (!question) {
        return screenPatchstackResponse((NextResponse.json({ error: "Poll question is required" }, { status: 400 })), req, psProtection);
      }
      const rawOptions: unknown[] = Array.isArray(body.options) ? body.options : [];
      const cleanOptions = rawOptions
        .map((o) => (typeof o === "string" ? o.trim() : typeof (o as any)?.text === "string" ? (o as any).text.trim() : ""))
        .filter(Boolean)
        .slice(0, 12);
      if (cleanOptions.length < 2) {
        return screenPatchstackResponse((NextResponse.json({ error: "At least 2 non-empty options are required" }, { status: 400 })), req, psProtection);
      }

      let expiresAt: Date | null = null;
      if (body.expiresAt) {
        const d = new Date(body.expiresAt);
        if (Number.isNaN(d.getTime())) {
          return screenPatchstackResponse((NextResponse.json({ error: "Invalid expiresAt" }, { status: 400 })), req, psProtection);
        }
        expiresAt = d;
      }

      const created = await prisma.poll.create({
        data: {
          question,
          allowMultiple: Boolean(body.allowMultiple),
          active: body.active !== false,
          expiresAt,
          tenantId,
          options: { create: cleanOptions.map((text) => ({ text })) },
        },
        include: { options: { orderBy: { id: "asc" } } },
      });

      return screenPatchstackResponse((NextResponse.json(created, { status: 201 })), req, psProtection);
    }

    // Reader voting branch
    const limited = await rateLimit(req, { maxRequests: 5, windowMs: 60_000, prefix: "poll-vote" });
    if (limited) return screenPatchstackResponse((limited), req, psProtection);

    const reqTenant = await resolveRequestTenant();
    const enabled = await isFeatureAllowed("enablePolls", reqTenant.slug || undefined);
    if (!enabled) {
      return screenPatchstackResponse((NextResponse.json({ error: "Polls are disabled" }, { status: 403 })), req, psProtection);
    }
    const tenantWhere = getTenantContentWhere(reqTenant);

    let pollId: string | undefined = body.pollId;
    let optionIds: string[] = Array.isArray(body.optionIds)
      ? body.optionIds.filter((x: unknown): x is string => typeof x === "string")
      : typeof body.optionId === "string"
      ? [body.optionId]
      : [];

    if (optionIds.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Option required" }, { status: 400 })), req, psProtection);
    }

    // Resolve pollId from optionId for the legacy single-option clients.
    if (!pollId) {
      const opt = await prisma.pollOption.findUnique({ where: { id: optionIds[0] } });
      if (!opt) return screenPatchstackResponse((NextResponse.json({ error: "Unknown option" }, { status: 404 })), req, psProtection);
      pollId = opt.pollId;
    }

    const poll = await prisma.poll.findFirst({
      where: { id: pollId, ...tenantWhere },
      include: { options: { select: { id: true } } },
    });
    if (!poll) return screenPatchstackResponse((NextResponse.json({ error: "Poll not found" }, { status: 404 })), req, psProtection);
    if (!poll.active) return screenPatchstackResponse((NextResponse.json({ error: "Poll is closed" }, { status: 410 })), req, psProtection);
    if (poll.expiresAt && poll.expiresAt.getTime() < Date.now()) {
      return screenPatchstackResponse((NextResponse.json({ error: "Poll has expired" }, { status: 410 })), req, psProtection);
    }

    const validIds = new Set(poll.options.map((o) => o.id));
    optionIds = [...new Set(optionIds)].filter((id) => validIds.has(id));
    if (optionIds.length === 0) {
      return screenPatchstackResponse((NextResponse.json({ error: "Selected options do not belong to this poll" }, { status: 400 })), req, psProtection);
    }
    if (!poll.allowMultiple && optionIds.length > 1) {
      return screenPatchstackResponse((NextResponse.json({ error: "This poll only allows one answer" }, { status: 400 })), req, psProtection);
    }

    const voterKey = voterKeyFor(req);

    // Already voted? Single check covers both single- and multi-choice -
    // we treat each device as having one submission per poll.
    const existing = await prisma.pollVote.findFirst({ where: { pollId, voterKey } });
    if (existing) {
      return screenPatchstackResponse((NextResponse.json({ error: "Already voted" }, { status: 409 })), req, psProtection);
    }

    await prisma.$transaction(async (tx) => {
      await tx.pollVote.createMany({
        data: optionIds.map((optionId) => ({ pollId: pollId!, optionId, voterKey })),
      });
      for (const optionId of optionIds) {
        await tx.pollOption.update({ where: { id: optionId }, data: { votes: { increment: 1 } } });
      }
    });

    return screenPatchstackResponse((NextResponse.json({ success: true })), req, psProtection);
  } catch (e) {
    console.error("[polls] POST error:", e);
    return screenPatchstackResponse((NextResponse.json({ error: "Vote failed" }, { status: 500 })), req, psProtection);
  }
}
