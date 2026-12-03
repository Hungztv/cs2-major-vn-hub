export interface YouTubeHighlightVideo {
  videoId: string;
  title: string;
  channelName: string;
  publishedAt: string;
  thumbnailUrl: string;
  videoUrl: string;
  channelId: string;
  /** True when the video comes from the configured custom priority channel. */
  isCustomChannel?: boolean;
  /** Origin of this highlight record ("db" when persisted in Supabase, "rss" when live-fetched). */
  source?: "db" | "rss";
}

export interface TeamMatchHint {
  name?: string | null;
  acronym?: string | null;
  slug?: string | null;
}

interface YouTubeRssChannelConfig {
  id: string;
  name: string;
  /**
   * Optional YouTube playlist ID to fetch instead of channel_id (e.g. UULF<id>
   * returns the 15 latest long-form videos with all Shorts excluded).
   */
  playlistId?: string;
  /** Lower number = higher priority when ranking highlights (0 = custom #1). */
  priority: number;
  /** True if the channel exclusively publishes CS2 / Counter-Strike content. */
  cs2Only: boolean;
  /** True if the channel is a dedicated CS2 highlights channel. */
  isHighlightChannel: boolean;
  /** True if configured via CUSTOM_YOUTUBE_HIGHLIGHT_CHANNEL_ID. */
  isCustomChannel?: boolean;
}

/**
 * Verified public YouTube feeds returning HTTP 200.
 * Dedicated highlight channels use YouTube's built-in `UULF...` long-form uploads
 * playlist so 15-second Shorts never push full match highlights out of the 15-item RSS window.
 */
export const YOUTUBE_CS2_CHANNELS: readonly YouTubeRssChannelConfig[] = [
  {
    id: "UC3y-TwdfrUfm7Iindvvxsjg",
    playlistId: "UULF3y-TwdfrUfm7Iindvvxsjg",
    name: "PGL Counter-Strike Highlights",
    priority: 1,
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UC5jpxDZx4yoBo324pMQ91Ww",
    name: "PGL",
    priority: 2,
    cs2Only: false,
    isHighlightChannel: false,
  },
  {
    id: "UCDQZcZZwv-RhxHxJpHCdmbQ",
    playlistId: "UULFDQZcZZwv-RhxHxJpHCdmbQ",
    name: "ESL Counter-Strike Highlights",
    priority: 3,
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UCPq2ETz4aAGo2Z-8JisDPIA",
    name: "ESL Counter-Strike",
    priority: 4,
    cs2Only: true,
    isHighlightChannel: false,
  },
  {
    id: "UCbWA4nLSXvfWnOS2Q4yP48A",
    playlistId: "UULFbWA4nLSXvfWnOS2Q4yP48A",
    name: "BLAST Premier CS2 Highlights",
    priority: 5,
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UC9k--dE_UE0Faxzgb_DDkYQ",
    name: "BLAST Premier",
    priority: 6,
    cs2Only: true,
    isHighlightChannel: false,
  },
  {
    id: "UC34VvdW4P5GSxtiAUwt5LXg",
    playlistId: "UULF34VvdW4P5GSxtiAUwt5LXg",
    name: "23 FPS TV",
    priority: 7,
    cs2Only: true,
    isHighlightChannel: true,
  },
  {
    id: "UCj1P7chdcRFZioj7XW2d7mA",
    name: "23 Creative VN",
    priority: 8,
    cs2Only: false,
    isHighlightChannel: false,
  },
  {
    id: "UCH3TuDb9oyj_SKf8kS9jJXg",
    name: "500Bros CS2",
    priority: 9,
    cs2Only: false,
    isHighlightChannel: false,
  },
] as const;

const PGL_HIGHLIGHTS_CHANNEL_ID = "UC3y-TwdfrUfm7Iindvvxsjg";

/**
 * Reads the optional custom priority YouTube channel ID from env.
 * When set (e.g. `UC...`), this channel is automatically converted to `UULF...`
 * (long-form uploads, excluding Shorts) with automatic fallback to `channel_id`.
 */
export function getCustomHighlightChannelId(): string | null {
  const raw = process.env.CUSTOM_YOUTUBE_HIGHLIGHT_CHANNEL_ID?.trim();
  return raw && raw.length > 0 ? raw : null;
}

