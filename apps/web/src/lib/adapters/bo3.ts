import { stripBettingFields } from "@/lib/sanitizer";
import type {
  NormalizedMatchRecord,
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
      match.team_a_score === 0 &&
      match.team_b_score === 0 &&
      (bo3TeamAScore > 0 || bo3TeamBScore > 0);

    if (!shouldReplaceMaps && !shouldUpdateSeriesScore) {
      return match;
    }

    enrichedCount += 1;
    return {
      ...match,
      team_a_score: shouldUpdateSeriesScore ? bo3TeamAScore : match.team_a_score,
      team_b_score: shouldUpdateSeriesScore ? bo3TeamBScore : match.team_b_score,
      map_scores: shouldReplaceMaps ? bo3Maps : match.map_scores,
    };
  });

  return { matches: enrichedMatches, enrichedCount };
}
