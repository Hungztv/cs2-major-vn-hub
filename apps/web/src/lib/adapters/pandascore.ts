import { stripBettingFields } from "@/lib/sanitizer";
import type {
  BestOfFormat,
  CasterLanguage,
  MapScore,
  MatchStage,
  MatchStatus,
  StreamPlatform,
  StreamStatus,
  TournamentStatus,
} from "@/types/database";

const PANDASCORE_API_BASE = "https://api.pandascore.co";

const DEFAULT_FILTER_TIERS = "s,a";
const MAJOR_TOURNAMENT_KEYWORDS = [
  "major",
  "pgl",
  "esl",
  "iem",
  "blast",
  "fissure",
] as const;

export const EXCLUDED_TOURNAMENT_KEYWORDS = [
  "challenger",
  "academy",
  "open",
  "closed qualifier",
  "regional",
  "female",
  "impact",
  "cct",
  "european pro league",
] as const;

export function isExcludedTournamentLabel(text: string): boolean {
  const lower = text.toLowerCase();
  return EXCLUDED_TOURNAMENT_KEYWORDS.some((keyword) =>
    lower.includes(keyword),
  );
}

export function isEligibleTournamentRecord(
  input: {
    tier?: string | null;
    labels: Array<string | null | undefined>;
  },
  filterTiers: string,
): boolean {
  if (filterTiers === "all") return true;

  const combinedLabels = input.labels
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ")
    .toLowerCase();

  // Strictly block Tier C / qualifier / academy / Challenger leagues even if organizer keyword matches
  if (isExcludedTournamentLabel(combinedLabels)) {
    return false;
  }

  const allowedTiers = new Set(
    filterTiers
      .split(",")
      .map((tier) => tier.trim().toLowerCase())
      .filter(Boolean),
  );
  if (allowedTiers.size === 0) {
    allowedTiers.add("s");
    allowedTiers.add("a");
  }

  const tier = input.tier?.trim().toLowerCase();
  if (tier && allowedTiers.has(tier)) {
    return true;
  }

  return MAJOR_TOURNAMENT_KEYWORDS.some((keyword) =>
    combinedLabels.includes(keyword),
  );
}

export function getPandaScoreApiToken(): string | undefined {
  const token =
    process.env.PANDASCORE_API_TOKEN?.trim() ||
    process.env.PANDASCORE_API_KEY?.trim();
  return token && token.length > 0 ? token : undefined;
}

export function getPandaScoreFilterTiers(): string {
  const raw = process.env.PANDASCORE_FILTER_TIERS?.trim().toLowerCase();
  return raw && raw.length > 0 ? raw : DEFAULT_FILTER_TIERS;
}

interface PandaScoreTeam {
  id: number;
  slug: string;
  name: string;
  acronym: string | null;
  location: string | null;
  image_url: string | null;
}

interface PandaScoreOpponentWrapper {
  type?: string;
  opponent?: PandaScoreTeam | null;
}

interface PandaScoreResult {
  team_id: number;
  score: number;
}

interface PandaScoreGame {
  position: number;
  status: string;
  map?: { name?: string | null } | null;
  rounds_score?: Array<{ team_id: number; score: number }>;
}

interface PandaScoreStream {
  main?: boolean;
  language?: string | null;
  raw_url?: string | null;
  embed_url?: string | null;
  official?: boolean;
}

interface PandaScoreTournament {
  id: number;
  slug: string;
  name: string;
  begin_at: string | null;
  end_at: string | null;
  tier?: string | null;
  region?: string | null;
  prizepool?: string | null;
  league?: {
    name?: string | null;
    image_url?: string | null;
  } | null;
  serie?: {
    full_name?: string | null;
    name?: string | null;
  } | null;
}

interface PandaScoreMatch {
  id: number;
  slug: string;
  name: string;
  status: string;
  number_of_games: number;
  scheduled_at: string | null;
  begin_at: string | null;
  end_at: string | null;
  winner_id: number | null;
  opponents?: PandaScoreOpponentWrapper[];
  results?: PandaScoreResult[];
  games?: PandaScoreGame[];
  streams_list?: PandaScoreStream[];
  tournament?: PandaScoreTournament | null;
  league?: {
    name?: string | null;
    image_url?: string | null;
  } | null;
  serie?: {
    full_name?: string | null;
    name?: string | null;
  } | null;
}

