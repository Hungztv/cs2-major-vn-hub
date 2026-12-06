import { revalidatePath } from "next/cache";
import {
  enrichPandaScoreMatchesWithBo3,
  fetchBo3EnrichmentMatches,
  isBo3EnrichmentEnabled,
} from "@/lib/adapters/bo3";
import {
  fetchAndNormalizePandaScoreMatches,
  getPandaScoreApiToken,
} from "@/lib/adapters/pandascore";
import {
  discoverYouTubeLiveStreamsFromRss,
  type DiscoveredYouTubeLiveStream,
} from "@/lib/adapters/youtube-live-rss";
import { fetchYouTubeVideoLiveDetails } from "@/lib/adapters/youtube";
import { CACHE_KEYS, cacheDelete } from "@/lib/redis";
import { matchStreamToMatch, type MatchCandidate } from "@/lib/stream-matcher";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import type { Match, Team } from "@/types/database";

export interface YouTubeRssLiveSyncSummary {
  fetched: number;
  matched: number;
  persisted: number;
}

export interface LiveSyncResult {
  ok: boolean;
  synced: boolean;
  reason?:
    | "synced"
    | "throttled"
    | "no_active_matches"
    | "unconfigured"
    | "error";
  liveCount: number;
  matchesUpserted?: number;
  streamsUpserted?: number;
  youtubeRss?: YouTubeRssLiveSyncSummary;
  syncedAt: string;
  error?: string;
}

const LIVE_SYNC_MIN_INTERVAL_MS = 45_000;
const KICKOFF_LOOKAHEAD_MS = 15 * 60 * 1_000; // 15 minutes before scheduled_at
const STALE_SCHEDULED_CUTOFF_MS = 8 * 60 * 60 * 1_000; // ignore scheduled matches > 8h past

let lastLiveSyncAtMs = 0;
let inFlightLiveSync: Promise<LiveSyncResult> | null = null;

/**
 * Discovers live/upcoming YouTube match streams via public RSS feeds (PGL, ESL, BLAST, 500Bros)
 * without requiring YOUTUBE_API_KEY, matches them to live/scheduled matches, and upserts them.
 */
