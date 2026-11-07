import { XMLParser } from "fast-xml-parser";
import { cleanHeadline } from "@/lib/slug";

export interface ParsedMediaItem {
  url: string;
  type?: string;
  medium?: "image" | "video" | "audio";
  width?: number;
  height?: number;
  title?: string;
  isPrimary?: boolean;
}

export interface ParsedRssItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  author?: string;
  summary: string;
  content?: string;
  categories: string[];
  imageUrl: string | null;
  mediaFiles: ParsedMediaItem[];
  sourceName?: string;
}

export interface ParsedRssFeed {
  title: string;
  description: string;
  link: string;
  language?: string;
  items: ParsedRssItem[];
}

function decodeHtmlEntities(str: string): string {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCharCode(parseInt(dec, 10));
      } catch {
        return _;
      }
    });
}

export function stripHtml(html: string): string {
  if (!html) return "";
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function isValidImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const clean = url.trim();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return false;
  // Ignore tracking pixels & analytics feeds
  if (
    clean.includes("1x1") ||
    clean.includes("tracking") ||
    clean.includes("feedsportal.com") ||
    clean.includes("feedburner.com/~r") ||
    clean.includes("pixel.") ||
    clean.endsWith(".ico")
  ) {
    return false;
  }
  return true;
}

function extractImagesFromHtml(html: string): string[] {
  if (!html) return [];
  const urls: string[] = [];
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
  let match;
  while ((match = imgRegex.exec(html)) !== null) {
    const src = match[1];
    if (isValidImageUrl(src)) {
      urls.push(src);
    }
  }
  return urls;
}

function normalizeDate(raw?: string | number): string {
  if (!raw) return new Date().toISOString();
  try {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d.toISOString();
  } catch {}
  return new Date().toISOString();
}

/**
 * Fetch and parse any RSS 2.0, Atom, or Media RSS feed into structured items.
 */
