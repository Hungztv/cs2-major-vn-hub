export interface YouTubeHighlightVideo {
  videoId: string;
  title: string;
  channelName: string;
  publishedAt: string;
  thumbnailUrl: string;
  videoUrl: string;
  channelId: string;
}

export interface TeamMatchHint {
  name?: string | null;
  acronym?: string | null;
  slug?: string | null;
}

interface YouTubeRssChannelConfig {
  id: string;
  name: string;
  /** True if the channel exclusively publishes CS2 / Counter-Strike content. */
  cs2Only: boolean;
  /** True if the channel is a dedicated CS2 highlights channel. */
  isHighlightChannel: boolean;
}

/**
 * Verified public YouTube channels returning HTTP 200 on
 * https://www.youtube.com/feeds/videos.xml?channel_id=<ID>
 */
export const YOUTUBE_CS2_CHANNELS: readonly YouTubeRssChannelConfig[] = [
  {
    id: "UC5jpxDZx4yoBo324pMQ91Ww",
    name: "PGL",
    cs2Only: false,
    isHighlightChannel: false,
  },
  {
    id: "UCPq2ETz4aAGo2Z-8JisDPIA",
    name: "ESL Counter-Strike",
    cs2Only: true,
    isHighlightChannel: false,
  },
  {
    id: "UCDQZcZZwv-RhxHxJpHCdmbQ",
    name: "ESL Counter-Strike Highlights",
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UC9k--dE_UE0Faxzgb_DDkYQ",
    name: "BLAST Premier",
    cs2Only: true,
    isHighlightChannel: false,
  },
  {
    id: "UCbWA4nLSXvfWnOS2Q4yP48A",
    name: "BLAST Premier CS2 Highlights",
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UCH3TuDb9oyj_SKf8kS9jJXg",
    name: "500Bros CS2",
    cs2Only: false,
    isHighlightChannel: false,
  },
] as const;

const CHANNEL_TIMEOUT_MS = 5_000;
const RSS_REVALIDATE_SECONDS = 1_800; // 30 minutes

const NON_CS2_PATTERN =
  /\b(valorant|dota\s*2|dota2|pubg|league\s*of\s*legends|mlbb|mobile\s*legends|apex\s*legends|overwatch|rocket\s*league|fortnite|free\s*fire|predator\s*league|wallachia|the\s*international)\b/i;

const CS2_POSITIVE_PATTERN =
  /\b(cs2|cs:go|csgo|counter[\s-]*strike|pgl\s*major|iem|blast|esl\s*pro\s*league|ewc\s*202\d)\b|#cs2|#pglmajor|#csgo/i;

const FULL_STREAM_OR_OFFTOPIC_PATTERN =
  /^\[[A-Z]\]\s|\b(livestream|full\s*match|full\s*stream|vod\s*vault|walkthrough|best\s*drawer|guess\s*the\s*game|barber|mahjong|majong|roasting|retrospective|cs\s*archives|how\s*close\s*do)\b/i;

const HIGHLIGHT_KEYWORD_PATTERN =
  /\b(highlight|highlights|recap|best\s*moments?|best\s*clutches?|funny\s*moments?|top\s*\d+|clutch|clutches|ace|insane|upset|4k|5k|headshots?|play\s*of|plays|match\s*point|mvp|moments?|fragmovie|tổng\s*hợp|pha\s*xử\s*lý|điên\s*rồ|cứu)\b/i;

const MATCHUP_VS_PATTERN = /\bvs\.?\b/i;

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

function extractAuthorName(entryXml: string): string {
  const authorBlock = entryXml.match(/<author>[\s\S]*?<\/author>/i);
  if (!authorBlock) return "";
  return extractTag(authorBlock[0], "name");
}

function isShortLink(entryXml: string): boolean {
  return /<link[^>]+href="[^"]*\/shorts\/[^"]*"/i.test(entryXml);
}

interface ParsedFeedEntry {
  video: YouTubeHighlightVideo;
  description: string;
  isShort: boolean;
  channelConfig: YouTubeRssChannelConfig;
}

function parseYouTubeRssXml(
  xml: string,
  channelConfig: YouTubeRssChannelConfig,
): ParsedFeedEntry[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi);
  if (!entries || entries.length === 0) return [];

  const parsed: ParsedFeedEntry[] = [];
  for (const entryXml of entries) {
    const videoId = extractTag(entryXml, "yt:videoId");
    const title = extractTag(entryXml, "title");
    const publishedAt = extractTag(entryXml, "published");
    if (!videoId || !title || !publishedAt) continue;

    const rawAuthor = extractAuthorName(entryXml);
    const channelName =
      channelConfig.id === "UCH3TuDb9oyj_SKf8kS9jJXg"
        ? "500Bros CS2"
        : rawAuthor || channelConfig.name;
    const description = extractTag(entryXml, "media:description");

    parsed.push({
      video: {
        videoId,
        title,
        channelName,
        publishedAt,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        channelId: channelConfig.id,
      },
      description,
      isShort: isShortLink(entryXml),
      channelConfig,
    });
  }

  return parsed;
}

