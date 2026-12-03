import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  enrichPandaScoreMatchesWithBo3,
  fetchBo3EnrichmentMatches,
  isBo3EnrichmentEnabled,
  type Bo3EnrichmentSummary,
} from "@/lib/adapters/bo3";
import {
  fetchAndNormalizePandaScoreMatches,
  getPandaScoreApiToken,
  getPandaScoreFilterTiers,
  isEligibleTournamentRecord,
} from "@/lib/adapters/pandascore";
import {
  fetchYouTubeCs2Highlights,
  findHighlightsForMatch,
  type YouTubeHighlightVideo,
} from "@/lib/adapters/youtube-rss";
import { verifyCronAuthorization } from "@/lib/cron-auth";
import {
  syncYouTubeRssLiveStreams,
  type YouTubeRssLiveSyncSummary,
} from "@/lib/live-sync";
import { CACHE_KEYS, cacheDelete } from "@/lib/redis";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

interface HighlightSyncSummary {
  fetched: number;
  matched: number;
  persisted: number;
}

interface HighlightPersistCandidate {
  matchId: string;
  matchSlug: string | null;
  scheduledAtMs: number;
  video: YouTubeHighlightVideo;
  embedUrl: string;
}

const FIVE_HUNDRED_BROS_CHANNEL_ID = "UCH3TuDb9oyj_SKf8kS9jJXg";

