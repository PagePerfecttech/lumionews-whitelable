
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { chat } from "@/lib/ai/client";

// POST /api/epaper/ai-assist
//   { action: "suggest-lead", date }                              → top-3 article ids for front-page lead
//   { action: "shorten-headline", articleId, maxChars }           → array of 3 shorter headlines
//
// Uses Azure OpenAI deployment (GPT-5.1) already configured for /api/ai/rewrite.

async function callLLM(systemPrompt: string, userMsg: string): Promise<string> {
  const result = await chat({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMsg },
    ],
    temperature: 0.6,
    maxTokens: 600,
  });
  return result.content || "";
}

export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

  const session = await requireAuth(["ADMIN", "EDITOR", "SUB_EDITOR"]);
  if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);
  try {
    const tenantId: string | null = (session.user as any)?.tenantId ?? null;
    const tenantWhere = tenantId ? { tenantId } : { tenantId: null };
    const body = await req.json();
    const action = body?.action as string;

    if (action === "suggest-lead") {
      // Pull last-24h published articles + a small bag of metadata; ask LLM
      // to rank top 3 for front-page lead with one-line reasoning each.
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      // Spec #1 #133: read Content where type=ARTICLE. `breaking` is no
      // longer a per-row flag (BREAKING_NEWS is its own type) so dropped.
      const articles = await prisma.content.findMany({
        where: { type: "ARTICLE", status: "PUBLISHED", deletedAt: null, publishedAt: { gte: since }, ...tenantWhere },
        select: {
          id: true, title: true, summary: true, featured: true, viewCount: true,
          category: { select: { name: true } },
        },
        orderBy: { publishedAt: "desc" },
        take: 60,
      });
      if (articles.length === 0) {
        return screenPatchstackResponse((NextResponse.json({ suggestions: [], reason: "No fresh articles in the last 24h." })), req, psProtection);
      }
      const slim = articles.map((a) => ({
        id: a.id,
        title: a.title.slice(0, 200),
        summary: (a.summary || "").slice(0, 200),
        featured: a.featured,
        viewCount: a.viewCount,
        category: a.category?.name || "",
      }));
      const sys = `You're the chief editor of a regional Telugu daily newspaper. Pick the 3 most newsworthy articles for tomorrow's FRONT PAGE LEAD from the supplied list. Optimize for: public interest, regional relevance, exclusivity, urgency. Reply as pure JSON array with shape [{id,reason}]. No markdown.`;
      const raw = await callLLM(sys, JSON.stringify(slim));
      // Try to parse; if LLM wrapped in markdown, strip.
      const clean = raw.replace(/```json|```/g, "").trim();
      let parsed: Array<{ id: string; reason: string }> = [];
      try { parsed = JSON.parse(clean); } catch { /* keep empty */ }
      return screenPatchstackResponse((NextResponse.json({ suggestions: parsed.slice(0, 3) })), req, psProtection);
    }

    if (action === "shorten-headline") {
      const articleId = body?.articleId as string;
      const maxChars = Number(body?.maxChars || 60);
      const article = await prisma.content.findFirst({
        where: { id: articleId, ...tenantWhere },
        select: { title: true, type: true },
      });
      if (article && article.type !== "ARTICLE") return screenPatchstackResponse((NextResponse.json({ error: "Not an article" }, { status: 400 })), req, psProtection);
      if (!article) return screenPatchstackResponse((NextResponse.json({ error: "Article not found" }, { status: 404 })), req, psProtection);
      const sys = `Rewrite the given Telugu newspaper headline to fit within ${maxChars} characters while preserving the news angle. Reply with exactly 3 alternative headlines, one per line, no numbering, no quotes, no explanation.`;
      const raw = await callLLM(sys, article.title);
      const variants = raw.split("\n").map((s) => s.trim()).filter((s) => s.length > 0 && s.length <= maxChars + 10).slice(0, 3);
      return screenPatchstackResponse((NextResponse.json({ original: article.title, variants })), req, psProtection);
    }

    return screenPatchstackResponse((NextResponse.json({ error: `Unknown action ${action}` }, { status: 400 })), req, psProtection);
  } catch (e) {
    return screenPatchstackResponse((apiError(e)), req, psProtection);
  }
}