function isCs2HighlightEntry(entry: ParsedFeedEntry): boolean {
  const { title } = entry.video;
  const combined = `${title}\n${entry.description.slice(0, 600)}`;

  // Always drop non-CS2 titles (e.g., VALORANT, Dota 2, Predator League)
  if (NON_CS2_PATTERN.test(title)) {
    return false;
  }

  // On multi-game channels, require explicit CS2 context in title or top of description
  if (!entry.channelConfig.cs2Only) {
    if (!CS2_POSITIVE_PATTERN.test(combined)) {
      return false;
    }
  }

  // Filter out full-day stream VODs and unrelated banter/quiz videos
  if (FULL_STREAM_OR_OFFTOPIC_PATTERN.test(title)) {
    return false;
  }

  // Dedicated CS2 highlight channels pass if they match highlight or matchup keywords
  if (entry.channelConfig.isHighlightChannel) {
    return (
      HIGHLIGHT_KEYWORD_PATTERN.test(title) || MATCHUP_VS_PATTERN.test(title)
    );
  }

  // Main channels: require explicit highlight / recap / best moments / clutch signals
  if (HIGHLIGHT_KEYWORD_PATTERN.test(title)) {
    return true;
  }

  // Also allow match-specific CS2 VOD/highlight titles containing "vs" + CS2/Major/Final context
  // unless they are clearly raw multi-hour livestreams
  if (
    MATCHUP_VS_PATTERN.test(title) &&
    !/\b(live\s*stream|livestream)\b/i.test(title) &&
    !/#livestream\b/i.test(entry.description.slice(0, 800)) &&
    /\b(highlight|recap|grand\s*final|chung\s*kết|semi|quarter|major|playoffs?)\b/i.test(
      title,
    )
  ) {
    return true;
  }

  return false;
}

function normalizeDedupTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/#\S+/g, " ")
    .replace(/\bplay\s*offs?\b/g, "playoffs")
    .replace(/\bin\s*3\s*(min|minutes?)\b/g, " ")
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/g, " ")
    .trim();
}

async function fetchSingleChannelRss(
  channelConfig: YouTubeRssChannelConfig,
): Promise<ParsedFeedEntry[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHANNEL_TIMEOUT_MS);

  try {
    const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelConfig.id)}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/atom+xml, application/xml, text/xml",
        "User-Agent": "CS2MajorVNHub/1.0 (+https://cs2major.vn)",
      },
      next: { revalidate: RSS_REVALIDATE_SECONDS },
    });

    if (!response.ok) {
      console.warn(
        `[youtube-rss] Channel ${channelConfig.name} (${channelConfig.id}) returned HTTP ${response.status}`,
      );
      return [];
    }

    const xml = await response.text();
    return parseYouTubeRssXml(xml, channelConfig);
  } catch (err) {
    console.warn(
      `[youtube-rss] Graceful fail for channel ${channelConfig.name} (${channelConfig.id}):`,
      err instanceof Error ? err.message : err,
    );
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fetches CS2 highlight/recap/best-moment videos in parallel from verified YouTube RSS feeds.
 * Each channel is wrapped in try/catch with a strict 5s timeout so one failure never blocks others.
 */
export async function fetchYouTubeCs2Highlights(): Promise<
  YouTubeHighlightVideo[]
> {
  const results = await Promise.all(
    YOUTUBE_CS2_CHANNELS.map((channel) => fetchSingleChannelRss(channel)),
  );

  const filtered = results.flat().filter(isCs2HighlightEntry);

  // Sort newest first; prefer non-short & dedicated highlight channel entries on close timestamps
  filtered.sort((a, b) => {
    const timeDiff =
      (Date.parse(b.video.publishedAt) || 0) -
      (Date.parse(a.video.publishedAt) || 0);
    if (Math.abs(timeDiff) > 3_600_000) {
      return timeDiff;
    }
    if (a.isShort !== b.isShort) {
      return a.isShort ? 1 : -1;
    }
    if (
      a.channelConfig.isHighlightChannel !== b.channelConfig.isHighlightChannel
    ) {
      return a.channelConfig.isHighlightChannel ? -1 : 1;
    }
    return timeDiff;
  });

  const seenVideoIds = new Set<string>();
  const seenNormalizedTitles = new Set<string>();
  const deduped: YouTubeHighlightVideo[] = [];

  for (const entry of filtered) {
    if (seenVideoIds.has(entry.video.videoId)) continue;
    const normTitle = normalizeDedupTitle(entry.video.title);
    if (normTitle.length > 10 && seenNormalizedTitles.has(normTitle)) continue;

    seenVideoIds.add(entry.video.videoId);
    if (normTitle.length > 10) {
      seenNormalizedTitles.add(normTitle);
    }
    deduped.push(entry.video);
  }

  return deduped;
}

const KNOWN_TEAM_ALIASES: ReadonlyArray<readonly string[]> = [
  ["natus vincere", "navi", "na'vi"],
  ["team spirit", "spirit"],
  ["the mongolz", "themongolz", "mongolz", "mglz"],
  ["faze clan", "faze"],
  ["team vitality", "vitality"],
  ["g2 esports", "g2"],
  ["team liquid", "liquid"],
  ["ninjas in pyjamas", "nip"],
  ["virtus.pro", "virtus pro", "vp"],
  ["team falcons", "falcons"],
  ["furia esports", "furia"],
  ["mouz", "mousesports"],
  ["astralis"],
  ["heroic"],
  ["eternal fire"],
  ["complexity", "complexity gaming"],
  ["gamerlegion"],
  ["pain gaming", "pain"],
  ["imperial esports", "imperial"],
  ["mibr"],
  ["3dmax"],
  ["aurora gaming", "aurora"],
  ["fut esports", "fut"],
  ["betboom team", "betboom"],
  ["flyquest"],
  ["lynn vision", "lvg"],
  ["tyloo"],
  ["legacy"],
  ["wildcard"],
  ["passion ua"],
  ["parivision"],
  ["nemiga gaming", "nemiga"],
  ["saw"],
  ["big"],
  ["m80"],
  ["nrg"],
  ["b8"],
];

function stripTeamNoise(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(team|the)\s+/i, "")
    .replace(/\s+(esports|gaming|clan|club|cs2|csgo|team)$/i, "")
    .trim();
}

