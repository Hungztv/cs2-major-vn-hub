"use client";

import Link from "next/link";
import { CalendarPlus, Eye, EyeOff, Play, RotateCcw, Tv } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useFollowedTeams } from "@/hooks/useFollowedTeams";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import {
  formatCountdown,
  formatMapName,
  formatVnMatchSchedule,
  formatVnTime,
  formatViewerCount,
} from "@/lib/format-time";
import type { MatchWithRelations } from "@/types/database";

interface MatchCardProps {
  match: MatchWithRelations;
  nowMs: number | null;
  /** "row" renders flush inside a day-grouped HLTV/VLR container; "card" renders standalone. */
  variant?: "card" | "row";
  /** When true (inside a day-grouped block), shows only HH:mm instead of repeating dd/MM. */
  hideDateInTime?: boolean;
}

function getStakesStyle(label: string | null): string {
  if (!label) {
    return "border-border-subtle bg-bg-primary text-text-secondary";
  }
  const lower = label.toLowerCase();
  if (lower.includes("sinh tử") || lower.includes("elimination")) {
    return "border-status-eliminated/40 bg-status-eliminated/12 text-status-eliminated";
  }
  if (
    lower.includes("đi tiếp") ||
    lower.includes("3-0") ||
    lower.includes("chung kết") ||
    lower.includes("grand final")
  ) {
    return "border-status-qualified/40 bg-status-qualified/12 text-status-qualified";
  }
  if (
    lower.includes("playoffs") ||
    lower.includes("bán kết") ||
    lower.includes("tứ kết") ||
    lower.includes("semi") ||
    lower.includes("quarter")
  ) {
    return "border-cs2-t/35 bg-cs2-t/10 text-cs2-t";
  }
  return "border-border-subtle bg-bg-primary text-text-secondary";
}

