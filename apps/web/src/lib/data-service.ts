import { cache } from "react";
import {
  enrichPlayersWithBo3Photos,
  fetchBo3PlayerFullProfile,
  fetchBo3PlayerLeaderboard,
  fetchBo3PlayerProfile,
  fetchBo3TeamDetailedProfile,
  fetchBo3TeamRankings,
  matchTeamToBo3Ranking,
  mergeRosterWithBo3Profile,
  type Bo3PlayerFullProfile,
  type Bo3PlayerLeaderboardEntry,
  type Bo3TeamAchievement,
  type Bo3TeamSocialLinks,
} from "@/lib/adapters/bo3";
import {
  fetchPandaScorePlayerDetail,
  fetchPandaScoreTeamRoster,
  type NormalizedPlayerDetail,
  type NormalizedTeamPlayer,
} from "@/lib/adapters/pandascore";
import {
  fetchYouTubeCs2Highlights,
  findHighlightsForMatch,
  getCustomHighlightChannelId,
  type YouTubeHighlightVideo,
} from "@/lib/adapters/youtube-rss";
import {
  getMatchByIdOrSlug as getMockMatchByIdOrSlug,
  HYDRATED_MATCHES,
  MOCK_PLAYOFFS_BRACKET,
  MOCK_SWISS_STANDINGS,
  MOCK_TOURNAMENT,
} from "@/lib/mock-data";
import {
  CACHE_KEYS,
  CACHE_TTL_SECONDS,
  cacheGet,
  cacheSet,
} from "@/lib/redis";
import {
  getSupabasePublicClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type {
  Caster,
  MapScore,
  Match,
  MatchStream,
  MatchWithRelations,
  PlayoffsBracket,
  PlayoffsSlot,
  StandingsHubDataset,
  StandingsStageView,
  StreamWithCaster,
  SwissRecordBucket,
  SwissStandingEntry,
  Team,
  Tournament,
} from "@/types/database";

export interface MatchesDataset {
  tournament: Tournament;
  matches: MatchWithRelations[];
  source: "supabase" | "cache" | "mock";
}

export interface StandingsDataset {
  tournament: Tournament;
  standings: SwissStandingEntry[];
  source: "supabase" | "cache" | "mock";
}

export interface PlayoffsDataset {
  tournament: Tournament;
  bracket: PlayoffsBracket;
  source: "supabase" | "cache" | "mock";
}

export type MatchDetailWithHighlight = MatchWithRelations & {
  highlightVideo?: YouTubeHighlightVideo | null;
  highlightVideos?: YouTubeHighlightVideo[];
};

export type { YouTubeHighlightVideo };

const HIGHLIGHTS_TTL_SECONDS = 1_800; // 30 minutes
const HIGHLIGHT_EXTERNAL_ID_PREFIX = "hl:";
const CUSTOM_HIGHLIGHT_EXTERNAL_ID_PREFIX = "hl:custom:";

function getHighlightsCacheKey(): string {
  const customId = getCustomHighlightChannelId();
  return customId
    ? `cs2:youtube:highlights:v4:${customId}`
    : "cs2:youtube:highlights:v4";
}

function isHighlightStreamRow(
  stream: Pick<MatchStream, "platform" | "external_stream_id">,
): boolean {
  return (
    stream.platform === "youtube" &&
    stream.external_stream_id.startsWith(HIGHLIGHT_EXTERNAL_ID_PREFIX)
  );
}

const TOURNAMENT_COLUMNS =
  "id,slug,name,short_name,tier,location,organizer,current_stage,status,start_at,end_at,logo_url,pandascore_id,liquipedia_page,source_attribution,created_at,updated_at";
const TEAM_COLUMNS =
  "id,slug,name,acronym,country_code,region,logo_url,pandascore_id,liquipedia_slug,created_at,updated_at";
const MATCH_COLUMNS =
  "id,tournament_id,team_a_id,team_b_id,winner_id,slug,stage,round_label,swiss_record,best_of,status,scheduled_at,started_at,finished_at,team_a_score,team_b_score,map_scores,is_featured,pandascore_id,created_at,updated_at";
const CASTER_COLUMNS =
  "id,name,slug,platform,language,channel_id,channel_handle,channel_url,youtube_uploads_playlist_id,avatar_url,is_official,is_active,priority,created_at,updated_at";
const STREAM_COLUMNS =
  "id,match_id,caster_id,platform,external_stream_id,title,stream_url,embed_url,is_embeddable,status,viewer_count,scheduled_start_at,started_at,match_confidence,last_checked_at,created_at,updated_at";

const STANDINGS_HUB_CACHE_KEY = `${CACHE_KEYS.standings}:hub:v2`;

function sortStreams(streams: StreamWithCaster[]): StreamWithCaster[] {
  return [...streams].sort((a, b) => {
    // Vietnamese casters first
    if (a.caster.language !== b.caster.language) {
      return a.caster.language === "vi" ? -1 : 1;
    }
    // Live streams ahead of upcoming/ended
    const statusRank = (status: MatchStream["status"]): number => {
      if (status === "live") return 0;
      if (status === "upcoming") return 1;
      return 2;
    };
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;

    if (a.caster.priority !== b.caster.priority) {
      return a.caster.priority - b.caster.priority;
    }
    return b.viewer_count - a.viewer_count;
  });
}

function normalizeMapScores(raw: unknown): MapScore[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is MapScore => {
    if (!item || typeof item !== "object") return false;
    const rec = item as Record<string, unknown>;
    return (
      typeof rec.map_number === "number" &&
      typeof rec.map_name === "string" &&
      typeof rec.team_a_rounds === "number" &&
      typeof rec.team_b_rounds === "number"
    );
  });
}

function hydrateMatches(
  tournaments: Tournament[],
  teams: Team[],
  matches: Match[],
  casters: Caster[],
  streams: MatchStream[],
): MatchesDataset | null {
  if (matches.length === 0 || tournaments.length === 0) {
    return null;
  }

  const tournamentById = new Map<string, Tournament>(
    tournaments.map((t) => [t.id, t]),
  );
  const teamById = new Map<string, Team>(teams.map((t) => [t.id, t]));
  const casterById = new Map<string, Caster>(casters.map((c) => [c.id, c]));

  const fallbackStreams: StreamWithCaster[] = [];
  const streamsByMatch = new Map<string, StreamWithCaster[]>();

  for (const s of streams) {
    if (isHighlightStreamRow(s)) continue;
    const caster = casterById.get(s.caster_id);
    if (!caster) continue;
    const hydrated: StreamWithCaster = { ...s, caster };
    if (!s.match_id) {
      fallbackStreams.push(hydrated);
    } else {
      const list = streamsByMatch.get(s.match_id) ?? [];
      list.push(hydrated);
      streamsByMatch.set(s.match_id, list);
    }
  }

  const sortedFallback = sortStreams(fallbackStreams);
  const liveVnFallbackStreams = sortedFallback.filter(
    (s) => s.caster.language === "vi" && s.status === "live",
  );
  for (const [matchId, list] of streamsByMatch.entries()) {
    streamsByMatch.set(matchId, sortStreams(list));
  }

  // Pick ongoing tournament first, otherwise latest tournament
  const primaryTournament =
    tournaments.find((t) => t.status === "ongoing") ?? tournaments[0]!;

  const hydratedMatches: MatchWithRelations[] = [];
  for (const rawMatch of matches) {
    const tournament =
      tournamentById.get(rawMatch.tournament_id) ?? primaryTournament;
    const matchStreams = streamsByMatch.get(rawMatch.id);
    let combinedStreams: StreamWithCaster[];

    if (matchStreams && matchStreams.length > 0) {
      // Also merge any currently-LIVE tournament-wide Vietnamese co-streams (e.g. BLV Hữu Nghĩa, Bomman)
      // into active/live matches so viewers always see Vietnamese commentary options.
      if (
        (rawMatch.status === "live" || rawMatch.status === "scheduled") &&
        liveVnFallbackStreams.length > 0
      ) {
        const existingCasterIds = new Set(matchStreams.map((s) => s.caster_id));
        const existingExtIds = new Set(
          matchStreams.map((s) => `${s.platform}:${s.external_stream_id}`),
        );
        const extraVn = liveVnFallbackStreams.filter(
          (s) =>
            !existingCasterIds.has(s.caster_id) &&
            !existingExtIds.has(`${s.platform}:${s.external_stream_id}`),
        );
        combinedStreams =
          extraVn.length > 0
            ? sortStreams([...matchStreams, ...extraVn])
            : matchStreams;
      } else {
        combinedStreams = matchStreams;
      }
    } else {
      combinedStreams = sortedFallback;
    }

    hydratedMatches.push({
      ...rawMatch,
      map_scores: normalizeMapScores(rawMatch.map_scores),
      tournament,
      team_a: rawMatch.team_a_id
        ? (teamById.get(rawMatch.team_a_id) ?? null)
        : null,
      team_b: rawMatch.team_b_id
        ? (teamById.get(rawMatch.team_b_id) ?? null)
        : null,
      streams: combinedStreams,
    });
  }

  hydratedMatches.sort(
    (a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at),
  );

  return {
    tournament: primaryTournament,
    matches: hydratedMatches,
    source: "supabase",
  };
}

/**
 * Queries all matches + relations from Redis cache -> Supabase -> Mock Data fallback.
 */
export const getMatches = cache(async (): Promise<MatchesDataset> => {
  const cached = await cacheGet<MatchesDataset>(CACHE_KEYS.matchesAll);
  if (cached && cached.matches.length > 0) {
    return { ...cached, source: "cache" };
  }

  if (!isSupabaseConfigured()) {
    return {
      tournament: MOCK_TOURNAMENT,
      matches: [...HYDRATED_MATCHES],
      source: "mock",
    };
  }

  const supabase = getSupabasePublicClient();
  if (!supabase) {
    return {
      tournament: MOCK_TOURNAMENT,
      matches: [...HYDRATED_MATCHES],
      source: "mock",
    };
  }

  try {
    const [tournamentsRes, teamsRes, matchesRes, castersRes, streamsRes] =
      await Promise.all([
        supabase
          .from("tournaments")
          .select(TOURNAMENT_COLUMNS)
          .order("start_at", { ascending: false })
          .limit(30),
        supabase.from("teams").select(TEAM_COLUMNS).limit(250),
        supabase
          .from("matches")
          .select(MATCH_COLUMNS)
          .order("scheduled_at", { ascending: false })
          .limit(250),
        supabase
          .from("casters")
          .select(CASTER_COLUMNS)
          .eq("is_active", true)
          .order("priority", { ascending: true }),
        supabase
          .from("match_streams")
          .select(STREAM_COLUMNS)
          .order("viewer_count", { ascending: false })
          .limit(250),
      ]);

    if (
      tournamentsRes.error ||
      teamsRes.error ||
      matchesRes.error ||
      castersRes.error ||
      streamsRes.error
    ) {
      throw new Error(
        tournamentsRes.error?.message ??
          matchesRes.error?.message ??
          teamsRes.error?.message ??
          castersRes.error?.message ??
          streamsRes.error?.message ??
          "Supabase query failed",
      );
    }

    const dataset = hydrateMatches(
      (tournamentsRes.data ?? []) as Tournament[],
      (teamsRes.data ?? []) as Team[],
      (matchesRes.data ?? []) as Match[],
      (castersRes.data ?? []) as Caster[],
      (streamsRes.data ?? []) as MatchStream[],
    );

    if (!dataset) {
      return {
        tournament: MOCK_TOURNAMENT,
        matches: [...HYDRATED_MATCHES],
        source: "mock",
      };
    }

    const hasLive = dataset.matches.some((m) => m.status === "live");
    await cacheSet(
      CACHE_KEYS.matchesAll,
      dataset,
      hasLive ? CACHE_TTL_SECONDS.liveMatches : CACHE_TTL_SECONDS.schedule,
    );

    return dataset;
  } catch (err) {
    console.warn("[data-service] Falling back to mock matches:", err);
    return {
      tournament: MOCK_TOURNAMENT,
      matches: [...HYDRATED_MATCHES],
      source: "mock",
    };
  }
});

