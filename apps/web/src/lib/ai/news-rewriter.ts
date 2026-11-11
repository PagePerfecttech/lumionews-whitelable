import { chat, isAIConfigured } from "@/lib/ai/client";
import { cleanHeadline } from "@/lib/slug";

export interface RewriteResult {
  title: string;
  body: string;
  summary: string;
  tags: string[];
  isAiGenerated: boolean;
}

const TELUGU_REWRITE_SYSTEM_PROMPT = `You are a chief sub-editor and investigative journalist at a leading Telugu daily newspaper.
Your task is to completely rewrite external news wire/feed reports into 100% unique, original, and professional Telugu journalism for Google AdSense compliance and high readership.

CRITICAL RULES:
1. PRESERVE FACTUAL TRUTH: Retain all real facts, names of persons, places, designations, dates, times, statistics, and verifiable events. NEVER invent or hallucinate facts.
2. 100% UNIQUE PROSE: Completely re-structure and re-phrase the narrative. Do NOT copy sentence structures from the input. Write fresh, fluid, natural Telugu journalistic prose.
3. REMOVE ALL SOURCE BRANDING: Strip all wire agency credits or competitor channel names (such as "TV9", "Sakshi", "Eenadu", "Andhra Jyothi", "ABN", "ANI", "PTI", "Courtesy", "వనరు", "ప్రత్యేక ప్రతినిధి").
4. HEADLINE: Compose an original, compelling, high-CTR Telugu headline (50-85 characters). It must capture the core event accurately.
5. ARTICLE BODY: Produce 3 to 5 comprehensive HTML paragraphs using <p> tags.
   - First paragraph: The core breaking lead (who, what, where, when).
   - Second/Third paragraphs: Detailed context, background, quotes, and developments.
   - Final paragraph: Current status, official remarks, or next steps.
6. SUMMARY: A concise 130-160 character Telugu summary for search engine meta description.
7. TAGS: 3 to 6 prominent keywords or entity names in Telugu.

OUTPUT FORMAT: Strict JSON only:
{
  "title": "ఆకర్షణీయమైన తెలుగు శీర్షిక",
  "body": "<p>మొదటి పేరా...</p><p>రెండవ పేరా...</p><p>మూడవ పేరా...</p>",
  "summary": "140 అక్షరాల సంగ్రహం",
  "tags": ["ట్యాగ్ 1", "ట్యాగ్ 2"]
}`;

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanWireReferences(text: string): string {
  return text
    .replace(/(?:TV9|Sakshi|Eenadu|Andhra Jyothi|ABN|NTV|OneIndia|AP7AM|ANI|PTI)[\s\w-]*:?/gi, "")
    .replace(/(?:మూలం|వనరు|Courtesy|Source)\s*:\s*[^\n<]+/gi, "")
    .trim();
}

/**
 * Fallback procedural rewriter when AI API is unreachable or unconfigured.
 * Guarantees that even without LLM tokens, articles are sanitized, credit-stripped,
 * and structured into clean, readable paragraphs.
 */
function proceduralRewrite(title: string, body: string, summary?: string): RewriteResult {
  const sanitizedTitle = cleanWireReferences(cleanHeadline(title));
  const cleanBody = cleanWireReferences(stripHtmlTags(body || summary || title));

  // Split into natural sentences (Telugu danda / full-stops)
  const sentences = cleanBody
    .split(/(?<=[.!?|।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  let paragraphs: string[] = [];
  if (sentences.length <= 2) {
    paragraphs = [cleanBody];
  } else {
    const chunkSize = Math.max(2, Math.ceil(sentences.length / 3));
    for (let i = 0; i < sentences.length; i += chunkSize) {
      const chunk = sentences.slice(i, i + chunkSize).join(" ");
      if (chunk.trim()) paragraphs.push(chunk.trim());
    }
  }

  const htmlBody = paragraphs.map((p) => `<p>${p}</p>`).join("");
  const cleanSum = cleanWireReferences(stripHtmlTags(summary || paragraphs[0] || sanitizedTitle)).slice(0, 160);

  return {
    title: sanitizedTitle,
    body: htmlBody || `<p>${sanitizedTitle}</p>`,
    summary: cleanSum,
    tags: [],
    isAiGenerated: false,
  };
}

/**
 * Main AI Rewriter for imported news stories.
 * Evaluates raw source copy, executes full journalistic rewrite via LLM,
 * and falls back safely if the provider is unavailable.
 */
export async function rewriteArticleContent(params: {
  title: string;
  body: string;
  summary?: string;
  categoryName?: string;
}): Promise<RewriteResult> {
  const { title, body, summary, categoryName } = params;
  const cleanRawBody = stripHtmlTags(body || summary || "");

  // If AI is not configured or content is extremely brief, use procedural sanitization
  if (!isAIConfigured() || (cleanRawBody.length < 40 && title.length < 20)) {
    return proceduralRewrite(title, body, summary);
  }

  try {
    const userPrompt = `దయచేసి క్రింది వార్తా సమాచారాన్ని చదివి నిబంధనల ప్రకారం సరికొత్త తెలుగు భాషలో తిరగరాయండి:
విభాగం: ${categoryName || "వార్తలు"}
ప్రస్తుత శీర్షిక: ${title}
వార్తా పాఠం:
${cleanRawBody.slice(0, 4000)}

పై సమాచారాన్ని యధాతథంగా కాపీ చేయకుండా, అన్ని వాస్తవాలు భద్రపరుస్తూ సరికొత్త కథనంగా అందించండి.`;

    const chatResponse = await chat({
      messages: [
        { role: "system", content: TELUGU_REWRITE_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      responseFormatJson: true,
      temperature: 0.4,
      maxTokens: 2500,
    });

    if (chatResponse?.content) {
      let parsed: any = null;
      try {
        parsed = JSON.parse(chatResponse.content);
      } catch {
        // In case of slight markdown fencing around JSON
        const match = chatResponse.content.match(/\{[\s\S]*\}/);
        if (match) parsed = JSON.parse(match[0]);
      }

      if (parsed && parsed.title && parsed.body) {
        return {
          title: cleanHeadline(parsed.title),
          body: parsed.body.startsWith("<p>") ? parsed.body : `<p>${parsed.body}</p>`,
          summary: (parsed.summary || stripHtmlTags(parsed.body)).slice(0, 160),
          tags: Array.isArray(parsed.tags) ? parsed.tags : [],
          isAiGenerated: true,
        };
      }
    }
  } catch (aiErr) {
    console.warn("[news-rewriter] LLM rewrite failed, falling back to procedural:", aiErr);
  }

  return proceduralRewrite(title, body, summary);
}