function buildCustomChannelConfig(): YouTubeRssChannelConfig | null {
  const channelId = getCustomHighlightChannelId();
  if (!channelId) return null;

  const playlistId =
    channelId.startsWith("UC") && channelId.length > 2
      ? `UULF${channelId.slice(2)}`
      : undefined;

  return {
    id: channelId,
    playlistId,
    name:
      process.env.CUSTOM_YOUTUBE_HIGHLIGHT_CHANNEL_NAME?.trim() ||
      "Kênh Highlight Riêng",
    priority: 0,
    cs2Only: true,
    isHighlightChannel: true,
    isCustomChannel: true,
  };
}

function getActiveYouTubeCs2Channels(): YouTubeRssChannelConfig[] {
  const custom = buildCustomChannelConfig();
  if (!custom) {
    return [...YOUTUBE_CS2_CHANNELS];
  }
  const rest = YOUTUBE_CS2_CHANNELS.filter((c) => c.id !== custom.id);
  return [custom, ...rest];
}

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
        isCustomChannel: Boolean(channelConfig.isCustomChannel),
        source: "rss",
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

  // Custom priority channel: accept CS2 highlight/matchup videos and long-form uploads
  if (entry.channelConfig.isCustomChannel) {
    return (
      !entry.isShort ||
      HIGHLIGHT_KEYWORD_PATTERN.test(title) ||
      MATCHUP_VS_PATTERN.test(title)
    );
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

async function fetchRssXmlWithTimeout(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHANNEL_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/atom+xml, application/xml, text/xml",
        "User-Agent": "CS2MajorVNHub/1.0 (+https://cs2major.vn)",
      },
      next: { revalidate: RSS_REVALIDATE_SECONDS },
    });

    if (!response.ok) {
      return null;
    }

    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchSingleChannelRss(
  channelConfig: YouTubeRssChannelConfig,
): Promise<ParsedFeedEntry[]> {
  try {
    // Prefer UULF... long-form playlist (excludes Shorts) when available,
    // and automatically fallback to channel_id feed if playlist_id errors or returns empty.
    if (channelConfig.playlistId) {
      const playlistUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(channelConfig.playlistId)}`;
      const playlistXml = await fetchRssXmlWithTimeout(playlistUrl);
      if (playlistXml) {
        const playlistEntries = parseYouTubeRssXml(playlistXml, channelConfig);
        if (playlistEntries.length > 0) {
          return playlistEntries;
        }
      }
      console.warn(
        `[youtube-rss] Playlist ${channelConfig.playlistId} unavailable for ${channelConfig.name}, falling back to channel_id ${channelConfig.id}`,
      );
    }

    const channelUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelConfig.id)}`;
    const channelXml = await fetchRssXmlWithTimeout(channelUrl);
    if (!channelXml) {
      console.warn(
        `[youtube-rss] Channel ${channelConfig.name} (${channelConfig.id}) feed unavailable`,
      );
      return [];
    }

    return parseYouTubeRssXml(channelXml, channelConfig);
  } catch (err) {
    console.warn(
      `[youtube-rss] Graceful fail for channel ${channelConfig.name} (${channelConfig.id}):`,
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

/**
 * Fetches CS2 highlight/recap/best-moment videos in parallel from verified YouTube RSS feeds
 * (with optional CUSTOM_YOUTUBE_HIGHLIGHT_CHANNEL_ID promoted to priority #1).
 * Each channel is wrapped in try/catch with a strict 5s timeout so one failure never blocks others.
 */
export async function fetchYouTubeCs2Highlights(): Promise<
  YouTubeHighlightVideo[]
> {
  const activeChannels = getActiveYouTubeCs2Channels();
  const results = await Promise.all(
    activeChannels.map((channel) => fetchSingleChannelRss(channel)),
  );

  const filtered = results.flat().filter(isCs2HighlightEntry);

  // Sort newest first; prefer custom channel, higher-priority highlight channels & non-shorts on close timestamps
  filtered.sort((a, b) => {
    const timeDiff =
      (Date.parse(b.video.publishedAt) || 0) -
      (Date.parse(a.video.publishedAt) || 0);
    if (
      Boolean(a.channelConfig.isCustomChannel) !==
        Boolean(b.channelConfig.isCustomChannel) &&
      Math.abs(timeDiff) <= 24 * 3_600_000
    ) {
      return a.channelConfig.isCustomChannel ? -1 : 1;
    }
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
    if (a.channelConfig.priority !== b.channelConfig.priority) {
      return a.channelConfig.priority - b.channelConfig.priority;
    }
    return timeDiff;
  });

  const seenVideoIds = new Set<string>();
  const seenNormalizedTitles = new Set<string>();
  const deduped: YouTubeHighlightVideo[] = [];

  for (const entry of filtered) {
    if (seenVideoIds.has(entry.video.videoId)) continue;
    const normTitle = normalizeDedupTitle(entry.video.title);
    const dedupScope = entry.channelConfig.isCustomChannel
      ? "custom"
      : "official";
    const titleKey = `${dedupScope}:${normTitle}`;
    if (normTitle.length > 10 && seenNormalizedTitles.has(titleKey)) continue;

    seenVideoIds.add(entry.video.videoId);
    if (normTitle.length > 10) {
      seenNormalizedTitles.add(titleKey);
    }
    deduped.push(entry.video);
  }

  return deduped;
}

interface TeamAliasEntry {
  /** All names/acronyms from DB or callers that identify this team. */
  lookup: readonly string[];
  /** Safe tokens to search inside YouTube video titles (boundary-matched, case-insensitive). */
  matchTokens: readonly string[];
}

const KNOWN_TEAM_ALIASES: readonly TeamAliasEntry[] = [
  {
    lookup: ["nip", "ninjas in pyjamas", "ninjas-in-pyjamas"],
    matchTokens: ["ninjas in pyjamas", "nip"],
  },
  {
    lookup: ["navi", "na'vi", "natus vincere", "natus-vincere"],
    matchTokens: ["natus vincere", "navi", "na'vi"],
  },
  {
    lookup: ["vp", "virtus.pro", "virtus pro", "virtus-pro"],
    matchTokens: ["virtus.pro", "virtus pro", "vp"],
  },
  {
    lookup: ["faze", "faze clan", "faze-clan"],
    matchTokens: ["faze clan", "faze"],
  },
  {
    lookup: ["mongolz", "the mongolz", "themongolz", "mglz", "the-mongolz"],
    matchTokens: ["the mongolz", "themongolz", "mongolz", "mglz"],
  },
  {
    lookup: ["liquid", "team liquid", "tl", "team-liquid"],
    matchTokens: ["team liquid", "liquid"],
  },
  {
    lookup: ["g2", "g2 esports", "g2-esports"],
    matchTokens: ["g2 esports", "g2"],
  },
  {
    lookup: ["spirit", "team spirit", "ts", "team-spirit"],
    matchTokens: ["team spirit", "spirit"],
  },
  {
    lookup: ["vitality", "team vitality", "vit", "team-vitality"],
    matchTokens: ["team vitality", "vitality"],
  },
  {
    lookup: ["furia", "furia esports", "fur", "furia-esports"],
    matchTokens: ["furia esports", "furia"],
  },
  {
    lookup: ["falcons", "team falcons", "flc", "team-falcons"],
    matchTokens: ["team falcons", "falcons"],
  },
  {
    lookup: ["mouz", "mousesports"],
    matchTokens: ["mouz", "mousesports"],
  },
  {
    lookup: ["astralis", "ast"],
    matchTokens: ["astralis"],
  },
  {
    lookup: ["heroic", "hr"],
    matchTokens: ["heroic"],
  },
  {
    lookup: ["eternal fire", "eternal-fire", "ef"],
    matchTokens: ["eternal fire", "ef"],
  },
  {
    lookup: ["complexity", "complexity gaming", "col"],
    matchTokens: ["complexity gaming", "complexity", "col"],
  },
  {
    lookup: ["gamerlegion", "gamer legion", "gl"],
    matchTokens: ["gamerlegion", "gamer legion"],
  },
  {
    lookup: ["pain", "pain gaming", "pain-gaming"],
    matchTokens: ["pain gaming", "pain"],
  },
  {
    lookup: ["imperial", "imperial esports", "imp"],
    matchTokens: ["imperial esports", "imperial"],
  },
  {
    lookup: ["mibr", "made in brazil"],
    matchTokens: ["mibr"],
  },
  {
    lookup: ["3dmax", "3d max"],
    matchTokens: ["3dmax"],
  },
  {
    lookup: ["aurora", "aurora gaming", "aur"],
    matchTokens: ["aurora gaming", "aurora"],
  },
  {
    lookup: ["the one", "theone", "the-one"],
    matchTokens: ["the one", "theone"],
  },
  {
    lookup: ["fut", "fut esports"],
    matchTokens: ["fut esports", "fut"],
  },
  {
    lookup: ["betboom", "betboom team", "bb team", "bb"],
    matchTokens: ["betboom team", "betboom", "bb team"],
  },
  {
    lookup: ["100 thieves", "100t", "100-thieves"],
    matchTokens: ["100 thieves", "100t"],
  },
  {
    lookup: ["flyquest", "fly quest", "fq"],
    matchTokens: ["flyquest"],
  },
  {
    lookup: ["lynn vision", "lynn vision gaming", "lvg"],
    matchTokens: ["lynn vision", "lvg"],
  },
  {
    lookup: ["tyloo"],
    matchTokens: ["tyloo"],
  },
  {
    lookup: ["legacy", "leg"],
    matchTokens: ["legacy"],
  },
  {
    lookup: ["wildcard", "wildcard gaming", "wc"],
    matchTokens: ["wildcard"],
  },
  {
    lookup: ["passion ua", "passion-ua", "pua"],
    matchTokens: ["passion ua"],
  },
  {
    lookup: ["parivision", "pvision", "pv"],
    matchTokens: ["parivision", "pvision"],
  },
  {
    lookup: ["nemiga", "nemiga gaming"],
    matchTokens: ["nemiga gaming", "nemiga"],
  },
  {
    lookup: ["saw"],
    matchTokens: ["saw"],
  },
  {
    lookup: ["big", "big clan"],
    matchTokens: ["big"],
  },
  {
    lookup: ["m80"],
    matchTokens: ["m80"],
  },
  {
    lookup: ["nrg", "nrg esports"],
    matchTokens: ["nrg"],
  },
  {
    lookup: ["b8", "b8 esports"],
    matchTokens: ["b8"],
  },
  {
    lookup: ["ence"],
    matchTokens: ["ence"],
  },
  {
    lookup: ["fnatic", "fnc"],
    matchTokens: ["fnatic", "fnc"],
  },
  {
    lookup: ["cloud9", "c9"],
    matchTokens: ["cloud9", "c9"],
  },
  {
    lookup: ["og", "og esports"],
    matchTokens: ["og"],
  },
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

    const stripped = stripTeamNoise(cleaned);
    const compactCleaned = cleaned.replace(/[\s.-]+/g, "");
    const compactStripped = stripped.replace(/[\s.-]+/g, "");

    let matchedAliasGroup = false;
    for (const entry of KNOWN_TEAM_ALIASES) {
      const hitsGroup = entry.lookup.some((key) => {
        const compactKey = key.replace(/[\s.-]+/g, "");
        return (
          key === cleaned ||
          key === stripped ||
          compactKey === compactCleaned ||
          (compactStripped.length >= 2 && compactKey === compactStripped)
        );
      });
      if (hitsGroup) {
        matchedAliasGroup = true;
        for (const token of entry.matchTokens) {
          tokens.add(token);
        }
      }
    }

    // Add raw/stripped tokens when long enough or explicitly known short tags
    if (cleaned.length >= 3 || /^(g2|vp|b8|og|eg|c9)$/i.test(cleaned)) {
      tokens.add(cleaned);
      if (compactCleaned.length >= 4) {
        tokens.add(compactCleaned);
      }
    }

    if (
      stripped.length >= 3 ||
      (!matchedAliasGroup && /^(g2|vp|b8|og|eg|c9)$/i.test(stripped))
    ) {
      tokens.add(stripped);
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

interface ScoredHighlightCandidate {
  video: YouTubeHighlightVideo;
  score: number;
  publishedMs: number;
  isCustom: boolean;
}

/**
 * Smartly matches CS2 highlight videos to a specific match by comparing both teams'
 * names, core names, acronyms, and known CS2 aliases against video titles (case-insensitive).
 *
 * Returns an ordered list prioritizing the custom channel (#1) while preserving the best
 * official channel highlight (PGL/ESL/BLAST) so viewers can switch between both.
 */
export function findHighlightsForMatch(
  videos: readonly YouTubeHighlightVideo[],
  teamA: TeamMatchHint | string | null | undefined,
  teamB: TeamMatchHint | string | null | undefined,
  matchScheduledAt?: string | null,
): YouTubeHighlightVideo[] {
  if (videos.length === 0) return [];

  const tokensA = normalizeTeamTokens(teamA);
  const tokensB = normalizeTeamTokens(teamB);
  if (tokensA.length === 0 || tokensB.length === 0) return [];

  const matchTimeMs = matchScheduledAt
    ? Date.parse(matchScheduledAt)
    : Number.NaN;
  const hasMatchTime = Number.isFinite(matchTimeMs);
  const ONE_DAY_MS = 86_400_000;
  const customChannelId = getCustomHighlightChannelId();

  let bestCustom: ScoredHighlightCandidate | null = null;
  let bestOfficial: ScoredHighlightCandidate | null = null;

  for (const video of videos) {
    const normalizedTitle = video.title.toLowerCase();
    const matchesA = titleMatchesAnyToken(normalizedTitle, tokensA);
    if (!matchesA) continue;
    const matchesB = titleMatchesAnyToken(normalizedTitle, tokensB);
    if (!matchesB) continue;

    const publishedMs = Date.parse(video.publishedAt) || 0;

    // Never attach a highlight published more than 3 days BEFORE a match's scheduled time
    // (avoids attaching an old tournament highlight to a newer/upcoming rematch).
    if (
      hasMatchTime &&
      publishedMs > 0 &&
      publishedMs < matchTimeMs - 3 * ONE_DAY_MS
    ) {
      continue;
    }

    const isCustom =
      Boolean(video.isCustomChannel) ||
      (customChannelId !== null && video.channelId === customChannelId);

    let score = 100;
    if (isCustom) {
      score += 200;
    }
    if (video.channelId === PGL_HIGHLIGHTS_CHANNEL_ID) {
      score += 25;
    }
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

    if (hasMatchTime && publishedMs > 0) {
      const diffMs = Math.abs(publishedMs - matchTimeMs);
      if (diffMs <= 2 * ONE_DAY_MS) {
        score += 60;
      } else if (diffMs <= 5 * ONE_DAY_MS) {
        score += 30;
      }
    }

    const candidate: ScoredHighlightCandidate = {
      video: isCustom ? { ...video, isCustomChannel: true } : video,
      score,
      publishedMs,
      isCustom,
    };

    if (isCustom) {
      if (
        !bestCustom ||
        candidate.score > bestCustom.score ||
        (candidate.score === bestCustom.score &&
          candidate.publishedMs > bestCustom.publishedMs)
      ) {
        bestCustom = candidate;
      }
    } else if (
      !bestOfficial ||
      candidate.score > bestOfficial.score ||
      (candidate.score === bestOfficial.score &&
        candidate.publishedMs > bestOfficial.publishedMs)
    ) {
      bestOfficial = candidate;
    }
  }

  const matched: YouTubeHighlightVideo[] = [];
  if (bestCustom) {
    matched.push(bestCustom.video);
  }
  if (
    bestOfficial &&
    bestOfficial.video.videoId !== bestCustom?.video.videoId
  ) {
    matched.push(bestOfficial.video);
  }

  return matched;
}

/**
 * Backward-compatible helper returning the single highest-priority matched highlight
 * (custom channel #1, otherwise best official highlight).
 */
export function findHighlightForMatch(
  videos: readonly YouTubeHighlightVideo[],
  teamA: TeamMatchHint | string | null | undefined,
  teamB: TeamMatchHint | string | null | undefined,
  matchScheduledAt?: string | null,
): YouTubeHighlightVideo | null {
  return (
    findHighlightsForMatch(videos, teamA, teamB, matchScheduledAt)[0] ?? null
  );
}
