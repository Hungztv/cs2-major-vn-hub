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
import { verifyCronAuthorization } from "@/lib/cron-auth";
import { CACHE_KEYS, cacheDelete } from "@/lib/redis";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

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

    // 6. Invalidate hot Redis cache & Next.js ISR Full Route Cache
    await cacheDelete(
      CACHE_KEYS.matchesAll,
      CACHE_KEYS.standings,
      CACHE_KEYS.playoffs,
      ...invalidatedMatchIds,
    );
    revalidatePath("/", "layout");
    revalidatePath("/standings");

    return NextResponse.json({
      ok: true,
      filter: bundle.filter,
      bo3Enrichment: bo3Summary,
      cleanedUp,
      synced: {
        tournaments: bundle.tournaments.length,
        teams: bundle.teams.length,
        matches: matchRows.length,
        streams: syncedStreamsCount,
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
