import type { CasterLanguage } from "@/types/database";

export interface YouTubeLiveRssChannel {
  channelId: string;
  uploadsPlaylistId: string;
  name: string;
  slug: string;
  handle: string;
  channelUrl: string;
  language: CasterLanguage;
  isOfficial: boolean;
  priority: number;
  cs2Only: boolean;
}

export interface DiscoveredYouTubeLiveStream {
  videoId: string;
  title: string;
  publishedAt: string;
  updatedAt: string;
  streamUrl: string;
  embedUrl: string;
  channel: YouTubeLiveRssChannel;
}

/**
 * Verified CS2 tournament & Vietnamese caster YouTube channels whose public RSS feeds
 * expose active & upcoming live broadcasts with ZERO API key and ZERO quota cost.
 */
export const YOUTUBE_LIVE_RSS_CHANNELS: readonly YouTubeLiveRssChannel[] = [
  {
    channelId: "UC5jpxDZx4yoBo324pMQ91Ww",
    uploadsPlaylistId: "UU5jpxDZx4yoBo324pMQ91Ww",
    name: "PGL Official (YouTube)",
    slug: "pgl-official-youtube",
    handle: "@PGL",
    channelUrl: "https://www.youtube.com/@PGL",
    language: "en",
    isOfficial: true,
    priority: 45,
    cs2Only: false,
  },
  {
    channelId: "UCPq2ETz4aAGo2Z-8JisDPIA",
    uploadsPlaylistId: "UUPq2ETz4aAGo2Z-8JisDPIA",
    name: "ESL Counter-Strike (YouTube)",
    slug: "esl-cs-youtube",
    handle: "@ESLCS",
    channelUrl: "https://www.youtube.com/@ESLCS",
    language: "en",
    isOfficial: true,
    priority: 55,
    cs2Only: true,
  },
  {
    channelId: "UC9k--dE_UE0Faxzgb_DDkYQ",
    uploadsPlaylistId: "UU9k--dE_UE0Faxzgb_DDkYQ",
    name: "BLAST Premier (YouTube)",
    slug: "blast-premier-youtube",
    handle: "@BLASTPremier",
    channelUrl: "https://www.youtube.com/@BLASTPremier",
    language: "en",
    isOfficial: true,
    priority: 60,
    cs2Only: true,
  },
  {
    channelId: "UCj1P7chdcRFZioj7XW2d7mA",
    uploadsPlaylistId: "UUj1P7chdcRFZioj7XW2d7mA",
    name: "23 Creative VN",
    slug: "23-creative-vn",
    handle: "@23CreativeVN",
    channelUrl: "https://www.youtube.com/@23CreativeVN",
    language: "vi",
    isOfficial: false,
    priority: 8,
    cs2Only: false,
  },
  {
    channelId: "UC34VvdW4P5GSxtiAUwt5LXg",
    uploadsPlaylistId: "UU34VvdW4P5GSxtiAUwt5LXg",
    name: "23 FPS TV",
    slug: "23-fps-tv",
    handle: "@23FPSTV",
    channelUrl: "https://www.youtube.com/channel/UC34VvdW4P5GSxtiAUwt5LXg",
    language: "vi",
    isOfficial: false,
    priority: 9,
    cs2Only: true,
  },
  {
    channelId: "UCH3TuDb9oyj_SKf8kS9jJXg",
    uploadsPlaylistId: "UUH3TuDb9oyj_SKf8kS9jJXg",
    name: "500Bros CS2",
    slug: "500bros-cs2",
    handle: "@500BrosCS2",
    channelUrl: "https://www.youtube.com/@500BrosCS2",
    language: "vi",
    isOfficial: false,
    priority: 10,
    cs2Only: false,
  },
  {
    channelId: "UCy190lQo2B0menhwNJg07ug",
    uploadsPlaylistId: "UUy190lQo2B0menhwNJg07ug",
    name: "500BROS Esports (YouTube)",
    slug: "500bros-esports-youtube",
    handle: "@500BROSESPORTS",
    channelUrl: "https://www.youtube.com/channel/UCy190lQo2B0menhwNJg07ug",
    language: "vi",
    isOfficial: false,
    priority: 11,
    cs2Only: false,
  },
  {
    channelId: "UChRepe5ESkF7WtJ5YluB22g",
    uploadsPlaylistId: "UUhRepe5ESkF7WtJ5YluB22g",
    name: "Bomman",
    slug: "bomman-cs2-vn",
    handle: "@Bomman",
    channelUrl: "https://www.youtube.com/@Bomman",
    language: "vi",
    isOfficial: false,
    priority: 12,
    cs2Only: true,
  },
  {
    channelId: "UC3Y5UQrosfJSfh-AqbBaoCA",
    uploadsPlaylistId: "UU3Y5UQrosfJSfh-AqbBaoCA",
    name: "BLV Hữu Nghĩa",
    slug: "blv-huu-nghia-vn",
    handle: "@BLVHuuNghia",
    channelUrl: "https://www.youtube.com/channel/UC3Y5UQrosfJSfh-AqbBaoCA",
    language: "vi",
    isOfficial: false,
    priority: 14,
    cs2Only: true,
  },
] as const;