const getAllCs2Highlights = cache(async (): Promise<YouTubeHighlightVideo[]> => {
  try {
    const cacheKey = getHighlightsCacheKey();
    const cached = await cacheGet<YouTubeHighlightVideo[]>(cacheKey);
    if (cached && cached.length > 0) {
      return cached;
    }

    const fetched = await fetchYouTubeCs2Highlights();
    if (fetched.length > 0) {
      await cacheSet(cacheKey, fetched, HIGHLIGHTS_TTL_SECONDS);
    }
    return fetched;
  } catch (err) {
    console.warn("[data-service] Failed to load CS2 YouTube highlights:", err);
    return [];
  }
});

/**
 * Fetches the latest CS2 highlight / recap / best moments videos from public YouTube RSS feeds.
 * Cached for 30 minutes in Redis (and via Next.js fetch revalidate).
 */
export const getLatestHighlights = cache(
  async (limit = 8): Promise<YouTubeHighlightVideo[]> => {
    const all = await getAllCs2Highlights();
    return all.slice(0, Math.max(0, limit));
  },
);

function extractVideoIdFromHighlightStream(
  stream: Pick<MatchStream, "external_stream_id" | "embed_url" | "stream_url">,
): string | null {
  if (stream.external_stream_id.startsWith(CUSTOM_HIGHLIGHT_EXTERNAL_ID_PREFIX)) {
    const id = stream.external_stream_id
      .slice(CUSTOM_HIGHLIGHT_EXTERNAL_ID_PREFIX.length)
      .trim();
    if (id) return id;
  }
  if (stream.external_stream_id.startsWith(HIGHLIGHT_EXTERNAL_ID_PREFIX)) {
    const id = stream.external_stream_id
      .slice(HIGHLIGHT_EXTERNAL_ID_PREFIX.length)
      .trim();
    if (id) return id;
  }
  const embedMatch = stream.embed_url.match(/\/embed\/([a-zA-Z0-9_-]{6,})/);
  if (embedMatch?.[1]) return embedMatch[1];
  const watchMatch = stream.stream_url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
  if (watchMatch?.[1]) return watchMatch[1];
  return null;
}

const getPersistedHighlightsForMatch = cache(
  async (matchId: string): Promise<YouTubeHighlightVideo[]> => {
    if (!isSupabaseConfigured() || !UUID_PATTERN.test(matchId)) {
      return [];
    }

    const supabase = getSupabasePublicClient();
    if (!supabase) return [];

    try {
      const { data: streamRows, error } = await supabase
        .from("match_streams")
        .select(STREAM_COLUMNS)
        .eq("match_id", matchId)
        .like("external_stream_id", `${HIGHLIGHT_EXTERNAL_ID_PREFIX}%`)
        .order("started_at", { ascending: false })
        .limit(10);

      if (error || !streamRows || streamRows.length === 0) {
        return [];
      }

      const typedStreams = streamRows as MatchStream[];
      const casterIds = Array.from(
        new Set(typedStreams.map((s) => s.caster_id).filter(Boolean)),
      );

      const casterById = new Map<string, Caster>();
      if (casterIds.length > 0) {
        const { data: casterRows } = await supabase
          .from("casters")
          .select(CASTER_COLUMNS)
          .in("id", casterIds);

        for (const c of (casterRows ?? []) as Caster[]) {
          casterById.set(c.id, c);
        }
      }

      const customChannelId = getCustomHighlightChannelId();
      const seenVideoIds = new Set<string>();
      const persisted: YouTubeHighlightVideo[] = [];

      for (const stream of typedStreams) {
        const videoId = extractVideoIdFromHighlightStream(stream);
        if (!videoId || seenVideoIds.has(videoId)) continue;

        const caster = casterById.get(stream.caster_id);
        const channelId = caster?.channel_id ?? "";
        const isCustomChannel =
          stream.external_stream_id.startsWith(
            CUSTOM_HIGHLIGHT_EXTERNAL_ID_PREFIX,
          ) ||
          (customChannelId !== null && channelId === customChannelId);

        seenVideoIds.add(videoId);
        persisted.push({
          videoId,
          title: stream.title,
          channelName:
            caster?.name ??
            (isCustomChannel ? "Kênh Highlight Riêng" : "YouTube Highlight"),
          publishedAt: stream.started_at ?? stream.created_at,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          videoUrl:
            stream.stream_url || `https://www.youtube.com/watch?v=${videoId}`,
          channelId,
          isCustomChannel,
          source: "db",
        });
      }

      persisted.sort((a, b) => {
        if (Boolean(a.isCustomChannel) !== Boolean(b.isCustomChannel)) {
          return a.isCustomChannel ? -1 : 1;
        }
        return (
          (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
        );
      });

      return persisted;
    } catch (err) {
      console.warn(
        `[data-service] Failed to read persisted highlights for match ${matchId}:`,
        err,
      );
      return [];
    }
  },
);

async function attachHighlightVideo(
  match: MatchWithRelations,
): Promise<MatchDetailWithHighlight> {
  // 1. Prioritize permanently stored highlights from Supabase match_streams
  const persistedHighlights = await getPersistedHighlightsForMatch(match.id);
  if (persistedHighlights.length > 0) {
    return {
      ...match,
      highlightVideo: persistedHighlights[0] ?? null,
      highlightVideos: persistedHighlights,
    };
  }

  // 2. Fallback to live YouTube RSS matching only when DB has no persisted highlight yet
  if (!match.team_a || !match.team_b) {
    return { ...match, highlightVideo: null, highlightVideos: [] };
  }

  try {
    const highlights = await getAllCs2Highlights();
    const matchedHighlights = findHighlightsForMatch(
      highlights,
      match.team_a,
      match.team_b,
      match.scheduled_at,
    );
    return {
      ...match,
      highlightVideo: matchedHighlights[0] ?? null,
      highlightVideos: matchedHighlights,
    };
  } catch {
    return { ...match, highlightVideo: null, highlightVideos: [] };
  }
}

/**
 * Fetches a single match by UUID or slug and attaches a matching CS2 YouTube highlight if found.
 * Falls back gracefully to mock data when Supabase is unconfigured or empty.
 */
export const getMatchById = cache(
  async (idOrSlug: string): Promise<MatchDetailWithHighlight | null> => {
    const cacheKey = CACHE_KEYS.matchById(idOrSlug);
    const cached = await cacheGet<MatchWithRelations>(cacheKey);
    if (cached) {
      return attachHighlightVideo(cached);
    }

    const dataset = await getMatches();
    const found =
      dataset.matches.find((m) => m.id === idOrSlug || m.slug === idOrSlug) ??
      null;

    if (found) {
      if (dataset.source !== "mock") {
        await cacheSet(cacheKey, found, CACHE_TTL_SECONDS.matchDetail);
      }
      return attachHighlightVideo(found);
    }

    // Allow mock matches (including fallback Playoffs matches) if not present in DB
    const mockFallback = getMockMatchByIdOrSlug(idOrSlug);
    if (mockFallback) {
      return attachHighlightVideo(mockFallback);
    }

    return null;
  },
);


const VALID_SWISS_BUCKETS: ReadonlySet<string> = new Set<SwissRecordBucket>([
  "3-0",
  "3-1",
  "3-2",
  "2-0",
  "2-1",
  "2-2",
  "1-0",
  "1-1",
  "1-2",
  "0-1",
  "0-2",
  "2-3",
  "1-3",
  "0-3",
  "0-0",
]);

function mapWinsLossesToBucket(wins: number, losses: number): SwissRecordBucket {
  const clampedW = Math.max(0, Math.min(3, wins));
  const clampedL = Math.max(0, Math.min(3, losses));
  const candidate = `${clampedW}-${clampedL}`;
  if (VALID_SWISS_BUCKETS.has(candidate)) {
    return candidate as SwissRecordBucket;
  }
  if (clampedW >= 3) return "3-2";
  if (clampedL >= 3) return "2-3";
  return "0-0";
}

/**
 * Computes Swiss standings strictly from a pre-scoped set of matches belonging to
 * a single tournament/stage so teams from different tournaments or stages never mix.
 */
function buildSwissStandingsFromScopedMatches(
  scopedMatches: MatchWithRelations[],
): SwissStandingEntry[] {
  const activeMatches = scopedMatches.filter(
    (m) => m.status !== "canceled" && m.stage !== "showmatch",
  );
  if (activeMatches.length === 0) {
    return [];
  }

  const finishedMatches = activeMatches
    .filter((m) => m.status === "finished" && m.team_a && m.team_b)
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

  interface Accumulator {
    team: Team;
    wins: number;
    losses: number;
    mapsWon: number;
    mapsLost: number;
    roundDiff: number;
    opponentIds: string[];
    recent: SwissStandingEntry["recent_opponents"];
  }

  const accByTeam = new Map<string, Accumulator>();
  const ensureTeam = (team: Team): Accumulator => {
    const existing = accByTeam.get(team.id);
    if (existing) return existing;
    const created: Accumulator = {
      team,
      wins: 0,
      losses: 0,
      mapsWon: 0,
      mapsLost: 0,
      roundDiff: 0,
      opponentIds: [],
      recent: [],
    };
    accByTeam.set(team.id, created);
    return created;
  };

  for (const m of finishedMatches) {
    if (!m.team_a || !m.team_b) continue;
    const a = ensureTeam(m.team_a);
    const b = ensureTeam(m.team_b);

    const aWon = m.winner_id
      ? m.winner_id === m.team_a.id
      : m.team_a_score >= m.team_b_score;

    if (aWon) {
      a.wins += 1;
      b.losses += 1;
    } else {
      b.wins += 1;
      a.losses += 1;
    }

    a.opponentIds.push(m.team_b.id);
    b.opponentIds.push(m.team_a.id);

    // Derive map wins/losses (fallback to finished map_scores if aggregate score missing)
    let mapsA = m.team_a_score;
    let mapsB = m.team_b_score;
    if (mapsA === 0 && mapsB === 0 && m.map_scores.length > 0) {
      for (const map of m.map_scores) {
        if (map.team_a_rounds > map.team_b_rounds) mapsA += 1;
        else if (map.team_b_rounds > map.team_a_rounds) mapsB += 1;
      }
    }

    a.mapsWon += mapsA;
    a.mapsLost += mapsB;
    b.mapsWon += mapsB;
    b.mapsLost += mapsA;

    let roundDiffA = 0;
    for (const map of m.map_scores) {
      roundDiffA += map.team_a_rounds - map.team_b_rounds;
    }
    a.roundDiff += roundDiffA;
    b.roundDiff -= roundDiffA;

    const scoreStrA =
      m.best_of === 1 && m.map_scores[0]
        ? `${m.map_scores[0].team_a_rounds}-${m.map_scores[0].team_b_rounds}`
        : `${mapsA}-${mapsB}`;
    const scoreStrB =
      m.best_of === 1 && m.map_scores[0]
        ? `${m.map_scores[0].team_b_rounds}-${m.map_scores[0].team_a_rounds}`
        : `${mapsB}-${mapsA}`;

    a.recent.push({
      opponent_acronym: m.team_b.acronym,
      result: aWon ? "W" : "L",
      score: scoreStrA,
    });
    b.recent.push({
      opponent_acronym: m.team_a.acronym,
      result: aWon ? "L" : "W",
      score: scoreStrB,
    });
  }

  // Ensure any team scheduled/live in this exact Swiss stage also appears in standings
  for (const m of activeMatches) {
    if (m.team_a) ensureTeam(m.team_a);
    if (m.team_b) ensureTeam(m.team_b);
  }

  return Array.from(accByTeam.values())
    .map<SwissStandingEntry>((item) => {
      const bucket = mapWinsLossesToBucket(item.wins, item.losses);
      const status =
        item.wins >= 3
          ? "qualified"
          : item.losses >= 3
            ? "eliminated"
            : "contending";

      // Buchholz tie-breaker: sum of (opponent wins - opponent losses)
      let buchholz = 0;
      for (const oppId of item.opponentIds) {
        const opp = accByTeam.get(oppId);
        if (opp) {
          buchholz += opp.wins - opp.losses;
        }
      }

      return {
        team: item.team,
        bucket,
        wins: item.wins,
        losses: item.losses,
        maps_won: item.mapsWon,
        maps_lost: item.mapsLost,
        round_diff: item.roundDiff,
        buchholz,
        status,
        recent_opponents: item.recent.slice(-5),
      };
    })
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (a.losses !== b.losses) return a.losses - b.losses;
      if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
      const mapDiffA = a.maps_won - a.maps_lost;
      const mapDiffB = b.maps_won - b.maps_lost;
      if (mapDiffB !== mapDiffA) return mapDiffB - mapDiffA;
      if (b.round_diff !== a.round_diff) return b.round_diff - a.round_diff;
      return a.team.name.localeCompare(b.team.name);
    });
}