export async function syncYouTubeRssLiveStreams(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  invalidatedMatchIds: string[],
  prefetchedVideos?: DiscoveredYouTubeLiveStream[],
): Promise<YouTubeRssLiveSyncSummary> {
  const summary: YouTubeRssLiveSyncSummary = {
    fetched: 0,
    matched: 0,
    persisted: 0,
  };

  const discovered =
    prefetchedVideos ?? (await discoverYouTubeLiveStreamsFromRss());
  summary.fetched = discovered.length;
  if (discovered.length === 0) {
    return summary;
  }

  const [matchesRes, teamsRes] = await Promise.all([
    supabase
      .from("matches")
      .select(
        "id,tournament_id,team_a_id,team_b_id,winner_id,slug,stage,round_label,swiss_record,best_of,status,scheduled_at,started_at,finished_at,team_a_score,team_b_score,map_scores,is_featured,pandascore_id,created_at,updated_at",
      )
      .in("status", ["live", "scheduled"])
      .order("scheduled_at", { ascending: true })
      .limit(80),
    supabase
      .from("teams")
      .select(
        "id,slug,name,acronym,country_code,region,logo_url,pandascore_id,liquipedia_slug,created_at,updated_at",
      )
      .limit(250),
  ]);

  if (matchesRes.error || teamsRes.error) {
    throw new Error(
      matchesRes.error?.message ??
        teamsRes.error?.message ??
        "Failed to load matches/teams for YouTube RSS live sync",
    );
  }

  const matches = (matchesRes.data ?? []) as Match[];
  const teams = (teamsRes.data ?? []) as Team[];
  if (matches.length === 0) {
    return summary;
  }

  const teamById = new Map<string, Team>(teams.map((t) => [t.id, t]));
  const matchById = new Map<string, Match>(matches.map((m) => [m.id, m]));
  const candidates: MatchCandidate[] = matches.map((match) => ({
    match,
    teamA: match.team_a_id ? (teamById.get(match.team_a_id) ?? null) : null,
    teamB: match.team_b_id ? (teamById.get(match.team_b_id) ?? null) : null,
  }));

  const nowMs = Date.now();
  const youtubeApiKey = process.env.YOUTUBE_API_KEY?.trim() || "";
  const liveDetailsByVideoId = youtubeApiKey
    ? await fetchYouTubeVideoLiveDetails(
        discovered.map((v) => v.videoId),
        youtubeApiKey,
      )
    : new Map();

  const matchedEntries: Array<{
    video: DiscoveredYouTubeLiveStream;
    match: Match | null;
    confidence: number;
    resolvedStatus: "live" | "upcoming" | "ended";
  }> = [];

  for (const video of discovered) {
    const apiDetails = liveDetailsByVideoId.get(video.videoId);
    const matched = matchStreamToMatch(video.title, candidates, nowMs);
    const match = matched.matchId ? (matchById.get(matched.matchId) ?? null) : null;

    if (apiDetails) {
      // With YouTube Data API v3, we know exact live/upcoming/none status!
      if (apiDetails.liveBroadcastContent === "none") {
        // Only track ended state if it matched an active match, otherwise skip regular VODs
        continue;
      }

      const resolvedStatus = apiDetails.liveBroadcastContent;
      if (match) {
        matchedEntries.push({
          video,
          match,
          confidence: matched.confidence,
          resolvedStatus,
        });
      } else if (
        video.channel.language === "vi" &&
        resolvedStatus === "live"
      ) {
        // Vietnamese tournament-wide live co-stream (e.g. "COSTREAM PGL MAJOR STAGE 3")
        matchedEntries.push({
          video,
          match: null,
          confidence: 0.75,
          resolvedStatus,
        });
      }
    } else if (match) {
      // Zero-API-key RSS fallback (matched directly to a specific match)
      matchedEntries.push({
        video,
        match,
        confidence: matched.confidence,
        resolvedStatus: match.status === "live" ? "live" : "upcoming",
      });
    } else if (video.channel.language === "vi") {
      // Zero-API-key RSS fallback for Vietnamese tournament-wide co-streams
      // (e.g. "COSTREAM PGL MAJOR" without team names in title) updated within the last 6h
      const freshestMs = Math.max(
        Date.parse(video.publishedAt) || 0,
        Date.parse(video.updatedAt) || 0,
      );
      const hasLiveOrImminentMatch = matches.some((m) => m.status === "live");
      if (
        hasLiveOrImminentMatch &&
        freshestMs > 0 &&
        nowMs - freshestMs <= 6 * 60 * 60 * 1_000
      ) {
        matchedEntries.push({
          video,
          match: null,
          confidence: 0.7,
          resolvedStatus: "live",
        });
      }
    }
  }

  summary.matched = matchedEntries.length;
  if (matchedEntries.length === 0) {
    return summary;
  }

  // Resolve existing YouTube caster rows first so we never overwrite custom settings
  const channelIds = Array.from(
    new Set(matchedEntries.map((entry) => entry.video.channel.channelId)),
  );
  const { data: existingCasters, error: casterQueryErr } = await supabase
    .from("casters")
    .select("id,channel_id")
    .eq("platform", "youtube")
    .in("channel_id", channelIds);

  if (casterQueryErr) {
    throw new Error(
      `Query YouTube live casters failed: ${casterQueryErr.message}`,
    );
  }

  const casterIdByChannelId = new Map<string, string>();
  for (const row of existingCasters ?? []) {
    if (typeof row.channel_id === "string") {
      casterIdByChannelId.set(row.channel_id, String(row.id));
    }
  }

  const missingCasters = new Map<
    string,
    {
      name: string;
      slug: string;
      platform: "youtube";
      language: string;
      channel_id: string;
      channel_handle: string;
      channel_url: string;
      youtube_uploads_playlist_id: string;
      is_official: boolean;
      is_active: boolean;
      priority: number;
    }
  >();

  for (const { video } of matchedEntries) {
    const ch = video.channel;
    if (
      casterIdByChannelId.has(ch.channelId) ||
      missingCasters.has(ch.channelId)
    ) {
      continue;
    }
    missingCasters.set(ch.channelId, {
      name: ch.name,
      slug: ch.slug,
      platform: "youtube",
      language: ch.language,
      channel_id: ch.channelId,
      channel_handle: ch.handle,
      channel_url: ch.channelUrl,
      youtube_uploads_playlist_id: ch.uploadsPlaylistId,
      is_official: ch.isOfficial,
      is_active: true,
      priority: ch.priority,
    });
  }

  if (missingCasters.size > 0) {
    const { data: upsertedCasters, error: upsertCasterErr } = await supabase
      .from("casters")
      .upsert(Array.from(missingCasters.values()), {
        onConflict: "platform,channel_id",
      })
      .select("id,channel_id");

    if (upsertCasterErr) {
      throw new Error(
        `Upsert YouTube live casters failed: ${upsertCasterErr.message}`,
      );
    }

    for (const row of upsertedCasters ?? []) {
      if (typeof row.channel_id === "string") {
        casterIdByChannelId.set(row.channel_id, String(row.id));
      }
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  const streamRowsByVideoId = new Map<
    string,
    {
      match_id: string | null;
      caster_id: string;
      platform: "youtube";
      external_stream_id: string;
      title: string;
      stream_url: string;
      embed_url: string;
      is_embeddable: boolean;
      status: "live" | "upcoming" | "ended";
      viewer_count: number;
      scheduled_start_at: string | null;
      started_at: string;
      match_confidence: number;
      last_checked_at: string;
    }
  >();

  for (const { video, match, confidence, resolvedStatus } of matchedEntries) {
    const casterId = casterIdByChannelId.get(video.channel.channelId);
    if (!casterId) continue;

    const apiDetails = liveDetailsByVideoId.get(video.videoId);

    if (!streamRowsByVideoId.has(video.videoId)) {
      streamRowsByVideoId.set(video.videoId, {
        match_id: match?.id ?? null,
        caster_id: casterId,
        platform: "youtube",
        external_stream_id: video.videoId,
        title: apiDetails?.title || video.title,
        stream_url: video.streamUrl,
        embed_url: video.embedUrl,
        is_embeddable: apiDetails?.isEmbeddable ?? true,
        status: resolvedStatus,
        viewer_count: apiDetails?.viewerCount ?? 0,
        scheduled_start_at: apiDetails?.scheduledStartTime ?? null,
        started_at: apiDetails?.actualStartTime ?? video.publishedAt,
        match_confidence: confidence,
        last_checked_at: nowIso,
      });

      if (match) {
        invalidatedMatchIds.push(CACHE_KEYS.matchById(match.id));
        if (match.slug) {
          invalidatedMatchIds.push(CACHE_KEYS.matchById(match.slug));
        }
      }
    }
  }

  const streamRows = Array.from(streamRowsByVideoId.values());
  if (streamRows.length > 0) {
    const { error: upsertErr } = await supabase
      .from("match_streams")
      .upsert(streamRows, { onConflict: "platform,external_stream_id" });

    if (upsertErr) {
      throw new Error(
        `Upsert YouTube RSS live streams failed: ${upsertErr.message}`,
      );
    }

    summary.persisted = streamRows.length;
  }

  return summary;
}

async function executeLiveSync(force: boolean): Promise<LiveSyncResult> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const pandaScoreToken = getPandaScoreApiToken();
  if (!pandaScoreToken || !isSupabaseAdminConfigured()) {
    return {
      ok: false,
      synced: false,
      reason: "unconfigured",
      liveCount: 0,
      syncedAt: nowIso,
    };
  }

  // Fast in-memory throttle for warm serverless instances
  if (!force && nowMs - lastLiveSyncAtMs < LIVE_SYNC_MIN_INTERVAL_MS) {
    return {
      ok: true,
      synced: false,
      reason: "throttled",
      liveCount: 0,
      syncedAt: nowIso,
    };
  }

  const supabase = getSupabaseAdminClient();

  try {
    // Check if any match is currently live or past/near kickoff time
    const lookaheadIso = new Date(nowMs + KICKOFF_LOOKAHEAD_MS).toISOString();
    const cutoffIso = new Date(nowMs - STALE_SCHEDULED_CUTOFF_MS).toISOString();

    const { data: activeMatches, error: activeErr } = await supabase
      .from("matches")
      .select("id,status,scheduled_at,updated_at")
      .or(
        `status.eq.live,and(status.eq.scheduled,scheduled_at.lte.${lookaheadIso},scheduled_at.gte.${cutoffIso})`,
      )
      .limit(30);

    if (activeErr) {
      throw new Error(`Check active matches failed: ${activeErr.message}`);
    }

    const activeRows = activeMatches ?? [];
    const currentLiveCount = activeRows.filter(
      (m) => m.status === "live",
    ).length;

    if (!force && activeRows.length === 0) {
      return {
        ok: true,
        synced: false,
        reason: "no_active_matches",
        liveCount: 0,
        syncedAt: nowIso,
      };
    }

    // Cross-instance throttle using DB updated_at (works even without Redis)
    if (!force && activeRows.length > 0) {
      let freshestUpdatedMs = 0;
      for (const row of activeRows) {
        const ms =
          typeof row.updated_at === "string" ? Date.parse(row.updated_at) : 0;
        if (ms > freshestUpdatedMs) freshestUpdatedMs = ms;
      }

      if (
        freshestUpdatedMs > 0 &&
        nowMs - freshestUpdatedMs < LIVE_SYNC_MIN_INTERVAL_MS
      ) {
        lastLiveSyncAtMs = freshestUpdatedMs;
        return {
          ok: true,
          synced: false,
          reason: "throttled",
          liveCount: currentLiveCount,
          syncedAt: nowIso,
        };
      }
    }

    // Fetch PandaScore + BO3.gg + YouTube RSS live streams in parallel
    const [bundle, bo3Matches, ytRssVideos] = await Promise.all([
      fetchAndNormalizePandaScoreMatches(pandaScoreToken),
      isBo3EnrichmentEnabled()
        ? fetchBo3EnrichmentMatches().catch(() => [])
        : Promise.resolve([]),
      discoverYouTubeLiveStreamsFromRss().catch(() => []),
    ]);

    // 1. Upsert Tournaments
    const tournamentUuidByPsId = new Map<number, string>();
    if (bundle.tournaments.length > 0) {
      const { data: upsertedTours, error } = await supabase
        .from("tournaments")
        .upsert(bundle.tournaments, { onConflict: "pandascore_id" })
        .select("id,pandascore_id");

      if (error) {
        throw new Error(`Upsert tournaments failed: ${error.message}`);
      }
      for (const row of upsertedTours ?? []) {
        if (typeof row.pandascore_id === "number") {
          tournamentUuidByPsId.set(row.pandascore_id, String(row.id));
        }
      }
    }

    // 2. Upsert Teams
    const teamUuidByPsId = new Map<number, string>();
    if (bundle.teams.length > 0) {
      const { data: upsertedTeams, error } = await supabase
        .from("teams")
        .upsert(bundle.teams, { onConflict: "pandascore_id" })
        .select("id,pandascore_id");

      if (error) {
        throw new Error(`Upsert teams failed: ${error.message}`);
      }
      for (const row of upsertedTeams ?? []) {
        if (typeof row.pandascore_id === "number") {
          teamUuidByPsId.set(row.pandascore_id, String(row.id));
        }
      }
    }

    // 3. Apply BO3.gg enrichment
    const matchesToUpsert =
      bo3Matches.length > 0
        ? enrichPandaScoreMatchesWithBo3(
            bundle.matches,
            bundle.teams,
            bo3Matches,
          ).matches
        : bundle.matches;

    // 4. Upsert Matches
    const matchRows = matchesToUpsert
      .map((m) => {
        const tournamentId = tournamentUuidByPsId.get(
          m.tournament_pandascore_id,
        );
        if (!tournamentId) return null;

        const teamAId = m.team_a_pandascore_id
          ? (teamUuidByPsId.get(m.team_a_pandascore_id) ?? null)
          : null;
        const teamBId = m.team_b_pandascore_id
          ? (teamUuidByPsId.get(m.team_b_pandascore_id) ?? null)
          : null;
        const winnerId = m.winner_pandascore_id
          ? (teamUuidByPsId.get(m.winner_pandascore_id) ?? null)
          : null;

        return {
          tournament_id: tournamentId,
          team_a_id: teamAId,
          team_b_id: teamBId,
          winner_id: winnerId,
          slug: m.slug,
          stage: m.stage,
          round_label: m.round_label,
          swiss_record: m.swiss_record,
          best_of: m.best_of,
          status: m.status,
          scheduled_at: m.scheduled_at,
          started_at: m.started_at,
          finished_at: m.finished_at,
          team_a_score: m.team_a_score,
          team_b_score: m.team_b_score,
          map_scores: m.map_scores,
          is_featured: m.is_featured,
          pandascore_id: m.pandascore_id,
          updated_at: nowIso,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const matchUuidByPsId = new Map<number, string>();
    const invalidatedMatchIds: string[] = [];

    if (matchRows.length > 0) {
      const { data: upsertedMatches, error } = await supabase
        .from("matches")
        .upsert(matchRows, { onConflict: "pandascore_id" })
        .select("id,pandascore_id,slug");

      if (error) {
        throw new Error(`Upsert matches failed: ${error.message}`);
      }

      for (const row of upsertedMatches ?? []) {
        const id = String(row.id);
        if (typeof row.pandascore_id === "number") {
          matchUuidByPsId.set(row.pandascore_id, id);
        }
        invalidatedMatchIds.push(CACHE_KEYS.matchById(id));
        if (typeof row.slug === "string") {
          invalidatedMatchIds.push(CACHE_KEYS.matchById(row.slug));
        }
      }
    }

    // 5. Upsert PandaScore Official Streams
    let syncedStreamsCount = 0;
    if (bundle.streams.length > 0) {
      const uniqueCasters = new Map<
        string,
        {
          name: string;
          slug: string;
          platform: string;
          language: string;
          channel_id: string;
          channel_handle: string | null;
          channel_url: string;
          is_official: boolean;
          is_active: boolean;
          priority: number;
        }
      >();

      for (const s of bundle.streams) {
        const key = `${s.platform}:${s.channel_id}`;
        if (!uniqueCasters.has(key)) {
          uniqueCasters.set(key, {
            name: s.caster_name,
            slug: s.caster_slug,
            platform: s.platform,
            language: s.language,
            channel_id: s.channel_id,
            channel_handle: s.channel_handle,
            channel_url: s.channel_url,
            is_official: s.is_official,
            is_active: true,
            priority: s.language === "vi" ? 25 : s.is_official ? 50 : 80,
          });
        }
      }

      const { data: upsertedCasters, error: casterError } = await supabase
        .from("casters")
        .upsert(Array.from(uniqueCasters.values()), {
          onConflict: "platform,channel_id",
        })
        .select("id,platform,channel_id");

      if (casterError) {
        throw new Error(`Upsert casters failed: ${casterError.message}`);
      }

      const casterUuidByKey = new Map<string, string>();
      for (const row of upsertedCasters ?? []) {
        casterUuidByKey.set(
          `${String(row.platform)}:${String(row.channel_id)}`,
          String(row.id),
        );
      }

      const streamRows = bundle.streams
        .map((s) => {
          const matchId = matchUuidByPsId.get(s.match_pandascore_id) ?? null;
          const casterId = casterUuidByKey.get(`${s.platform}:${s.channel_id}`);
          if (!casterId) return null;

          return {
            match_id: matchId,
            caster_id: casterId,
            platform: s.platform,
            external_stream_id: s.external_stream_id,
            title: s.title,
            stream_url: s.stream_url,
            embed_url: s.embed_url,
            is_embeddable: s.is_embeddable,
            status: s.status,
            viewer_count: 0,
            match_confidence: 1.0,
            last_checked_at: nowIso,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (streamRows.length > 0) {
        const { error: streamError } = await supabase
          .from("match_streams")
          .upsert(streamRows, { onConflict: "platform,external_stream_id" });

        if (streamError) {
          throw new Error(
            `Upsert match_streams failed: ${streamError.message}`,
          );
        }
        syncedStreamsCount = streamRows.length;
      }
    }

    // 6. Sync YouTube RSS live streams (PGL, ESL, BLAST, 500Bros — zero API key!)
    let youtubeRss: YouTubeRssLiveSyncSummary = {
      fetched: ytRssVideos.length,
      matched: 0,
      persisted: 0,
    };
    try {
      youtubeRss = await syncYouTubeRssLiveStreams(
        supabase,
        invalidatedMatchIds,
        ytRssVideos,
      );
    } catch (ytErr) {
      console.warn("[live-sync] YouTube RSS live sync skipped:", ytErr);
    }

    // 6b. Mark stale 'live' streams on finished matches as 'ended'
    const finishedMatchUuids = matchRows
      .filter((m) => m.status === "finished")
      .map((m) => matchUuidByPsId.get(m.pandascore_id))
      .filter((id): id is string => Boolean(id));
    if (finishedMatchUuids.length > 0) {
      await supabase
        .from("match_streams")
        .update({ status: "ended", last_checked_at: nowIso })
        .in("match_id", finishedMatchUuids)
        .eq("status", "live");
    }

    // 7. Invalidate Redis & Next.js ISR cache
    await cacheDelete(
      CACHE_KEYS.matchesAll,
      CACHE_KEYS.standings,
      CACHE_KEYS.playoffs,
      ...Array.from(new Set(invalidatedMatchIds)),
    );
    revalidatePath("/", "layout");
    revalidatePath("/standings");

    lastLiveSyncAtMs = Date.now();
    const updatedLiveCount = matchRows.filter((m) => m.status === "live").length;

    return {
      ok: true,
      synced: true,
      reason: "synced",
      liveCount: updatedLiveCount,
      matchesUpserted: matchRows.length,
      streamsUpserted: syncedStreamsCount + youtubeRss.persisted,
      youtubeRss,
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error("[live-sync] Failed:", err);
    return {
      ok: false,
      synced: false,
      reason: "error",
      liveCount: 0,
      syncedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : "Live sync failed",
    };
  }
}

/**
 * Self-throttled live match & stream synchronizer.
 * Safe to invoke from public client polling endpoints without exposing CRON_SECRET.
 */
export async function runThrottledLiveSync(options?: {
  force?: boolean;
}): Promise<LiveSyncResult> {
  if (inFlightLiveSync) {
    return inFlightLiveSync;
  }

  const force = Boolean(options?.force);
  inFlightLiveSync = executeLiveSync(force).finally(() => {
    inFlightLiveSync = null;
  });
  return inFlightLiveSync;
}