const RSS_TIMEOUT_MS = 5_000;
const RECENT_WINDOW_MS = 20 * 60 * 60 * 1_000; // 20 hours

const NON_CS2_PATTERN =
  /\b(valorant|dota\s*2|dota2|pubg|league\s*of\s*legends|mlbb|mobile\s*legends|apex\s*legends|overwatch|rocket\s*league|fortnite|free\s*fire|wallachia|the\s*international)\b/i;

const CS2_POSITIVE_PATTERN =
  /\b(cs2|cs:go|csgo|counter[\s-]*strike|pgl[\s\w-]*major|23\s*fps\s*tv|iem|blast|esl\s*pro\s*league|gotv|costream|co-stream)\b|#cs2|#pglmajor/i;

const HIGHLIGHT_ONLY_PATTERN =
  /\b(highlight|highlights|recap|best\s*moments?|best\s*clutches?|funny\s*moments?|top\s*\d+|fragmovie|in\s*3\s*min|tổng\s*hợp)\b/i;

const LIVE_BROADCAST_HINT_PATTERN =
  /^\[[A-Z0-9]+\]\s|\bvs\.?\b|\b(live|livestream|costream|co-stream|gotv|trực\s*tiếp|stream\s*[a-d]|major|stage\s*\d|round\s*\d|playoffs?|quarter-?final|semi-?final|grand\s*final)\b/i;

const XML_ENTITY_MAP: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
};

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (m) => XML_ENTITY_MAP[m] ?? m)
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function extractTag(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i"),
  );
  return match ? decodeXmlEntities(match[1]!.trim()) : "";
}

function isShortEntry(entryXml: string): boolean {
  return /<link[^>]+href="[^"]*\/shorts\/[^"]*"/i.test(entryXml);
}

async function fetchChannelRssNoStore(
  channel: YouTubeLiveRssChannel,
): Promise<DiscoveredYouTubeLiveStream[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RSS_TIMEOUT_MS);

  try {
    const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel.channelId)}`;
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/atom+xml, application/xml, text/xml",
        "User-Agent": "CS2MajorVNHub/1.0 (+https://cs2major.vn)",
      },
    });

    if (!response.ok) {
      return [];
    }

    const xml = await response.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi);
    if (!entries || entries.length === 0) return [];

    const nowMs = Date.now();
    const discovered: DiscoveredYouTubeLiveStream[] = [];

    for (const entryXml of entries) {
      if (isShortEntry(entryXml)) continue;

      const videoId = extractTag(entryXml, "yt:videoId");
      const title = extractTag(entryXml, "title");
      const publishedAt = extractTag(entryXml, "published");
      const updatedAt = extractTag(entryXml, "updated") || publishedAt;
      if (!videoId || !title || !publishedAt) continue;

      // Only inspect recent entries (published or updated within the last 20h)
      const pubMs = Date.parse(publishedAt) || 0;
      const updMs = Date.parse(updatedAt) || 0;
      const freshestMs = Math.max(pubMs, updMs);
      if (freshestMs > 0 && nowMs - freshestMs > RECENT_WINDOW_MS) {
        continue;
      }

      if (NON_CS2_PATTERN.test(title)) continue;
      if (HIGHLIGHT_ONLY_PATTERN.test(title)) continue;

      const description = extractTag(entryXml, "media:description").slice(
        0,
        500,
      );
      if (
        !channel.cs2Only &&
        !CS2_POSITIVE_PATTERN.test(`${title}\n${description}`)
      ) {
        continue;
      }

      if (!LIVE_BROADCAST_HINT_PATTERN.test(title)) continue;

      discovered.push({
        videoId,
        title,
        publishedAt,
        updatedAt,
        streamUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`,
        channel,
      });
    }

    return discovered;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches recent live/upcoming CS2 match broadcasts from verified YouTube channels via RSS.
 * Requires zero API keys and zero YouTube Data API quota.
 */
export async function discoverYouTubeLiveStreamsFromRss(): Promise<
  DiscoveredYouTubeLiveStream[]
> {
  const results = await Promise.all(
    YOUTUBE_LIVE_RSS_CHANNELS.map((channel) => fetchChannelRssNoStore(channel)),
  );
  return results.flat();
}
