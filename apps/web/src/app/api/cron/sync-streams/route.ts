import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { scanTwitchCasters, type ScannedStream } from "@/lib/adapters/twitch";
import { scanYouTubeCasters } from "@/lib/adapters/youtube";
import { verifyCronAuthorization } from "@/lib/cron-auth";
import { syncYouTubeRssLiveStreams } from "@/lib/live-sync";
import { CACHE_KEYS, cacheDelete } from "@/lib/redis";
import { matchStreamToMatch, type MatchCandidate } from "@/lib/stream-matcher";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import type { Caster, Match, Team } from "@/types/database";

export const dynamic = "force-dynamic";

async function handleSyncStreams(request: Request): Promise<NextResponse> {
  const authError = verifyCronAuthorization(request);
  if (authError) return authError;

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

  const twitchClientId = process.env.TWITCH_CLIENT_ID?.trim();
  const twitchClientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
  const youtubeApiKey = process.env.YOUTUBE_API_KEY?.trim();

  try {
    const supabase = getSupabaseAdminClient();

    // 1. Load active casters + live/scheduled matches + teams in parallel
    const [castersRes, matchesRes, teamsRes] = await Promise.all([
      supabase
        .from("casters")
        .select(
          "id,name,slug,platform,language,channel_id,channel_handle,channel_url,youtube_uploads_playlist_id,avatar_url,is_official,is_active,priority,created_at,updated_at",
        )
        .eq("is_active", true),
      supabase
        .from("matches")
        .select(
          "id,tournament_id,team_a_id,team_b_id,winner_id,slug,stage,round_label,swiss_record,best_of,status,scheduled_at,started_at,finished_at,team_a_score,team_b_score,map_scores,is_featured,pandascore_id,created_at,updated_at",
        )
        .in("status", ["live", "scheduled"])
        .order("scheduled_at", { ascending: true })
        .limit(50),
      supabase
        .from("teams")
        .select(
          "id,slug,name,acronym,country_code,region,logo_url,pandascore_id,liquipedia_slug,created_at,updated_at",
        )
        .limit(100),
    ]);

    if (castersRes.error) {
      throw new Error(`Load casters failed: ${castersRes.error.message}`);
    }
    if (matchesRes.error) {
      throw new Error(`Load matches failed: ${matchesRes.error.message}`);
    }
    if (teamsRes.error) {
      throw new Error(`Load teams failed: ${teamsRes.error.message}`);
    }

    const casters = (castersRes.data ?? []) as Caster[];
    const matches = (matchesRes.data ?? []) as Match[];
    const teams = (teamsRes.data ?? []) as Team[];

    const teamById = new Map<string, Team>(teams.map((t) => [t.id, t]));
    const candidates: MatchCandidate[] = matches.map((match) => ({
      match,
      teamA: match.team_a_id ? (teamById.get(match.team_a_id) ?? null) : null,
      teamB: match.team_b_id ? (teamById.get(match.team_b_id) ?? null) : null,
    }));

    // 2. Scan Twitch Helix & YouTube (strict 2-unit quota combo) in parallel
    const scannedPlatforms: Array<"twitch" | "youtube"> = [];
    const scanPromises: Array<Promise<ScannedStream[]>> = [];

    if (twitchClientId && twitchClientSecret) {
      scannedPlatforms.push("twitch");
      scanPromises.push(
        scanTwitchCasters(casters, twitchClientId, twitchClientSecret),
      );
    }

    if (youtubeApiKey) {
      scannedPlatforms.push("youtube");
      scanPromises.push(scanYouTubeCasters(casters, youtubeApiKey));
    }

    const scanResults = await Promise.all(scanPromises);
    const discoveredStreams = scanResults.flat();

    // 3. Auto-match each stream title to the right match_id
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const activeKeys = new Set<string>();
    const affectedMatchIds = new Set<string>();

    const upsertRows = discoveredStreams.map((stream) => {
      const matched = matchStreamToMatch(stream.title, candidates, nowMs);
      if (matched.matchId) {
        affectedMatchIds.add(matched.matchId);
      }
      activeKeys.add(`${stream.platform}:${stream.external_stream_id}`);

      return {
        match_id: matched.matchId,
        caster_id: stream.caster_id,
        platform: stream.platform,
        external_stream_id: stream.external_stream_id,
        title: stream.title,
        stream_url: stream.stream_url,
        embed_url: stream.embed_url,
        is_embeddable: stream.is_embeddable,
        status: stream.status,
        viewer_count: stream.viewer_count,
        scheduled_start_at: stream.scheduled_start_at,
        started_at: stream.started_at,
        match_confidence: matched.matchId ? matched.confidence : 0,
        last_checked_at: nowIso,
      };
    });

    if (upsertRows.length > 0) {
      const { error: upsertError } = await supabase
        .from("match_streams")
        .upsert(upsertRows, { onConflict: "platform,external_stream_id" });

      if (upsertError) {
        throw new Error(
          `Upsert match_streams failed: ${upsertError.message}`,
        );
      }
    }

    // 4. Mark stale streams from scanned platforms/casters as ended
    const scannedCasterIds = casters
      .filter((c) =>
        scannedPlatforms.includes(c.platform as "twitch" | "youtube"),
      )
      .map((c) => c.id);

    let markedEndedCount = 0;
    if (scannedCasterIds.length > 0) {
      const { data: existingActive, error: existingErr } = await supabase
        .from("match_streams")
        .select("id,platform,external_stream_id,match_id")
        .in("caster_id", scannedCasterIds)
        .in("status", ["live", "upcoming"]);

      if (existingErr) {
        throw new Error(
          `Query active streams failed: ${existingErr.message}`,
        );
      }

      const staleIds: string[] = [];
      for (const row of existingActive ?? []) {
        const key = `${String(row.platform)}:${String(row.external_stream_id)}`;
        if (!activeKeys.has(key)) {
          staleIds.push(String(row.id));
          if (typeof row.match_id === "string") {
            affectedMatchIds.add(row.match_id);
          }
        }
      }

      if (staleIds.length > 0) {
        const { error: endErr } = await supabase
          .from("match_streams")
          .update({
            status: "ended",
            viewer_count: 0,
            last_checked_at: nowIso,
          })
          .in("id", staleIds);

        if (endErr) {
          throw new Error(`Mark ended streams failed: ${endErr.message}`);
        }
        markedEndedCount = staleIds.length;
      }
    }

    // 5. Always run zero-API-key YouTube RSS live stream scanner (PGL, ESL, BLAST, 500Bros)
    const rssInvalidatedKeys: string[] = [];
    const youtubeRss = await syncYouTubeRssLiveStreams(
      supabase,
      rssInvalidatedKeys,
    );

    // 6. Invalidate Redis caches & Next.js ISR Full Route Cache
    const keysToInvalidate = [
      CACHE_KEYS.matchesAll,
      ...Array.from(affectedMatchIds).map((id) => CACHE_KEYS.matchById(id)),
      ...rssInvalidatedKeys,
    ];
    await cacheDelete(...Array.from(new Set(keysToInvalidate)));
    revalidatePath("/", "layout");

    return NextResponse.json({
      ok: true,
      platformsScanned: [...scannedPlatforms, "youtube-rss"],
      castersChecked: scannedCasterIds.length,
      streamsUpserted: upsertRows.length + youtubeRss.persisted,
      streamsMatchedToMatch:
        upsertRows.filter((r) => r.match_id !== null).length +
        youtubeRss.matched,
      youtubeRss,
      streamsMarkedEnded: markedEndedCount,
      syncedAt: nowIso,
    });
  } catch (err) {
    console.error("[cron/sync-streams] Failed:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unknown stream sync error",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handleSyncStreams(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handleSyncStreams(request);
}
