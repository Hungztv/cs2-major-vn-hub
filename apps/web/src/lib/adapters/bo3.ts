import { stripBettingFields } from "@/lib/sanitizer";
import type {
  NormalizedMatchRecord,
  NormalizedTeamPlayer,
  NormalizedTeamUpsert,
} from "@/lib/adapters/pandascore";
import type { MapScore } from "@/types/database";

const BO3_API_BASE = "https://api.bo3.gg/api/v1";
const BO3_TIMEOUT_MS = 5_000;
const BO3_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export interface Bo3MapVeto {
  order: number;
  action: "pick" | "ban" | "decider" | "unknown";
  map_name: string;
  team_name: string | null;
}

export interface Bo3MatchEnrichment {
  bo3_id: string;
  status: "live" | "finished" | "scheduled";
  team1_ps_id: number | null;
  team1_name: string;
  team1_acronym: string | null;
  team2_ps_id: number | null;
  team2_name: string;
  team2_acronym: string | null;
  team1_score: number;
  team2_score: number;
  map_scores: MapScore[];
  map_veto: Bo3MapVeto[];
}

export interface Bo3EnrichmentSummary {
  enabled: boolean;
  fetched: number;
  enriched: number;
}

export function isBo3EnrichmentEnabled(): boolean {
  const raw = process.env.ENABLE_BO3_ENRICHMENT?.trim().toLowerCase();
  if (!raw) return true;
  return !["false", "0", "no", "off"].includes(raw);
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function mapBo3Status(raw: string | null): "live" | "finished" | "scheduled" {
  const lower = (raw ?? "").toLowerCase();
  if (["current", "live", "running", "in_progress", "ongoing"].includes(lower)) {
    return "live";
  }
  if (["finished", "completed", "ended", "closed"].includes(lower)) {
    return "finished";
  }
  return "scheduled";
}

function normalizeMapName(raw: string): string {
  const cleaned = raw.trim().replace(/^de_/i, "");
  if (!cleaned) return raw.trim();
  return cleaned
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => (part[0] ?? "").toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function extractTeamInfo(
  rawTeam: unknown,
  fallbackName: string | null,
): {
  id: string | null;
  psId: number | null;
  name: string;
  acronym: string | null;
} | null {
  const rec = asRecord(rawTeam);
  const name =
    asString(rec?.name) ??
    asString(rec?.full_name) ??
    asString(rec?.title) ??
    fallbackName;
  if (!name) return null;

  const acronym =
    asString(rec?.acronym) ??
    asString(rec?.short_name) ??
    asString(rec?.tag) ??
    asString(rec?.code) ??
    null;

  const rawId = rec?.id ?? rec?.team_id;
  const id =
    typeof rawId === "number" || typeof rawId === "string"
      ? String(rawId)
      : null;

  const psIdNum = asNumber(rec?.ps_id);
  const psId = psIdNum !== null ? Math.trunc(psIdNum) : null;

  return { id, psId, name, acronym };
}

function extractMapVetos(matchRec: UnknownRecord): Bo3MapVeto[] {
  const rawList =
    asArray(matchRec.map_vetos).length > 0
      ? asArray(matchRec.map_vetos)
      : asArray(matchRec.vetos).length > 0
        ? asArray(matchRec.vetos)
        : asArray(matchRec.vetoes).length > 0
          ? asArray(matchRec.vetoes)
          : asArray(matchRec.picks_bans);

  const vetos: Bo3MapVeto[] = [];
  rawList.forEach((entry, idx) => {
    const rec = asRecord(entry);
    if (!rec) return;

    const mapObj = asRecord(rec.map);
    const rawMapName =
      asString(rec.map_name) ??
      asString(mapObj?.name) ??
      asString(rec.map) ??
      asString(rec.slug);
    if (!rawMapName) return;

    const rawAction = (
      asString(rec.type) ??
      asString(rec.action) ??
      asString(rec.status) ??
      ""
    ).toLowerCase();

    const action: Bo3MapVeto["action"] = rawAction.includes("pick")
      ? "pick"
      : rawAction.includes("ban") || rawAction.includes("remove")
        ? "ban"
        : rawAction.includes("decider") || rawAction.includes("left")
          ? "decider"
          : "unknown";

    const teamObj = asRecord(rec.team);
    const teamName =
      asString(teamObj?.name) ?? asString(rec.team_name) ?? null;

    vetos.push({
      order: Math.max(1, Math.trunc(asNumber(rec.order) ?? idx + 1)),
      action,
      map_name: normalizeMapName(rawMapName),
      team_name: teamName,
    });
  });

  return vetos.sort((a, b) => a.order - b.order);
}

function extractMapScores(
  matchRec: UnknownRecord,
  team1Id: string | null,
  team1Name: string,
  team2Id: string | null,
  team2Name: string,
  vetos: Bo3MapVeto[],
): MapScore[] {
  const rawGames =
    asArray(matchRec.games).length > 0
      ? asArray(matchRec.games)
      : asArray(matchRec.maps).length > 0
        ? asArray(matchRec.maps)
        : asArray(matchRec.match_maps);

  const maps: MapScore[] = [];
  const lastGameRounds1 = asNumber(matchRec.team1_last_game_score);
  const lastGameRounds2 = asNumber(matchRec.team2_last_game_score);

  rawGames.forEach((entry, idx) => {
    const game = asRecord(entry);
    if (!game) return;

    const mapObj = asRecord(game.map);
    const rawMapName =
      asString(game.map_name) ??
      asString(mapObj?.name) ??
      asString(game.map) ??
      asString(game.name);
    if (!rawMapName) return;

    const gameStatus = mapBo3Status(asString(game.status));

    let rounds1 =
      asNumber(game.team1_score) ??
      asNumber(game.team1_rounds) ??
      asNumber(game.team_a_score) ??
      asNumber(game.team_a_rounds) ??
      asNumber(game.score1);
    let rounds2 =
      asNumber(game.team2_score) ??
      asNumber(game.team2_rounds) ??
      asNumber(game.team_b_score) ??
      asNumber(game.team_b_rounds) ??
      asNumber(game.score2);

    // BO3.gg native schema: winner_clan_score / loser_clan_score + winner_team_clan.team_id
    if (rounds1 === null || rounds2 === null) {
      const winnerScore = asNumber(game.winner_clan_score);
      const loserScore = asNumber(game.loser_clan_score);
      if (winnerScore !== null && loserScore !== null) {
        const winnerClan = asRecord(game.winner_team_clan);
        const loserClan = asRecord(game.loser_team_clan);
        const winnerTeamId =
          winnerClan?.team_id !== undefined && winnerClan?.team_id !== null
            ? String(winnerClan.team_id)
            : null;
        const loserTeamId =
          loserClan?.team_id !== undefined && loserClan?.team_id !== null
            ? String(loserClan.team_id)
            : null;
        const winnerClanName =
          asString(game.winner_clan_name) ?? asString(winnerClan?.clan_name);

        const team1Won =
          (team1Id && winnerTeamId === team1Id) ||
          (team2Id && loserTeamId === team2Id) ||
          (winnerClanName !== null &&
            normalizeTeamToken(winnerClanName) ===
              normalizeTeamToken(team1Name));
        const team2Won =
          !team1Won &&
          ((team2Id && winnerTeamId === team2Id) ||
            (team1Id && loserTeamId === team1Id) ||
            (winnerClanName !== null &&
              normalizeTeamToken(winnerClanName) ===
                normalizeTeamToken(team2Name)));

        if (team1Won) {
          rounds1 = winnerScore;
          rounds2 = loserScore;
        } else if (team2Won) {
          rounds1 = loserScore;
          rounds2 = winnerScore;
        }
      }
    }

    // Fallback for live map: use match-level live round scores
    if (
      (rounds1 === null || rounds2 === null) &&
      gameStatus === "live" &&
      lastGameRounds1 !== null &&
      lastGameRounds2 !== null
    ) {
      rounds1 = rounds1 ?? lastGameRounds1;
      rounds2 = rounds2 ?? lastGameRounds2;
    }

    // Fallback: parse side/team score arrays if direct fields are absent
    if (rounds1 === null || rounds2 === null) {
      const scoreRows =
        asArray(game.game_side_results).length > 0
          ? asArray(game.game_side_results)
          : asArray(game.scores).length > 0
            ? asArray(game.scores)
            : asArray(game.rounds_score);

      if (scoreRows.length > 0) {
        let sum1 = 0;
        let sum2 = 0;
        let matchedAny = false;

        for (const row of scoreRows) {
          const rowRec = asRecord(row);
          if (!rowRec) continue;
          const rowTeamId =
            rowRec.team_id !== undefined && rowRec.team_id !== null
              ? String(rowRec.team_id)
              : null;
          const rowScore =
            asNumber(rowRec.score) ?? asNumber(rowRec.rounds) ?? null;
          if (rowScore === null) continue;

          if (team1Id && rowTeamId === team1Id) {
            sum1 += Math.max(0, rowScore);
            matchedAny = true;
          } else if (team2Id && rowTeamId === team2Id) {
            sum2 += Math.max(0, rowScore);
            matchedAny = true;
          }
        }

        if (matchedAny) {
          rounds1 = rounds1 ?? sum1;
          rounds2 = rounds2 ?? sum2;
        }
      }
    }

    const mapNumber = Math.max(
      1,
      Math.trunc(
        asNumber(game.number) ??
          asNumber(game.map_number) ??
          asNumber(game.order) ??
          asNumber(game.position) ??
          idx + 1,
      ),
    );

    maps.push({
      map_number: mapNumber,
      map_name: normalizeMapName(rawMapName),
      team_a_rounds: Math.max(0, Math.trunc(rounds1 ?? 0)),
      team_b_rounds: Math.max(0, Math.trunc(rounds2 ?? 0)),
      status: gameStatus,
    });
  });

  // Append picked/decider maps from veto if not yet present in games list
  const existingMapNames = new Set(
    maps.map((m) => m.map_name.toLowerCase()),
  );
  for (const veto of vetos) {
    if (veto.action !== "pick" && veto.action !== "decider") continue;
    const key = veto.map_name.toLowerCase();
    if (!existingMapNames.has(key)) {
      existingMapNames.add(key);
      maps.push({
        map_number: maps.length + 1,
        map_name: veto.map_name,
        team_a_rounds: 0,
        team_b_rounds: 0,
        status: "scheduled",
      });
    }
  }

  return maps.sort((a, b) => a.map_number - b.map_number);
}

function parseBo3MatchesPayload(sanitized: unknown): Bo3MatchEnrichment[] {
  const rootRec = asRecord(sanitized);
  const rawMatches = Array.isArray(sanitized)
    ? sanitized
    : asArray(rootRec?.results).length > 0
      ? asArray(rootRec?.results)
      : asArray(rootRec?.data).length > 0
        ? asArray(rootRec?.data)
        : asArray(rootRec?.matches);

  const parsed: Bo3MatchEnrichment[] = [];

  for (const item of rawMatches) {
    const rec = asRecord(item);
    if (!rec) continue;

    // Keep CS2/CS:GO matches only (BO3.gg discipline_id = 1)
    const disciplineId = asNumber(rec.discipline_id);
    if (disciplineId !== null && disciplineId !== 1) continue;

    const teamsArr = asArray(rec.teams);
    const team1 = extractTeamInfo(
      rec.team1 ?? rec.team_1 ?? teamsArr[0],
      asString(rec.team1_name),
    );
    const team2 = extractTeamInfo(
      rec.team2 ?? rec.team_2 ?? teamsArr[1],
      asString(rec.team2_name),
    );
    if (!team1 || !team2) continue;

    const vetos = extractMapVetos(rec);
    const mapScores = extractMapScores(
      rec,
      team1.id,
      team1.name,
      team2.id,
      team2.name,
      vetos,
    );

    const status = mapBo3Status(asString(rec.status));
    const team1Score = Math.max(
      0,
      Math.trunc(
        asNumber(rec.team1_score) ??
          asNumber(rec.team_1_score) ??
          asNumber(asRecord(rec.team1)?.score) ??
          0,
      ),
    );
    const team2Score = Math.max(
      0,
      Math.trunc(
        asNumber(rec.team2_score) ??
          asNumber(rec.team_2_score) ??
          asNumber(asRecord(rec.team2)?.score) ??
          0,
      ),
    );

    const rawId = rec.id ?? rec.slug ?? `${team1.name}-${team2.name}`;

    parsed.push({
      bo3_id: String(rawId),
      status,
      team1_ps_id: team1.psId,
      team1_name: team1.name,
      team1_acronym: team1.acronym,
      team2_ps_id: team2.psId,
      team2_name: team2.name,
      team2_acronym: team2.acronym,
      team1_score: team1Score,
      team2_score: team2Score,
      map_scores: mapScores,
      map_veto: vetos,
    });
  }

  return parsed;
}

async function fetchBo3Endpoint(path: string): Promise<Bo3MatchEnrichment[]> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), BO3_TIMEOUT_MS);

  try {
    const response = await fetch(`${BO3_API_BASE}${path}`, {
      headers: {
        "User-Agent": BO3_USER_AGENT,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        Origin: "https://bo3.gg",
        Referer: "https://bo3.gg/",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(
        `[bo3] ${path} returned HTTP ${response.status} ${response.statusText}; skipping enrichment.`,
      );
      return [];
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("json")) {
      console.warn(
        `[bo3] ${path} returned non-JSON content-type (${contentType}); skipping enrichment.`,
      );
      return [];
    }

    const rawJson: unknown = await response.json();
    // HARD RULE: strip 100% of odds/betting/bookmaker/ggbet fields BEFORE any processing
    const sanitized = stripBettingFields(rawJson);
    return parseBo3MatchesPayload(sanitized);
  } catch (err) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? `timeout after ${BO3_TIMEOUT_MS}ms`
        : err instanceof Error
          ? err.message
          : String(err);
    console.warn(`[bo3] Failed fetching ${path}: ${reason}`);
    return [];
  } finally {
    clearTimeout(timeoutHandle);
  }
}