export interface NormalizedTournamentUpsert {
  slug: string;
  name: string;
  short_name: string;
  tier: string;
  location: string | null;
  organizer: string | null;
  current_stage: string | null;
  status: TournamentStatus;
  start_at: string | null;
  end_at: string | null;
  logo_url: string | null;
  pandascore_id: number;
  source_attribution: string;
}

export interface NormalizedTeamUpsert {
  slug: string;
  name: string;
  acronym: string;
  country_code: string | null;
  region: string | null;
  logo_url: string | null;
  pandascore_id: number;
}

export interface NormalizedMatchRecord {
  slug: string;
  pandascore_id: number;
  tournament_pandascore_id: number;
  team_a_pandascore_id: number | null;
  team_b_pandascore_id: number | null;
  winner_pandascore_id: number | null;
  stage: MatchStage;
  round_label: string | null;
  swiss_record: string | null;
  best_of: BestOfFormat;
  status: MatchStatus;
  scheduled_at: string;
  started_at: string | null;
  finished_at: string | null;
  team_a_score: number;
  team_b_score: number;
  map_scores: MapScore[];
  is_featured: boolean;
}

export interface NormalizedOfficialStream {
  match_pandascore_id: number;
  caster_slug: string;
  caster_name: string;
  platform: StreamPlatform;
  language: CasterLanguage;
  channel_id: string;
  channel_handle: string | null;
  channel_url: string;
  is_official: boolean;
  external_stream_id: string;
  title: string;
  stream_url: string;
  embed_url: string;
  is_embeddable: boolean;
  status: StreamStatus;
}

export interface PandaScoreSyncBundle {
  tournaments: NormalizedTournamentUpsert[];
  teams: NormalizedTeamUpsert[];
  matches: NormalizedMatchRecord[];
  streams: NormalizedOfficialStream[];
  filter?: {
    tiers: string;
    totalFetched: number;
    matchedFilter: number;
  };
}

function isEligibleTournamentMatch(
  match: PandaScoreMatch,
  filterTiers: string,
): boolean {
  if (!match.tournament) return false;
  return isEligibleTournamentRecord(
    {
      tier: match.tournament.tier,
      labels: [
        match.league?.name,
        match.tournament.league?.name,
        match.serie?.full_name,
        match.serie?.name,
        match.tournament.serie?.full_name,
        match.tournament.serie?.name,
        match.tournament.name,
        match.tournament.slug,
      ],
    },
    filterTiers,
  );
}

function isEligibleTournamentObject(
  tournament: PandaScoreTournament,
  filterTiers: string,
): boolean {
  return isEligibleTournamentRecord(
    {
      tier: tournament.tier,
      labels: [
        tournament.league?.name,
        tournament.serie?.full_name,
        tournament.serie?.name,
        tournament.name,
        tournament.slug,
      ],
    },
    filterTiers,
  );
}

function mapMatchStatus(raw: string): MatchStatus {
  switch (raw) {
    case "running":
      return "live";
    case "finished":
      return "finished";
    case "canceled":
      return "canceled";
    case "postponed":
      return "postponed";
    default:
      return "scheduled";
  }
}

function mapBestOf(num: number): BestOfFormat {
  if (num >= 5) return 5;
  if (num >= 3) return 3;
  return 1;
}

function extractRoundLabel(matchName: string, tournamentName: string): string {
  const colonIdx = matchName.indexOf(":");
  if (colonIdx > 0) {
    const prefix = matchName.slice(0, colonIdx).trim();
    if (prefix.length > 0 && prefix.length <= 60) {
      return prefix;
    }
  }
  return tournamentName;
}

function inferStage(tournamentName: string, matchName = ""): MatchStage {
  const tourLower = tournamentName.toLowerCase();
  const matchLower = matchName.toLowerCase();

  if (tourLower.includes("showmatch") || matchLower.includes("showmatch")) {
    return "showmatch";
  }
  if (
    tourLower.includes("group") ||
    tourLower.includes("swiss") ||
    tourLower.includes("elimination") ||
    tourLower.includes("stage 2") ||
    tourLower.includes("stage 3")
  ) {
    return "elimination";
  }
  if (tourLower.includes("opening") || tourLower.includes("stage 1")) {
    return "opening";
  }
  if (tourLower.includes("stage")) {
    return "elimination";
  }
  if (
    tourLower.includes("playoff") ||
    tourLower.includes("quarterfinal") ||
    tourLower.includes("semifinal") ||
    tourLower.includes("grand final") ||
    matchLower.includes("quarterfinal") ||
    matchLower.includes("semifinal") ||
    matchLower.includes("grand final")
  ) {
    return "playoffs";
  }
  if (tourLower.includes("final") && !tourLower.includes("qualifier")) {
    return "playoffs";
  }
  return "other";
}