export async function parseRssFeed(feedUrl: string): Promise<ParsedRssFeed> {
  const res = await fetch(feedUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept": "application/rss+xml, application/rdf+xml, application/atom+xml, application/xml, text/xml, */*",
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch RSS feed (${res.status} ${res.statusText})`);
  }

  const xmlText = await res.text();
  if (!xmlText || xmlText.trim().length === 0) {
    throw new Error("RSS feed returned an empty response.");
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    cdataPropName: "__cdata",
    textNodeName: "#text",
  });

  let parsed: any;
  try {
    parsed = parser.parse(xmlText);
  } catch (err: any) {
    throw new Error(`Invalid XML/RSS format: ${err?.message || "Parsing failed"}`);
  }

  const channel = parsed.rss?.channel || parsed["rdf:RDF"]?.channel || parsed.feed || parsed;
  const feedTitle = decodeHtmlEntities(channel?.title?.__cdata || channel?.title?.["#text"] || channel?.title || "RSS Feed");
  const feedDesc = decodeHtmlEntities(channel?.description?.__cdata || channel?.description?.["#text"] || channel?.description || "");
  const feedLink = channel?.link?.["@_href"] || channel?.link || feedUrl;
  const feedLang = channel?.language || "te";

  let rawItems = channel?.item || channel?.entry || [];
  if (!Array.isArray(rawItems)) {
    rawItems = [rawItems];
  }

  const items: ParsedRssItem[] = [];

  for (const raw of rawItems) {
    if (!raw) continue;

    // Title
    const rawTitle = raw.title?.__cdata || raw.title?.["#text"] || raw.title || "";
    const cleanTitle = cleanHeadline(decodeHtmlEntities(String(rawTitle))).trim();
    if (!cleanTitle) continue;

    // Link
    const link = typeof raw.link === "string"
      ? raw.link
      : raw.link?.["@_href"] || raw.guid?.["#text"] || raw.guid || "";
    if (!link) continue;

    // PubDate
    const dateStr = raw.pubDate || raw.published || raw.updated || raw["dc:date"] || "";
    const publishedAt = normalizeDate(dateStr);

    // Author
    const author = decodeHtmlEntities(
      raw["dc:creator"]?.__cdata || raw["dc:creator"] || raw.author?.name || raw.author || ""
    ).trim();

    // Summary & Full Content
    const rawDesc = raw.description?.__cdata || raw.description?.["#text"] || raw.description || "";
    const rawContent = raw["content:encoded"]?.__cdata || raw["content:encoded"] || raw.content?.__cdata || raw.content?.["#text"] || raw.content || rawDesc;
    const cleanSummary = stripHtml(String(rawDesc)).slice(0, 300);
    const bodyHtml = String(rawContent || rawDesc || "");

    // Categories
    let cats: string[] = [];
    if (raw.category) {
      if (Array.isArray(raw.category)) {
        cats = raw.category.map((c: any) => (typeof c === "string" ? c : c?.["#text"] || c?.["@_term"] || "")).filter(Boolean);
      } else if (typeof raw.category === "string") {
        cats = [raw.category];
      } else if (raw.category?.["#text"] || raw.category?.["@_term"]) {
        cats = [raw.category["#text"] || raw.category["@_term"]];
      }
    }

    // Media and enclosures detection
    const mediaFiles: ParsedMediaItem[] = [];
    let detectedImage: string | null = null;

    // 1. Check <enclosure>
    if (raw.enclosure) {
      const encList = Array.isArray(raw.enclosure) ? raw.enclosure : [raw.enclosure];
      for (const enc of encList) {
        const url = enc["@_url"];
        const type = enc["@_type"] || "";
        if (isValidImageUrl(url)) {
          if (!detectedImage) detectedImage = url;
          mediaFiles.push({
            url,
            type: type || "image/jpeg",
            medium: type.startsWith("video/") ? "video" : type.startsWith("audio/") ? "audio" : "image",
            isPrimary: !detectedImage || detectedImage === url,
          });
        }
      }
    }

    // 2. Check <media:content>
    if (raw["media:content"]) {
      const mList = Array.isArray(raw["media:content"]) ? raw["media:content"] : [raw["media:content"]];
      for (const m of mList) {
        const url = m["@_url"];
        const type = m["@_type"] || "";
        const medium = m["@_medium"] || (type.startsWith("video/") ? "video" : "image");
        if (isValidImageUrl(url)) {
          if (!detectedImage) detectedImage = url;
          mediaFiles.push({
            url,
            type: type || "image/jpeg",
            medium,
            width: m["@_width"] ? Number(m["@_width"]) : undefined,
            height: m["@_height"] ? Number(m["@_height"]) : undefined,
            isPrimary: !detectedImage || detectedImage === url,
          });
        }
      }
    }

    // 3. Check <media:thumbnail>
    if (raw["media:thumbnail"]) {
      const tList = Array.isArray(raw["media:thumbnail"]) ? raw["media:thumbnail"] : [raw["media:thumbnail"]];
      for (const t of tList) {
        const url = t["@_url"];
        if (isValidImageUrl(url)) {
          if (!detectedImage) detectedImage = url;
          mediaFiles.push({
            url,
            medium: "image",
            isPrimary: !detectedImage || detectedImage === url,
          });
        }
      }
    }

    // 4. Check HTML in body/description for <img> tags
    const htmlImgs = [...extractImagesFromHtml(bodyHtml), ...extractImagesFromHtml(String(rawDesc))];
    for (const imgUrl of htmlImgs) {
      if (!detectedImage) detectedImage = imgUrl;
      if (!mediaFiles.some((m) => m.url === imgUrl)) {
        mediaFiles.push({
          url: imgUrl,
          medium: "image",
          isPrimary: detectedImage === imgUrl,
        });
      }
    }

    items.push({
      id: raw.guid?.["#text"] || raw.guid || link || `rss-${Date.now()}-${Math.random()}`,
      title: cleanTitle,
      link,
      publishedAt,
      author: author || undefined,
      summary: cleanSummary || cleanTitle,
      content: bodyHtml,
      categories: cats,
      imageUrl: detectedImage,
      mediaFiles,
      sourceName: feedTitle,
    });
  }

  return {
    title: feedTitle,
    description: feedDesc,
    link: feedLink,
    language: feedLang,
    items,
  };
}

/**
 * Extract article body paragraphs and open-graph image directly from web URL when RSS only provides a snippet.
 */
export async function extractArticleFromWeb(url: string): Promise<{ text: string; image?: string } | null> {
  if (!url || !url.startsWith("http")) return null;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(6000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const html = await res.text();
    const ogImg =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];

    let imageCandidate = ogImg;
    if (
      imageCandidate &&
      (imageCandidate.toLowerCase().includes("logo.") ||
        imageCandidate.toLowerCase().includes("logo-") ||
        imageCandidate.toLowerCase().includes("/logo"))
    ) {
      imageCandidate = undefined;
    }

    if (!imageCandidate) {
      const twitterImg =
        html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i)?.[1];
      if (twitterImg && !twitterImg.toLowerCase().includes("logo")) {
        imageCandidate = twitterImg;
      }
    }

    if (!imageCandidate) {
      // Look for article image tags common in Telugu CMSs (Sakshi, etc.)
      const articleImg = html.match(
        /<img[^>]+src=["']([^"']+(?:article_images|wp-content\/uploads|post_images|gallery_images)[^"']+)["']/i
      )?.[1];
      if (articleImg) {
        try {
          imageCandidate = articleImg.startsWith("http") ? articleImg : new URL(articleImg, url).href;
        } catch {
          imageCandidate = articleImg;
        }
      }
    }

    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[\s\S]*?<\/nav>/gi, "")
      .replace(/<header[\s\S]*?<\/header>/gi, "")
      .replace(/<footer[\s\S]*?<\/footer>/gi, "");

    const pMatches = cleaned.match(/<p[^>]*>([\s\S]*?)<\/p>/gi);
    if (pMatches) {
      const paras = pMatches
        .map((p) => p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
        .filter(
          (p) =>
            p.length > 50 &&
            !p.toLowerCase().includes("copyright") &&
            !p.toLowerCase().includes("cookie") &&
            !p.toLowerCase().includes("privacy policy")
        );
      if (paras.length > 0) {
        return {
          text: paras.map((p) => `<p>${p}</p>`).join("\n"),
          image: imageCandidate || undefined,
        };
      }
    }
  } catch {}
  return null;
}
