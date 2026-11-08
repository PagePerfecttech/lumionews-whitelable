// YouTube Channel and Video extraction helper without mandatory API quota.
// Extracts videos, shorts, titles, and thumbnails directly via YouTube's public web and oembed endpoints.

export interface YouTubeItemPreview {
  videoId: string;
  title: string;
  thumbnail: string;
  isShort: boolean;
  url: string;
}

export interface YouTubeChannelPreview {
  channelTitle: string;
  channelAvatar?: string;
  channelUrl: string;
  items: YouTubeItemPreview[];
}

const SINGLE_YT_REGEX = /(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

export function extractVideoId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(SINGLE_YT_REGEX);
  return match ? match[1] : null;
}

export function isYouTubeVideo(url: string): boolean {
  return Boolean(extractVideoId(url));
}

export function isYouTubeChannel(url: string): boolean {
  if (isYouTubeVideo(url)) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith("@") ||
    /youtube\.com\/@([\w.-]+)/i.test(trimmed) ||
    /youtube\.com\/channel\/(UC[\w-]{22})/i.test(trimmed) ||
    /youtube\.com\/(?:c|user)\/([\w.-]+)/i.test(trimmed)
  );
}

export async function fetchSingleVideoPreview(urlOrId: string): Promise<YouTubeItemPreview | null> {
  const videoId = extractVideoId(urlOrId);
  if (!videoId) return null;

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const isShort = urlOrId.includes("/shorts/");

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
    );
    if (oembedRes.ok) {
      const data = await oembedRes.json();
      return {
        videoId,
        title: data.title || `YouTube Video (${videoId})`,
        thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        isShort,
        url: isShort ? `https://www.youtube.com/shorts/${videoId}` : canonicalUrl,
      };
    }
  } catch {}

  return {
    videoId,
    title: `YouTube Video (${videoId})`,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    isShort,
    url: isShort ? `https://www.youtube.com/shorts/${videoId}` : canonicalUrl,
  };
}

export async function fetchChannelVideosAndShorts(channelUrl: string): Promise<YouTubeChannelPreview | null> {
  let baseUrl = channelUrl.trim();
  if (baseUrl.startsWith("@")) {
    baseUrl = `https://www.youtube.com/${baseUrl}`;
  }
  if (!baseUrl.startsWith("http")) {
    baseUrl = `https://${baseUrl}`;
  }
  baseUrl = baseUrl.replace(/\/+(videos|shorts|featured|playlists|community)?\/?$/, "");

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
  };

  const [videosRes, shortsRes] = await Promise.all([
    fetch(`${baseUrl}/videos`, { headers }).catch(() => null),
    fetch(`${baseUrl}/shorts`, { headers }).catch(() => null),
  ]);

  let channelTitle = "YouTube Channel";
  let channelAvatar: string | undefined = undefined;
  const items: YouTubeItemPreview[] = [];
  const seen = new Set<string>();

  function parseYtInitialData(html: string): any {
    try {
      const m = html.match(/var ytInitialData\s*=\s*({.+?});<\/script>/);
      if (m && m[1]) return JSON.parse(m[1]);
    } catch {}
    return null;
  }

  // Parse long-form videos
  if (videosRes && videosRes.ok) {
    const html = await videosRes.text();
    const data = parseYtInitialData(html);
    if (data) {
      const meta = data.metadata?.channelMetadataRenderer;
      if (meta?.title) channelTitle = meta.title;
      if (meta?.avatar?.thumbnails?.[0]?.url) channelAvatar = meta.avatar.thumbnails[0].url;

      function walkVideos(obj: any) {
        if (!obj || typeof obj !== "object") return;
        if (obj.videoRenderer) {
          const v = obj.videoRenderer;
          const vid = v.videoId;
          if (vid && !seen.has(vid)) {
            seen.add(vid);
            const title = v.title?.runs?.[0]?.text || v.title?.simpleText || `Video (${vid})`;
            items.push({
              videoId: vid,
              title,
              thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              isShort: false,
              url: `https://www.youtube.com/watch?v=${vid}`,
            });
          }
        } else if (obj.lockupViewModel) {
          const v = obj.lockupViewModel;
          const vid = v.contentId;
          if (vid && !seen.has(vid)) {
            seen.add(vid);
            const title = v.metadata?.lockupMetadataViewModel?.title?.content || `Video (${vid})`;
            items.push({
              videoId: vid,
              title,
              thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              isShort: false,
              url: `https://www.youtube.com/watch?v=${vid}`,
            });
          }
        }
        for (const k of Object.keys(obj)) {
          walkVideos(obj[k]);
        }
      }
      walkVideos(data);
    }
  }

  // Parse shorts
  if (shortsRes && shortsRes.ok) {
    const html = await shortsRes.text();
    const data = parseYtInitialData(html);
    if (data) {
      const meta = data.metadata?.channelMetadataRenderer;
      if (!channelTitle || channelTitle === "YouTube Channel") {
        if (meta?.title) channelTitle = meta.title;
      }
      if (!channelAvatar && meta?.avatar?.thumbnails?.[0]?.url) {
        channelAvatar = meta.avatar.thumbnails[0].url;
      }

      function walkShorts(obj: any) {
        if (!obj || typeof obj !== "object") return;
        if (obj.reelItemRenderer) {
          const r = obj.reelItemRenderer;
          const vid = r.videoId;
          if (vid && !seen.has(vid)) {
            seen.add(vid);
            const title = r.headline?.simpleText || r.accessibility?.accessibilityData?.label || `Short (${vid})`;
            items.push({
              videoId: vid,
              title,
              thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              isShort: true,
              url: `https://www.youtube.com/shorts/${vid}`,
            });
          }
        } else if (obj.shortsLockupViewModel) {
          const s = obj.shortsLockupViewModel;
          const vid = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
          if (vid && !seen.has(vid)) {
            seen.add(vid);
            const title = s.overlayMetadata?.primaryText?.content || `Short (${vid})`;
            items.push({
              videoId: vid,
              title,
              thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              isShort: true,
              url: `https://www.youtube.com/shorts/${vid}`,
            });
          }
        }
        for (const k of Object.keys(obj)) {
          walkShorts(obj[k]);
        }
      }
      walkShorts(data);
    }
  }

  // Fallback regex scan if JSON structure was wrapped or obfuscated
  if (items.length === 0) {
    const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
    const sources = [
      { res: videosRes, isShort: false },
      { res: shortsRes, isShort: true },
    ];
    for (const src of sources) {
      if (src.res && src.res.ok) {
        try {
          const text = await src.res.clone().text();
          let m: RegExpExecArray | null;
          while ((m = regex.exec(text)) !== null) {
            const vid = m[1];
            if (!seen.has(vid)) {
              seen.add(vid);
              items.push({
                videoId: vid,
                title: `YouTube ${src.isShort ? "Short" : "Video"} (${vid})`,
                thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                isShort: src.isShort,
                url: src.isShort ? `https://www.youtube.com/shorts/${vid}` : `https://www.youtube.com/watch?v=${vid}`,
              });
            }
          }
        } catch {}
      }
    }
  }

  if (items.length === 0) return null;

  return {
    channelTitle,
    channelAvatar,
    channelUrl: baseUrl,
    items,
  };
}

