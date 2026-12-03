import { XMLParser } from "fast-xml-parser";
import { safeFetch } from "./ssrf-guard";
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
  } catch { }
  return new Date().toISOString();
}

/**
 * SSRF Guard: Validates that an outbound target URL is a safe public HTTP/HTTPS endpoint,
 * blocking internal IP ranges, cloud metadata services, and local loopbacks.
 */
export function assertSafeUrl(urlString: string): void {
  if (!urlString || typeof urlString !== "string") {
    throw new Error("Invalid URL target");
  }
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error("Malformed URL target");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS protocols are permitted");
  }

  const hostname = parsed.hostname.toLowerCase();

  // Block localhost, link-local, loopback, and metadata
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "169.254.169.254" || // AWS / Azure / GCP IMDS
    hostname === "metadata.google.internal" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Access to internal, loopback, or cloud metadata endpoints is prohibited");
  }

  // Block private RFC 1918 IPv4 ranges
  const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const match = hostname.match(ipv4Regex);
  if (match) {
    const [, o1, o2] = match.map(Number);
    if (
      o1 === 10 || // 10.0.0.0/8
      o1 === 127 || // 127.0.0.0/8
      (o1 === 172 && o2 >= 16 && o2 <= 31) || // 172.16.0.0/12
      (o1 === 192 && o2 === 168) || // 192.168.0.0/16
      (o1 === 169 && o2 === 254) || // 169.254.0.0/16
      o1 === 0 // 0.0.0.0/8
    ) {
      throw new Error("Access to private network address ranges is prohibited");
    }
  }
}

/**
 * Fetch and parse any RSS 2.0, Atom, or Media RSS feed into structured items.
 */