const NON_PLAYOFFS_LABEL_PATTERN =
  /\b(group(\s+[a-z0-9])?|swiss|opening|stage\s*\d|round\s*\d|3rd\s*place|third\s*place|decider|showmatch|play-?in|qualifier|consolidation)\b/i;

const PLAYOFFS_CONTEXT_PATTERN =
  /\b(playoffs?|quarter-?finals?|semi-?finals?|grand\s*-?\s*final|tứ\s*kết|bán\s*kết|chung\s*kết)\b/i;

function isGenuinePlayoffsMatch(match: MatchWithRelations): boolean {
  if (match.stage !== "playoffs" || match.status === "canceled") {
    return false;
  }

  const labelAndSlug = `${match.round_label ?? ""} ${match.slug}`.toLowerCase();
  const tournamentStage =
    `${match.tournament.current_stage ?? ""} ${match.tournament.name}`.toLowerCase();

  // Never allow group stage, Swiss, or 3rd-place decider matches into the Playoffs bracket
  if (NON_PLAYOFFS_LABEL_PATTERN.test(labelAndSlug)) {
    return false;
  }
  if (
    /\b(group(\s+[a-z0-9])?|swiss|stage\s*\d|opening)\b/i.test(
      tournamentStage,
    ) &&
    !PLAYOFFS_CONTEXT_PATTERN.test(labelAndSlug)
  ) {
    return false;
  }

  return (
    PLAYOFFS_CONTEXT_PATTERN.test(labelAndSlug) ||
    PLAYOFFS_CONTEXT_PATTERN.test(tournamentStage)
  );
}

function classifyPlayoffsMatch(
  match: MatchWithRelations,
): "quarterfinals" | "semifinals" | "grand_final" | null {
  const haystack = `${match.round_label ?? ""} ${match.slug}`.toLowerCase();
  if (NON_PLAYOFFS_LABEL_PATTERN.test(haystack)) {
    return null;
  }
  if (
    haystack.includes("grand final") ||
    haystack.includes("grand-final") ||
    haystack.includes("chung kết") ||
    /\bgf\b/.test(haystack)
  ) {
    return "grand_final";
  }
  if (
    haystack.includes("semi") ||
    haystack.includes("bán kết") ||
    /\bsf\d?\b/.test(haystack)
  ) {
    return "semifinals";
  }
  if (
    haystack.includes("quarter") ||
    haystack.includes("tứ kết") ||
    /\bqf\d?\b/.test(haystack)
  ) {
    return "quarterfinals";
  }
  if (/\bfinal\b/.test(haystack)) {
    return "grand_final";
  }
  return null;
}

/**
 * Builds a Playoffs bracket strictly from genuine Playoffs matches within a single
 * tournament's match list. Returns null if that tournament has not entered Playoffs yet.
 */
function buildPlayoffsBracketForScopedMatches(
  scopedMatches: MatchWithRelations[],
): PlayoffsBracket | null {
  const classifiedPlayoffs = scopedMatches
    .filter(
      (m) =>
        isGenuinePlayoffsMatch(m) &&
        classifyPlayoffsMatch(m) !== null &&
        (m.team_a !== null || m.team_b !== null),
    )
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

  if (classifiedPlayoffs.length === 0) {
    return null;
  }

  const qfMatches: MatchWithRelations[] = [];
  const sfMatches: MatchWithRelations[] = [];
  let gfMatch: MatchWithRelations | null = null;

  for (const m of classifiedPlayoffs) {
    const kind = classifyPlayoffsMatch(m);
    if (kind === "grand_final" && !gfMatch) {
      gfMatch = m;
    } else if (kind === "semifinals" && sfMatches.length < 2) {
      sfMatches.push(m);
    } else if (kind === "quarterfinals" && qfMatches.length < 4) {
      qfMatches.push(m);
    }
  }

  if (qfMatches.length === 0 && sfMatches.length === 0 && !gfMatch) {
    return null;
  }

  const quarterfinals: PlayoffsSlot[] = (
    ["QF1", "QF2", "QF3", "QF4"] as const
  ).map((slotId, idx) => ({
    slot_id: slotId,
    round: "quarterfinals",
    label: `Tứ kết ${idx + 1}`,
    match: qfMatches[idx] ?? null,
  }));

  const semifinals: PlayoffsSlot[] = [
    {
      slot_id: "SF1",
      round: "semifinals",
      label: "Bán kết 1",
      source_slot_ids: ["QF1", "QF2"],
      source_labels: ["Đội thắng Tứ kết 1", "Đội thắng Tứ kết 2"],
      match: sfMatches[0] ?? null,
    },
    {
      slot_id: "SF2",
      round: "semifinals",
      label: "Bán kết 2",
      source_slot_ids: ["QF3", "QF4"],
      source_labels: ["Đội thắng Tứ kết 3", "Đội thắng Tứ kết 4"],
      match: sfMatches[1] ?? null,
    },
  ];

  const grandFinal: PlayoffsSlot = {
    slot_id: "GF",
    round: "grand_final",
    label: "Chung kết tổng",
    source_slot_ids: ["SF1", "SF2"],
    source_labels: ["Đội thắng Bán kết 1", "Đội thắng Bán kết 2"],
    match: gfMatch,
  };

  let championTeam: Team | null = null;
  if (gfMatch && gfMatch.status === "finished") {
    if (gfMatch.winner_id && gfMatch.team_a?.id === gfMatch.winner_id) {
      championTeam = gfMatch.team_a;
    } else if (gfMatch.winner_id && gfMatch.team_b?.id === gfMatch.winner_id) {
      championTeam = gfMatch.team_b;
    } else if (gfMatch.team_a_score > gfMatch.team_b_score) {
      championTeam = gfMatch.team_a;
    } else if (gfMatch.team_b_score > gfMatch.team_a_score) {
      championTeam = gfMatch.team_b;
    }
  }

  return {
    quarterfinals,
    semifinals,
    grand_final: grandFinal,
    champion_team: championTeam,
  };
}

function deriveStageBadge(
  tournament: Tournament,
  hasSwiss: boolean,
  hasPlayoffs: boolean,
): string | null {
  const combined = `${tournament.name} ${tournament.current_stage ?? ""}`;
  const stageMatch = combined.match(/\b(Stage\s*\d+|Opening|Elimination|Playoffs?)\b/i);
  if (stageMatch) {
    const raw = stageMatch[1]!;
    if (/playoffs?/i.test(raw)) return "Playoffs";
    if (/opening/i.test(raw)) return "Opening";
    if (/elimination/i.test(raw)) return "Elimination";
    return raw.replace(/\s+/g, " ");
  }
  if (hasPlayoffs && !hasSwiss) return "Playoffs";
  if (hasSwiss && hasPlayoffs) return "Swiss & Playoffs";
  if (hasSwiss) return "Swiss";
  return null;
}

function buildStandingsHubFromMatches(
  matches: MatchWithRelations[],
  primaryTournament: Tournament,
): { stages: StandingsStageView[]; defaultStageId: string } {
  const grouped = new Map<
    string,
    { tournament: Tournament; matches: MatchWithRelations[]; latestMs: number }
  >();

  for (const m of matches) {
    if (m.status === "canceled" || m.stage === "showmatch") continue;
    const ms = Date.parse(m.scheduled_at) || 0;
    const existing = grouped.get(m.tournament_id);
    if (existing) {
      existing.matches.push(m);
      if (ms > existing.latestMs) existing.latestMs = ms;
    } else {
      grouped.set(m.tournament_id, {
        tournament: m.tournament,
        matches: [m],
        latestMs: ms,
      });
    }
  }

  interface RankedStage {
    view: StandingsStageView;
    latestMs: number;
    statusRank: number;
  }

  const rankedStages: RankedStage[] = [];

  const getTournamentStatusRank = (status: Tournament["status"]): number => {
    if (status === "ongoing") return 0;
    if (status === "upcoming") return 1;
    return 2;
  };

  for (const { tournament, matches: tMatches, latestMs } of grouped.values()) {
    const openingMatches = tMatches.filter((m) => m.stage === "opening");
    const eliminationMatches = tMatches.filter((m) => m.stage === "elimination");
    const playoffsMatches = tMatches.filter(
      (m) => isGenuinePlayoffsMatch(m) && classifyPlayoffsMatch(m) !== null,
    );
    const otherSwissMatches = tMatches.filter(
      (m) => m.stage === "other" && !isGenuinePlayoffsMatch(m),
    );
    const statusRank = getTournamentStatusRank(tournament.status);

    // Case A: Single tournament row containing multiple Swiss stages (Opening + Elimination)
    if (openingMatches.length > 0 && eliminationMatches.length > 0) {
      const openingStandings =
        buildSwissStandingsFromScopedMatches(openingMatches);
      const elimStandings =
        buildSwissStandingsFromScopedMatches(eliminationMatches);
      const playoffsBracket =
        buildPlayoffsBracketForScopedMatches(playoffsMatches);

      if (elimStandings.length > 0) {
        const elimLatest = Math.max(
          ...eliminationMatches.map((m) => Date.parse(m.scheduled_at) || 0),
        );
        rankedStages.push({
          latestMs: elimLatest,
          statusRank,
          view: {
            id: `${tournament.id}:elimination`,
            label: `${tournament.name} — Elimination Stage`,
            short_label: `${tournament.short_name} · Elimination`,
            stage_badge: "Elimination",
            tournament: {
              ...tournament,
              current_stage: "Elimination Stage (Swiss)",
            },
            swiss_standings: elimStandings,
            playoffs_bracket: playoffsBracket,
            match_count: eliminationMatches.length,
            has_live: eliminationMatches.some((m) => m.status === "live"),
            has_swiss: true,
            has_playoffs: playoffsBracket !== null,
            default_tab: "swiss",
          },
        });
      }

      if (openingStandings.length > 0) {
        const openingLatest = Math.max(
          ...openingMatches.map((m) => Date.parse(m.scheduled_at) || 0),
        );
        rankedStages.push({
          latestMs: openingLatest,
          statusRank,
          view: {
            id: `${tournament.id}:opening`,
            label: `${tournament.name} — Opening Stage`,
            short_label: `${tournament.short_name} · Opening`,
            stage_badge: "Opening",
            tournament: {
              ...tournament,
              current_stage: "Opening Stage (Swiss)",
            },
            swiss_standings: openingStandings,
            playoffs_bracket: null,
            match_count: openingMatches.length,
            has_live: openingMatches.some((m) => m.status === "live"),
            has_swiss: true,
            has_playoffs: false,
            default_tab: "swiss",
          },
        });
      }

      if (playoffsBracket) {
        const poLatest = Math.max(
          ...playoffsMatches.map((m) => Date.parse(m.scheduled_at) || 0),
        );
        rankedStages.push({
          latestMs: poLatest,
          statusRank,
          view: {
            id: `${tournament.id}:playoffs`,
            label: `${tournament.name} — Playoffs`,
            short_label: `${tournament.short_name} · Playoffs`,
            stage_badge: "Playoffs",
            tournament: {
              ...tournament,
              current_stage: "Playoffs",
            },
            swiss_standings: [],
            playoffs_bracket: playoffsBracket,
            match_count: playoffsMatches.length,
            has_live: playoffsMatches.some((m) => m.status === "live"),
            has_swiss: false,
            has_playoffs: true,
            default_tab: "playoffs",
          },
        });
      }
      continue;
    }

    // Case B: Each stage/tournament is its own tournament row (e.g. Stage 1, Stage 2, Stage 3, Playoffs, BLAST Rivals)
    const swissMatches =
      eliminationMatches.length > 0
        ? eliminationMatches
        : openingMatches.length > 0
          ? openingMatches
          : playoffsMatches.length === 0
            ? otherSwissMatches
            : [];

    const swissStandings = buildSwissStandingsFromScopedMatches(swissMatches);
    const playoffsBracket = buildPlayoffsBracketForScopedMatches(tMatches);

    if (swissStandings.length === 0 && !playoffsBracket) {
      continue;
    }

    const hasSwiss = swissStandings.length > 0;
    const hasPlayoffs = playoffsBracket !== null;

    rankedStages.push({
      latestMs,
      statusRank,
      view: {
        id: tournament.id,
        label: tournament.name,
        short_label: tournament.short_name || tournament.name,
        stage_badge: deriveStageBadge(tournament, hasSwiss, hasPlayoffs),
        tournament,
        swiss_standings: swissStandings,
        playoffs_bracket: playoffsBracket,
        match_count: tMatches.length,
        has_live: tMatches.some((m) => m.status === "live"),
        has_swiss: hasSwiss,
        has_playoffs: hasPlayoffs,
        default_tab: hasPlayoffs && !hasSwiss ? "playoffs" : "swiss",
      },
    });
  }

  rankedStages.sort((a, b) => {
    if (a.view.has_live !== b.view.has_live) {
      return a.view.has_live ? -1 : 1;
    }
    if (a.statusRank !== b.statusRank) {
      return a.statusRank - b.statusRank;
    }
    return b.latestMs - a.latestMs;
  });

  const stages = rankedStages.map((r) => r.view);
  const liveStage = stages.find((s) => s.has_live);
  const primaryStage = stages.find(
    (s) => s.tournament.id === primaryTournament.id,
  );
  const defaultStageId =
    liveStage?.id ?? primaryStage?.id ?? stages[0]?.id ?? "";

  return { stages, defaultStageId };
}