function mapLanguage(rawLang: string | null | undefined): CasterLanguage {
  if (!rawLang) return "en";
  const lower = rawLang.toLowerCase();
  if (lower.startsWith("vi")) return "vi";
  if (lower.startsWith("en")) return "en";
  return "other";
}

function parseStreamUrl(rawUrl: string): {
  platform: StreamPlatform;
  externalId: string;
  channelId: string;
  channelHandle: string | null;
  channelUrl: string;
  embedUrl: string;
} | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

    if (host === "twitch.tv" || host === "m.twitch.tv") {
      const channel = parsed.pathname.split("/").filter(Boolean)[0];
      if (!channel) return null;
      const lower = channel.toLowerCase();
      return {
        platform: "twitch",
        externalId: lower,
        channelId: lower,
        channelHandle: lower,
        channelUrl: `https://www.twitch.tv/${lower}`,
        embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(lower)}`,
      };
    }

    if (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com") {
      let videoId = parsed.searchParams.get("v");
      if (!videoId && host === "youtu.be") {
        videoId = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
      }
      if (!videoId && parsed.pathname.startsWith("/live/")) {
        videoId = parsed.pathname.split("/")[2] ?? null;
      }
      if (!videoId) return null;
      return {
        platform: "youtube",
        externalId: videoId,
        channelId: `yt-${videoId}`,
        channelHandle: null,
        channelUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`,
      };
    }

    if (host === "kick.com") {
      const channel = parsed.pathname.split("/").filter(Boolean)[0];
      if (!channel) return null;
      const lower = channel.toLowerCase();
      return {
        platform: "kick",
        externalId: lower,
        channelId: lower,
        channelHandle: lower,
        channelUrl: `https://kick.com/${lower}`,
        embedUrl: `https://player.kick.com/${encodeURIComponent(lower)}`,
      };
    }

    return null;
  } catch {
    return null;
  }
}

function buildAcronym(team: PandaScoreTeam): string {
  if (team.acronym && team.acronym.trim().length > 0) {
    return team.acronym.trim().toUpperCase();
  }
  const letters = team.name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return (letters || team.name.slice(0, 4)).slice(0, 5).toUpperCase();
}

function normalizeCountryCode(location: string | null): string | null {
  if (!location) return null;
  const trimmed = location.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(trimmed) ? trimmed : null;
}