export async function parseRssFeed(feedUrl: string): Promise<ParsedRssFeed> {
  assertSafeUrl(feedUrl);
  const res = await safeFetch(feedUrl, {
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
      const catList = Array.isArray(raw.category) ? raw.category : [raw.category];
      cats = catList
        .map((c: any) => {
          if (typeof c === "string") return c.trim();
          const val = c?.__cdata || c?.["#text"] || c?.["@_term"] || "";
          return typeof val === "string" ? val.trim() : "";
        })
        .filter(Boolean);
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
    assertSafeUrl(url);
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
  } catch { }
  return null;
}

export interface CategoryLike {
  id: string;
  name: string;
  slug: string;
  nameEn?: string | null;
}

interface CategoryMatchRule {
  slug: string;
  aliases: string[];
  urlPatterns: string[];
  tagKeywords: string[];
  textKeywords: string[];
}

const CATEGORY_RULES: CategoryMatchRule[] = [
  {
    slug: "bollywood",
    aliases: ["బాలీవుడ్", "bollywood", "hindi-cinema", "hindi-movies"],
    urlPatterns: [
      "/bollywood",
      "/hindi-cinema",
      "/hindi-movies",
      "bollywood",
      "hindi-film",
    ],
    tagKeywords: [
      "బాలీవుడ్",
      "హిందీ సినిమా",
      "హిందీ మూవీ",
      "హిందీ",
      "bollywood",
      "hindi cinema",
      "hindi movies",
    ],
    textKeywords: [
      "బాలీవుడ్",
      "హిందీ సినిమా",
      "హిందీ చిత్రం",
      "ముంబై",
      "షారుఖ్ ఖాన్",
      "షారుక్",
      "సల్మాన్ ఖాన్",
      "సల్మాన్",
      "అమీర్ ఖాన్",
      "దీపికా పదుకొణె",
      "దీపికా",
      "రణబీర్ కపూర్",
      "రణబీర్",
      "కరణ్ జోహార్",
      "ఆలియా భట్",
      "కత్రినా కైఫ్",
      "హృతిక్ రోషన్",
      "అక్షయ్ కుమార్",
      "అజయ్ దేవగణ్",
      "శ్రద్ధా కపూర్",
      "కరీనా కపూర్",
      "రణ్‌వీర్ సింగ్",
      "కియారా అద్వానీ",
      "జాన్వీ కపూర్",
      "కార్తీక్ ఆర్యన్",
      "వరుణ్ ధావన్",
      "సిద్ధార్థ్ మల్హోత్రా",
      "రోహిత్ శెట్టి",
      "యష్ రాజ్ ఫిల్మ్స్",
      "ధర్మ ప్రొడక్షన్స్",
      "bollywood",
      "shah rukh khan",
      "salman khan",
      "ranbir kapoor",
      "deepika padukone",
      "alia bhatt",
      "karan johar",
    ],
  },
  {
    slug: "hollywood",
    aliases: ["హాలీవుడ్", "hollywood", "english-movies"],
    urlPatterns: [
      "/hollywood",
      "/english-movies",
      "hollywood",
      "english-cinema",
    ],
    tagKeywords: [
      "హాలీవుడ్",
      "ఇంగ్లీష్ సినిమా",
      "hollywood",
      "english cinema",
      "oscar",
      "oscars",
      "academy awards",
    ],
    textKeywords: [
      "హాలీవుడ్",
      "మార్వెల్",
      "డీసీ",
      "ఆస్కార్",
      "టామ్ క్రూజ్",
      "జేమ్స్ కామెరూన్",
      "క్రిస్టోఫర్ నోలన్",
      "వార్నర్ బ్రదర్స్",
      "అవతార్",
      "అవెంజర్స్",
      "డిస్నీ",
      "టైటానిక్",
      "hollywood",
      "marvel",
      "dc comics",
      "oscar",
      "academy awards",
      "christopher nolan",
      "tom cruise",
    ],
  },
  {
    slug: "ott",
    aliases: ["ఓటీటీ", "ott", "web-series", "streaming"],
    urlPatterns: [
      "/ott",
      "/web-series",
      "/streaming",
      "ott-releases",
      "ott-news",
    ],
    tagKeywords: [
      "ఓటీటీ",
      "వెబ్ సిరీస్",
      "స్ట్రీమింగ్",
      "ott",
      "web series",
      "netflix",
      "prime video",
      "aha",
      "hotstar",
      "zee5",
    ],
    textKeywords: [
      "ఓటీటీ",
      "ఓటీటీ రిలీజ్",
      "స్ట్రీమింగ్",
      "నెట్‌ఫ్లిక్స్",
      "అమెజాన్ ప్రైమ్",
      "ఆహా",
      "డిస్నీ ప్లస్ హాట్‌స్టార్",
      "జీ5",
      "సోనీ లివ్",
      "వెబ్ సిరీస్",
      "ఈ వారం ఓటీటీ",
      "డిజిటల్ స్ట్రీమింగ్",
      "ott",
      "netflix",
      "prime video",
      "aha video",
      "zee5",
      "hotstar",
      "sony liv",
      "web series",
    ],
  },
  {
    slug: "movie-reviews",
    aliases: ["సినిమా రివ్యూలు", "movie-reviews", "reviews", "review"],
    urlPatterns: [
      "/movie-reviews",
      "/reviews",
      "/cinema-review",
      "/review",
    ],
    tagKeywords: [
      "సినిమా రివ్యూ",
      "సమీక్ష",
      "మూవీ రివ్యూ",
      "movie review",
      "review",
      "reviews",
    ],
    textKeywords: [
      "సినిమా రివ్యూ",
      "మూవీ రివ్యూ",
      "రివ్యూ & రేటింగ్",
      "సమీక్ష",
      "రేటింగ్:",
      "విశ్లేషణ",
      "కథా విశ్లేషణ",
      "నటీనటుల ప్రతిభ",
      "ప్లస్ పాయింట్స్",
      "మైనస్ పాయింట్స్",
      "తీర్పు:",
      "మూవీ సమీక్ష",
      "movie review",
    ],
  },
  {
    slug: "tollywood",
    aliases: ["టాలీవుడ్", "tollywood", "telugu-cinema"],
    urlPatterns: [
      "/tollywood",
      "/telugu-cinema",
      "/telugu-movies",
      "tollywood",
    ],
    tagKeywords: [
      "టాలీవుడ్",
      "తెలుగు సినిమా",
      "tollywood",
      "telugu cinema",
    ],
    textKeywords: [
      "టాలీవుడ్",
      "తెలుగు సినిమా",
      "ప్రభాస్",
      "మహేష్ బాబు",
      "పవన్ కళ్యాణ్",
      "చిరంజీవి",
      "అల్లు అర్జున్",
      "రామ్ చరణ్",
      "జూనియర్ ఎన్టీఆర్",
      "ఎన్టీఆర్",
      "బాలకృష్ణ",
      "వెంకటేష్",
      "నాగార్జున",
      "నాని",
      "విజయ్ దేవరకొండ",
      "రాజమౌళి",
      "సుకుమార్",
      "త్రివిక్రమ్",
      "కొరటాల శివ",
      "ప్రశాంత్ నీల్",
    ],
  },
  {
    slug: "entertainment",
    aliases: ["సినిమా", "cinema", "movies", "films"],
    urlPatterns: [
      "/entertainment",
      "/cinema",
      "/movies",
      "/films",
      "/photos/movies",
      "/video/cinema",
      "movie-news",
    ],
    tagKeywords: [
      "ఎంటర్టైన్‌మెంట్",
      "సినిమా",
      "మూవీ",
      "ఫిల్మ్",
      "entertainment",
      "cinema",
      "movies",
      "movie",
    ],
    textKeywords: [
      "సినిమా",
      "మూవీ",
      "చిత్రం",
      "నటుడు",
      "నటి",
      "హీరో",
      "హీరోయిన్",
      "దర్శకుడు",
      "నిర్మాత",
      "టీజర్",
      "ట్రైలర్",
      "బాక్సాఫీస్",
      "కలెక్షన్",
      "రివ్యూ",
      "పాట",
      "సాంగ్",
      "షూటింగ్",
      "థియేటర్",
      "డైరెక్టర్",
      "cinema",
      "movie",
      "film",
      "actor",
      "actress",
      "trailer",
      "teaser",
      "box office",
    ],
  },
  {
    slug: "sports",
    aliases: ["క్రీడలు", "sports", "cricket"],
    urlPatterns: [
      "/sports",
      "/cricket",
      "/cricket-news",
      "/ipl",
      "/football",
      "/tennis",
      "/badminton",
      "/hockey",
      "sports-news",
    ],
    tagKeywords: [
      "క్రీడలు",
      "క్రికెట్",
      "స్పోర్ట్స్",
      "sports",
      "cricket",
      "ipl",
      "football",
      "sports news",
      "t20",
      "odi",
      "test match",
    ],
    textKeywords: [
      "క్రీడలు",
      "క్రికెట్",
      "మ్యాచ్",
      "వికెట్",
      "సెంచరీ",
      "సిక్సర్",
      "రోహిత్",
      "కోహ్లీ",
      "ధోని",
      "గిల్",
      "ఐపీఎల్",
      "బ్యాటర్",
      "బౌలర్",
      "వరల్డ్ కప్",
      "ట్రోఫీ",
      "విజేత",
      "స్కోర్",
      "భారత్ వర్సెస్",
      "చేజింగ్",
      "cricket",
      "sports",
      "ipl",
      "match",
      "wicket",
      "century",
      "sixer",
      "batter",
      "bowler",
      "goal",
      "tournament",
    ],
  },
  {
    slug: "crime",
    aliases: ["క్రైమ్", "నేరాలు", "crime", "crimes"],
    urlPatterns: [
      "/crime",
      "/crimes",
      "/accident",
      "/police",
      "/arrest",
      "kills-",
      "murder-",
      "robbery",
      "theft",
      "cyber-crime",
    ],
    tagKeywords: [
      "క్రైమ్",
      "నేరాలు",
      "దారుణం",
      "పోలీస్",
      "crime",
      "crimes",
      "police",
      "accident",
    ],
    textKeywords: [
      "హత్య",
      "అరెస్ట్",
      "క్రైమ్",
      "నేరం",
      "పోలీసులు",
      "దారుణం",
      "కిడ్నాప్",
      "దోపిడీ",
      "మోసం",
      "మర్డర్",
      "ఎన్‌కౌంటర్",
      "దాడి",
      "కేసు నమోదు",
      "నిందితుడు",
      "చనిపో",
      "శవం",
      "తీవ్ర గాయాలు",
      "crime",
      "murder",
      "arrest",
      "killed",
      "police",
      "stolen",
      "accident",
      "fraud",
    ],
  },
  {
    slug: "business",
    aliases: ["బిజినెస్", "business", "economy", "finance"],
    urlPatterns: [
      "/business",
      "/economy",
      "/gold-rates",
      "/stock-market",
      "/stocks",
      "/market",
      "/finance",
      "/banking",
    ],
    tagKeywords: [
      "బిజినెస్",
      "వ్యాపారం",
      "మార్కెట్",
      "ఆర్థికం",
      "business",
      "economy",
      "market",
      "finance",
      "gold",
    ],
    textKeywords: [
      "బిజినెస్",
      "బంగారం",
      "వెండి",
      "తులం రేటు",
      "సెన్సెక్స్",
      "నిఫ్టీ",
      "స్టాక్ మార్కెట్",
      "వ్యాపారం",
      "పెట్రోల్",
      "డీజిల్ ధర",
      "డాలర్",
      "ఆర్బీఐ",
      "రూపాయి",
      "షేర్లు",
      "కంపెనీ",
      "లాభాలు",
      "నష్టాలు",
      "business",
      "gold rate",
      "sensex",
      "nifty",
      "economy",
      "market",
      "share market",
      "stock",
    ],
  },
  {
    slug: "devotional",
    aliases: ["భక్తి", "రాశి ఫలాలు", "devotional", "astrology", "spiritual"],
    urlPatterns: [
      "/astrology",
      "/devotional",
      "/horoscope",
      "/spiritual",
      "/temples",
      "/bhakthi",
      "/rasi-phalalu",
      "/panchangam",
    ],
    tagKeywords: [
      "భక్తి",
      "జ్యోతిష్యం",
      "రాశి ఫలాలు",
      "ఆధ్యాత్మికం",
      "devotional",
      "astrology",
      "horoscope",
      "spiritual",
      "temple",
    ],
    textKeywords: [
      "భక్తి",
      "జ్యోతిష్యం",
      "రాశి ఫలాలు",
      "తిరుమల",
      "వేంకటేశ్వర",
      "ఆలయం",
      "పూజ",
      "దేవాలయం",
      "గ్రహం",
      "దీపావళి",
      "పండుగ",
      "దేవుడు",
      "శ్రీవారి",
      "ఉత్సవాలు",
      "స్వామి",
      "దర్శనం",
      "రాశి",
      "నక్షత్రం",
      "astrology",
      "horoscope",
      "temple",
      "devotional",
      "puja",
    ],
  },
  {
    slug: "politics",
    aliases: ["రాజకీయాలు", "politics", "political"],
    urlPatterns: [
      "/politics",
      "/political",
      "/election",
      "/elections",
      "/assembly",
      "/parliament",
      "telugu-news/politics",
    ],
    tagKeywords: [
      "రాజకీయాలు",
      "రాజకీయం",
      "ఎన్నికలు",
      "politics",
      "political",
      "elections",
    ],
    textKeywords: [
      "రాజకీయాలు",
      "రాజకీయం",
      "ఎన్నికలు",
      "సీఎం",
      "ముఖ్యమంత్రి",
      "మంత్రి",
      "చంద్రబాబు",
      "జగన్",
      "పవన్ కళ్యాణ్",
      "రేవంత్",
      "మోదీ",
      "రాహుల్ గాంధీ",
      "కాంగ్రెస్",
      "బీజేపీ",
      "వైసీపీ",
      "టీడీపీ",
      "జనసేన",
      "ఓట్ల",
      "పార్టీ",
      "ఎమ్మెల్యే",
      "ఎంపీ",
      "politics",
      "political",
      "election",
      "assembly",
      "parliament",
      "minister",
      "bjp",
      "congress",
      "tdp",
      "ysrcp",
    ],
  },
  {
    slug: "telangana",
    aliases: ["తెలంగాణ", "telangana", "hyderabad"],
    urlPatterns: [
      "/telangana",
      "/hyderabad",
      "telangana-news",
      "telugu-news/telangana",
    ],
    tagKeywords: [
      "తెలంగాణ",
      "హైదరాబాద్",
      "telangana",
      "hyderabad",
    ],
    textKeywords: [
      "తెలంగాణ",
      "హైదరాబాద్",
      "కేసీఆర్",
      "కేటీఆర్",
      "రేవంత్ రెడ్డి",
      "సికింద్రాబాద్",
      "వరంగల్",
      "ఖమ్మం",
      "కరీంనగర్",
      "telangana",
      "hyderabad",
    ],
  },
  {
    slug: "national",
    aliases: ["జాతీయం", "national", "india"],
    urlPatterns: [
      "/national",
      "/india",
      "/delhi",
      "/nation",
      "national-news",
    ],
    tagKeywords: [
      "జాతీయం",
      "భారత్",
      "దేశం",
      "national",
      "india",
      "nation",
    ],
    textKeywords: [
      "జాతీయం",
      "దేశవ్యాప్తంగా",
      "సుప్రీంకోర్టు",
      "లోక్‌సభ",
      "రాజ్యసభ",
      "కేంద్ర ప్రభుత్వం",
      "కేంద్రం",
      "ఢిల్లీ",
      "భారతదేశం",
      "రాష్ట్రపతి",
      "ప్రధాని మోదీ",
      "national",
      "delhi",
      "supreme court",
      "india",
      "parliament",
    ],
  },
  {
    slug: "international",
    aliases: ["అంతర్జాతీయం", "international", "world"],
    urlPatterns: [
      "/international",
      "/world",
      "/global",
      "world-news",
    ],
    tagKeywords: [
      "అంతర్జాతీయం",
      "ప్రపంచం",
      "international",
      "world",
      "global",
    ],
    textKeywords: [
      "అంతర్జాతీయం",
      "అమెరికా",
      "ఇజ్రాయెల్",
      "ఇరాన్",
      "రష్యా",
      "ఉక్రెయిన్",
      "చైనా",
      "ట్రంప్",
      "బైడెన్",
      "వైట్‌హౌస్",
      "international",
      "world",
      "usa",
      "global",
    ],
  },
  {
    slug: "technology",
    aliases: ["టెక్నాలజీ", "technology", "tech"],
    urlPatterns: [
      "/technology",
      "/tech",
      "/gadgets",
      "/mobiles",
    ],
    tagKeywords: [
      "టెక్నాలజీ",
      "గ్యాడ్జెట్స్",
      "technology",
      "tech",
      "gadgets",
    ],
    textKeywords: [
      "టెక్నాలజీ",
      "స్మార్ట్‌ఫోన్",
      "గూగుల్",
      "యాపిల్",
      "వాట్సాప్",
      "ఏఐ",
      "ఫీచర్లు",
      "లాంచ్",
      "technology",
      "smartphone",
      "ai",
      "app",
    ],
  },
  {
    slug: "andhra-pradesh",
    aliases: ["రాష్ట్రీయం", "ఆంధ్రప్రదేశ్", "andhra-pradesh", "ap"],
    urlPatterns: [
      "/andhra-pradesh",
      "/ap-news",
      "/andhra",
      "/amaravati",
      "/visakhapatnam",
      "/vijayawada",
      "/rayalaseema",
      "/state-news",
      "telugu-news/andhra-pradesh",
    ],
    tagKeywords: [
      "రాష్ట్రీయం",
      "ఆంధ్రప్రదేశ్",
      "ఏపీ",
      "రాష్ట్ర వార్తలు",
      "andhra pradesh",
      "ap",
      "andhra",
    ],
    textKeywords: [
      "ఆంధ్రప్రదేశ్",
      "ఏపీ",
      "అమరావతి",
      "విశాఖ",
      "విజయవాడ",
      "రాయలసీమ",
      "తిరుపతి",
      "కర్నూలు",
      "కడప",
      "అనంతపురం",
      "గుంటూరు",
      "నెల్లూరు",
      "రాష్ట్రవ్యాప్తంగా",
      "andhra",
      "ap",
      "amaravati",
      "vizag",
    ],
  },
];

/**
 * Automatically resolve and map any RSS story to its corresponding category in the platform.
 * Analyzes multiple signals: URL paths, RSS tags, title keywords, and summary terms.
 */
export function resolveCategoryForStory(
  story: {
    title: string;
    link: string;
    categories?: string[];
    summary?: string;
    content?: string;
  },
  availableCategories: CategoryLike[],
  fallbackCategoryId?: string | null
): CategoryLike | null {
  if (!availableCategories || availableCategories.length === 0) return null;

  // Build lookup index of DB categories by slug, name, and aliases
  const bySlug = new Map<string, CategoryLike>();
  const byName = new Map<string, CategoryLike>();

  for (const cat of availableCategories) {
    bySlug.set(cat.slug.toLowerCase().trim(), cat);
    byName.set(cat.name.toLowerCase().trim(), cat);
    if (cat.nameEn) byName.set(cat.nameEn.toLowerCase().trim(), cat);
  }

  // Helper to match category rule slug or alias to available DB category
  const findDbCategory = (slugOrAlias: string): CategoryLike | null => {
    const clean = slugOrAlias.toLowerCase().trim();
    if (bySlug.has(clean)) return bySlug.get(clean)!;
    if (byName.has(clean)) return byName.get(clean)!;

    // Special mappings
    if (clean === "telangana" && !bySlug.has("telangana")) {
      return bySlug.get("andhra-pradesh") || null;
    }
    if ((clean === "crime" || clean === "నేరాలు") && bySlug.has("crime")) {
      return bySlug.get("crime")!;
    }
    if (clean === "entertainment" && bySlug.has("entertainment")) {
      return bySlug.get("entertainment")!;
    }
    return null;
  };

  const url = (story.link || "").toLowerCase();
  const rawCats = (story.categories || []).map((c) => String(c).toLowerCase().trim());
  const text = `${story.title || ""} ${story.summary || ""}`.toLowerCase();

  // 1. Direct tag match against existing DB categories
  for (const catTag of rawCats) {
    for (const [key, dbCat] of byName.entries()) {
      if (catTag === key || catTag.includes(key)) {
        return dbCat;
      }
    }
    for (const [key, dbCat] of bySlug.entries()) {
      if (catTag === key || catTag.includes(key)) {
        return dbCat;
      }
    }
  }

  // 2. Score against predefined category rules
  let bestDbCat: CategoryLike | null = null;
  let highestScore = 0;

  for (const rule of CATEGORY_RULES) {
    const matchedDbCat = findDbCategory(rule.slug);
    if (!matchedDbCat) continue;

    let score = 0;

    // A. URL pattern matching (highest confidence)
    for (const pattern of rule.urlPatterns) {
      if (url.includes(pattern.toLowerCase())) {
        score += 35;
        break;
      }
    }

    // B. RSS Tag matching
    for (const tagKw of rule.tagKeywords) {
      const kw = tagKw.toLowerCase();
      for (const catTag of rawCats) {
        if (catTag.includes(kw)) {
          score += 25;
          break;
        }
      }
    }

    // C. Headline & Text Keyword scoring
    for (const word of rule.textKeywords) {
      if (text.includes(word.toLowerCase())) {
        score += 4;
      }
    }

    if (score > highestScore && score >= 10) {
      highestScore = score;
      bestDbCat = matchedDbCat;
    }
  }

  if (bestDbCat) {
    return bestDbCat;
  }

  // Fallback to designated category or first default category
  if (fallbackCategoryId) {
    const fallback = availableCategories.find((c) => c.id === fallbackCategoryId);
    if (fallback) return fallback;
  }

  return (
    findDbCategory("andhra-pradesh") ||
    findDbCategory("politics") ||
    availableCategories[0] ||
    null
  );
}