function createMockStandingsHub(): StandingsHubDataset {
  const mockStage: StandingsStageView = {
    id: MOCK_TOURNAMENT.id,
    label: `${MOCK_TOURNAMENT.name} — ${MOCK_TOURNAMENT.current_stage ?? "Stage 3"}`,
    short_label: MOCK_TOURNAMENT.short_name,
    stage_badge: "Stage 3",
    tournament: MOCK_TOURNAMENT,
    swiss_standings: [...MOCK_SWISS_STANDINGS],
    playoffs_bracket: MOCK_PLAYOFFS_BRACKET,
    match_count: HYDRATED_MATCHES.length,
    has_live: HYDRATED_MATCHES.some((m) => m.status === "live"),
    has_swiss: true,
    has_playoffs: true,
    default_tab: "swiss",
  };
  return {
    stages: [mockStage],
    default_stage_id: mockStage.id,
    source: "mock",
  };
}

/**
 * Fetches all tournament/stage-scoped Swiss standings & Playoffs brackets from
 * Redis cache -> Supabase -> Mock Data fallback.
 */
export const getStandingsHub = cache(
  async (): Promise<StandingsHubDataset> => {
    const cached = await cacheGet<StandingsHubDataset>(STANDINGS_HUB_CACHE_KEY);
    if (cached && cached.stages.length > 0) {
      return { ...cached, source: "cache" };
    }

    const dataset = await getMatches();
    if (dataset.source === "mock") {
      return createMockStandingsHub();
    }

    const { stages, defaultStageId } = buildStandingsHubFromMatches(
      dataset.matches,
      dataset.tournament,
    );

    if (stages.length === 0) {
      return createMockStandingsHub();
    }

    const result: StandingsHubDataset = {
      stages,
      default_stage_id: defaultStageId,
      source: "supabase",
    };

    const hasLive = stages.some((s) => s.has_live);
    await cacheSet(
      STANDINGS_HUB_CACHE_KEY,
      result,
      hasLive ? CACHE_TTL_SECONDS.liveMatches : CACHE_TTL_SECONDS.standings,
    );

    return result;
  },
);

/**
 * Fetches Swiss standings for the primary/default Swiss stage (never mixes stages).
 */
export const getStandings = cache(async (): Promise<StandingsDataset> => {
  const hub = await getStandingsHub();
  const preferred =
    hub.stages.find((s) => s.id === hub.default_stage_id && s.has_swiss) ??
    hub.stages.find((s) => s.has_swiss);

  if (!preferred) {
    return {
      tournament: MOCK_TOURNAMENT,
      standings: [...MOCK_SWISS_STANDINGS],
      source: "mock",
    };
  }

  return {
    tournament: preferred.tournament,
    standings: preferred.swiss_standings,
    source: hub.source,
  };
});

/**
 * Fetches Playoffs bracket for the active tournament/stage with genuine Playoffs matches.
 */
export const getPlayoffsBracket = cache(async (): Promise<PlayoffsDataset> => {
  const hub = await getStandingsHub();
  const preferred =
    hub.stages.find((s) => s.id === hub.default_stage_id && s.playoffs_bracket) ??
    hub.stages.find((s) => s.playoffs_bracket !== null);

  if (!preferred || !preferred.playoffs_bracket) {
    return {
      tournament: {
        ...MOCK_TOURNAMENT,
        current_stage: "Playoffs",
      },
      bracket: MOCK_PLAYOFFS_BRACKET,
      source: "mock",
    };
  }

  return {
    tournament: preferred.tournament,
    bracket: preferred.playoffs_bracket,
    source: hub.source,
  };
});

export interface TeamRecentStats {
  wins: number;
  losses: number;
  matches_played: number;
  maps_won: number;
  maps_lost: number;
  win_rate: number;
  recent_form: Array<"W" | "L">;
}

export interface TeamMapPoolEntry {
  map_name: string;
  played: number;
  wins: number;
  losses: number;
  win_rate: number;
  rounds_won: number;
  rounds_lost: number;
}

export interface TeamProMeta {
  bo3_slug: string | null;
  rank: number | null;
  rank_diff: number | null;
  six_month_earned: number | null;
  est_date: string | null;
  region_name: string | null;
  socials: Bo3TeamSocialLinks;
  achievements: Bo3TeamAchievement[];
}

export interface TeamWithRoster {
  team: Team;
  players: NormalizedTeamPlayer[];
  matches: MatchWithRelations[];
  stats: TeamRecentStats;
  map_pool: TeamMapPoolEntry[];
  pro_meta: TeamProMeta;
  roster_source: "pandascore" | "cache" | "mock" | "unavailable";
}

export interface TeamDirectoryItem {
  team: Team;
  rank: number | null;
  rank_diff: number | null;
  six_month_earned: number | null;
  region_label: string;
  tournament_ids: string[];
  recent_form: Array<"W" | "L">;
  matches_played: number;
  wins: number;
  losses: number;
  has_live_match: boolean;
}

export interface TeamDirectoryDataset {
  teams: TeamDirectoryItem[];
  tournaments: Array<{ id: string; name: string; short_name: string }>;
  regions: string[];
  source: "supabase" | "cache" | "mock";
}

interface CachedTeamRosterPayload {
  players: NormalizedTeamPlayer[];
  logo_url: string | null;
  country_code: string | null;
  pro_meta?: TeamProMeta | null;
}

const TEAM_ROSTER_TTL_SECONDS = 86_400; // 24 hours
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getTeamRosterCacheKey(identifier: string): string {
  return `cs2:team:roster:v3:${identifier}`;
}

function getPlayerDetailCacheKey(playerId: string): string {
  return `cs2:player:detail:v2:${playerId}`;
}

const MOCK_ROSTERS_BY_ACRONYM: Readonly<
  Record<string, readonly Omit<NormalizedTeamPlayer, "pandascore_id" | "active">[]>
> = {
  NAVI: [
    { id: "mock-navi-aleksib", name: "Aleksib", first_name: "Aleksi", last_name: "Virolainen", nationality: "FI", age: 29, birthday: "1997-03-30", role: "IGL", image_url: null },
    { id: "mock-navi-jl", name: "jL", first_name: "Justinas", last_name: "Lekavicius", nationality: "LT", age: 26, birthday: "1999-09-29", role: "Rifler", image_url: null },
    { id: "mock-navi-b1t", name: "b1t", first_name: "Valerii", last_name: "Vakhovskyi", nationality: "UA", age: 23, birthday: "2003-01-05", role: "Rifler", image_url: null },
    { id: "mock-navi-im", name: "iM", first_name: "Mihai", last_name: "Ivan", nationality: "RO", age: 26, birthday: "1999-07-29", role: "Entry", image_url: null },
    { id: "mock-navi-w0nderful", name: "w0nderful", first_name: "Ihor", last_name: "Zhdanov", nationality: "UA", age: 21, birthday: "2004-12-14", role: "AWPer", image_url: null },
  ],
  VIT: [
    { id: "mock-vit-apex", name: "apEX", first_name: "Dan", last_name: "Madesclaire", nationality: "FR", age: 33, birthday: "1993-02-22", role: "IGL", image_url: null },
    { id: "mock-vit-zywoo", name: "ZywOo", first_name: "Mathieu", last_name: "Herbaut", nationality: "FR", age: 26, birthday: "2000-11-09", role: "AWPer", image_url: null },
    { id: "mock-vit-flamez", name: "flameZ", first_name: "Shahar", last_name: "Shushan", nationality: "IL", age: 23, birthday: "2003-06-22", role: "Entry", image_url: null },
    { id: "mock-vit-mezii", name: "mezii", first_name: "William", last_name: "Merriman", nationality: "GB", age: 28, birthday: "1998-10-15", role: "Support", image_url: null },
    { id: "mock-vit-ropz", name: "ropz", first_name: "Robin", last_name: "Kool", nationality: "EE", age: 26, birthday: "1999-12-22", role: "Lurker", image_url: null },
  ],
  TS: [
    { id: "mock-ts-chopper", name: "chopper", first_name: "Leonid", last_name: "Vishnyakov", nationality: "RU", age: 29, birthday: "1997-02-04", role: "IGL", image_url: null },
    { id: "mock-ts-donk", name: "donk", first_name: "Danil", last_name: "Kryshkovets", nationality: "RU", age: 19, birthday: "2007-01-25", role: "Entry", image_url: null },
    { id: "mock-ts-sh1ro", name: "sh1ro", first_name: "Dmitry", last_name: "Sokolov", nationality: "RU", age: 25, birthday: "2001-07-15", role: "AWPer", image_url: null },
    { id: "mock-ts-magixx", name: "magixx", first_name: "Boris", last_name: "Vorobiev", nationality: "RU", age: 23, birthday: "2003-06-03", role: "Support", image_url: null },
    { id: "mock-ts-zont1x", name: "zont1x", first_name: "Myroslav", last_name: "Plakhotia", nationality: "UA", age: 21, birthday: "2005-07-20", role: "Rifler", image_url: null },
  ],
  FAZE: [
    { id: "mock-faze-karrigan", name: "karrigan", first_name: "Finn", last_name: "Andersen", nationality: "DK", age: 36, birthday: "1990-04-14", role: "IGL", image_url: null },
    { id: "mock-faze-rain", name: "rain", first_name: "Håvard", last_name: "Nygaard", nationality: "NO", age: 32, birthday: "1994-08-27", role: "Entry", image_url: null },
    { id: "mock-faze-broky", name: "broky", first_name: "Helvijs", last_name: "Saukants", nationality: "LV", age: 25, birthday: "2001-02-14", role: "AWPer", image_url: null },
    { id: "mock-faze-frozen", name: "frozen", first_name: "David", last_name: "Čerňanský", nationality: "SK", age: 24, birthday: "2002-07-18", role: "Rifler", image_url: null },
    { id: "mock-faze-elige", name: "EliGE", first_name: "Jonathan", last_name: "Jablonowski", nationality: "US", age: 29, birthday: "1997-07-16", role: "Rifler", image_url: null },
  ],
  G2: [
    { id: "mock-g2-snax", name: "Snax", first_name: "Janusz", last_name: "Pogorzelski", nationality: "PL", age: 33, birthday: "1993-07-05", role: "IGL", image_url: null },
    { id: "mock-g2-hunter", name: "huNter-", first_name: "Nemanja", last_name: "Kovač", nationality: "BA", age: 30, birthday: "1996-01-03", role: "Rifler", image_url: null },
    { id: "mock-g2-malbsmd", name: "malbsMd", first_name: "Mario", last_name: "Samayoa", nationality: "GT", age: 24, birthday: "2002-10-08", role: "Entry", image_url: null },
    { id: "mock-g2-heavygod", name: "HeavyGod", first_name: "Nikita", last_name: "Martynenko", nationality: "IL", age: 24, birthday: "2002-04-28", role: "Rifler", image_url: null },
    { id: "mock-g2-m0nesy", name: "m0NESY", first_name: "Ilya", last_name: "Osipov", nationality: "RU", age: 21, birthday: "2005-05-01", role: "AWPer", image_url: null },
  ],
  MOUZ: [
    { id: "mock-mouz-brollan", name: "Brollan", first_name: "Ludvig", last_name: "Brolin", nationality: "SE", age: 24, birthday: "2002-06-17", role: "IGL", image_url: null },
    { id: "mock-mouz-torzsi", name: "torzsi", first_name: "Ádám", last_name: "Torzsás", nationality: "HU", age: 24, birthday: "2002-05-17", role: "AWPer", image_url: null },
    { id: "mock-mouz-jimpphat", name: "Jimpphat", first_name: "Jimi", last_name: "Salo", nationality: "FI", age: 20, birthday: "2006-09-09", role: "Lurker", image_url: null },
    { id: "mock-mouz-xertion", name: "xertioN", first_name: "Dorian", last_name: "Berman", nationality: "IL", age: 22, birthday: "2004-07-23", role: "Entry", image_url: null },
    { id: "mock-mouz-spinx", name: "Spinx", first_name: "Lotan", last_name: "Giladi", nationality: "IL", age: 26, birthday: "2000-09-13", role: "Rifler", image_url: null },
  ],
  MGLZ: [
    { id: "mock-mglz-blitz", name: "bLitz", first_name: "Garidmagnai", last_name: "Byambasuren", nationality: "MN", age: 25, birthday: "2001-08-29", role: "IGL", image_url: null },
    { id: "mock-mglz-techno", name: "Techno4K", first_name: "Sodbayar", last_name: "Munkhbold", nationality: "MN", age: 21, birthday: "2005-06-21", role: "Rifler", image_url: null },
    { id: "mock-mglz-910", name: "910", first_name: "Usukhbayar", last_name: "Banzragch", nationality: "MN", age: 24, birthday: "2002-08-27", role: "AWPer", image_url: null },
    { id: "mock-mglz-mzinho", name: "mzinho", first_name: "Ayush", last_name: "Batbold", nationality: "MN", age: 19, birthday: "2007-06-28", role: "Entry", image_url: null },
    { id: "mock-mglz-senzu", name: "Senzu", first_name: "Azbayar", last_name: "Munkhbold", nationality: "MN", age: 20, birthday: "2006-09-10", role: "Rifler", image_url: null },
  ],
};

