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
    return "border-border-subtle bg-bg-elevated/60 text-text-secondary";
  }
  const lower = roundLabel.toLowerCase();
  if (lower.includes("sinh tử")) {
    return "border-status-eliminated/40 bg-status-eliminated/12 text-red-300";
  }
  if (lower.includes("đi tiếp") || lower.includes("3-0")) {
    return "border-status-qualified/40 bg-status-qualified/12 text-emerald-300";
  }
  return "border-border-subtle bg-bg-elevated/60 text-text-secondary";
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

  const leftRailClass = isLive
    ? "border-l-[3px] border-l-status-live"
    : match.is_featured && isScheduled
      ? "border-l-[3px] border-l-cs2-t"
      : "border-l-[3px] border-l-border-subtle";

  return (
    <article
      className={`rounded-lg border border-border-subtle bg-bg-surface transition-colors hover:border-[#394254] ${leftRailClass}`}
    >
      {/* Top Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/80 px-3.5 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded bg-status-live/15 px-2 py-0.5 font-mono text-xs font-bold text-status-live">
              <span className="animate-live-beacon h-2 w-2 rounded-full bg-status-live" />
              LIVE
            </span>
          ) : isScheduled ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-text-primary tabular-nums">
              <Clock className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
              <span>{vnTimeLabel}</span>
              <span className="text-[10px] font-normal text-text-muted">
                GMT+7
              </span>
            </span>
          ) : (
            <span className="font-mono text-xs text-text-secondary tabular-nums">
              Kết thúc · {vnTimeLabel}
            </span>
          )}

          {countdown ? (
            <span className="rounded bg-cs2-t/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-cs2-t tabular-nums">
              {countdown}
            </span>
          ) : null}

          <span className="rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-text-secondary">
            BO{match.best_of}
          </span>

          {match.swiss_record ? (
            <span className="rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-secondary tabular-nums">
              Nhánh {match.swiss_record}
            </span>
          ) : null}

          {match.round_label ? (
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getStakesStyle(match.round_label)}`}
            >
              {match.round_label}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {vnLiveStreams.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-cs2-ct/15 px-2 py-0.5 text-[11px] font-semibold text-cs2-ct">
              <Tv className="h-3 w-3" aria-hidden="true" />
              <span>BLV VN</span>
            </span>
          ) : null}
          {totalLiveViewers > 0 ? (
            <span className="hidden font-mono text-[11px] text-text-muted tabular-nums sm:inline">
              {formatViewerCount(totalLiveViewers)} đang xem
            </span>
          ) : null}
        </div>
      </div>

      {/* Main Scoreboard Body */}
      <div className="px-3.5 py-4 sm:px-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          {/* Team A */}
          <div className="flex min-w-0 items-center justify-end gap-2.5 text-right sm:gap-3">
            <div className="min-w-0">
              <p
                className={`truncate text-sm font-bold sm:text-base ${
                  teamBWon ? "text-text-secondary" : "text-text-primary"
                }`}
              >
                <span className="sm:hidden">
                  {match.team_a?.acronym ?? "TBD"}
                </span>
                <span className="hidden sm:inline">
                  {match.team_a?.name ?? "Chưa xác định"}
                </span>
              </p>
              <p className="hidden text-xs text-text-muted sm:block">
                {match.team_a?.acronym ?? "TBD"}
              </p>
            </div>
            <TeamLogo team={match.team_a} size="md" />
          </div>

          {/* Center Score / VS Column */}
          <div className="flex flex-col items-center justify-center px-1 sm:px-3">
            {hasScore ? (
              hideResult ? (
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="flex items-center gap-2 rounded-md border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono text-base font-bold text-text-muted select-none sm:text-lg"
                    aria-label="Tỷ số đang được ẩn bởi Chống Spoiler"
                  >
                    <span className="blur-[5px]">0</span>
                    <span>:</span>
                    <span className="blur-[5px]">0</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLocalReveal(match.id)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-medium text-cs2-t transition-colors hover:bg-cs2-t/15"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hiện tỷ số</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-bg-primary px-3 py-1 font-mono text-lg font-bold tabular-nums sm:px-3.5 sm:text-xl">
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
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 text-[11px] text-text-muted hover:text-text-secondary"
                    >
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      <span>Ẩn lại</span>
                    </button>
                  ) : null}
                </div>
              )
            ) : (
              <span className="rounded-md border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono text-xs font-bold tracking-wider text-text-secondary">
                VS
              </span>
            )}
          </div>

          {/* Team B */}
          <div className="flex min-w-0 items-center justify-start gap-2.5 text-left sm:gap-3">
            <TeamLogo team={match.team_b} size="md" />
            <div className="min-w-0">
              <p
                className={`truncate text-sm font-bold sm:text-base ${
                  teamAWon ? "text-text-secondary" : "text-text-primary"
                }`}
              >
                <span className="sm:hidden">
                  {match.team_b?.acronym ?? "TBD"}
                </span>
                <span className="hidden sm:inline">
                  {match.team_b?.name ?? "Chưa xác định"}
                </span>
              </p>
              <p className="hidden text-xs text-text-muted sm:block">
                {match.team_b?.acronym ?? "TBD"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action & Map Scores Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border-subtle/80 bg-bg-primary/40 px-3.5 py-2.5 sm:px-4">
        {/* Map chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {match.map_scores.length > 0 ? (
            hideResult ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-2.5 py-1 text-xs text-text-muted select-none">
                <EyeOff className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
                <span>Đã ẩn chi tiết {match.map_scores.length} map</span>
              </span>
            ) : (
              match.map_scores.map((m) => (
                <span
                  key={m.map_number}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                    m.status === "live"
                      ? "border-status-live/50 bg-status-live/10 text-text-primary"
                      : "border-border-subtle bg-bg-surface text-text-secondary"
                  }`}
                >
                  <span className="font-sans text-text-muted">
                    {formatMapName(m.map_name)}
                  </span>
                  {m.status === "scheduled" ? (
                    <span className="text-text-muted">—</span>
                  ) : (
                    <span className="font-semibold text-text-primary">
                      {m.team_a_rounds}-{m.team_b_rounds}
                    </span>
                  )}
                </span>
              ))
            )
          ) : (
            <span className="text-xs text-text-muted">
              {isScheduled
                ? "Chưa công bố map thi đấu (veto trước giờ đấu)"
                : "Chi tiết map đang cập nhật"}
            </span>
          )}
        </div>

        {/* Watch CTA */}
        <Link
          href={`/matches/${match.id}`}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-4 text-xs font-bold transition-colors sm:min-h-[38px] sm:text-sm ${
            isLive
              ? "bg-cs2-t text-bg-primary hover:bg-[#f0b454]"
              : isScheduled
                ? "border border-cs2-ct/50 bg-cs2-ct/15 text-cs2-ct hover:bg-cs2-ct/25"
                : "border border-border-subtle bg-bg-elevated text-text-primary hover:border-text-muted"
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