export function MatchCard({
  match,
  nowMs,
  variant = "card",
  hideDateInTime = false,
}: MatchCardProps) {
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();
  const { followedSet } = useFollowedTeams();

  const isLive = match.status === "live";
  const isFinished = match.status === "finished";
  const isScheduled = match.status === "scheduled";

  const hasFollowedTeam =
    (match.team_a !== null && followedSet.has(match.team_a.id)) ||
    (match.team_b !== null && followedSet.has(match.team_b.id));
  const calendarUrl = isScheduled ? buildGoogleCalendarUrl(match) : null;

  const hasScore = isLive || isFinished;
  const hideResult = hasScore && shouldHide(match.id);
  const revealedLocally = isSpoilerFree && isLocallyRevealed(match.id);

  const referenceDate = nowMs !== null ? new Date(nowMs) : undefined;
  const timeLabel = hideDateInTime
    ? formatVnTime(match.scheduled_at)
    : formatVnMatchSchedule(match.scheduled_at, referenceDate);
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

  const playedMaps = match.map_scores.filter((m) => m.status !== "scheduled");

  const tournamentLabel = match.tournament.short_name || match.tournament.name;
  const stageContext = match.round_label
    ? match.round_label
    : match.swiss_record
      ? `Swiss ${match.swiss_record}`
      : match.stage === "playoffs"
        ? "Playoffs"
        : null;

  const leftRailClass = isLive
    ? "border-l-[3px] border-l-status-live bg-status-live/[0.035]"
    : match.is_featured && isScheduled
      ? "border-l-[3px] border-l-cs2-t"
      : isScheduled
        ? "border-l-[3px] border-l-cs2-ct/45 hover:border-l-cs2-ct"
        : "border-l-[3px] border-l-transparent hover:border-l-border-strong";

  const containerClass =
    variant === "card"
      ? "cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface hover:border-border-strong hover:bg-bg-elevated/45"
      : "bg-transparent hover:bg-bg-elevated/45";

  const ctaClassName = isLive
    ? "bg-cs2-t text-cs2-t-fg shadow-xs hover:opacity-90"
    : isScheduled
      ? "border border-cs2-ct/45 bg-cs2-ct/12 text-cs2-ct hover:border-cs2-ct hover:bg-cs2-ct/20"
      : "border border-border-subtle bg-bg-elevated text-text-primary hover:border-cs2-t/60 hover:text-cs2-t";

  const renderCtaContent = () =>
    isFinished ? (
      <>
        <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Xem lại</span>
      </>
    ) : (
      <>
        <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
        <span>{isLive ? "Xem ngay" : "Phòng xem"}</span>
      </>
    );

  return (
    <article
      className={`group px-3.5 py-3 transition-colors md:grid md:min-h-[76px] md:grid-cols-[120px_minmax(0,1fr)_258px] md:items-center md:gap-3.5 md:px-4 md:py-2.5 lg:grid-cols-[132px_minmax(0,1fr)_292px] ${containerClass} ${leftRailClass}`}
    >
      {/* Mobile Compact Header Strip (< md) */}
      <div className="mb-2.5 flex items-center justify-between gap-2 md:hidden">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
          {isLive ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-status-live/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-live">
              <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
              LIVE
            </span>
          ) : (
            <span className="shrink-0 font-mono text-xs font-extrabold text-text-primary tabular-nums">
              {timeLabel}
            </span>
          )}

          {countdown ? (
            <span className="shrink-0 rounded bg-cs2-t/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
              {countdown}
            </span>
          ) : null}

          <span className="truncate font-semibold text-text-secondary">
            {tournamentLabel}
          </span>

          <span className="shrink-0 rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-secondary">
            BO{match.best_of}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {calendarUrl ? (
            <a
              href={calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Thêm trận đấu vào Google Calendar"
              title={
                hasFollowedTeam
                  ? "Đội bạn theo dõi — thêm vào Google Calendar"
                  : "Thêm vào Google Calendar"
              }
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                hasFollowedTeam
                  ? "border-cs2-t/50 bg-cs2-t/15 text-cs2-t hover:bg-cs2-t hover:text-cs2-t-fg"
                  : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}

          <Link
            href={`/matches/${match.id}`}
            className={`inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${ctaClassName}`}
          >
            {renderCtaContent()}
          </Link>
        </div>
      </div>

      {/* Desktop Column 1: Kickoff Time / LIVE Telemetry / Countdown */}
      <div className="hidden min-w-0 flex-col items-start justify-center gap-1 md:flex">
        {isLive ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-status-live/15 px-2 py-0.5 font-mono text-[11px] font-extrabold text-status-live ring-1 ring-status-live/25">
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
              {totalLiveViewers > 0
                ? `${formatViewerCount(totalLiveViewers)} đang xem`
                : `Bắt đầu ${formatVnTime(match.scheduled_at)}`}
            </span>
          </>
        ) : isScheduled ? (
          <>
            <span className="max-w-full truncate font-mono text-sm font-extrabold tracking-tight text-text-primary tabular-nums">
              {timeLabel}
            </span>
            {countdown ? (
              <span className="max-w-full truncate rounded bg-cs2-t/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
                {countdown}
              </span>
            ) : (
              <span className="font-mono text-[10px] font-medium text-text-muted">
                GMT+7
              </span>
            )}
          </>
        ) : (
          <>
            <span className="max-w-full truncate font-mono text-xs font-bold text-text-secondary tabular-nums">
              {timeLabel}
            </span>
            <span className="text-[11px] text-text-muted">Hoàn thành</span>
          </>
        )}
      </div>

      {/* Column 2 (Center): Team A [Logo] — Scoreboard & Map Pills / VS — [Logo] Team B */}
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="grid w-full grid-cols-[minmax(0,1fr)_84px_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] sm:gap-3.5">
          {/* Team A */}
          {match.team_a ? (
            <Link
              href={`/teams/${match.team_a.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-end gap-2.5 text-right transition-colors sm:gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1.5">
                  {teamAWon ? (
                    <span
                      className="hidden h-1.5 w-1.5 shrink-0 rounded-full bg-status-qualified sm:inline-block"
                      title="Đội thắng"
                    />
                  ) : null}
                  <span
                    className={`truncate text-sm font-extrabold transition-colors group-hover/team:text-cs2-t sm:text-[15px] ${
                      teamBWon ? "text-text-muted" : "text-text-primary"
                    }`}
                  >
                    <span className="sm:hidden">{match.team_a.acronym}</span>
                    <span className="hidden sm:inline">
                      {match.team_a.name}
                    </span>
                  </span>
                </div>
              </div>
              <TeamLogo team={match.team_a} size="md" />
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-end gap-2.5 text-right sm:gap-3">
              <span className="truncate text-sm font-semibold text-text-muted">
                <span className="sm:hidden">TBD</span>
                <span className="hidden sm:inline">Chưa xác định</span>
              </span>
              <TeamLogo team={null} size="md" />
            </div>
          )}

          {/* Center Scoreboard / VS */}
          <div className="flex flex-col items-center justify-center">
            {hasScore ? (
              hideResult ? (
                <button
                  type="button"
                  onClick={() => toggleLocalReveal(match.id)}
                  title="Chống Spoiler đang bật — bấm để hiện tỷ số"
                  aria-label="Hiện tỷ số đang ẩn bởi Chống Spoiler"
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-cs2-t/35 bg-cs2-t/10 px-2.5 font-mono text-[11px] font-bold text-cs2-t transition-colors hover:border-cs2-t hover:bg-cs2-t/20"
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Tỷ số</span>
                </button>
              ) : revealedLocally ? (
                <button
                  type="button"
                  onClick={() => toggleLocalReveal(match.id)}
                  title="Bấm để ẩn lại tỷ số"
                  aria-label={`Tỷ số ${match.team_a_score} - ${match.team_b_score}, bấm để ẩn lại`}
                  className={`inline-flex h-9 min-w-[76px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 font-mono text-base font-extrabold tabular-nums transition-colors ${
                    isLive
                      ? "border-status-live/50 bg-status-live/12"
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
                  <span className="text-text-muted">:</span>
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
                  className={`inline-flex h-9 min-w-[74px] items-center justify-center gap-2 rounded-lg border px-3 font-mono text-base font-extrabold tabular-nums sm:text-[17px] ${
                    isLive
                      ? "border-status-live/50 bg-status-live/12 shadow-[0_0_12px_rgba(239,68,68,0.12)]"
                      : "border-border-subtle bg-bg-primary/90"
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
              <span className="inline-flex h-8 min-w-[50px] items-center justify-center rounded-lg border border-border-subtle/80 bg-bg-primary/80 px-2.5 font-mono text-xs font-extrabold tracking-widest text-text-muted uppercase">
                vs
              </span>
            )}
          </div>

          {/* Team B */}
          {match.team_b ? (
            <Link
              href={`/teams/${match.team_b.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-start gap-2.5 text-left transition-colors sm:gap-3"
            >
              <TeamLogo team={match.team_b} size="md" />
              <div className="min-w-0">
                <div className="flex items-center justify-start gap-1.5">
                  <span
                    className={`truncate text-sm font-extrabold transition-colors group-hover/team:text-cs2-t sm:text-[15px] ${
                      teamAWon ? "text-text-muted" : "text-text-primary"
                    }`}
                  >
                    <span className="sm:hidden">{match.team_b.acronym}</span>
                    <span className="hidden sm:inline">
                      {match.team_b.name}
                    </span>
                  </span>
                  {teamBWon ? (
                    <span
                      className="hidden h-1.5 w-1.5 shrink-0 rounded-full bg-status-qualified sm:inline-block"
                      title="Đội thắng"
                    />
                  ) : null}
                </div>
              </div>
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-start gap-2.5 text-left sm:gap-3">
              <TeamLogo team={null} size="md" />
              <span className="truncate text-sm font-semibold text-text-muted">
                <span className="sm:hidden">TBD</span>
                <span className="hidden sm:inline">Chưa xác định</span>
              </span>
            </div>
          )}
        </div>

        {/* Compact Inline Map Score Chips (only on live/finished matches with map telemetry & when not hidden by Spoiler-Free) */}
        {hasScore && !hideResult && playedMaps.length > 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {playedMaps.slice(0, 5).map((m) => (
              <span
                key={m.map_number}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                  m.status === "live"
                    ? "border-status-live/45 bg-status-live/10 font-bold text-text-primary"
                    : "border-border-subtle/80 bg-bg-primary/70 text-text-secondary"
                }`}
              >
                <span className="font-sans text-text-muted">
                  {formatMapName(m.map_name)}
                </span>
                {m.status === "live" &&
                m.team_a_rounds === 0 &&
                m.team_b_rounds === 0 ? (
                  <span className="inline-flex items-center gap-1 font-bold text-status-live">
                    <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                    LIVE
                  </span>
                ) : (
                  <span className="font-bold text-text-primary">
                    {m.team_a_rounds}-{m.team_b_rounds}
                  </span>
                )}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Desktop Column 3: Tournament + Stakes + BOx + Action CTA */}
      <div className="hidden min-w-0 items-center justify-end gap-3 md:flex">
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1 text-right">
          <span
            className="max-w-full truncate text-xs font-bold text-text-primary/90"
            title={tournamentLabel}
          >
            {tournamentLabel}
          </span>
          <div className="flex max-w-full flex-wrap items-center justify-end gap-1">
            {stageContext ? (
              <span
                className={`max-w-[110px] truncate rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getStakesStyle(stageContext)}`}
                title={stageContext}
              >
                {stageContext}
              </span>
            ) : null}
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

        <div className="flex shrink-0 items-center gap-1.5">
          {calendarUrl ? (
            <a
              href={calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Thêm trận đấu vào Google Calendar"
              title={
                hasFollowedTeam
                  ? "Đội bạn theo dõi — thêm vào Google Calendar"
                  : "Thêm vào Google Calendar"
              }
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                hasFollowedTeam
                  ? "border-cs2-t/50 bg-cs2-t/15 text-cs2-t hover:bg-cs2-t hover:text-cs2-t-fg"
                  : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : null}

          <Link
            href={`/matches/${match.id}`}
            className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${ctaClassName}`}
          >
            {renderCtaContent()}
          </Link>
        </div>
      </div>
    </article>
  );
}