function getMockRosterForTeam(team: Team): NormalizedTeamPlayer[] {
  const key = team.acronym.toUpperCase();
  const matched =
    MOCK_ROSTERS_BY_ACRONYM[key] ??
    (key === "SPIRIT" ? MOCK_ROSTERS_BY_ACRONYM.TS : undefined) ??
    (key === "MONGOLZ" ? MOCK_ROSTERS_BY_ACRONYM.MGLZ : undefined);

  if (!matched) return [];

  return matched.map((p) => ({
    ...p,
    pandascore_id: null,
    active: true,
  }));
}

function findMockPlayerById(playerId: string): NormalizedPlayerDetail | null {
  for (const [acronym, roster] of Object.entries(MOCK_ROSTERS_BY_ACRONYM)) {
    const found = roster.find((p) => p.id === playerId);
    if (!found) continue;
    const mockTeam =
      MOCK_SWISS_STANDINGS.find((s) => s.team.acronym.toUpperCase() === acronym)
        ?.team ?? null;
    return {
      ...found,
      pandascore_id: null,
      active: true,
      slug: found.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      current_team: mockTeam
        ? {
            pandascore_id: mockTeam.pandascore_id ?? 0,
            slug: mockTeam.slug,
            name: mockTeam.name,
            acronym: mockTeam.acronym,
            country_code: mockTeam.country_code,
            logo_url: mockTeam.logo_url,
          }
        : null,
    };
  }
  return null;
}

function computeTeamStats(
  teamId: string,
  teamMatches: MatchWithRelations[],
): TeamRecentStats {
  const finished = teamMatches
    .filter((m) => m.status === "finished" && m.team_a && m.team_b)
    .sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at));

  let wins = 0;
  let losses = 0;
  let mapsWon = 0;
  let mapsLost = 0;
  const recentForm: Array<"W" | "L"> = [];

  for (const m of finished) {
    const isTeamA = m.team_a_id === teamId;
    const teamScore = isTeamA ? m.team_a_score : m.team_b_score;
    const oppScore = isTeamA ? m.team_b_score : m.team_a_score;

    const won = m.winner_id
      ? m.winner_id === teamId
      : teamScore > oppScore;

    if (won) {
      wins += 1;
      if (recentForm.length < 5) recentForm.push("W");
    } else {
      losses += 1;
      if (recentForm.length < 5) recentForm.push("L");
    }

    mapsWon += Math.max(0, teamScore);
    mapsLost += Math.max(0, oppScore);
  }

  const matchesPlayed = wins + losses;
  const winRate =
    matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0;

  return {
    wins,
    losses,
    matches_played: matchesPlayed,
    maps_won: mapsWon,
    maps_lost: mapsLost,
    win_rate: winRate,
    recent_form: recentForm,
  };
}

const EMPTY_SOCIALS: Bo3TeamSocialLinks = {
  twitter: null,
  youtube: null,
  twitch: null,
  instagram: null,
  website: null,
};

const EMPTY_PRO_META: TeamProMeta = {
  bo3_slug: null,
  rank: null,
  rank_diff: null,
  six_month_earned: null,
  est_date: null,
  region_name: null,
  socials: EMPTY_SOCIALS,
  achievements: [],
};

const COUNTRY_TO_REGION: Readonly<Record<string, string>> = {
  // Europe
  DK: "Châu Âu",
  SE: "Châu Âu",
  FR: "Châu Âu",
  DE: "Châu Âu",
  PL: "Châu Âu",
  FI: "Châu Âu",
  NO: "Châu Âu",
  NL: "Châu Âu",
  BE: "Châu Âu",
  GB: "Châu Âu",
  ES: "Châu Âu",
  PT: "Châu Âu",
  CZ: "Châu Âu",
  SK: "Châu Âu",
  HU: "Châu Âu",
  RO: "Châu Âu",
  BG: "Châu Âu",
  RS: "Châu Âu",
  HR: "Châu Âu",
  BA: "Châu Âu",
  SI: "Châu Âu",
  EE: "Châu Âu",
  LV: "Châu Âu",
  LT: "Châu Âu",
  AT: "Châu Âu",
  CH: "Châu Âu",
  IT: "Châu Âu",
  TR: "Châu Âu",
  IL: "Châu Âu",
  EU: "Châu Âu",
  // CIS / Eastern Europe
  RU: "CIS",
  UA: "CIS",
  BY: "CIS",
  KZ: "CIS",
  UZ: "CIS",
  // North America
  US: "Bắc Mỹ",
  CA: "Bắc Mỹ",
  MX: "Bắc Mỹ",
  // South America
  BR: "Nam Mỹ",
  AR: "Nam Mỹ",
  CL: "Nam Mỹ",
  UY: "Nam Mỹ",
  PE: "Nam Mỹ",
  // Asia & Middle East
  MN: "Châu Á",
  CN: "Châu Á",
  VN: "Châu Á",
  KR: "Châu Á",
  JP: "Châu Á",
  SG: "Châu Á",
  MY: "Châu Á",
  ID: "Châu Á",
  TH: "Châu Á",
  PH: "Châu Á",
  IN: "Châu Á",
  SA: "Trung Đông",
  AE: "Trung Đông",
  JO: "Trung Đông",
  // Oceania
  AU: "Châu Đại Dương",
  NZ: "Châu Đại Dương",
};

function resolveTeamRegionLabel(
  teamRegion: string | null | undefined,
  bo3Region: string | null | undefined,
  countryCode: string | null | undefined,
): string {
  const raw = (bo3Region ?? teamRegion ?? "").trim().toLowerCase();
  if (raw) {
    if (raw.includes("cis")) return "CIS";
    if (raw.includes("eu") || raw.includes("europe")) return "Châu Âu";
    if (raw.includes("na") || raw.includes("north america")) return "Bắc Mỹ";
    if (raw.includes("sa") || raw.includes("south america") || raw.includes("latam")) {
      return "Nam Mỹ";
    }
    if (raw.includes("asia")) return "Châu Á";
    if (raw.includes("oce") || raw.includes("australia")) return "Châu Đại Dương";
    if (raw.includes("mena") || raw.includes("middle east")) return "Trung Đông";
  }

  if (countryCode) {
    const mapped = COUNTRY_TO_REGION[countryCode.trim().toUpperCase()];
    if (mapped) return mapped;
  }

  return "Quốc tế";
}