async function syncFinishedMatchHighlights(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  invalidatedMatchIds: string[],
): Promise<HighlightSyncSummary> {
  const summary: HighlightSyncSummary = {
    fetched: 0,
    matched: 0,
    persisted: 0,
  };

  const rssVideos = await fetchYouTubeCs2Highlights();
  summary.fetched = rssVideos.length;
  if (rssVideos.length === 0) {
    return summary;
  }

  const [finishedMatchesRes, teamsRes] = await Promise.all([
    supabase
      .from("matches")
      .select("id,slug,team_a_id,team_b_id,scheduled_at")
      .eq("status", "finished")
      .order("scheduled_at", { ascending: false })
      .limit(120),
    supabase.from("teams").select("id,name,acronym,slug").limit(300),
  ]);

  if (finishedMatchesRes.error || teamsRes.error) {
    throw new Error(
      finishedMatchesRes.error?.message ??
        teamsRes.error?.message ??
        "Failed to query finished matches for highlights",
    );
  }

  const finishedMatches = finishedMatchesRes.data ?? [];
  if (finishedMatches.length === 0) {
    return summary;
  }

  const teamById = new Map<
    string,
    { name: string; acronym: string; slug: string }
  >();
  for (const t of teamsRes.data ?? []) {
    teamById.set(String(t.id), {
      name: String(t.name ?? ""),
      acronym: String(t.acronym ?? ""),
      slug: String(t.slug ?? ""),
    });
  }

  // Deduplicate by videoId so each YouTube highlight video attaches to the closest matching match
  const bestCandidateByVideoId = new Map<string, HighlightPersistCandidate>();

  for (const m of finishedMatches) {
    const teamAId = typeof m.team_a_id === "string" ? m.team_a_id : null;
    const teamBId = typeof m.team_b_id === "string" ? m.team_b_id : null;
    if (!teamAId || !teamBId) continue;

    const teamA = teamById.get(teamAId);
    const teamB = teamById.get(teamBId);
    if (!teamA || !teamB) continue;

    const scheduledAt =
      typeof m.scheduled_at === "string" ? m.scheduled_at : null;
    const matchedVideos = findHighlightsForMatch(
      rssVideos,
      teamA,
      teamB,
      scheduledAt,
    );
    if (matchedVideos.length === 0) continue;

    const matchId = String(m.id);
    const matchSlug = typeof m.slug === "string" ? m.slug : null;
    const scheduledAtMs = scheduledAt ? Date.parse(scheduledAt) || 0 : 0;

    for (const video of matchedVideos) {
      const embedUrl = `https://www.youtube-nocookie.com/embed/${video.videoId}`;
      const candidate: HighlightPersistCandidate = {
        matchId,
        matchSlug,
        scheduledAtMs,
        video,
        embedUrl,
      };

      const existing = bestCandidateByVideoId.get(video.videoId);
      if (!existing) {
        bestCandidateByVideoId.set(video.videoId, candidate);
      } else {
        const publishedMs = Date.parse(video.publishedAt) || 0;
        const currentDiff = Math.abs(publishedMs - existing.scheduledAtMs);
        const nextDiff = Math.abs(publishedMs - scheduledAtMs);
        if (nextDiff < currentDiff) {
          bestCandidateByVideoId.set(video.videoId, candidate);
        }
      }
    }
  }

  const allCandidates = Array.from(bestCandidateByVideoId.values());
  summary.matched = allCandidates.length;
  if (allCandidates.length === 0) {
    return summary;
  }

  // Skip highlights already persisted in match_streams by embed_url
  const candidateEmbedUrls = allCandidates.map((c) => c.embedUrl);
  const { data: existingStreams, error: existingErr } = await supabase
    .from("match_streams")
    .select("match_id,embed_url")
    .in("embed_url", candidateEmbedUrls);

  if (existingErr) {
    throw new Error(
      `Check existing highlight streams failed: ${existingErr.message}`,
    );
  }

  const existingEmbedUrls = new Set<string>(
    (existingStreams ?? [])
      .map((row) => (typeof row.embed_url === "string" ? row.embed_url : ""))
      .filter(Boolean),
  );

  const newCandidates = allCandidates.filter(
    (c) => !existingEmbedUrls.has(c.embedUrl),
  );
  if (newCandidates.length === 0) {
    return summary;
  }

  // Resolve existing YouTube caster rows first so we never overwrite pre-seeded casters
  const channelIds = Array.from(
    new Set(newCandidates.map((c) => c.video.channelId)),
  );
  const { data: existingCasters, error: existingCasterErr } = await supabase
    .from("casters")
    .select("id,channel_id")
    .eq("platform", "youtube")
    .in("channel_id", channelIds);

  if (existingCasterErr) {
    throw new Error(
      `Query YouTube highlight casters failed: ${existingCasterErr.message}`,
    );
  }

  const casterIdByChannelId = new Map<string, string>();
  for (const row of existingCasters ?? []) {
    if (typeof row.channel_id === "string") {
      casterIdByChannelId.set(row.channel_id, String(row.id));
    }
  }

  const missingCastersMap = new Map<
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

  for (const c of newCandidates) {
    const channelId = c.video.channelId;
    if (casterIdByChannelId.has(channelId) || missingCastersMap.has(channelId)) {
      continue;
    }

    const isCustom = Boolean(c.video.isCustomChannel);
    const isVietnamese =
      isCustom || channelId === FIVE_HUNDRED_BROS_CHANNEL_ID;
    const slugPrefix = isCustom ? "yt-custom-hl" : "yt-hl";

    missingCastersMap.set(channelId, {
      name: c.video.channelName,
      slug: `${slugPrefix}-${channelId.toLowerCase()}`,
      platform: "youtube",
      language: isVietnamese ? "vi" : "en",
      channel_id: channelId,
      channel_handle: null,
      channel_url: `https://www.youtube.com/channel/${channelId}`,
      is_official: !isCustom && channelId !== FIVE_HUNDRED_BROS_CHANNEL_ID,
      is_active: true,
      priority: isCustom ? 1 : 20,
    });
  }

  if (missingCastersMap.size > 0) {
    const { data: upsertedCasters, error: upsertCasterErr } = await supabase
      .from("casters")
      .upsert(Array.from(missingCastersMap.values()), {
        onConflict: "platform,channel_id",
      })
      .select("id,channel_id");

    if (upsertCasterErr) {
      throw new Error(
        `Upsert highlight casters failed: ${upsertCasterErr.message}`,
      );
    }

    for (const row of upsertedCasters ?? []) {
      if (typeof row.channel_id === "string") {
        casterIdByChannelId.set(row.channel_id, String(row.id));
      }
    }
  }

  const nowIso = new Date().toISOString();
  const rowsByExternalId = new Map<
    string,
    {
      match_id: string;
      caster_id: string;
      platform: "youtube";
      external_stream_id: string;
      title: string;
      stream_url: string;
      embed_url: string;
      is_embeddable: boolean;
      status: "ended";
      viewer_count: number;
      started_at: string;
      match_confidence: number;
      last_checked_at: string;
    }
  >();

  for (const c of newCandidates) {
    const casterId = casterIdByChannelId.get(c.video.channelId);
    if (!casterId) continue;

    const externalStreamId = c.video.isCustomChannel
      ? `hl:custom:${c.video.videoId}`
      : `hl:${c.video.videoId}`;

    if (rowsByExternalId.has(externalStreamId)) continue;

    rowsByExternalId.set(externalStreamId, {
      match_id: c.matchId,
      caster_id: casterId,
      platform: "youtube",
      external_stream_id: externalStreamId,
      title: c.video.title,
      stream_url: c.video.videoUrl,
      embed_url: c.embedUrl,
      is_embeddable: true,
      status: "ended",
      viewer_count: 0,
      started_at: c.video.publishedAt,
      match_confidence: 1.0,
      last_checked_at: nowIso,
    });

    invalidatedMatchIds.push(CACHE_KEYS.matchById(c.matchId));
    if (c.matchSlug) {
      invalidatedMatchIds.push(CACHE_KEYS.matchById(c.matchSlug));
    }
  }

  const highlightStreamRows = Array.from(rowsByExternalId.values());
  if (highlightStreamRows.length > 0) {
    const { error: upsertHighlightErr } = await supabase
      .from("match_streams")
      .upsert(highlightStreamRows, {
        onConflict: "platform,external_stream_id",
      });

    if (upsertHighlightErr) {
      throw new Error(
        `Upsert highlight match_streams failed: ${upsertHighlightErr.message}`,
      );
    }

    summary.persisted = highlightStreamRows.length;
  }

  return summary;
}