async function fetchPandaScoreArray<T>(
  path: string,
  token: string,
): Promise<T[]> {
  const response = await fetch(`${PANDASCORE_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `PandaScore ${path} returned HTTP ${response.status} ${response.statusText}`,
    );
  }

  const rawJson: unknown = await response.json();
  // ZERO TOLERANCE: strip all betting/odds/bookmaker fields immediately
  const sanitized = stripBettingFields(rawJson);
  return Array.isArray(sanitized) ? (sanitized as T[]) : [];
}

async function fetchTierFilteredTournamentIds(
  filterTiers: string,
  token: string,
): Promise<number[]> {
  const normalizedTiers = filterTiers
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .join(",");
  const tierQuery = encodeURIComponent(normalizedTiers || DEFAULT_FILTER_TIERS);

  const [runningTours, upcomingTours, pastTours] = await Promise.all([
    fetchPandaScoreArray<PandaScoreTournament>(
      `/csgo/tournaments/running?per_page=20&filter[tier]=${tierQuery}`,
      token,
    ),
    fetchPandaScoreArray<PandaScoreTournament>(
      `/csgo/tournaments/upcoming?per_page=15&sort=begin_at&filter[tier]=${tierQuery}`,
      token,
    ),
    fetchPandaScoreArray<PandaScoreTournament>(
      `/csgo/tournaments/past?per_page=15&sort=-end_at&filter[tier]=${tierQuery}`,
      token,
    ),
  ]);

  const orderedIds: number[] = [];
  const seen = new Set<number>();

  const collect = (list: PandaScoreTournament[], limit: number) => {
    let added = 0;
    for (const t of list) {
      if (added >= limit) break;
      if (seen.has(t.id)) continue;
      if (!isEligibleTournamentObject(t, filterTiers)) continue;
      seen.add(t.id);
      orderedIds.push(t.id);
      added += 1;
    }
  };

  // Prioritize active/live tournaments, then near upcoming, then recent past Tier S/A tournaments
  collect(runningTours, 6);
  collect(upcomingTours, 3);
  collect(pastTours, 5);

  return orderedIds;
}

/**
 * Fetches running, upcoming, and past CS2 matches from PandaScore,
 * strips 100% of betting/odds fields, filters to Tier S/A or major organizers
 * while blocking Challenger/Academy/CCT/Regional leagues, and normalizes to supabase/schema.sql.
 */
export async function fetchAndNormalizePandaScoreMatches(
  token?: string,
): Promise<PandaScoreSyncBundle> {
  const resolvedToken = token?.trim() || getPandaScoreApiToken();
  if (!resolvedToken) {
    throw new Error(
      "PANDASCORE_API_TOKEN (or PANDASCORE_API_KEY) is not configured.",
    );
  }

  const filterTiers = getPandaScoreFilterTiers();
  let rawMatches: PandaScoreMatch[] = [];

  if (filterTiers !== "all") {
    const tournamentIds = await fetchTierFilteredTournamentIds(
      filterTiers,
      resolvedToken,
    );

    if (tournamentIds.length > 0) {
      const idFilter = tournamentIds.join(",");
      const [running, upcoming, past] = await Promise.all([
        fetchPandaScoreArray<PandaScoreMatch>(
          `/csgo/matches/running?filter[tournament_id]=${idFilter}&per_page=100`,
          resolvedToken,
        ),
        fetchPandaScoreArray<PandaScoreMatch>(
          `/csgo/matches/upcoming?filter[tournament_id]=${idFilter}&per_page=100&sort=begin_at`,
          resolvedToken,
        ),
        fetchPandaScoreArray<PandaScoreMatch>(
          `/csgo/matches/past?filter[tournament_id]=${idFilter}&per_page=100&sort=-end_at`,
          resolvedToken,
        ),
      ]);
      rawMatches = [...running, ...upcoming, ...past];
    }
  }

  if (rawMatches.length === 0) {
    const [running, upcoming, past] = await Promise.all([
      fetchPandaScoreArray<PandaScoreMatch>(
        "/csgo/matches/running?per_page=100",
        resolvedToken,
      ),
      fetchPandaScoreArray<PandaScoreMatch>(
        "/csgo/matches/upcoming?per_page=100&sort=begin_at",
        resolvedToken,
      ),
      fetchPandaScoreArray<PandaScoreMatch>(
        "/csgo/matches/past?per_page=100&sort=-end_at",
        resolvedToken,
      ),
    ]);
    rawMatches = [...running, ...upcoming, ...past];
  }

  const dedupedMatches = Array.from(
    new Map<number, PandaScoreMatch>(rawMatches.map((m) => [m.id, m])).values(),
  );
  const filteredMatches = dedupedMatches.filter((m) =>
    isEligibleTournamentMatch(m, filterTiers),
  );
  const tournamentsMap = new Map<number, NormalizedTournamentUpsert>();
  const teamsMap = new Map<number, NormalizedTeamUpsert>();
  const matchesMap = new Map<number, NormalizedMatchRecord>();
  const streamsMap = new Map<string, NormalizedOfficialStream>();

  const nowIso = new Date().toISOString();

  for (const m of filteredMatches) {
    if (!m.tournament) continue;

    // 1. Tournament
    if (!tournamentsMap.has(m.tournament.id)) {
      const leagueName = m.league?.name ?? m.tournament.league?.name ?? null;
      const serieName =
        m.serie?.full_name ??
        m.serie?.name ??
        m.tournament.serie?.full_name ??
        m.tournament.serie?.name ??
        null;
      const fullName = [leagueName, serieName, m.tournament.name]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join(" — ");

      const status: TournamentStatus =
        m.status === "running"
          ? "ongoing"
          : m.tournament.end_at && m.tournament.end_at < nowIso
            ? "completed"
            : "upcoming";

      tournamentsMap.set(m.tournament.id, {
        slug: m.tournament.slug,
        name: fullName || m.tournament.name,
        short_name: leagueName
          ? `${leagueName} ${m.tournament.name}`.slice(0, 60)
          : m.tournament.name,
        tier: m.tournament.tier ?? "a",
        location: m.tournament.region ?? null,
        organizer: leagueName,
        current_stage: m.tournament.name,
        status,
        start_at: m.tournament.begin_at,
        end_at: m.tournament.end_at,
        logo_url: m.league?.image_url ?? m.tournament.league?.image_url ?? null,
        pandascore_id: m.tournament.id,
        source_attribution: "PandaScore / Liquipedia (CC-BY-SA 3.0)",
      });
    }

    // 2. Teams
    const opponents = (m.opponents ?? [])
      .map((wrap) => wrap.opponent)
      .filter((team): team is PandaScoreTeam => Boolean(team && team.id));

    for (const team of opponents) {
      if (!teamsMap.has(team.id)) {
        teamsMap.set(team.id, {
          slug: team.slug,
          name: team.name,
          acronym: buildAcronym(team),
          country_code: normalizeCountryCode(team.location),
          region: null,
          logo_url: team.image_url,
          pandascore_id: team.id,
        });
      }
    }

    const teamA = opponents[0] ?? null;
    const teamB = opponents[1] ?? null;
    if (teamA && teamB && teamA.id === teamB.id) {
      continue;
    }

    // 3. Scores & Map breakdown
    const scoreByTeamId = new Map<number, number>(
      (m.results ?? []).map((r) => [r.team_id, Math.max(0, r.score)]),
    );
    const teamAScore = teamA ? (scoreByTeamId.get(teamA.id) ?? 0) : 0;
    const teamBScore = teamB ? (scoreByTeamId.get(teamB.id) ?? 0) : 0;

    const mapScores: MapScore[] = (m.games ?? [])
      .filter((g) => Boolean(g.map?.name))
      .map((g) => {
        const roundsA =
          teamA && g.rounds_score
            ? (g.rounds_score.find((r) => r.team_id === teamA.id)?.score ?? 0)
            : 0;
        const roundsB =
          teamB && g.rounds_score
            ? (g.rounds_score.find((r) => r.team_id === teamB.id)?.score ?? 0)
            : 0;
        const mapStatus: MapScore["status"] =
          g.status === "finished"
            ? "finished"
            : g.status === "running"
              ? "live"
              : "scheduled";
        return {
          map_number: g.position,
          map_name: g.map?.name ?? `map_${g.position}`,
          team_a_rounds: Math.max(0, roundsA),
          team_b_rounds: Math.max(0, roundsB),
          status: mapStatus,
        };
      });

    const normalizedStatus = mapMatchStatus(m.status);
    const validWinnerId =
      m.winner_id && (m.winner_id === teamA?.id || m.winner_id === teamB?.id)
        ? m.winner_id
        : null;

    matchesMap.set(m.id, {
      slug: m.slug,
      pandascore_id: m.id,
      tournament_pandascore_id: m.tournament.id,
      team_a_pandascore_id: teamA?.id ?? null,
      team_b_pandascore_id: teamB?.id ?? null,
      winner_pandascore_id: validWinnerId,
      stage: inferStage(m.tournament.name, m.name),
      round_label: extractRoundLabel(m.name, m.tournament.name),
      swiss_record: null,
      best_of: mapBestOf(m.number_of_games),
      status: normalizedStatus,
      scheduled_at: m.scheduled_at ?? m.begin_at ?? nowIso,
      started_at: m.begin_at,
      finished_at: m.end_at,
      team_a_score: teamAScore,
      team_b_score: teamBScore,
      map_scores: mapScores,
      is_featured: normalizedStatus === "live" || m.number_of_games >= 3,
    });

    // 4. Official Streams from PandaScore streams_list
    const streamStatus: StreamStatus =
      normalizedStatus === "live"
        ? "live"
        : normalizedStatus === "finished" || normalizedStatus === "canceled"
          ? "ended"
          : "upcoming";

    for (const rawStream of m.streams_list ?? []) {
      if (!rawStream.raw_url) continue;
      const parsed = parseStreamUrl(rawStream.raw_url);
      if (!parsed) continue;

      const lang = mapLanguage(rawStream.language);
      const streamKey = `${parsed.platform}:${parsed.externalId}`;
      const casterSlug = `ps-${parsed.platform}-${parsed.channelId}`
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, "-")
        .slice(0, 64);

      const streamRank = (s: StreamStatus): number =>
        s === "live" ? 0 : s === "upcoming" ? 1 : 2;
      const existingStream = streamsMap.get(streamKey);
      if (
        !existingStream ||
        streamRank(streamStatus) < streamRank(existingStream.status)
      ) {
        streamsMap.set(streamKey, {
          match_pandascore_id: m.id,
          caster_slug: casterSlug,
          caster_name: parsed.channelHandle
            ? `${parsed.channelHandle} (${lang.toUpperCase()})`
            : `${m.league?.name ?? "Official"} (${parsed.platform})`,
          platform: parsed.platform,
          language: lang,
          channel_id: parsed.channelId,
          channel_handle: parsed.channelHandle,
          channel_url: parsed.channelUrl,
          is_official: Boolean(rawStream.official || rawStream.main),
          external_stream_id: parsed.externalId,
          title: m.name,
          stream_url: rawStream.raw_url,
          embed_url: parsed.embedUrl,
          is_embeddable: true,
          status: streamStatus,
        });
      }
    }
  }

  return {
    tournaments: Array.from(tournamentsMap.values()),
    teams: Array.from(teamsMap.values()),
    matches: Array.from(matchesMap.values()),
    streams: Array.from(streamsMap.values()),
    filter: {
      tiers: filterTiers,
      totalFetched: dedupedMatches.length,
      matchedFilter: filteredMatches.length,
    },
  };
}

interface PandaScorePlayerRaw {
  id: number;
  slug?: string | null;
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  nationality?: string | null;
  age?: number | null;
  birthday?: string | null;
  role?: string | null;
  image_url?: string | null;
  active?: boolean | null;
  current_team?: PandaScoreTeam | null;
}

interface PandaScoreTeamDetailRaw extends PandaScoreTeam {
  players?: PandaScorePlayerRaw[] | null;
}

export interface NormalizedTeamPlayer {
  id: string;
  pandascore_id: number | null;
  slug?: string | null;
  name: string;
  first_name: string | null;
  last_name: string | null;
  nationality: string | null;
  age: number | null;
  birthday: string | null;
  role: string | null;
  image_url: string | null;
  active: boolean;
  is_coach?: boolean;
  six_month_avg_rating?: number | null;
  joined_team_at?: string | null;
  total_prize?: number | null;
}

export interface NormalizedTeamRoster {
  pandascore_id: number;
  slug: string;
  name: string;
  acronym: string;
  country_code: string | null;
  logo_url: string | null;
  players: NormalizedTeamPlayer[];
}

export interface NormalizedPlayerDetail extends NormalizedTeamPlayer {
  slug: string | null;
  current_team: {
    pandascore_id: number;
    slug: string;
    name: string;
    acronym: string;
    country_code: string | null;
    logo_url: string | null;
  } | null;
}

function cleanOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function deriveAgeFromBirthday(birthday: string | null): number | null {
  if (!birthday) return null;
  const parsed = new Date(birthday);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let years = now.getUTCFullYear() - parsed.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - parsed.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getUTCDate() < parsed.getUTCDate())
  ) {
    years -= 1;
  }
  return years >= 13 && years <= 70 ? years : null;
}

function normalizePlayerRecord(raw: PandaScorePlayerRaw): NormalizedTeamPlayer {
  const birthday = cleanOptionalText(raw.birthday);
  const rawAge =
    typeof raw.age === "number" && Number.isFinite(raw.age) && raw.age > 0
      ? Math.floor(raw.age)
      : deriveAgeFromBirthday(birthday);
  const nationalityRaw = cleanOptionalText(raw.nationality);

  return {
    id: String(raw.id),
    pandascore_id: raw.id,
    name: cleanOptionalText(raw.name) ?? `Player #${raw.id}`,
    first_name: cleanOptionalText(raw.first_name),
    last_name: cleanOptionalText(raw.last_name),
    nationality: nationalityRaw ? nationalityRaw.toUpperCase() : null,
    age: rawAge,
    birthday,
    role: cleanOptionalText(raw.role),
    image_url: cleanOptionalText(raw.image_url),
    active: raw.active !== false,
  };
}