/**
 * Gracefully fetches live and recently finished CS2 matches from public BO3.gg JSON API.
 * Never throws — returns [] on timeout, 403/429, network failure, or schema drift.
 */
export async function fetchBo3EnrichmentMatches(): Promise<
  Bo3MatchEnrichment[]
> {
  if (!isBo3EnrichmentEnabled()) {
    return [];
  }

  try {
    const endpoints = [
      "/matches?page[offset]=0&page[limit]=30&sort=-start_date&filter[matches.status][in]=current,finished&filter[matches.tier][in]=s,a&with=teams,games",
    ];

    const settled = await Promise.allSettled(
      endpoints.map((ep) => fetchBo3Endpoint(ep)),
    );

    const byId = new Map<string, Bo3MatchEnrichment>();
    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      for (const match of result.value) {
        if (!byId.has(match.bo3_id)) {
          byId.set(match.bo3_id, match);
        }
      }
    }

    return Array.from(byId.values());
  } catch (err) {
    console.warn("[bo3] Unexpected error during BO3 enrichment fetch:", err);
    return [];
  }
}

function normalizeTeamToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function buildTeamTokens(name: string, acronym: string | null): Set<string> {
  const tokens = new Set<string>();
  const full = normalizeTeamToken(name);
  if (full.length >= 2) tokens.add(full);

  // Strip common prefixes/suffixes like "Team ", " Esports", " Gaming", " Clan"
  const stripped = normalizeTeamToken(
    name.replace(/\b(team|esports|gaming|clan|club|gg)\b/gi, ""),
  );
  if (stripped.length >= 2) tokens.add(stripped);

  if (acronym) {
    const ac = normalizeTeamToken(acronym);
    if (ac.length >= 2) tokens.add(ac);
  }

  return tokens;
}