function normalizeDisplayMapName(raw: string): string {
  const cleaned = raw.trim().replace(/^de_/i, "");
  if (!cleaned) return "Unknown";
  const lower = cleaned.toLowerCase();
  if (lower === "dust2" || lower === "dust 2" || lower === "dust_2") {
    return "Dust2";
  }
  return cleaned
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => (part[0] ?? "").toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function computeTeamMapPool(
  teamId: string,
  teamMatches: MatchWithRelations[],
): TeamMapPoolEntry[] {
  const acc = new Map<
    string,
    {
      map_name: string;
      played: number;
      wins: number;
      losses: number;
      rounds_won: number;
      rounds_lost: number;
    }
  >();

  for (const m of teamMatches) {
    if (m.status === "canceled" || m.map_scores.length === 0) continue;
    const isTeamA = m.team_a_id === teamId;
    if (!isTeamA && m.team_b_id !== teamId) continue;

    for (const map of m.map_scores) {
      if (map.status !== "finished") continue;
      const teamRounds = isTeamA ? map.team_a_rounds : map.team_b_rounds;
      const oppRounds = isTeamA ? map.team_b_rounds : map.team_a_rounds;
      if (teamRounds === 0 && oppRounds === 0) continue;

      const mapName = normalizeDisplayMapName(map.map_name);
      const key = mapName.toLowerCase();
      const entry = acc.get(key) ?? {
        map_name: mapName,
        played: 0,
        wins: 0,
        losses: 0,
        rounds_won: 0,
        rounds_lost: 0,
      };

      entry.played += 1;
      if (teamRounds > oppRounds) entry.wins += 1;
      else if (oppRounds > teamRounds) entry.losses += 1;
      entry.rounds_won += Math.max(0, teamRounds);
      entry.rounds_lost += Math.max(0, oppRounds);
      acc.set(key, entry);
    }
  }

  return Array.from(acc.values())
    .map((entry) => ({
      ...entry,
      win_rate:
        entry.played > 0 ? Math.round((entry.wins / entry.played) * 100) : 0,
    }))
    .sort((a, b) => {
      if (b.played !== a.played) return b.played - a.played;
      if (b.win_rate !== a.win_rate) return b.win_rate - a.win_rate;
      return a.map_name.localeCompare(b.map_name);
    });
}

/**
 * Fetches the full CS2 Teams Directory enriched with BO3.gg World Rankings (1h ISR),
 * recent 5-match form, region classification, and tournament filters.
 */
export const getAllTeamsDirectory = cache(
  async (): Promise<TeamDirectoryDataset> => {
    const [dataset, bo3Rankings] = await Promise.all([
      getMatches(),
      fetchBo3TeamRankings(100),
    ]);

    const teamMap = new Map<string, Team>();
    const matchesByTeamId = new Map<string, MatchWithRelations[]>();
    const tournamentIdsByTeamId = new Map<string, Set<string>>();
    const tournamentMap = new Map<
      string,
      { id: string; name: string; short_name: string }
    >();

    // Collect all teams & matches from hydrated dataset
    for (const m of dataset.matches) {
      if (!tournamentMap.has(m.tournament.id)) {
        tournamentMap.set(m.tournament.id, {
          id: m.tournament.id,
          name: m.tournament.name,
          short_name: m.tournament.short_name || m.tournament.name,
        });
      }

      const attachTeam = (team: Team | null) => {
        if (!team) return;
        if (!teamMap.has(team.id)) {
          teamMap.set(team.id, team);
        }
        const mList = matchesByTeamId.get(team.id) ?? [];
        mList.push(m);
        matchesByTeamId.set(team.id, mList);

        const tSet = tournamentIdsByTeamId.get(team.id) ?? new Set<string>();
        tSet.add(m.tournament.id);
        tournamentIdsByTeamId.set(team.id, tSet);
      };

      attachTeam(m.team_a);
      attachTeam(m.team_b);
    }

    // Also pull any additional teams from Supabase teams table
    if (dataset.source !== "mock" && isSupabaseConfigured()) {
      const supabase = getSupabasePublicClient();
      if (supabase) {
        try {
          const { data } = await supabase
            .from("teams")
            .select(TEAM_COLUMNS)
            .limit(250);
          for (const row of (data ?? []) as Team[]) {
            if (!teamMap.has(row.id)) {
              teamMap.set(row.id, row);
            }
          }
        } catch (err) {
          console.warn("[data-service] Teams directory extra lookup skipped:", err);
        }
      }
    }

    const items: TeamDirectoryItem[] = [];
    const regionSet = new Set<string>();

    for (const team of teamMap.values()) {
      const teamMatches = matchesByTeamId.get(team.id) ?? [];
      const stats = computeTeamStats(team.id, teamMatches);
      const bo3Rank = matchTeamToBo3Ranking(team, bo3Rankings);
      const countryCode = team.country_code ?? bo3Rank?.country_code ?? null;
      const regionLabel = resolveTeamRegionLabel(
        team.region,
        bo3Rank?.region_name,
        countryCode,
      );
      regionSet.add(regionLabel);

      const enrichedTeam: Team = {
        ...team,
        country_code: countryCode,
        logo_url: team.logo_url ?? bo3Rank?.image_url ?? null,
      };

      items.push({
        team: enrichedTeam,
        rank: bo3Rank?.rank ?? null,
        rank_diff: bo3Rank?.rank_diff ?? null,
        six_month_earned: bo3Rank?.six_month_earned ?? null,
        region_label: regionLabel,
        tournament_ids: Array.from(tournamentIdsByTeamId.get(team.id) ?? []),
        recent_form: stats.recent_form,
        matches_played: stats.matches_played,
        wins: stats.wins,
        losses: stats.losses,
        has_live_match: teamMatches.some((m) => m.status === "live"),
      });
    }

    // Sort by World Rank ascending (#1, #2, #3...), then unranked by match count & name
    items.sort((a, b) => {
      if (a.rank !== null && b.rank !== null && a.rank !== b.rank) {
        return a.rank - b.rank;
      }
      if (a.rank !== null && b.rank === null) return -1;
      if (a.rank === null && b.rank !== null) return 1;
      if (b.matches_played !== a.matches_played) {
        return b.matches_played - a.matches_played;
      }
      return a.team.name.localeCompare(b.team.name);
    });

    const regions = Array.from(regionSet).sort((a, b) => {
      if (a === "Quốc tế") return 1;
      if (b === "Quốc tế") return -1;
      return a.localeCompare(b, "vi");
    });

    return {
      teams: items,
      tournaments: Array.from(tournamentMap.values()),
      regions,
      source: dataset.source,
    };
  },
);

/**
 * Fetches team profile, 5-player roster + coach (cached via ISR 1h / Redis 24h),
 * BO3.gg World Rank / earnings / achievements / socials, Map Pool winrates, and matches.
 */
export const getTeamWithRoster = cache(
  async (teamId: string): Promise<TeamWithRoster | null> => {
    const cleanId = teamId.trim();
    if (!cleanId) return null;

    const dataset = await getMatches();

    // 1. Locate team from hydrated matches first
    let team: Team | null = null;
    for (const m of dataset.matches) {
      if (m.team_a && (m.team_a.id === cleanId || m.team_a.slug === cleanId)) {
        team = m.team_a;
        break;
      }
      if (m.team_b && (m.team_b.id === cleanId || m.team_b.slug === cleanId)) {
        team = m.team_b;
        break;
      }
    }

    // 2. Fallback to direct Supabase teams table lookup if not in recent 250 matches
    if (!team && isSupabaseConfigured()) {
      const supabase = getSupabasePublicClient();
      if (supabase) {
        try {
          const query = UUID_PATTERN.test(cleanId)
            ? supabase.from("teams").select(TEAM_COLUMNS).eq("id", cleanId).maybeSingle()
            : supabase.from("teams").select(TEAM_COLUMNS).eq("slug", cleanId).maybeSingle();
          const { data } = await query;
          if (data) {
            team = data as Team;
          }
        } catch (err) {
          console.warn("[data-service] Team lookup fallback failed:", err);
        }
      }
    }

    // 3. Graceful fallback to mock teams (e.g. when viewing mock standings/bracket)
    let isMockTeam = dataset.source === "mock";
    if (!team) {
      const fromMockStandings = MOCK_SWISS_STANDINGS.find(
        (s) => s.team.id === cleanId || s.team.slug === cleanId,
      )?.team;
      if (fromMockStandings) {
        team = fromMockStandings;
        isMockTeam = true;
      }
    }
    if (!team) {
      for (const m of HYDRATED_MATCHES) {
        if (m.team_a && (m.team_a.id === cleanId || m.team_a.slug === cleanId)) {
          team = m.team_a;
          isMockTeam = true;
          break;
        }
        if (m.team_b && (m.team_b.id === cleanId || m.team_b.slug === cleanId)) {
          team = m.team_b;
          isMockTeam = true;
          break;
        }
      }
    }

    if (!team) return null;

    // 4. Gather team's matches from current dataset (or mock matches if mock team)
    const matchPool = isMockTeam
      ? HYDRATED_MATCHES
      : dataset.matches;

    const teamMatches = matchPool
      .filter((m) => m.team_a_id === team.id || m.team_b_id === team.id)
      .sort((a, b) => {
        const rank = (status: MatchWithRelations["status"]): number => {
          if (status === "live") return 0;
          if (status === "scheduled") return 1;
          return 2;
        };
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        if (a.status === "scheduled") {
          return Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at);
        }
        return Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at);
      });

    const stats = computeTeamStats(team.id, teamMatches);
    const mapPool = computeTeamMapPool(team.id, teamMatches);

    // 5. Fetch roster + BO3.gg detailed profile (World Rank, earnings, achievements, socials, coach)
    let players: NormalizedTeamPlayer[] = [];
    let rosterSource: TeamWithRoster["roster_source"] = "unavailable";
    let enrichedTeam: Team = team;
    let proMeta: TeamProMeta = EMPTY_PRO_META;

    const externalId = team.pandascore_id ? String(team.pandascore_id) : null;
    const cacheKey = getTeamRosterCacheKey(externalId ?? team.slug ?? team.id);
    const cachedRoster = await cacheGet<CachedTeamRosterPayload>(cacheKey);

    if (cachedRoster && cachedRoster.players.length > 0 && cachedRoster.pro_meta) {
      players = cachedRoster.players;
      proMeta = cachedRoster.pro_meta;
      rosterSource = "cache";
      enrichedTeam = {
        ...team,
        logo_url: team.logo_url ?? cachedRoster.logo_url,
        country_code: team.country_code ?? cachedRoster.country_code,
      };
    } else {
      const [pandaRoster, bo3Rankings] = await Promise.all([
        externalId
          ? fetchPandaScoreTeamRoster(externalId).catch((err) => {
              console.warn(
                `[data-service] PandaScore roster fetch failed for team ${externalId}:`,
                err,
              );
              return null;
            })
          : Promise.resolve(null),
        fetchBo3TeamRankings(100),
      ]);

      if (pandaRoster) {
        players = pandaRoster.players;
        rosterSource = "pandascore";
        enrichedTeam = {
          ...team,
          logo_url: team.logo_url ?? pandaRoster.logo_url,
          country_code: team.country_code ?? pandaRoster.country_code,
        };
      }

      const matchedRanking = matchTeamToBo3Ranking(enrichedTeam, bo3Rankings);
      const bo3Profile = await fetchBo3TeamDetailedProfile(
        enrichedTeam,
        matchedRanking?.slug ?? null,
      );

      if (bo3Profile) {
        proMeta = {
          bo3_slug: bo3Profile.slug,
          rank: bo3Profile.rank ?? matchedRanking?.rank ?? null,
          rank_diff: bo3Profile.rank_diff ?? matchedRanking?.rank_diff ?? null,
          six_month_earned:
            bo3Profile.six_month_earned ??
            matchedRanking?.six_month_earned ??
            null,
          est_date: bo3Profile.est_date,
          region_name: resolveTeamRegionLabel(
            enrichedTeam.region,
            bo3Profile.region_name ?? matchedRanking?.region_name,
            enrichedTeam.country_code ??
              bo3Profile.country_code ??
              matchedRanking?.country_code,
          ),
          socials: bo3Profile.socials,
          achievements: bo3Profile.achievements,
        };
        enrichedTeam = {
          ...enrichedTeam,
          country_code:
            enrichedTeam.country_code ??
            bo3Profile.country_code ??
            matchedRanking?.country_code ??
            null,
        };
      } else if (matchedRanking) {
        proMeta = {
          ...EMPTY_PRO_META,
          bo3_slug: matchedRanking.slug,
          rank: matchedRanking.rank,
          rank_diff: matchedRanking.rank_diff,
          six_month_earned: matchedRanking.six_month_earned,
          region_name: resolveTeamRegionLabel(
            enrichedTeam.region,
            matchedRanking.region_name,
            enrichedTeam.country_code ?? matchedRanking.country_code,
          ),
        };
      } else {
        proMeta = {
          ...EMPTY_PRO_META,
          region_name: resolveTeamRegionLabel(
            enrichedTeam.region,
            null,
            enrichedTeam.country_code,
          ),
        };
      }

      // Merge BO3 ratings, slugs, join dates, headshots, and coach into roster
      players = mergeRosterWithBo3Profile(players, bo3Profile);
      if (players.length > 0 && rosterSource === "unavailable") {
        rosterSource = "pandascore";
      }

      // Enrich any remaining missing headshots from BO3.gg player endpoint
      if (players.some((p) => !p.image_url)) {
        players = await enrichPlayersWithBo3Photos(enrichedTeam, players);
      }

      // Graceful mock roster fallback if neither PandaScore nor BO3.gg returned players
      if (players.length === 0) {
        const mockRoster = getMockRosterForTeam(enrichedTeam);
        if (mockRoster.length > 0) {
          players = await enrichPlayersWithBo3Photos(enrichedTeam, mockRoster);
          rosterSource = "mock";
        }
      }

      if (players.length > 0 || proMeta.rank !== null) {
        await cacheSet<CachedTeamRosterPayload>(
          cacheKey,
          {
            players,
            logo_url: enrichedTeam.logo_url,
            country_code: enrichedTeam.country_code,
            pro_meta: proMeta,
          },
          TEAM_ROSTER_TTL_SECONDS,
        );
      }
    }

    return {
      team: enrichedTeam,
      players,
      matches: teamMatches,
      stats,
      map_pool: mapPool,
      pro_meta: proMeta,
      roster_source: rosterSource,
    };
  },
);