async function fetchPandaScoreObject<T>(
  path: string,
  token: string,
): Promise<T | null> {
  const response = await fetch(`${PANDASCORE_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      `PandaScore ${path} returned HTTP ${response.status} ${response.statusText}`,
    );
  }

  const rawJson: unknown = await response.json();
  // ZERO TOLERANCE: strip all betting/odds/bookmaker fields immediately
  const sanitized = stripBettingFields(rawJson);
  if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) {
    return null;
  }
  return sanitized as T;
}

function normalizePandaScoreExternalId(rawId: string): string {
  return rawId.trim().replace(/^ps[_-]/i, "");
}

/**
 * Fetches a CS2 team and its active player roster from PandaScore (`GET /teams/{id}`
 * with fallback to `GET /csgo/teams?filter[id]={id}`).
 * All responses pass through `stripBettingFields`.
 */
export async function fetchPandaScoreTeamRoster(
  teamExternalId: string,
  token?: string,
): Promise<NormalizedTeamRoster | null> {
  const cleanId = normalizePandaScoreExternalId(teamExternalId);
  if (!cleanId) return null;

  const resolvedToken = token?.trim() || getPandaScoreApiToken();
  if (!resolvedToken) return null;

  let rawTeam = await fetchPandaScoreObject<PandaScoreTeamDetailRaw>(
    `/teams/${encodeURIComponent(cleanId)}`,
    resolvedToken,
  );

  if (!rawTeam) {
    const list = await fetchPandaScoreArray<PandaScoreTeamDetailRaw>(
      `/csgo/teams?filter[id]=${encodeURIComponent(cleanId)}&per_page=1`,
      resolvedToken,
    );
    rawTeam = list[0] ?? null;
  }

  if (!rawTeam || typeof rawTeam.id !== "number") {
    return null;
  }

  const players = (rawTeam.players ?? [])
    .filter((p): p is PandaScorePlayerRaw => Boolean(p && typeof p.id === "number"))
    .map(normalizePlayerRecord)
    .sort((a, b) => Number(b.active) - Number(a.active));

  return {
    pandascore_id: rawTeam.id,
    slug: rawTeam.slug,
    name: rawTeam.name,
    acronym: buildAcronym(rawTeam),
    country_code: normalizeCountryCode(rawTeam.location),
    logo_url: cleanOptionalText(rawTeam.image_url),
    players,
  };
}

/**
 * Fetches detailed information for a single CS2 player from PandaScore (`GET /players/{id}`
 * with fallback to `GET /csgo/players?filter[id]={id}`).
 * All responses pass through `stripBettingFields`.
 */
export async function fetchPandaScorePlayerDetail(
  playerExternalId: string,
  token?: string,
): Promise<NormalizedPlayerDetail | null> {
  const cleanId = normalizePandaScoreExternalId(playerExternalId);
  if (!cleanId) return null;

  const resolvedToken = token?.trim() || getPandaScoreApiToken();
  if (!resolvedToken) return null;

  let rawPlayer = await fetchPandaScoreObject<PandaScorePlayerRaw>(
    `/players/${encodeURIComponent(cleanId)}`,
    resolvedToken,
  );

  if (!rawPlayer) {
    const list = await fetchPandaScoreArray<PandaScorePlayerRaw>(
      `/csgo/players?filter[id]=${encodeURIComponent(cleanId)}&per_page=1`,
      resolvedToken,
    );
    rawPlayer = list[0] ?? null;
  }

  if (!rawPlayer || typeof rawPlayer.id !== "number") {
    return null;
  }

  const base = normalizePlayerRecord(rawPlayer);
  const team = rawPlayer.current_team;

  return {
    ...base,
    slug: cleanOptionalText(rawPlayer.slug),
    current_team:
      team && typeof team.id === "number"
        ? {
            pandascore_id: team.id,
            slug: team.slug,
            name: team.name,
            acronym: buildAcronym(team),
            country_code: normalizeCountryCode(team.location),
            logo_url: cleanOptionalText(team.image_url),
          }
        : null,
  };
}