function teamsMatch(
  psTeam: NormalizedTeamUpsert | undefined,
  bo3PsId: number | null,
  bo3Name: string,
  bo3Acronym: string | null,
): boolean {
  if (!psTeam) return false;
  if (bo3PsId !== null && psTeam.pandascore_id === bo3PsId) {
    return true;
  }

  const psTokens = buildTeamTokens(psTeam.name, psTeam.acronym);
  const bo3Tokens = buildTeamTokens(bo3Name, bo3Acronym);

  for (const token of psTokens) {
    if (bo3Tokens.has(token)) {
      return true;
    }
  }
  return false;
}

function countScoredRounds(maps: MapScore[]): number {
  return maps.reduce(
    (sum, m) => sum + Math.max(0, m.team_a_rounds) + Math.max(0, m.team_b_rounds),
    0,
  );
}

function flipMapScores(maps: MapScore[]): MapScore[] {
  return maps.map((m) => ({
    ...m,
    team_a_rounds: m.team_b_rounds,
    team_b_rounds: m.team_a_rounds,
  }));
}

/**
 * Enriches PandaScore match records with BO3.gg map/round scores when teams match.
 * Pure & defensive — returns original matches intact if no enrichment applies.
 */
export function enrichPandaScoreMatchesWithBo3(
  matches: NormalizedMatchRecord[],
  teams: NormalizedTeamUpsert[],
  bo3Matches: Bo3MatchEnrichment[],
): { matches: NormalizedMatchRecord[]; enrichedCount: number } {
  if (matches.length === 0 || bo3Matches.length === 0) {
    return { matches, enrichedCount: 0 };
  }

  const teamByPsId = new Map<number, NormalizedTeamUpsert>(
    teams.map((t) => [t.pandascore_id, t]),
  );

  let enrichedCount = 0;

  const enrichedMatches = matches.map((match) => {
    if (match.status === "canceled" || match.status === "postponed") {
      return match;
    }

    const teamA = match.team_a_pandascore_id
      ? teamByPsId.get(match.team_a_pandascore_id)
      : undefined;
    const teamB = match.team_b_pandascore_id
      ? teamByPsId.get(match.team_b_pandascore_id)
      : undefined;
    if (!teamA || !teamB) return match;

    // Prefer BO3 match with same status (live/finished), otherwise any matching teams
    let matchedBo3: Bo3MatchEnrichment | null = null;
    let isSwapped = false;

    for (const candidate of bo3Matches) {
      const direct =
        teamsMatch(
          teamA,
          candidate.team1_ps_id,
          candidate.team1_name,
          candidate.team1_acronym,
        ) &&
        teamsMatch(
          teamB,
          candidate.team2_ps_id,
          candidate.team2_name,
          candidate.team2_acronym,
        );
      const swapped =
        !direct &&
        teamsMatch(
          teamA,
          candidate.team2_ps_id,
          candidate.team2_name,
          candidate.team2_acronym,
        ) &&
        teamsMatch(
          teamB,
          candidate.team1_ps_id,
          candidate.team1_name,
          candidate.team1_acronym,
        );

      if (!direct && !swapped) continue;

      if (!matchedBo3 || candidate.status === match.status) {
        matchedBo3 = candidate;
        isSwapped = swapped;
        if (candidate.status === match.status) break;
      }
    }

    if (!matchedBo3 || matchedBo3.map_scores.length === 0) {
      return match;
    }

    const bo3Maps = isSwapped
      ? flipMapScores(matchedBo3.map_scores)
      : matchedBo3.map_scores;

    const currentRounds = countScoredRounds(match.map_scores);
    const bo3Rounds = countScoredRounds(bo3Maps);

    const shouldReplaceMaps =
      match.map_scores.length === 0 ||
      bo3Rounds > currentRounds ||
      (bo3Maps.length > match.map_scores.length && bo3Rounds >= currentRounds);

    const bo3TeamAScore = isSwapped
      ? matchedBo3.team2_score
      : matchedBo3.team1_score;
    const bo3TeamBScore = isSwapped
      ? matchedBo3.team1_score
      : matchedBo3.team2_score;

    const shouldUpdateSeriesScore =
      bo3TeamAScore + bo3TeamBScore > match.team_a_score + match.team_b_score;

    const shouldPromoteToLive =
      match.status === "scheduled" && matchedBo3.status === "live";

    if (!shouldReplaceMaps && !shouldUpdateSeriesScore && !shouldPromoteToLive) {
      return match;
    }

    enrichedCount += 1;
    return {
      ...match,
      status: shouldPromoteToLive ? "live" : match.status,
      team_a_score: shouldUpdateSeriesScore ? bo3TeamAScore : match.team_a_score,
      team_b_score: shouldUpdateSeriesScore ? bo3TeamBScore : match.team_b_score,
      map_scores: shouldReplaceMaps ? bo3Maps : match.map_scores,
    };
  });

  return { matches: enrichedMatches, enrichedCount };
}