export interface PlayerFullProfileData {
  player: Bo3PlayerFullProfile;
  local_team: Team | null;
  matches: MatchWithRelations[];
}

/**
 * Fetches full player profile from BO3.gg (1h ISR) and matches their current team
 * to our Supabase/PandaScore matches dataset for upcoming & recent matches.
 */
export const getPlayerFullProfile = cache(
  async (slug: string): Promise<PlayerFullProfileData | null> => {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug || !/^[a-z0-9._-]{1,64}$/i.test(cleanSlug)) {
      return null;
    }

    const [player, dataset] = await Promise.all([
      fetchBo3PlayerFullProfile(cleanSlug),
      getMatches(),
    ]);

    if (!player) {
      return null;
    }

    // Resolve player's current team in our local dataset to link to /teams/[id] & pull matches
    let localTeam: Team | null = null;
    if (player.team) {
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const targetTokens = new Set<string>([
        normalize(player.team.name),
        normalize(player.team.slug.replace(/-(cs-go|csgo|cs2|counter-strike)$/i, "")),
      ]);
      if (player.team.acronym) targetTokens.add(normalize(player.team.acronym));
      const stripped = normalize(
        player.team.name.replace(/\b(team|esports|gaming|clan|club)\b/gi, ""),
      );
      if (stripped.length >= 2) targetTokens.add(stripped);

      const matchesLocalTeam = (t: Team | null): boolean => {
        if (!t) return false;
        const tTokens = [
          normalize(t.name),
          normalize(t.acronym),
          normalize(t.slug.replace(/-(cs-go|csgo|cs2|counter-strike)$/i, "")),
          normalize(t.name.replace(/\b(team|esports|gaming|clan|club)\b/gi, "")),
        ].filter((v) => v.length >= 2);
        return tTokens.some((tok) => targetTokens.has(tok));
      };

      for (const m of dataset.matches) {
        if (matchesLocalTeam(m.team_a)) {
          localTeam = m.team_a;
          break;
        }
        if (matchesLocalTeam(m.team_b)) {
          localTeam = m.team_b;
          break;
        }
      }
    }

    const teamMatches = localTeam
      ? dataset.matches
          .filter(
            (m) => m.team_a_id === localTeam.id || m.team_b_id === localTeam.id,
          )
          .sort((a, b) => {
            const rank = (status: MatchWithRelations["status"]): number => {
              if (status === "live") return 0;
              if (status === "scheduled") return 1;
              return 2;
            };
            const rDiff = rank(a.status) - rank(b.status);
            if (rDiff !== 0) return rDiff;
            if (a.status === "scheduled") {
              return Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at);
            }
            return Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at);
          })
      : [];

    return {
      player,
      local_team: localTeam,
      matches: teamMatches,
    };
  },
);

/**
 * Fetches detailed information for a single player (cached 24h in Redis)
 * with BO3.gg headshot enrichment and graceful fallback for mock/BO3 player IDs.
 */
export const getPlayerDetail = cache(
  async (playerId: string): Promise<NormalizedPlayerDetail | null> => {
    const cleanId = playerId.trim();
    if (!cleanId) return null;

    if (cleanId.startsWith("mock-")) {
      const mockPlayer = findMockPlayerById(cleanId);
      if (!mockPlayer) return null;
      if (!mockPlayer.image_url) {
        const bo3 = await fetchBo3PlayerProfile(mockPlayer.name);
        if (bo3?.image_url) {
          return { ...mockPlayer, image_url: bo3.image_url };
        }
      }
      return mockPlayer;
    }

    const cacheKey = getPlayerDetailCacheKey(cleanId);
    const cached = await cacheGet<NormalizedPlayerDetail>(cacheKey);
    if (cached) {
      return cached;
    }

    if (cleanId.startsWith("bo3-")) {
      const slug = cleanId.slice(4);
      const bo3 = await fetchBo3PlayerProfile(slug);
      if (!bo3) return null;
      const detail: NormalizedPlayerDetail = {
        id: cleanId,
        pandascore_id: null,
        slug: bo3.slug,
        name: bo3.nickname,
        first_name: bo3.first_name,
        last_name: bo3.last_name,
        nationality: null,
        age: null,
        birthday: bo3.birthday,
        role: bo3.role,
        image_url: bo3.image_url,
        active: bo3.active,
        current_team: null,
      };
      await cacheSet(cacheKey, detail, TEAM_ROSTER_TTL_SECONDS);
      return detail;
    }

    try {
      const detail = await fetchPandaScorePlayerDetail(cleanId);
      if (detail) {
        let enriched = detail;
        if (!detail.image_url) {
          const bo3 = await fetchBo3PlayerProfile(detail.name);
          if (bo3) {
            enriched = {
              ...detail,
              image_url: detail.image_url ?? bo3.image_url,
              first_name: detail.first_name ?? bo3.first_name,
              last_name: detail.last_name ?? bo3.last_name,
              birthday: detail.birthday ?? bo3.birthday,
              role: detail.role ?? bo3.role,
            };
          }
        }
        await cacheSet(cacheKey, enriched, TEAM_ROSTER_TTL_SECONDS);
        return enriched;
      }
    } catch (err) {
      console.warn(
        `[data-service] PandaScore player detail fetch failed for ${cleanId}:`,
        err,
      );
    }

    return null;
  },
);

export interface MatchH2HTeamSummary {
  world_rank: number | null;
  rank_diff: number | null;
  recent_form: Array<"W" | "L">;
  wins: number;
  losses: number;
  win_rate: number;
  matches_played: number;
}

export interface MatchH2HMeeting {
  id: string;
  slug: string;
  scheduled_at: string;
  tournament_name: string;
  best_of: number;
  team_a_score: number;
  team_b_score: number;
  winner_side: "team_a" | "team_b" | null;
  map_scores: MapScore[];
}

export interface MatchH2HMapRow {
  map_name: string;
  is_active_duty: boolean;
  team_a: {
    played: number;
    wins: number;
    losses: number;
    win_rate: number;
    round_diff: number;
  };
  team_b: {
    played: number;
    wins: number;
    losses: number;
    win_rate: number;
    round_diff: number;
  };
  edge: "team_a" | "team_b" | "even" | "no_data";
}

export interface MatchHeadToHeadData {
  team_a_summary: MatchH2HTeamSummary;
  team_b_summary: MatchH2HTeamSummary;
  h2h: {
    team_a_wins: number;
    team_b_wins: number;
    total_meetings: number;
    recent_meetings: MatchH2HMeeting[];
  };
  map_comparison: MatchH2HMapRow[];
  veto_insights: {
    team_a_best_map: string | null;
    team_b_best_map: string | null;
    team_a_weak_map: string | null;
    team_b_weak_map: string | null;
  };
}

const CS2_ACTIVE_DUTY_MAPS: readonly string[] = [
  "Ancient",
  "Anubis",
  "Dust2",
  "Inferno",
  "Mirage",
  "Nuke",
  "Train",
];

function pickBestMap(pool: TeamMapPoolEntry[]): string | null {
  const activeSet = new Set(CS2_ACTIVE_DUTY_MAPS.map((m) => m.toLowerCase()));
  const candidates = pool.filter(
    (entry) => entry.played > 0 && activeSet.has(entry.map_name.toLowerCase()),
  );
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    const aReliable = a.played >= 2 ? 1 : 0;
    const bReliable = b.played >= 2 ? 1 : 0;
    if (bReliable !== aReliable) return bReliable - aReliable;
    if (b.win_rate !== a.win_rate) return b.win_rate - a.win_rate;
    return b.played - a.played;
  });
  return sorted[0]?.map_name ?? null;
}

function pickWeakMap(pool: TeamMapPoolEntry[]): string | null {
  const byKey = new Map(pool.map((e) => [e.map_name.toLowerCase(), e]));
  const playedActive = CS2_ACTIVE_DUTY_MAPS.map((name) => ({
    name,
    entry: byKey.get(name.toLowerCase()) ?? null,
  }));

  const withData = playedActive
    .filter((item) => item.entry !== null && item.entry.played > 0)
    .sort((a, b) => {
      const wrDiff = (a.entry?.win_rate ?? 0) - (b.entry?.win_rate ?? 0);
      if (wrDiff !== 0) return wrDiff;
      return (b.entry?.played ?? 0) - (a.entry?.played ?? 0);
    });

  if (withData.length > 0 && (withData[0]!.entry?.win_rate ?? 100) <= 50) {
    return withData[0]!.name;
  }

  const unplayed = playedActive.find((item) => item.entry === null);
  return unplayed?.name ?? withData[0]?.name ?? null;
}

/**
 * Computes Map Pool Head-to-Head, recent form, World Rank snapshot, and historical meetings
 * for a given match. Excludes `match.id` from finished stats so it never leaks the current match result.
 */
