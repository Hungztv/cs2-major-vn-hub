import { cache } from "react";
import {
  getMatchByIdOrSlug as getMockMatchByIdOrSlug,
  HYDRATED_MATCHES,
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
      streams:
        matchStreams && matchStreams.length > 0 ? matchStreams : sortedFallback,
    });
  }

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
          .limit(10),
        supabase.from("teams").select(TEAM_COLUMNS).limit(100),
        supabase
          .from("matches")
          .select(MATCH_COLUMNS)
          .order("scheduled_at", { ascending: true })
          .limit(80),
        supabase
          .from("casters")
          .select(CASTER_COLUMNS)
          .eq("is_active", true)
          .order("priority", { ascending: true }),
        supabase
          .from("match_streams")
          .select(STREAM_COLUMNS)
          .order("viewer_count", { ascending: false })
          .limit(120),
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

/**
 * Fetches a single match by UUID or slug.
 * Falls back gracefully to mock data when Supabase is unconfigured or empty.
 */
export const getMatchById = cache(
  async (idOrSlug: string): Promise<MatchWithRelations | null> => {
    const cacheKey = CACHE_KEYS.matchById(idOrSlug);
    const cached = await cacheGet<MatchWithRelations>(cacheKey);
    if (cached) {
      return cached;
    }

    const dataset = await getMatches();
    const found =
      dataset.matches.find((m) => m.id === idOrSlug || m.slug === idOrSlug) ??
      null;

    if (found) {
      if (dataset.source !== "mock") {
        await cacheSet(cacheKey, found, CACHE_TTL_SECONDS.matchDetail);
      }
      return found;
    }

    // Also allow mock match IDs if DB hasn't been seeded yet
    if (dataset.source === "mock") {
      return getMockMatchByIdOrSlug(idOrSlug);
    }

    return null;
  },
);

function mapWinsLossesToBucket(wins: number, losses: number): SwissRecordBucket {
  if (wins >= 3) return "3-0";
  if (losses >= 3) return "0-3";
  if (wins >= losses) return "2-1";
  return "1-2";
}

function buildSwissStandingsFromMatches(
  matches: MatchWithRelations[],
): SwissStandingEntry[] {
  const finishedMatches = matches.filter(
    (m) => m.status === "finished" && m.team_a && m.team_b,
  );
  if (finishedMatches.length === 0) {
    return [];
  }

  interface Accumulator {
    team: Team;
    wins: number;
    losses: number;
    mapsWon: number;
    mapsLost: number;
    roundDiff: number;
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
      : m.team_a_score > m.team_b_score;

    if (aWon) {
      a.wins += 1;
      b.losses += 1;
    } else {
      b.wins += 1;
      a.losses += 1;
    }

    a.mapsWon += m.team_a_score;
    a.mapsLost += m.team_b_score;
    b.mapsWon += m.team_b_score;
    b.mapsLost += m.team_a_score;

    let mapDiffA = 0;
    for (const map of m.map_scores) {
      mapDiffA += map.team_a_rounds - map.team_b_rounds;
    }
    a.roundDiff += mapDiffA;
    b.roundDiff -= mapDiffA;

    const scoreStr =
      m.best_of === 1 && m.map_scores[0]
        ? `${m.map_scores[0].team_a_rounds}-${m.map_scores[0].team_b_rounds}`
        : `${m.team_a_score}-${m.team_b_score}`;
    const scoreStrB =
      m.best_of === 1 && m.map_scores[0]
        ? `${m.map_scores[0].team_b_rounds}-${m.map_scores[0].team_a_rounds}`
        : `${m.team_b_score}-${m.team_a_score}`;

    a.recent.push({
      opponent_acronym: m.team_b.acronym,
      result: aWon ? "W" : "L",
      score: scoreStr,
    });
    b.recent.push({
      opponent_acronym: m.team_a.acronym,
      result: aWon ? "L" : "W",
      score: scoreStrB,
    });
  }

  return Array.from(accByTeam.values())
    .map<SwissStandingEntry>((item) => {
      const bucket = mapWinsLossesToBucket(item.wins, item.losses);
      const status =
        bucket === "3-0"
          ? "qualified"
          : bucket === "0-3"
            ? "eliminated"
            : "contending";
      return {
        team: item.team,
        bucket,
        wins: item.wins,
        losses: item.losses,
        maps_won: item.mapsWon,
        maps_lost: item.mapsLost,
        round_diff: item.roundDiff,
        buchholz: 0,
        status,
        recent_opponents: item.recent.slice(-3),
      };
    })
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (a.losses !== b.losses) return a.losses - b.losses;
      return b.round_diff - a.round_diff;
    });
}

/**
 * Fetches Swiss standings from cache -> derived Supabase data -> Mock Data fallback.
 */
export const getStandings = cache(async (): Promise<StandingsDataset> => {
  const cached = await cacheGet<StandingsDataset>(CACHE_KEYS.standings);
  if (cached && cached.standings.length > 0) {
    return { ...cached, source: "cache" };
  }

  const dataset = await getMatches();
  if (dataset.source === "mock") {
    return {
      tournament: MOCK_TOURNAMENT,
      standings: [...MOCK_SWISS_STANDINGS],
      source: "mock",
    };
  }

  const computed = buildSwissStandingsFromMatches(dataset.matches);
  if (computed.length === 0) {
    return {
      tournament: dataset.tournament,
      standings: [...MOCK_SWISS_STANDINGS],
      source: "mock",
    };
  }

  const result: StandingsDataset = {
    tournament: dataset.tournament,
    standings: computed,
    source: "supabase",
  };
  await cacheSet(CACHE_KEYS.standings, result, CACHE_TTL_SECONDS.standings);
  return result;
});
