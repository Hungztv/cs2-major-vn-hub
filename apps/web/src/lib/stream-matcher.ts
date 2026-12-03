import type { Match, Team } from "@/types/database";

export interface MatchCandidate {
  match: Match;
  teamA: Team | null;
  teamB: Team | null;
}

export interface StreamMatchResult {
  matchId: string | null;
  confidence: number;
}

/** Well-known CS2 team aliases commonly used by broadcasters & Vietnamese casters in titles. */
const EXTRA_TEAM_ALIASES: Readonly<Record<string, readonly string[]>> = {
  navi: ["natus vincere", "na vi", "na'vi"],
  vit: ["vitality", "team vitality"],
  ts: ["spirit", "team spirit", "donk", "donk esports"],
  flc: ["falcons", "team falcons"],
  g2: ["g2 esports"],
  mouz: ["mousesports"],
  fur: ["furia", "furia esports"],
  ast: ["astralis"],
  faze: ["faze clan"],
  tl: ["liquid", "team liquid"],
  ef: ["eternal fire"],
  mongolz: ["the mongolz", "mongolz", "mglz"],
  heroic: ["heroic"],
  vp: ["virtus.pro", "virtus pro"],
  col: ["complexity", "complexity gaming"],
  gl: ["gamerlegion", "gamer legion"],
  nemi: ["nemiga", "nemiga gaming"],
  nem: ["nemiga", "nemiga gaming"],
  "100t": ["100 thieves", "100thieves"],
  fut: ["fut esports"],
  bb: ["betboom", "betboom team", "bb team"],
  nip: ["ninjas in pyjamas", "ninjas-in-pyjamas"],
  aur: ["aurora", "aurora gaming"],
  leg: ["legacy"],
  "1win": ["1win", "1win team"],
  pv: ["parivision", "pvision"],
  b8: ["b8", "b8 esports"],
  pain: ["pain", "pain gaming"],
  mibr: ["mibr", "made in brazil"],
  "3dmax": ["3dmax", "3d max"],
  imp: ["imperial", "imperial esports"],
  fq: ["flyquest", "fly quest"],
  lvg: ["lynn vision", "lynn vision gaming"],
};

const CS2_CONTEXT_TOKENS = [
  "cs2",
  "counter-strike",
  "major",
  "pgl",
  "esl",
  "blast",
  "iem",
  "bo1",
  "bo3",
  "bo5",
  "swiss",
  "playoff",
  "stage",
  "vs",
];

/** Normalizes Vietnamese/Latin strings for robust keyword comparison. */
function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectTeamAliases(team: Team | null): string[] {
  if (!team) return [];

  const aliases = new Set<string>();
  const normalizedAcronym = normalizeText(team.acronym);
  const normalizedName = normalizeText(team.name);
  const normalizedSlug = normalizeText(team.slug);

  if (normalizedAcronym.length >= 2) aliases.add(normalizedAcronym);
  if (normalizedName.length >= 2) aliases.add(normalizedName);
  if (normalizedSlug.length >= 2) aliases.add(normalizedSlug);

  // Strip generic prefixes/suffixes (e.g. "Team Vitality" -> "vitality", "Nemiga Gaming" -> "nemiga")
  const strippedName = normalizedName
    .replace(/^(team|the)\s+/, "")
    .replace(/\s+(esports|gaming|clan|club|team)$/, "")
    .trim();
  if (strippedName.length >= 3) aliases.add(strippedName);

  const extras =
    EXTRA_TEAM_ALIASES[normalizedAcronym] ??
    EXTRA_TEAM_ALIASES[strippedName] ??
    EXTRA_TEAM_ALIASES[normalizedName];
  if (extras) {
    for (const alias of extras) {
      const normalized = normalizeText(alias);
      if (normalized.length >= 2) aliases.add(normalized);
    }
  }

  return Array.from(aliases);
}

function titleContainsAlias(normalizedTitle: string, alias: string): boolean {
  if (!alias) return false;
  const pattern = new RegExp(`(^| )${escapeRegExp(alias)}( |$)`);
  return pattern.test(normalizedTitle);
}

function titleMatchesTeam(normalizedTitle: string, team: Team | null): boolean {
  const aliases = collectTeamAliases(team);
  for (const alias of aliases) {
    if (titleContainsAlias(normalizedTitle, alias)) {
      return true;
    }
  }
  return false;
}

function hasCs2Context(normalizedTitle: string): boolean {
  return CS2_CONTEXT_TOKENS.some((token) =>
    titleContainsAlias(normalizedTitle, token),
  );
}

/**
 * Matches a stream title (typically from a Vietnamese Caster on YouTube/Twitch)
 * against LIVE and UPCOMING matches on the same day / within +-6 hours.
 */
export function matchStreamToMatch(
  streamTitle: string,
  candidates: readonly MatchCandidate[],
  referenceNowMs: number = Date.now(),
): StreamMatchResult {
  const normalizedTitle = normalizeText(streamTitle);
  if (!normalizedTitle || candidates.length === 0) {
    return { matchId: null, confidence: 0 };
  }

  const sixHoursMs = 6 * 60 * 60 * 1000;
  const twentyFourHoursMs = 24 * 60 * 60 * 1000;
  const hasContext = hasCs2Context(normalizedTitle);

  let best: StreamMatchResult = { matchId: null, confidence: 0 };

  for (const { match, teamA, teamB } of candidates) {
    if (match.status !== "live" && match.status !== "scheduled") {
      continue;
    }

    const scheduledMs = Date.parse(match.scheduled_at);
    const deltaMs = Math.abs(scheduledMs - referenceNowMs);

    // Ignore scheduled matches more than 24h away
    if (match.status === "scheduled" && deltaMs > twentyFourHoursMs) {
      continue;
    }

    const matchedA = titleMatchesTeam(normalizedTitle, teamA);
    const matchedB = titleMatchesTeam(normalizedTitle, teamB);

    let score = 0;
    if (matchedA && matchedB) {
      if (match.status === "live") {
        score = 0.98;
      } else if (deltaMs <= 2 * 60 * 60 * 1000) {
        score = 0.92;
      } else if (deltaMs <= sixHoursMs) {
        score = 0.86;
      } else {
        score = 0.78;
      }
    } else if ((matchedA || matchedB) && hasContext) {
      if (match.status === "live") {
        score = 0.72;
      } else if (deltaMs <= 2 * 60 * 60 * 1000) {
        score = 0.65;
      }
    }

    if (score > best.confidence) {
      best = { matchId: match.id, confidence: score };
    }
  }

  return best.confidence >= 0.65 ? best : { matchId: null, confidence: 0 };
}
