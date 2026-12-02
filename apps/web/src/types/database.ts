/**
 * TypeScript strict types matching supabase/schema.sql (7 core tables + public view).
 * Compliance: ZERO betting/odds fields. NO internal Google Drive IDs (drive_file_id) exposed.
 * Timezone: All timestamp strings are ISO 8601 UTC (TIMESTAMPTZ).
 */

export type TournamentStatus = "upcoming" | "ongoing" | "completed";

export interface Tournament {
  id: string;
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
  pandascore_id: number | null;
  liquipedia_page: string | null;
  source_attribution: string;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  slug: string;
  name: string;
  acronym: string;
  country_code: string | null;
  region: string | null;
  logo_url: string | null;
  pandascore_id: number | null;
  liquipedia_slug: string | null;
  created_at: string;
  updated_at: string;
}

export type MatchStage =
  | "opening"
  | "elimination"
  | "playoffs"
  | "showmatch"
  | "other";

export type MatchStatus =
  | "scheduled"
  | "live"
  | "finished"
  | "canceled"
  | "postponed";

export type BestOfFormat = 1 | 3 | 5;

export interface MapScore {
  map_number: number;
  map_name: string;
  team_a_rounds: number;
  team_b_rounds: number;
  status: "scheduled" | "live" | "finished";
}

export interface Match {
  id: string;
  tournament_id: string;
  team_a_id: string | null;
  team_b_id: string | null;
  winner_id: string | null;
  slug: string;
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
  pandascore_id: number | null;
  created_at: string;
  updated_at: string;
}

export type StreamPlatform = "youtube" | "twitch" | "kick";
export type CasterLanguage = "vi" | "en" | "other";

export interface Caster {
  id: string;
  name: string;
  slug: string;
  platform: StreamPlatform;
  language: CasterLanguage;
  channel_id: string;
  channel_handle: string | null;
  channel_url: string;
  youtube_uploads_playlist_id: string | null;
  avatar_url: string | null;
  is_official: boolean;
  is_active: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export type StreamStatus = "upcoming" | "live" | "ended";

export interface MatchStream {
  id: string;
  match_id: string | null;
  caster_id: string;
  platform: StreamPlatform;
  external_stream_id: string;
  title: string;
  stream_url: string;
  embed_url: string;
  is_embeddable: boolean;
  status: StreamStatus;
  viewer_count: number;
  scheduled_start_at: string | null;
  started_at: string | null;
  match_confidence: number;
  last_checked_at: string;
  created_at: string;
  updated_at: string;
}

export type DemoReplayStatus = "pending" | "processing" | "ready" | "failed";

/**
 * Matches public.demo_replays_public view.
 * Explicitly omits internal drive_file_id and error_message.
 */
export interface DemoReplayPublic {
  id: string;
  match_id: string;
  map_number: number;
  map_name: string;
  status: DemoReplayStatus;
  r2_public_url: string | null;
  file_size_bytes: number | null;
  tick_rate_sampled: number;
  duration_seconds: number | null;
  highlights_count: number;
  ai_summary_vi: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface MatchVote {
  id: string;
  match_id: string;
  selected_team_id: string;
  voter_fingerprint_hash: string;
  created_at: string;
}

/* -------------------------------------------------------------------------- */
/* UI Composite View Models (Hydrated relations for Frontend components)      */
/* -------------------------------------------------------------------------- */

export interface StreamWithCaster extends MatchStream {
  caster: Caster;
}

export interface MatchWithRelations extends Match {
  tournament: Tournament;
  team_a: Team | null;
  team_b: Team | null;
  streams: StreamWithCaster[];
}

export type SwissRecordBucket =
  | "3-0"
  | "3-1"
  | "3-2"
  | "2-0"
  | "2-1"
  | "2-2"
  | "1-0"
  | "1-1"
  | "1-2"
  | "0-1"
  | "0-2"
  | "2-3"
  | "1-3"
  | "0-3"
  | "0-0";
export type SwissStandingStatus = "qualified" | "contending" | "eliminated";

export interface SwissStandingEntry {
  team: Team;
  bucket: SwissRecordBucket;
  wins: number;
  losses: number;
  maps_won: number;
  maps_lost: number;
  round_diff: number;
  buchholz: number;
  status: SwissStandingStatus;
  recent_opponents: Array<{
    opponent_acronym: string;
    result: "W" | "L";
    score: string;
  }>;
}

export type PlayoffsRoundKey = "quarterfinals" | "semifinals" | "grand_final";
export type PlayoffsSlotId = "QF1" | "QF2" | "QF3" | "QF4" | "SF1" | "SF2" | "GF";

export interface PlayoffsSlot {
  slot_id: PlayoffsSlotId;
  round: PlayoffsRoundKey;
  label: string;
  /** Upstream slot IDs that feed Team A and Team B (used for Spoiler-Free masking). */
  source_slot_ids?: readonly [PlayoffsSlotId, PlayoffsSlotId];
  /** Human-readable Vietnamese source labels for Team A and Team B placeholders. */
  source_labels?: readonly [string, string];
  /** Hydrated match for this slot; null only if Supabase hasn't created the downstream match yet. */
  match: MatchWithRelations | null;
}

export interface PlayoffsBracket {
  quarterfinals: readonly PlayoffsSlot[];
  semifinals: readonly PlayoffsSlot[];
  grand_final: PlayoffsSlot;
  champion_team: Team | null;
}

export interface StandingsStageView {
  id: string;
  label: string;
  short_label: string;
  stage_badge: string | null;
  tournament: Tournament;
  swiss_standings: SwissStandingEntry[];
  playoffs_bracket: PlayoffsBracket | null;
  match_count: number;
  has_live: boolean;
  has_swiss: boolean;
  has_playoffs: boolean;
  default_tab: "swiss" | "playoffs";
}

export interface StandingsHubDataset {
  stages: StandingsStageView[];
  default_stage_id: string;
  source: "supabase" | "cache" | "mock";
}
