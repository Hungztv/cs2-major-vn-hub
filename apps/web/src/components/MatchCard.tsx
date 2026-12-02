"use client";

import Link from "next/link";
import { Clock, Eye, EyeOff, Play, RotateCcw, Tv } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import {
  formatCountdown,
  formatMapName,
  formatVnMatchSchedule,
  formatViewerCount,
} from "@/lib/format-time";
import type { MatchWithRelations } from "@/types/database";

interface MatchCardProps {
  match: MatchWithRelations;
  nowMs: number | null;
}

function getStakesStyle(roundLabel: string | null): string {
  if (!roundLabel) {
    return "border-border-subtle bg-bg-elevated/70 text-text-secondary";
  }
  const lower = roundLabel.toLowerCase();
  if (lower.includes("sinh tử") || lower.includes("elimination")) {
    return "border-status-eliminated/35 bg-status-eliminated/12 text-status-eliminated";
  }
  if (
    lower.includes("đi tiếp") ||
    lower.includes("3-0") ||
    lower.includes("chung kết") ||
    lower.includes("grand final")
  ) {
    return "border-status-qualified/35 bg-status-qualified/12 text-status-qualified";
  }
  return "border-border-subtle bg-bg-elevated/70 text-text-secondary";
}

export function MatchCard({ match, nowMs }: MatchCardProps) {
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();

  const isLive = match.status === "live";
  const isFinished = match.status === "finished";
  const isScheduled = match.status === "scheduled";

  const hasScore = isLive || isFinished;
  const hideResult = hasScore && shouldHide(match.id);
  const revealedLocally = isSpoilerFree && isLocallyRevealed(match.id);

  const referenceDate = nowMs !== null ? new Date(nowMs) : undefined;
  const vnTimeLabel = formatVnMatchSchedule(match.scheduled_at, referenceDate);
  const countdown =
    isScheduled && nowMs !== null
      ? formatCountdown(match.scheduled_at, nowMs)
      : null;

  const teamAWon =
    !hideResult && isFinished && match.winner_id === match.team_a_id;
  const teamBWon =
    !hideResult && isFinished && match.winner_id === match.team_b_id;

  const vnLiveStreams = match.streams.filter(
    (s) => s.caster.language === "vi" && s.status !== "ended",
  );
  const totalLiveViewers = isLive
    ? match.streams.reduce(
        (sum, s) => sum + (s.status === "live" ? s.viewer_count : 0),
        0,
      )
    : 0;

  const tournamentLabel = match.tournament.short_name || match.tournament.name;
  const stageContext = match.round_label
    ? match.round_label
    : match.swiss_record
      ? `Swiss ${match.swiss_record}`
      : match.stage === "playoffs"
        ? "Playoffs"
        : match.stage === "elimination"
          ? "Vòng Swiss"
          : match.stage === "opening"
            ? "Opening Stage"
            : null;

  const leftRailClass = isLive
    ? "border-l-[3px] border-l-status-live"
    : match.is_featured && isScheduled
      ? "border-l-[3px] border-l-cs2-t"
      : "border-l-[3px] border-l-border-subtle";

  return (
    <article
      className={`cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface transition-colors hover:border-border-strong ${leftRailClass}`}
    >
      {/* Top Meta Strip: Tournament + Round + BOx | Live / BLV VN */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/80 bg-bg-elevated/35 px-3.5 py-2 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          {isLive ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded bg-status-live/15 px-2 py-0.5 font-mono text-[11px] font-bold text-status-live">
              <span className="animate-live-beacon h-2 w-2 rounded-full bg-status-live" />
              LIVE
            </span>
          ) : null}

          <span className="max-w-[200px] truncate text-xs font-bold text-text-primary sm:max-w-none">
            {tournamentLabel}
          </span>

          {stageContext ? (
            <>
              <span className="text-text-muted" aria-hidden="true">
                ·
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getStakesStyle(stageContext)}`}
              >
                {stageContext}
              </span>
            </>
          ) : null}

          {match.swiss_record && match.round_label ? (
            <span className="hidden rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary tabular-nums sm:inline">
              {match.swiss_record}
            </span>
          ) : null}

          <span className="rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[11px] font-bold text-text-secondary">
            BO{match.best_of}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isFinished ? (
            <span className="font-mono text-[11px] text-text-muted tabular-nums">
              {vnTimeLabel}
            </span>
          ) : null}
          {vnLiveStreams.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-cs2-ct/15 px-2 py-0.5 text-[11px] font-semibold text-cs2-ct">
              <Tv className="h-3 w-3" aria-hidden="true" />
              <span>BLV VN</span>
            </span>
          ) : null}
          {totalLiveViewers > 0 ? (
            <span className="hidden font-mono text-[11px] text-text-muted tabular-nums sm:inline">
              {formatViewerCount(totalLiveViewers)} xem
            </span>
          ) : null}
        </div>
      </div>

      {/* Main 1-Second Scannable Scoreboard Core */}
      <div className="px-3.5 py-3.5 sm:px-5 sm:py-4">
        <div className="grid grid-cols-[1fr_minmax(96px,auto)_1fr] items-center gap-2.5 sm:gap-5">
          {/* Team A */}
          {match.team_a ? (
            <Link
              href={`/teams/${match.team_a.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-end gap-2.5 rounded-lg py-0.5 text-right transition-colors sm:gap-3.5"
            >
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-extrabold transition-colors group-hover/team:text-cs2-t sm:text-base ${
                    teamBWon ? "text-text-muted" : "text-text-primary"
                  }`}
                >
                  <span className="sm:hidden">{match.team_a.acronym}</span>
                  <span className="hidden sm:inline">{match.team_a.name}</span>
                </p>
                <p className="hidden font-mono text-[11px] font-medium text-text-muted sm:block">
                  {match.team_a.acronym}
                </p>
              </div>
              <TeamLogo team={match.team_a} size="md" />
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-end gap-2.5 text-right sm:gap-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-text-muted sm:text-base">
                  <span className="sm:hidden">TBD</span>
                  <span className="hidden sm:inline">Chưa xác định</span>
                </p>
                <p className="hidden font-mono text-[11px] font-medium text-text-muted sm:block">
                  TBD
                </p>
              </div>
              <TeamLogo team={null} size="md" />
            </div>
          )}

          {/* Center Score / Kickoff Column */}
          <div className="flex flex-col items-center justify-center text-center">
            {hasScore ? (
              hideResult ? (
                <div className="flex flex-col items-center gap-1">
                  <div
                    className="flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono text-base font-bold text-text-muted select-none sm:text-lg"
                    aria-label="Tỷ số đang được ẩn bởi Chống Spoiler"
                  >
                    <span className="blur-[5px]">0</span>
                    <span>:</span>
                    <span className="blur-[5px]">0</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLocalReveal(match.id)}
                    className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-semibold text-cs2-t transition-colors hover:bg-cs2-t/15"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Hiện tỷ số</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`flex items-center gap-2 rounded-lg border px-3.5 py-1 font-mono text-lg font-extrabold tabular-nums sm:px-4 sm:text-xl ${
                      isLive
                        ? "border-status-live/45 bg-status-live/10"
                        : "border-border-subtle bg-bg-primary"
                    }`}
                  >
                    <span
                      className={
                        teamAWon
                          ? "text-status-qualified"
                          : isLive
                            ? "text-text-primary"
                            : "text-text-secondary"
                      }
                    >
                      {match.team_a_score}
                    </span>
                    <span className="text-text-muted">-</span>
                    <span
                      className={
                        teamBWon
                          ? "text-status-qualified"
                          : isLive
                            ? "text-text-primary"
                            : "text-text-secondary"
                      }
                    >
                      {match.team_b_score}
                    </span>
                  </div>
                  {revealedLocally ? (
                    <button
                      type="button"
                      onClick={() => toggleLocalReveal(match.id)}
                      className="inline-flex min-h-[24px] cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] text-text-muted hover:text-text-primary"
                    >
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      <span>Ẩn lại</span>
                    </button>
                  ) : null}
                </div>
              )
            ) : (
              <div className="flex flex-col items-center gap-1">
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1 font-mono text-xs font-bold text-text-primary tabular-nums sm:px-3 sm:text-sm">
                  <Clock
                    className="h-3.5 w-3.5 shrink-0 text-cs2-t"
                    aria-hidden="true"
                  />
                  <span>{vnTimeLabel}</span>
                </div>
                {countdown ? (
                  <span className="rounded bg-cs2-t/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
                    {countdown}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-text-muted">
                    GMT+7
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Team B */}
          {match.team_b ? (
            <Link
              href={`/teams/${match.team_b.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-start gap-2.5 rounded-lg py-0.5 text-left transition-colors sm:gap-3.5"
            >
              <TeamLogo team={match.team_b} size="md" />
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-extrabold transition-colors group-hover/team:text-cs2-t sm:text-base ${
                    teamAWon ? "text-text-muted" : "text-text-primary"
                  }`}
                >
                  <span className="sm:hidden">{match.team_b.acronym}</span>
                  <span className="hidden sm:inline">{match.team_b.name}</span>
                </p>
                <p className="hidden font-mono text-[11px] font-medium text-text-muted sm:block">
                  {match.team_b.acronym}
                </p>
              </div>
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-start gap-2.5 text-left sm:gap-3.5">
              <TeamLogo team={null} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-text-muted sm:text-base">
                  <span className="sm:hidden">TBD</span>
                  <span className="hidden sm:inline">Chưa xác định</span>
                </p>
                <p className="hidden font-mono text-[11px] font-medium text-text-muted sm:block">
                  TBD
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Slim Bottom Strip: Map Chips + Watch CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/80 bg-bg-primary/45 px-3.5 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {match.map_scores.length > 0 ? (
            hideResult ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-2 py-0.5 text-xs text-text-muted select-none">
                <EyeOff className="h-3 w-3 text-cs2-t" aria-hidden="true" />
                <span>Đã ẩn {match.map_scores.length} map</span>
              </span>
            ) : (
              match.map_scores.map((m) => (
                <span
                  key={m.map_number}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                    m.status === "live"
                      ? "border-status-live/45 bg-status-live/10 text-text-primary"
                      : "border-border-subtle bg-bg-surface text-text-secondary"
                  }`}
                >
                  <span className="font-sans text-text-muted">
                    {formatMapName(m.map_name)}
                  </span>
                  {m.status === "scheduled" ? (
                    <span className="text-text-muted">—</span>
                  ) : (
                    <span className="font-bold text-text-primary">
                      {m.team_a_rounds}-{m.team_b_rounds}
                    </span>
                  )}
                </span>
              ))
            )
          ) : (
            <span className="text-xs text-text-muted">
              {isScheduled
                ? "Veto map công bố trước giờ đấu"
                : "Chi tiết map đang cập nhật"}
            </span>
          )}
        </div>

        <Link
          href={`/matches/${match.id}`}
          className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors sm:text-sm ${
            isLive
              ? "bg-cs2-t text-cs2-t-fg hover:opacity-90"
              : isScheduled
                ? "border border-cs2-ct/45 bg-cs2-ct/12 text-cs2-ct hover:bg-cs2-ct/20"
                : "border border-border-subtle bg-bg-elevated text-text-primary hover:border-border-strong"
          }`}
        >
          {isFinished ? (
            <>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Xem lại</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{isLive ? "Xem ngay" : "Phòng xem"}</span>
            </>
          )}
        </Link>
      </div>
    </article>
  );
}