async function handleSyncMatches(request: Request): Promise<NextResponse> {
  const authError = verifyCronAuthorization(request);
  if (authError) return authError;

  const pandaScoreToken = getPandaScoreApiToken();
  if (!pandaScoreToken) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "PANDASCORE_API_TOKEN (or PANDASCORE_API_KEY) is not configured.",
      },
      { status: 500 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Supabase Admin credentials (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) are not configured.",
      },
      { status: 500 },
    );
  }

  try {
    const bundle = await fetchAndNormalizePandaScoreMatches(pandaScoreToken);
    const supabase = getSupabaseAdminClient();

    // 1. Upsert Tournaments
    const tournamentUuidByPsId = new Map<number, string>();
    if (bundle.tournaments.length > 0) {
      const { data: upsertedTournaments, error } = await supabase
        .from("tournaments")
        .upsert(bundle.tournaments, { onConflict: "pandascore_id" })
        .select("id,pandascore_id");

      if (error) {
        throw new Error(`Upsert tournaments failed: ${error.message}`);
      }
      for (const row of upsertedTournaments ?? []) {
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

    // 3. Graceful BO3.gg Enrichment (never fails PandaScore sync)
    const bo3Summary: Bo3EnrichmentSummary = {
      enabled: isBo3EnrichmentEnabled(),
      fetched: 0,
      enriched: 0,
    };
    let matchesToUpsert = bundle.matches;
    if (bo3Summary.enabled && bundle.matches.length > 0) {
      try {
        const bo3Matches = await fetchBo3EnrichmentMatches();
        bo3Summary.fetched = bo3Matches.length;
        const enriched = enrichPandaScoreMatchesWithBo3(
          bundle.matches,
          bundle.teams,
          bo3Matches,
        );
        matchesToUpsert = enriched.matches;
        bo3Summary.enriched = enriched.enrichedCount;
      } catch (bo3Err) {
        console.warn("[cron/sync-matches] BO3.gg enrichment skipped:", bo3Err);
      }
    }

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

    // 4. Upsert Official Casters & Match Streams from streams_list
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

      const nowIso = new Date().toISOString();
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

    // 5. Clean up legacy/ineligible tournaments & matches (e.g., ESL Challenger / Tier C)
    const cleanedUp = { tournaments: 0, matches: 0 };
    const filterTiers = getPandaScoreFilterTiers();
    if (
      filterTiers !== "all" &&
      bundle.tournaments.length > 0 &&
      matchRows.length > 0
    ) {
      const { data: existingTours, error: existingTourErr } = await supabase
        .from("tournaments")
        .select("id,slug,name,short_name,organizer,tier,pandascore_id")
        .not("pandascore_id", "is", null);

      if (existingTourErr) {
        console.warn(
          "[cron/sync-matches] Skip cleanup (query tournaments failed):",
          existingTourErr.message,
        );
      } else {
        const ineligibleTournamentIds = (existingTours ?? [])
          .filter(
            (t) =>
              !isEligibleTournamentRecord(
                {
                  tier: typeof t.tier === "string" ? t.tier : null,
                  labels: [
                    typeof t.name === "string" ? t.name : null,
                    typeof t.short_name === "string" ? t.short_name : null,
                    typeof t.organizer === "string" ? t.organizer : null,
                    typeof t.slug === "string" ? t.slug : null,
                  ],
                },
                filterTiers,
              ),
          )
          .map((t) => String(t.id));

        if (ineligibleTournamentIds.length > 0) {
          const { data: staleMatches, error: deleteMatchErr } = await supabase
            .from("matches")
            .delete()
            .in("tournament_id", ineligibleTournamentIds)
            .select("id");

          if (deleteMatchErr) {
            console.warn(
              "[cron/sync-matches] Delete ineligible matches warning:",
              deleteMatchErr.message,
            );
          } else {
            cleanedUp.matches = staleMatches?.length ?? 0;
          }

          const { error: deleteTourErr } = await supabase
            .from("tournaments")
            .delete()
            .in("id", ineligibleTournamentIds);

          if (deleteTourErr) {
            console.warn(
              "[cron/sync-matches] Delete ineligible tournaments warning:",
              deleteTourErr.message,
            );
          } else {
            cleanedUp.tournaments = ineligibleTournamentIds.length;
          }
        }
      }
    }

    // 6. Sync YouTube RSS Live Streams (PGL, ESL, BLAST, 500Bros — zero API key!)
    let youtubeLiveSummary: YouTubeRssLiveSyncSummary = {
      fetched: 0,
      matched: 0,
      persisted: 0,
    };
    try {
      youtubeLiveSummary = await syncYouTubeRssLiveStreams(
        supabase,
        invalidatedMatchIds,
      );
    } catch (ytLiveErr) {
      console.warn(
        "[cron/sync-matches] YouTube RSS live stream sync skipped:",
        ytLiveErr,
      );
    }

    // 7. Sync & Persist YouTube Highlights for finished matches (graceful: never fails match sync)
    let highlightSummary: HighlightSyncSummary = {
      fetched: 0,
      matched: 0,
      persisted: 0,
    };
    try {
      highlightSummary = await syncFinishedMatchHighlights(
        supabase,
        invalidatedMatchIds,
      );
    } catch (highlightErr) {
      console.warn(
        "[cron/sync-matches] Highlight persistence skipped:",
        highlightErr,
      );
    }

    // 8. Invalidate hot Redis cache & Next.js ISR Full Route Cache
    await cacheDelete(
      CACHE_KEYS.matchesAll,
      CACHE_KEYS.standings,
      CACHE_KEYS.playoffs,
      ...Array.from(new Set(invalidatedMatchIds)),
    );
    revalidatePath("/", "layout");
    revalidatePath("/standings");

    return NextResponse.json({
      ok: true,
      filter: bundle.filter,
      bo3Enrichment: bo3Summary,
      youtubeLiveStreams: youtubeLiveSummary,
      highlights: highlightSummary,
      cleanedUp,
      synced: {
        tournaments: bundle.tournaments.length,
        teams: bundle.teams.length,
        matches: matchRows.length,
        streams: syncedStreamsCount + youtubeLiveSummary.persisted,
        highlights: highlightSummary.persisted,
      },
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[cron/sync-matches] Failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unknown sync error",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handleSyncMatches(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handleSyncMatches(request);
}
