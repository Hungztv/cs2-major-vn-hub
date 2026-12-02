"use client";

import Link from "next/link";
import { Eye, EyeOff, Play, RotateCcw, Tv } from "lucide-react";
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
  const liveMap = isLive
    ? match.map_scores.find((m) => m.status === "live") ?? null
    : null;

  const tournamentLabel = match.tournament.short_name || match.tournament.name;

  const leftRailClass = isLive
    ? "border-l-[3px] border-l-status-live"
    : match.is_featured && isScheduled
      ? "border-l-[3px] border-l-cs2-t"
      : "border-l-[3px] border-l-transparent";

  const ctaClassName = isLive
    ? "bg-cs2-t text-cs2-t-fg hover:opacity-90"
    : isScheduled
      ? "border border-cs2-ct/45 bg-cs2-ct/12 text-cs2-ct hover:bg-cs2-ct/20"
      : "border border-border-subtle bg-bg-elevated text-text-primary hover:border-border-strong";

  const renderCtaContent = () =>
    isFinished ? (
      <>
        <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Xem lại</span>
      </>
    ) : (
      <>
        <Play className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
        <span>{isLive ? "Xem ngay" : "Phòng xem"}</span>
      </>
    );

  return (
    <article
      className={`group rounded-lg border border-border-subtle bg-bg-surface px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-bg-elevated/40 md:grid md:min-h-[66px] md:grid-cols-[124px_minmax(0,1fr)_248px] md:items-center md:gap-3 md:px-3.5 md:py-2 lg:grid-cols-[136px_minmax(0,1fr)_284px] ${leftRailClass}`}
    >
      {/* Mobile Compact Meta Bar (< md) */}
      <div className="mb-2 flex items-center justify-between gap-2 md:hidden">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
          {isLive ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-status-live/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-live">
              <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
              LIVE
            </span>
          ) : (
            <span className="shrink-0 font-mono font-bold text-text-primary tabular-nums">
              {vnTimeLabel}
            </span>
          )}

          {countdown ? (
            <span className="shrink-0 font-mono text-[10px] font-semibold text-cs2-t tabular-nums">
              {countdown}
            </span>
          ) : null}

          <span className="text-text-muted" aria-hidden="true">
            ·
          </span>

          <span className="truncate font-medium text-text-secondary">
            {tournamentLabel}
          </span>

          <span className="shrink-0 rounded border border-border-subtle bg-bg-primary px-1 py-0.5 font-mono text-[10px] font-bold text-text-secondary">
            BO{match.best_of}
          </span>
        </div>

        <Link
          href={`/matches/${match.id}`}
          className={`inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-md px-2 text-[11px] font-bold transition-colors ${ctaClassName}`}
        >
          {renderCtaContent()}
        </Link>
      </div>

      {/* Desktop Column 1: Time / LIVE / Countdown */}
      <div className="hidden min-w-0 flex-col items-start justify-center gap-0.5 md:flex">
        {isLive ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded bg-status-live/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-status-live">
                <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                LIVE
              </span>
              {vnLiveStreams.length > 0 ? (
                <span
                  className="inline-flex items-center gap-0.5 rounded bg-cs2-ct/15 px-1.5 py-0.5 text-[10px] font-bold text-cs2-ct"
                  title="Có bình luận viên Tiếng Việt"
                >
                  <Tv className="h-2.5 w-2.5" aria-hidden="true" />
                  VN
                </span>
              ) : null}
            </div>
            <span className="max-w-full truncate font-mono text-[11px] text-text-muted tabular-nums">
              {!hideResult && liveMap
                ? `${formatMapName(liveMap.map_name)} ${liveMap.team_a_rounds}-${liveMap.team_b_rounds}`
                : totalLiveViewers > 0
                  ? `${formatViewerCount(totalLiveViewers)} xem`
                  : vnTimeLabel}
            </span>
          </>
        ) : isScheduled ? (
          <>
            <span className="max-w-full truncate font-mono text-xs font-bold text-text-primary tabular-nums">
              {vnTimeLabel}
            </span>
            {countdown ? (
              <span className="max-w-full truncate font-mono text-[11px] font-semibold text-cs2-t tabular-nums">
                {countdown}
              </span>
            ) : (
              <span className="font-mono text-[10px] text-text-muted">
                GMT+7
              </span>
            )}
          </>
        ) : (
          <>
            <span className="max-w-full truncate font-mono text-xs font-medium text-text-secondary tabular-nums">
              {vnTimeLabel}
            </span>
            <span className="text-[11px] text-text-muted">Đã kết thúc</span>
          </>
        )}
      </div>

      {/* Column 2 (Center, strictly aligned across rows): Team A [Logo] — Score/vs — [Logo] Team B */}
      <div className="grid grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)] sm:gap-3">
        {/* Team A */}
        {match.team_a ? (
          <Link
            href={`/teams/${match.team_a.id}`}
            onClick={(e) => e.stopPropagation()}
            className="group/team flex min-w-0 items-center justify-end gap-2 text-right transition-colors sm:gap-2.5"
          >
            <span
              className={`truncate text-[13px] font-bold transition-colors group-hover/team:text-cs2-t sm:text-sm ${
                teamBWon ? "text-text-muted" : "text-text-primary"
              }`}
            >
              <span className="sm:hidden">{match.team_a.acronym}</span>
              <span className="hidden sm:inline">{match.team_a.name}</span>
            </span>
            <TeamLogo team={match.team_a} size="sm" />
          </Link>
        ) : (
          <div className="flex min-w-0 items-center justify-end gap-2 text-right sm:gap-2.5">
            <span className="truncate text-[13px] font-semibold text-text-muted sm:text-sm">
              <span className="sm:hidden">TBD</span>
              <span className="hidden sm:inline">Chưa xác định</span>
            </span>
            <TeamLogo team={null} size="sm" />
          </div>
        )}

        {/* Center Score / vs */}
        <div className="flex items-center justify-center">
          {hasScore ? (
            hideResult ? (
              <button
                type="button"
                onClick={() => toggleLocalReveal(match.id)}
                title="Chống Spoiler đang bật — bấm để hiện tỷ số"
                aria-label="Hiện tỷ số đang ẩn bởi Chống Spoiler"
                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-md border border-border-subtle bg-bg-primary px-2 font-mono text-[11px] font-semibold text-cs2-t transition-colors hover:border-cs2-t/60 hover:bg-cs2-t/10"
              >
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Tỷ số</span>
              </button>
            ) : revealedLocally ? (
              <button
                type="button"
                onClick={() => toggleLocalReveal(match.id)}
                title="Bấm để ẩn lại tỷ số"
                aria-label={`Tỷ số ${match.team_a_score} - ${match.team_b_score}, bấm để ẩn lại`}
                className={`inline-flex h-8 min-w-[68px] cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2 font-mono text-sm font-extrabold tabular-nums transition-colors ${
                  isLive
                    ? "border-status-live/45 bg-status-live/10"
                    : "border-border-subtle bg-bg-primary hover:border-border-strong"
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
                <EyeOff
                  className="ml-0.5 h-3 w-3 text-text-muted"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div
                className={`inline-flex h-8 min-w-[64px] items-center justify-center gap-1.5 rounded-md border px-2.5 font-mono text-sm font-extrabold tabular-nums sm:text-[15px] ${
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
            )
          ) : (
            <span className="inline-flex h-7 min-w-[44px] items-center justify-center rounded-md bg-bg-elevated/70 px-2 font-mono text-[11px] font-bold tracking-wider text-text-muted uppercase">
              vs
            </span>
          )}
        </div>

        {/* Team B */}
        {match.team_b ? (
          <Link
            href={`/teams/${match.team_b.id}`}
            onClick={(e) => e.stopPropagation()}
            className="group/team flex min-w-0 items-center justify-start gap-2 text-left transition-colors sm:gap-2.5"
          >
            <TeamLogo team={match.team_b} size="sm" />
            <span
              className={`truncate text-[13px] font-bold transition-colors group-hover/team:text-cs2-t sm:text-sm ${
                teamAWon ? "text-text-muted" : "text-text-primary"
              }`}
            >
              <span className="sm:hidden">{match.team_b.acronym}</span>
              <span className="hidden sm:inline">{match.team_b.name}</span>
            </span>
          </Link>
        ) : (
          <div className="flex min-w-0 items-center justify-start gap-2 text-left sm:gap-2.5">
            <TeamLogo team={null} size="sm" />
            <span className="truncate text-[13px] font-semibold text-text-muted sm:text-sm">
              <span className="sm:hidden">TBD</span>
              <span className="hidden sm:inline">Chưa xác định</span>
            </span>
          </div>
        )}
      </div>

      {/* Desktop Column 3: Tournament Badge + BOx + Compact CTA */}
      <div className="hidden min-w-0 items-center justify-end gap-2.5 md:flex">
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1 text-right">
          <span
            className="max-w-full truncate text-xs font-semibold text-text-secondary"
            title={tournamentLabel}
          >
            {tournamentLabel}
          </span>
          <div className="flex items-center justify-end gap-1.5">
            {!isLive && vnLiveStreams.length > 0 ? (
              <span className="inline-flex items-center gap-0.5 rounded bg-cs2-ct/15 px-1.5 py-0.5 text-[10px] font-bold text-cs2-ct">
                <Tv className="h-2.5 w-2.5" aria-hidden="true" />
                BLV VN
              </span>
            ) : null}
            <span className="rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-secondary">
              BO{match.best_of}
            </span>
          </div>
        </div>

        <Link
          href={`/matches/${match.id}`}
          className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${ctaClassName}`}
        >
          {renderCtaContent()}
        </Link>
      </div>
    </article>
  );
}
