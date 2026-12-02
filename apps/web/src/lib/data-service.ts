import { cache } from "react";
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
          .limit(20),
        supabase.from("teams").select(TEAM_COLUMNS).limit(200),
        supabase
          .from("matches")
          .select(MATCH_COLUMNS)
          .order("scheduled_at", { ascending: false })
          .limit(150),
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

    // Allow mock matches (including fallback Playoffs matches) if not present in DB
    const mockFallback = getMockMatchByIdOrSlug(idOrSlug);
    if (mockFallback) {
      return mockFallback;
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
  if (clampedL >= 3) return "0-3";
  return "0-0";
}

function selectActiveSwissMatches(
  matches: MatchWithRelations[],
): MatchWithRelations[] {
  const eliminationMatches = matches.filter((m) => m.stage === "elimination");
  if (eliminationMatches.some((m) => m.status === "finished")) {
    return eliminationMatches;
  }
  const openingMatches = matches.filter((m) => m.stage === "opening");
  if (openingMatches.some((m) => m.status === "finished")) {
    return openingMatches;
  }
  return [];
}

function buildSwissStandingsFromMatches(
  matches: MatchWithRelations[],
): SwissStandingEntry[] {
  const swissStageMatches = selectActiveSwissMatches(matches);
  const finishedMatches = swissStageMatches
    .filter((m) => m.status === "finished" && m.team_a && m.team_b)
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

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

  // Ensure any team scheduled/live in this Swiss stage also appears in standings
  for (const m of swissStageMatches) {
    if (m.status === "canceled") continue;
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

/**
 * Fetches Swiss standings from cache -> derived Supabase Swiss matches -> Mock Data fallback.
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

const NON_PLAYOFFS_LABEL_PATTERN =
  /\b(group(\s+[a-z0-9])?|swiss|opening|stage\s*\d|round\s*\d|3rd\s*place|third\s*place|decider|showmatch|play-?in|qualifier|consolidation)\b/i;

const PLAYOFFS_CONTEXT_PATTERN =
  /\b(playoffs?|quarter-?finals?|semi-?finals?|grand\s*-?\s*final|tứ\s*kết|bán\s*kết|chung\s*kết)\b/i;

function isGenuinePlayoffsMatch(match: MatchWithRelations): boolean {
  if (match.stage !== "playoffs" || match.status === "canceled") {
    return false;
  }

  const labelAndSlug = `${match.round_label ?? ""} ${match.slug}`.toLowerCase();
  const tournamentStage = `${match.tournament.current_stage ?? ""} ${match.tournament.name}`.toLowerCase();

  // Never allow group stage, Swiss, or 3rd-place decider matches into the Playoffs bracket
  if (NON_PLAYOFFS_LABEL_PATTERN.test(labelAndSlug)) {
    return false;
  }
  if (
    /\b(group(\s+[a-z0-9])?|swiss|stage\s*\d|opening)\b/i.test(tournamentStage) &&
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

function buildPlayoffsBracketFromMatches(
  matches: MatchWithRelations[],
  primaryTournament: Tournament,
): { bracket: PlayoffsBracket; tournament: Tournament } | null {
  // Keep only genuine, explicitly classified Playoffs matches with at least one known team
  const classifiedPlayoffs = matches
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

  // Group by tournament so we never mix Playoffs matches from different tournaments
  const byTournament = new Map<string, MatchWithRelations[]>();
  for (const m of classifiedPlayoffs) {
    const list = byTournament.get(m.tournament_id) ?? [];
    list.push(m);
    byTournament.set(m.tournament_id, list);
  }

  // Prefer the active/primary tournament (or Playoffs stage of the same organizer/event)
  const primaryOrganizer = (primaryTournament.organizer ?? "").toLowerCase();
  let selectedList: MatchWithRelations[] | null =
    byTournament.get(primaryTournament.id) ?? null;

  if (!selectedList && primaryOrganizer) {
    for (const list of byTournament.values()) {
      const sample = list[0];
      if (
        sample &&
        (sample.tournament.organizer ?? "").toLowerCase() === primaryOrganizer
      ) {
        selectedList = list;
        break;
      }
    }
  }

  // If the current tournament has not entered Playoffs yet, do not force unrelated/group matches
  if (!selectedList || selectedList.length === 0) {
    return null;
  }

  const qfMatches: MatchWithRelations[] = [];
  const sfMatches: MatchWithRelations[] = [];
  let gfMatch: MatchWithRelations | null = null;

  for (const m of selectedList) {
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

  const quarterfinals: PlayoffsSlot[] = (["QF1", "QF2", "QF3", "QF4"] as const).map(
    (slotId, idx) => ({
      slot_id: slotId,
      round: "quarterfinals",
      label: `Tứ kết ${idx + 1}`,
      match: qfMatches[idx] ?? null,
    }),
  );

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
    tournament: selectedList[0]!.tournament,
    bracket: {
      quarterfinals,
      semifinals,
      grand_final: grandFinal,
      champion_team: championTeam,
    },
  };
}

/**
 * Fetches Playoffs bracket (4 Quarterfinals, 2 Semifinals, 1 Grand Final)
 * from Redis cache -> Supabase genuine Playoffs matches -> clearly-labeled Mock fallback.
 */
export const getPlayoffsBracket = cache(async (): Promise<PlayoffsDataset> => {
  const cached = await cacheGet<PlayoffsDataset>(CACHE_KEYS.playoffs);
  if (cached && cached.bracket.quarterfinals.length === 4) {
    return { ...cached, source: "cache" };
  }

  const dataset = await getMatches();
  if (dataset.source === "mock") {
    return {
      tournament: MOCK_TOURNAMENT,
      bracket: MOCK_PLAYOFFS_BRACKET,
      source: "mock",
    };
  }

  const computed = buildPlayoffsBracketFromMatches(
    dataset.matches,
    dataset.tournament,
  );
  if (!computed) {
    return {
      tournament: {
        ...dataset.tournament,
        name: `${dataset.tournament.short_name} — Chưa vào vòng Playoffs (Nhánh minh họa)`,
        current_stage: "Nhánh Playoffs minh họa (giải hiện tại chưa mở Playoffs)",
      },
      bracket: MOCK_PLAYOFFS_BRACKET,
      source: "mock",
    };
  }

  const result: PlayoffsDataset = {
    tournament: computed.tournament,
    bracket: computed.bracket,
    source: "supabase",
  };

  const allSlots = [
    ...computed.bracket.quarterfinals,
    ...computed.bracket.semifinals,
    computed.bracket.grand_final,
  ];
  const hasLive = allSlots.some((s) => s.match?.status === "live");

  await cacheSet(
    CACHE_KEYS.playoffs,
    result,
    hasLive ? CACHE_TTL_SECONDS.liveMatches : CACHE_TTL_SECONDS.standings,
  );
  return result;
});