function normalizeTeamTokens(
  team: TeamMatchHint | string | null | undefined,
): string[] {
  if (!team) return [];

  const rawValues: string[] = [];
  if (typeof team === "string") {
    rawValues.push(team);
  } else {
    if (team.name) rawValues.push(team.name);
    if (team.acronym) rawValues.push(team.acronym);
    if (team.slug) rawValues.push(team.slug.replace(/-/g, " "));
  }

  const tokens = new Set<string>();

  for (const raw of rawValues) {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned || cleaned === "tbd") continue;

    // Skip overly short ambiguous 2-char acronyms unless explicitly allowed (g2, vp, b8)
    if (cleaned.length >= 3 || /^(g2|vp|b8|og|eg)$/i.test(cleaned)) {
      tokens.add(cleaned);
      tokens.add(cleaned.replace(/\s+/g, ""));
    }

    const stripped = stripTeamNoise(cleaned);
    if (stripped.length >= 3 || /^(g2|vp|b8|og|eg)$/i.test(stripped)) {
      tokens.add(stripped);
    }

    for (const group of KNOWN_TEAM_ALIASES) {
      if (
        group.some(
          (alias) =>
            alias === cleaned ||
            alias === stripped ||
            alias.replace(/\s+/g, "") === cleaned.replace(/\s+/g, ""),
        )
      ) {
        for (const alias of group) {
          tokens.add(alias);
        }
      }
    }
  }

  return Array.from(tokens).filter((t) => t.length >= 2);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function titleMatchesAnyToken(
  normalizedTitle: string,
  tokens: readonly string[],
): boolean {
  for (const token of tokens) {
    const pattern = new RegExp(
      `(?:^|[^a-z0-9])${escapeRegExp(token)}(?:$|[^a-z0-9])`,
      "i",
    );
    if (pattern.test(normalizedTitle)) {
      return true;
    }
  }
  return false;
}

/**
 * Smartly matches a CS2 highlight video to a specific match by comparing both teams'
 * names, core names, acronyms, and known CS2 aliases against video titles (case-insensitive).
 */
export function findHighlightForMatch(
  videos: readonly YouTubeHighlightVideo[],
  teamA: TeamMatchHint | string | null | undefined,
  teamB: TeamMatchHint | string | null | undefined,
): YouTubeHighlightVideo | null {
  if (videos.length === 0) return null;

  const tokensA = normalizeTeamTokens(teamA);
  const tokensB = normalizeTeamTokens(teamB);
  if (tokensA.length === 0 || tokensB.length === 0) return null;

  let bestVideo: YouTubeHighlightVideo | null = null;
  let bestScore = -1;

  for (const video of videos) {
    const normalizedTitle = video.title.toLowerCase();
    const matchesA = titleMatchesAnyToken(normalizedTitle, tokensA);
    if (!matchesA) continue;
    const matchesB = titleMatchesAnyToken(normalizedTitle, tokensB);
    if (!matchesB) continue;

    let score = 100;
    if (/\b(official\s*highlights?|highlights?|recap)\b/i.test(normalizedTitle)) {
      score += 35;
    }
    if (MATCHUP_VS_PATTERN.test(normalizedTitle)) {
      score += 20;
    }
    if (/highlights/i.test(video.channelName)) {
      score += 15;
    }
    if (!/\b3\s*min(ute)?s?\b/i.test(normalizedTitle)) {
      score += 5;
    }

    const publishedMs = Date.parse(video.publishedAt) || 0;
    const bestPublishedMs = bestVideo
      ? Date.parse(bestVideo.publishedAt) || 0
      : 0;

    if (
      score > bestScore ||
      (score === bestScore && publishedMs > bestPublishedMs)
    ) {
      bestScore = score;
      bestVideo = video;
    }
  }

  return bestVideo;
}