export const getMatchHeadToHead = cache(
  async (match: MatchWithRelations): Promise<MatchHeadToHeadData | null> => {
    if (!match.team_a || !match.team_b) {
      return null;
    }

    const teamA = match.team_a;
    const teamB = match.team_b;

    const [dataset, bo3Rankings] = await Promise.all([
      getMatches(),
      fetchBo3TeamRankings(100),
    ]);

    const historicalMatches = dataset.matches.filter((m) => m.id !== match.id);
    const teamAMatches = historicalMatches.filter(
      (m) => m.team_a_id === teamA.id || m.team_b_id === teamA.id,
    );
    const teamBMatches = historicalMatches.filter(
      (m) => m.team_a_id === teamB.id || m.team_b_id === teamB.id,
    );

    const teamAStats = computeTeamStats(teamA.id, teamAMatches);
    const teamBStats = computeTeamStats(teamB.id, teamBMatches);
    const teamAPool = computeTeamMapPool(teamA.id, teamAMatches);
    const teamBPool = computeTeamMapPool(teamB.id, teamBMatches);

    const teamABo3 = matchTeamToBo3Ranking(teamA, bo3Rankings);
    const teamBBo3 = matchTeamToBo3Ranking(teamB, bo3Rankings);

    // Direct head-to-head finished meetings (excluding current match)
    const h2hFinished = historicalMatches
      .filter(
        (m) =>
          m.status === "finished" &&
          ((m.team_a_id === teamA.id && m.team_b_id === teamB.id) ||
            (m.team_a_id === teamB.id && m.team_b_id === teamA.id)),
      )
      .sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at));

    let teamAWins = 0;
    let teamBWins = 0;
    const recentMeetings: MatchH2HMeeting[] = [];

    for (const m of h2hFinished) {
      const sameOrder = m.team_a_id === teamA.id;
      const aScore = sameOrder ? m.team_a_score : m.team_b_score;
      const bScore = sameOrder ? m.team_b_score : m.team_a_score;
      let winnerSide: "team_a" | "team_b" | null = null;

      if (m.winner_id === teamA.id || (!m.winner_id && aScore > bScore)) {
        teamAWins += 1;
        winnerSide = "team_a";
      } else if (m.winner_id === teamB.id || (!m.winner_id && bScore > aScore)) {
        teamBWins += 1;
        winnerSide = "team_b";
      }

      if (recentMeetings.length < 5) {
        recentMeetings.push({
          id: m.id,
          slug: m.slug,
          scheduled_at: m.scheduled_at,
          tournament_name: m.tournament.short_name || m.tournament.name,
          best_of: m.best_of,
          team_a_score: aScore,
          team_b_score: bScore,
          winner_side: winnerSide,
          map_scores: sameOrder
            ? m.map_scores
            : m.map_scores.map((ms) => ({
                ...ms,
                team_a_rounds: ms.team_b_rounds,
                team_b_rounds: ms.team_a_rounds,
              })),
        });
      }
    }

    // Build unified map pool comparison (7 Active Duty + any extra played maps)
    const poolAByKey = new Map(
      teamAPool.map((entry) => [entry.map_name.toLowerCase(), entry]),
    );
    const poolBByKey = new Map(
      teamBPool.map((entry) => [entry.map_name.toLowerCase(), entry]),
    );

    const activeDutyKeys = new Set(
      CS2_ACTIVE_DUTY_MAPS.map((m) => m.toLowerCase()),
    );
    const orderedMapNames: string[] = [...CS2_ACTIVE_DUTY_MAPS];
    for (const entry of [...teamAPool, ...teamBPool]) {
      const key = entry.map_name.toLowerCase();
      if (!activeDutyKeys.has(key) && !orderedMapNames.some((n) => n.toLowerCase() === key)) {
        orderedMapNames.push(entry.map_name);
      }
    }

    const emptyMapStat = {
      played: 0,
      wins: 0,
      losses: 0,
      win_rate: 0,
      round_diff: 0,
    };

    const mapComparison: MatchH2HMapRow[] = orderedMapNames.map((mapName) => {
      const key = mapName.toLowerCase();
      const a = poolAByKey.get(key);
      const b = poolBByKey.get(key);

      const statA = a
        ? {
            played: a.played,
            wins: a.wins,
            losses: a.losses,
            win_rate: a.win_rate,
            round_diff: a.rounds_won - a.rounds_lost,
          }
        : emptyMapStat;
      const statB = b
        ? {
            played: b.played,
            wins: b.wins,
            losses: b.losses,
            win_rate: b.win_rate,
            round_diff: b.rounds_won - b.rounds_lost,
          }
        : emptyMapStat;

      let edge: MatchH2HMapRow["edge"] = "no_data";
      if (statA.played > 0 || statB.played > 0) {
        if (statA.played > 0 && statB.played === 0) {
          edge = statA.win_rate >= 50 ? "team_a" : "even";
        } else if (statB.played > 0 && statA.played === 0) {
          edge = statB.win_rate >= 50 ? "team_b" : "even";
        } else if (statA.win_rate - statB.win_rate >= 8) {
          edge = "team_a";
        } else if (statB.win_rate - statA.win_rate >= 8) {
          edge = "team_b";
        } else {
          edge = "even";
        }
      }

      return {
        map_name: mapName,
        is_active_duty: activeDutyKeys.has(key),
        team_a: statA,
        team_b: statB,
        edge,
      };
    });

    return {
      team_a_summary: {
        world_rank: teamABo3?.rank ?? null,
        rank_diff: teamABo3?.rank_diff ?? null,
        recent_form: teamAStats.recent_form,
        wins: teamAStats.wins,
        losses: teamAStats.losses,
        win_rate: teamAStats.win_rate,
        matches_played: teamAStats.matches_played,
      },
      team_b_summary: {
        world_rank: teamBBo3?.rank ?? null,
        rank_diff: teamBBo3?.rank_diff ?? null,
        recent_form: teamBStats.recent_form,
        wins: teamBStats.wins,
        losses: teamBStats.losses,
        win_rate: teamBStats.win_rate,
        matches_played: teamBStats.matches_played,
      },
      h2h: {
        team_a_wins: teamAWins,
        team_b_wins: teamBWins,
        total_meetings: h2hFinished.length,
        recent_meetings: recentMeetings,
      },
      map_comparison: mapComparison,
      veto_insights: {
        team_a_best_map: pickBestMap(teamAPool),
        team_b_best_map: pickBestMap(teamBPool),
        team_a_weak_map: pickWeakMap(teamAPool),
        team_b_weak_map: pickWeakMap(teamBPool),
      },
    };
  },
);

export interface PlayerLeaderboardItem {
  rank: number;
  slug: string;
  nickname: string;
  first_name: string | null;
  last_name: string | null;
  age: number | null;
  role: string | null;
  image_url: string | null;
  country_code: string | null;
  region_label: string;
  six_month_avg_rating: number | null;
  total_prize: number | null;
  team_name: string | null;
  team_acronym: string | null;
  team_logo_url: string | null;
  team_rank: number | null;
  local_team_id: string | null;
  in_active_tournament: boolean;
}

export interface PlayersLeaderboardDataset {
  players: PlayerLeaderboardItem[];
  regions: string[];
  roles: string[];
  source: "bo3" | "fallback";
}

function normalizePlayerRoleCategory(role: string | null | undefined): string {
  if (!role) return "Rifler";
  const lower = role.trim().toLowerCase();
  if (lower === "awp" || lower === "awper" || lower === "sniper") return "AWPer";
  if (lower === "igl" || lower === "in-game leader" || lower === "captain") {
    return "IGL";
  }
  if (lower === "entry" || lower === "entry fragger") return "Entry";
  if (lower === "lurker") return "Lurker";
  if (lower === "support") return "Support";
  return "Rifler";
}

const FALLBACK_MOCK_RATINGS: Readonly<
  Record<string, { rating: number; prize: number }>
> = {
  donk: { rating: 6.92, prize: 685000 },
  ZywOo: { rating: 6.84, prize: 1420000 },
  m0NESY: { rating: 6.68, prize: 710000 },
  sh1ro: { rating: 6.52, prize: 920000 },
  ropz: { rating: 6.45, prize: 1580000 },
  jL: { rating: 6.38, prize: 540000 },
  b1t: { rating: 6.36, prize: 1320000 },
  NiKo: { rating: 6.44, prize: 1490000 },
  w0nderful: { rating: 6.31, prize: 420000 },
  frozen: { rating: 6.34, prize: 690000 },
  broky: { rating: 6.29, prize: 1210000 },
  Spinx: { rating: 6.26, prize: 640000 },
  flameZ: { rating: 6.24, prize: 510000 },
  iM: { rating: 6.22, prize: 490000 },
  malbsMd: { rating: 6.33, prize: 260000 },
  Senzu: { rating: 6.28, prize: 195000 },
  "910": { rating: 6.21, prize: 180000 },
  mzinho: { rating: 6.18, prize: 175000 },
  Techno4K: { rating: 6.12, prize: 190000 },
  bLitz: { rating: 6.08, prize: 210000 },
};

/**
 * Fetches the CS2 Player Leaderboard (Top 100 by 6-month rating from BO3.gg, 1h ISR)
 * enriched with local tournament team links, with a clean fallback roster dataset.
 */
export const getPlayersLeaderboard = cache(
  async (): Promise<PlayersLeaderboardDataset> => {
    const [bo3Players, dataset] = await Promise.all([
      fetchBo3PlayerLeaderboard(100),
      getMatches(),
    ]);

    // Index all local teams appearing in current matches for cross-linking
    const localTeams: Team[] = [];
    const seenTeamIds = new Set<string>();
    for (const m of dataset.matches) {
      if (m.team_a && !seenTeamIds.has(m.team_a.id)) {
        seenTeamIds.add(m.team_a.id);
        localTeams.push(m.team_a);
      }
      if (m.team_b && !seenTeamIds.has(m.team_b.id)) {
        seenTeamIds.add(m.team_b.id);
        localTeams.push(m.team_b);
      }
    }

    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const localTeamIndex = localTeams.map((team) => {
      const tokens = new Set<string>([
        normalize(team.name),
        normalize(team.acronym),
        normalize(team.slug.replace(/-(cs-go|csgo|cs2|counter-strike)$/i, "")),
        normalize(
          team.name.replace(/\b(team|esports|gaming|clan|club)\b/gi, ""),
        ),
      ]);
      tokens.delete("");
      return { team, tokens };
    });

    const matchLocalTeam = (
      teamInfo: Bo3PlayerLeaderboardEntry["team"],
    ): Team | null => {
      if (!teamInfo) return null;
      const targetTokens = [
        normalize(teamInfo.name),
        normalize(teamInfo.slug.replace(/-(cs-go|csgo|cs2|counter-strike)$/i, "")),
        teamInfo.acronym ? normalize(teamInfo.acronym) : "",
        normalize(
          teamInfo.name.replace(/\b(team|esports|gaming|clan|club)\b/gi, ""),
        ),
      ].filter((t) => t.length >= 2);

      for (const entry of localTeamIndex) {
        if (targetTokens.some((tok) => entry.tokens.has(tok))) {
          return entry.team;
        }
      }
      return null;
    };

    const items: PlayerLeaderboardItem[] = [];
    let source: PlayersLeaderboardDataset["source"] = "bo3";

    if (bo3Players.length > 0) {
      bo3Players.forEach((p, idx) => {
        const localTeam = matchLocalTeam(p.team);
        const regionLabel = resolveTeamRegionLabel(
          null,
          p.region_name,
          p.country_code,
        );
        items.push({
          rank: idx + 1,
          slug: p.slug,
          nickname: p.nickname,
          first_name: p.first_name,
          last_name: p.last_name,
          age: p.age,
          role: normalizePlayerRoleCategory(p.role),
          image_url: p.image_url,
          country_code: p.country_code,
          region_label: regionLabel,
          six_month_avg_rating: p.six_month_avg_rating,
          total_prize: p.total_prize,
          team_name: localTeam?.name ?? p.team?.name ?? null,
          team_acronym: localTeam?.acronym ?? p.team?.acronym ?? null,
          team_logo_url: localTeam?.logo_url ?? p.team?.image_url ?? null,
          team_rank: p.team?.rank ?? null,
          local_team_id: localTeam?.id ?? null,
          in_active_tournament: localTeam !== null,
        });
      });
    } else {
      source = "fallback";
      const fallbackRaw: Omit<PlayerLeaderboardItem, "rank">[] = [];
      for (const [acronym, roster] of Object.entries(MOCK_ROSTERS_BY_ACRONYM)) {
        const matchedLocal =
          localTeams.find(
            (t) =>
              t.acronym.toUpperCase() === acronym ||
              (acronym === "TS" && t.acronym.toUpperCase() === "SPIRIT") ||
              (acronym === "MGLZ" && t.acronym.toUpperCase() === "MONGOLZ"),
          ) ??
          MOCK_SWISS_STANDINGS.find(
            (s) => s.team.acronym.toUpperCase() === acronym,
          )?.team ??
          null;

        for (const p of roster) {
          const mockMetric = FALLBACK_MOCK_RATINGS[p.name];
          fallbackRaw.push({
            slug: p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            nickname: p.name,
            first_name: p.first_name,
            last_name: p.last_name,
            age: p.age,
            role: normalizePlayerRoleCategory(p.role),
            image_url: p.image_url,
            country_code: p.nationality,
            region_label: resolveTeamRegionLabel(
              matchedLocal?.region,
              null,
              p.nationality,
            ),
            six_month_avg_rating: mockMetric?.rating ?? 6.05,
            total_prize: mockMetric?.prize ?? 320000,
            team_name: matchedLocal?.name ?? acronym,
            team_acronym: matchedLocal?.acronym ?? acronym,
            team_logo_url: matchedLocal?.logo_url ?? null,
            team_rank: null,
            local_team_id: matchedLocal?.id ?? null,
            in_active_tournament: matchedLocal !== null,
          });
        }
      }

      fallbackRaw.sort(
        (a, b) => (b.six_month_avg_rating ?? 0) - (a.six_month_avg_rating ?? 0),
      );
      fallbackRaw.forEach((item, idx) => {
        items.push({ ...item, rank: idx + 1 });
      });
    }

    const regionSet = new Set<string>();
    const roleSet = new Set<string>();
    for (const item of items) {
      regionSet.add(item.region_label);
      if (item.role) roleSet.add(item.role);
    }

    const regions = Array.from(regionSet).sort((a, b) => {
      if (a === "Quốc tế") return 1;
      if (b === "Quốc tế") return -1;
      return a.localeCompare(b, "vi");
    });
    const roles = Array.from(roleSet).sort((a, b) => a.localeCompare(b));

    return {
      players: items,
      regions,
      roles,
      source,
    };
  },
);