export interface Bo3PlayerProfile {
  bo3_id: number | null;
  slug: string;
  nickname: string;
  first_name: string | null;
  last_name: string | null;
  birthday: string | null;
  role: string | null;
  image_url: string | null;
  is_coach: boolean;
  active: boolean;
}

async function fetchBo3JsonObject(path: string): Promise<UnknownRecord | null> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), BO3_TIMEOUT_MS);

  try {
    const response = await fetch(`${BO3_API_BASE}${path}`, {
      headers: {
        "User-Agent": BO3_USER_AGENT,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        Origin: "https://bo3.gg",
        Referer: "https://bo3.gg/",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("json")) {
      return null;
    }

    const rawJson: unknown = await response.json();
    // HARD RULE: strip 100% of odds/betting/bookmaker/ggbet fields BEFORE any processing
    const sanitized = stripBettingFields(rawJson);
    return asRecord(sanitized);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

function slugifyToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizePlayerLookupKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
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

function parseBo3PlayerRecord(rec: UnknownRecord): Bo3PlayerProfile | null {
  const nickname = asString(rec.nickname) ?? asString(rec.name);
  const slug = asString(rec.slug) ?? (nickname ? slugifyToken(nickname) : null);
  if (!nickname || !slug) return null;

  const disciplineId = asNumber(rec.discipline_id);
  if (disciplineId !== null && disciplineId !== 1) return null;

  const imageVersions = asRecord(rec.image_versions);
  const imageUrl =
    asString(rec.image_url) ??
    asString(imageVersions?.webp) ??
    asString(imageVersions?.original) ??
    null;

  const statusNum = asNumber(rec.status);
  const isCoach = Boolean(rec.is_coach) || rec.role === "coach";

  return {
    bo3_id: asNumber(rec.id),
    slug,
    nickname,
    first_name: asString(rec.first_name),
    last_name: asString(rec.last_name),
    birthday: asString(rec.birthday),
    role: asString(rec.role),
    image_url: imageUrl,
    is_coach: isCoach,
    active: statusNum === null ? true : statusNum === 1,
  };
}

function buildBo3TeamSlugCandidates(team: {
  name: string;
  slug?: string | null;
  acronym?: string | null;
}): string[] {
  const candidates: string[] = [];
  const push = (raw: string | null | undefined) => {
    if (!raw) return;
    const s = slugifyToken(raw);
    if (s.length >= 2 && !candidates.includes(s)) {
      candidates.push(s);
    }
  };

  if (team.slug) {
    const withoutGameSuffix = team.slug.replace(
      /-(cs-go|csgo|cs2|counter-strike)$/i,
      "",
    );
    push(withoutGameSuffix);
    push(team.slug);
  }

  push(team.name);

  const strippedName = team.name
    .replace(/\b(team|esports|gaming|clan|club)\b/gi, " ")
    .trim();
  push(strippedName);

  return candidates.slice(0, 4);
}

/**
 * Fetches CS2 player profiles (including real headshots) for a team from BO3.gg public API.
 * Gracefully returns [] on timeout, 404, or network error.
 */
export async function fetchBo3TeamPlayers(team: {
  name: string;
  slug?: string | null;
  acronym?: string | null;
}): Promise<Bo3PlayerProfile[]> {
  if (!isBo3EnrichmentEnabled()) {
    return [];
  }

  try {
    const slugs = buildBo3TeamSlugCandidates(team);
    for (const slug of slugs) {
      const data = await fetchBo3JsonObject(`/teams/${encodeURIComponent(slug)}`);
      if (!data) continue;

      const disciplineId = asNumber(data.discipline_id);
      if (disciplineId !== null && disciplineId !== 1) continue;

      const parsedPlayers = asArray(data.players)
        .map((entry) => asRecord(entry))
        .filter((rec): rec is UnknownRecord => rec !== null)
        .map(parseBo3PlayerRecord)
        .filter((p): p is Bo3PlayerProfile => p !== null);

      if (parsedPlayers.length > 0) {
        return parsedPlayers;
      }
    }
    return [];
  } catch (err) {
    console.warn("[bo3] Failed fetching BO3 team players:", err);
    return [];
  }
}

/**
 * Fetches a single CS2 player profile (headshot, real name, birthday) from BO3.gg public API
 * by nickname or slug. Gracefully returns null on any failure.
 */
export async function fetchBo3PlayerProfile(
  nicknameOrSlug: string,
): Promise<Bo3PlayerProfile | null> {
  if (!isBo3EnrichmentEnabled()) {
    return null;
  }

  const raw = nicknameOrSlug.trim();
  if (!raw) return null;

  try {
    const candidates: string[] = [];
    const addCandidate = (value: string) => {
      const cleaned = value.trim().toLowerCase();
      if (cleaned.length >= 2 && !candidates.includes(cleaned)) {
        candidates.push(cleaned);
      }
    };

    addCandidate(slugifyToken(raw));
    addCandidate(normalizePlayerLookupKey(raw));

    for (const slug of candidates) {
      const data = await fetchBo3JsonObject(
        `/players/${encodeURIComponent(slug)}`,
      );
      if (!data) continue;
      const profile = parseBo3PlayerRecord(data);
      if (profile) {
        return profile;
      }
    }
    return null;
  } catch (err) {
    console.warn("[bo3] Failed fetching BO3 player profile:", err);
    return null;
  }
}

function mergePlayerWithBo3(
  player: NormalizedTeamPlayer,
  bo3: Bo3PlayerProfile,
): NormalizedTeamPlayer {
  const birthday = player.birthday ?? bo3.birthday;
  return {
    ...player,
    image_url: player.image_url ?? bo3.image_url,
    first_name: player.first_name ?? bo3.first_name,
    last_name: player.last_name ?? bo3.last_name,
    birthday,
    age: player.age ?? deriveAgeFromBirthday(birthday),
    role: player.role ?? bo3.role,
  };
}

/**
 * Enriches a team's player roster with real headshot photos (`image_url`) from BO3.gg
 * whenever PandaScore returns `image_url: null` (or an empty roster).
 * Completely graceful — never throws.
 */
export async function enrichPlayersWithBo3Photos(
  team: {
    name: string;
    slug?: string | null;
    acronym?: string | null;
  },
  players: NormalizedTeamPlayer[],
): Promise<NormalizedTeamPlayer[]> {
  if (!isBo3EnrichmentEnabled()) {
    return players;
  }

  const needsPhoto =
    players.length === 0 || players.some((p) => !p.image_url);
  if (!needsPhoto) {
    return players;
  }

  try {
    const bo3Roster = await fetchBo3TeamPlayers(team);

    // Case 1: PandaScore had no roster at all, backfill up to 5 active CS2 players from BO3.gg
    if (players.length === 0) {
      const activePlayers = bo3Roster
        .filter((p) => !p.is_coach)
        .sort((a, b) => Number(b.active) - Number(a.active))
        .slice(0, 5);

      return activePlayers.map((p) => ({
        id: `bo3-${p.slug}`,
        pandascore_id: null,
        name: p.nickname,
        first_name: p.first_name,
        last_name: p.last_name,
        nationality: null,
        age: deriveAgeFromBirthday(p.birthday),
        birthday: p.birthday,
        role: p.role,
        image_url: p.image_url,
        active: p.active,
      }));
    }

    // Index BO3 roster by normalized nickname and full name
    const bo3ByKey = new Map<string, Bo3PlayerProfile>();
    for (const bp of bo3Roster) {
      const nickKey = normalizePlayerLookupKey(bp.nickname);
      if (nickKey && !bo3ByKey.has(nickKey)) {
        bo3ByKey.set(nickKey, bp);
      }
      const slugKey = normalizePlayerLookupKey(bp.slug);
      if (slugKey && !bo3ByKey.has(slugKey)) {
        bo3ByKey.set(slugKey, bp);
      }
      if (bp.first_name && bp.last_name) {
        const nameKey = normalizePlayerLookupKey(
          `${bp.first_name}${bp.last_name}`,
        );
        if (nameKey && !bo3ByKey.has(nameKey)) {
          bo3ByKey.set(nameKey, bp);
        }
      }
    }

    let enriched = players.map((player) => {
      const nickKey = normalizePlayerLookupKey(player.name);
      const fullNameKey =
        player.first_name && player.last_name
          ? normalizePlayerLookupKey(`${player.first_name}${player.last_name}`)
          : "";
      const matched =
        bo3ByKey.get(nickKey) ??
        (fullNameKey ? bo3ByKey.get(fullNameKey) : undefined);

      return matched ? mergePlayerWithBo3(player, matched) : player;
    });

    // Step 2: For any players still missing image_url, try direct BO3 player lookup (capped at 5)
    const missingIndices = enriched
      .map((p, idx) => (!p.image_url ? idx : -1))
      .filter((idx) => idx >= 0)
      .slice(0, 5);

    if (missingIndices.length > 0) {
      const settled = await Promise.allSettled(
        missingIndices.map((idx) => fetchBo3PlayerProfile(enriched[idx]!.name)),
      );
      enriched = [...enriched];
      settled.forEach((res, offset) => {
        if (res.status !== "fulfilled" || !res.value) return;
        const targetIdx = missingIndices[offset]!;
        const current = enriched[targetIdx]!;
        // Guard against wrong-person collision if both have non-matching last names
        if (
          current.last_name &&
          res.value.last_name &&
          normalizePlayerLookupKey(current.last_name) !==
            normalizePlayerLookupKey(res.value.last_name)
        ) {
          return;
        }
        enriched[targetIdx] = mergePlayerWithBo3(current, res.value);
      });
    }

    return enriched;
  } catch (err) {
    console.warn("[bo3] Failed enriching player photos:", err);
    return players;
  }
}
