"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Shield,
  XCircle,
} from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type {
  SwissRecordBucket,
  SwissStandingEntry,
  SwissStandingStatus,
  Tournament,
} from "@/types/database";

interface SwissStandingsClientProps {
  tournament: Tournament;
  standings: readonly SwissStandingEntry[];
  embedded?: boolean;
}

const SWISS_TABLE_REVEAL_KEY = "swiss-standings:all";

interface RankedEntry {
  rank: number;
  entry: SwissStandingEntry;
}

interface ZoneSection {
  key: SwissStandingStatus;
  title: string;
  description: string;
  headerBg: string;
  headerText: string;
  dotColor: string;
  rows: RankedEntry[];
}

function formatSignedNumber(value: number): string {
  if (value > 0) return `+${value}`;
  return String(value);
}

function getBucketVisuals(
  bucket: SwissRecordBucket,
  status: SwissStandingStatus,
): { badge: string; rail: string; rankColor: string } {
  if (status === "qualified" || bucket.startsWith("3-")) {
    return {
      badge:
        "border-status-qualified/45 bg-status-qualified/15 text-status-qualified",
      rail: "border-l-[3px] border-l-status-qualified",
      rankColor: "text-status-qualified",
    };
  }
  if (status === "eliminated" || bucket.endsWith("-3")) {
    return {
      badge:
        "border-status-eliminated/45 bg-status-eliminated/15 text-status-eliminated",
      rail: "border-l-[3px] border-l-status-eliminated",
      rankColor: "text-status-eliminated",
    };
  }
  // Contending zone: differentiate winning momentum (blue) vs elimination pressure (amber/gold)
  if (bucket === "2-0" || bucket === "2-1" || bucket === "1-0") {
    return {
      badge: "border-cs2-ct/45 bg-cs2-ct/15 text-cs2-ct",
      rail: "border-l-[3px] border-l-cs2-ct",
      rankColor: "text-cs2-ct",
    };
  }
  if (
    bucket === "2-2" ||
    bucket === "1-2" ||
    bucket === "0-1" ||
    bucket === "0-2"
  ) {
    return {
      badge: "border-cs2-t/45 bg-cs2-t/15 text-cs2-t",
      rail: "border-l-[3px] border-l-cs2-t",
      rankColor: "text-cs2-t",
    };
  }
  return {
    badge: "border-border-subtle bg-bg-elevated text-text-secondary",
    rail: "border-l-[3px] border-l-cs2-ct/60",
    rankColor: "text-text-secondary",
  };
}

export function SwissStandingsClient({
  tournament,
  standings,
  embedded = false,
}: SwissStandingsClientProps) {
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();

  const hideFullBoard = shouldHide(SWISS_TABLE_REVEAL_KEY);
  const fullBoardRevealedLocally =
    isSpoilerFree && isLocallyRevealed(SWISS_TABLE_REVEAL_KEY);

  const zoneSections = useMemo<ZoneSection[]>(() => {
    const qualified: RankedEntry[] = [];
    const contending: RankedEntry[] = [];
    const eliminated: RankedEntry[] = [];

    standings.forEach((entry, idx) => {
      const ranked: RankedEntry = { rank: idx + 1, entry };
      if (entry.status === "qualified") {
        qualified.push(ranked);
      } else if (entry.status === "eliminated") {
        eliminated.push(ranked);
      } else {
        contending.push(ranked);
      }
    });

    const allZones: ZoneSection[] = [
      {
        key: "qualified",
        title: "Đi tiếp · Giành vé Playoffs",
        description: "3-0 · 3-1 · 3-2",
        headerBg:
          "border-status-qualified/30 bg-status-qualified/10",
        headerText: "text-status-qualified",
        dotColor: "bg-status-qualified",
        rows: qualified,
      },
      {
        key: "contending",
        title: "Đang tranh vé",
        description: "2-0 · 2-1 · 2-2 · 1-1 · 1-2 · 0-2",
        headerBg: "border-cs2-ct/30 bg-cs2-ct/8",
        headerText: "text-cs2-ct",
        dotColor: "bg-cs2-ct",
        rows: contending,
      },
      {
        key: "eliminated",
        title: "Bị loại",
        description: "2-3 · 1-3 · 0-3",
        headerBg:
          "border-status-eliminated/30 bg-status-eliminated/10",
        headerText: "text-status-eliminated",
        dotColor: "bg-status-eliminated",
        rows: eliminated,
      },
    ];

    return allZones.filter((z) => z.rows.length > 0);
  }, [standings]);

  const zoneCounts = useMemo(() => {
    let qualified = 0;
    let contending = 0;
    let eliminated = 0;
    for (const s of standings) {
      if (s.status === "qualified") qualified += 1;
      else if (s.status === "eliminated") eliminated += 1;
      else contending += 1;
    }
    return { qualified, contending, eliminated };
  }, [standings]);

  // Neutral alphabetical order when global Spoiler-Free is ON so rank doesn't leak outcomes
  const neutralTeams = useMemo(
    () => [...standings].sort((a, b) => a.team.name.localeCompare(b.team.name)),
    [standings],
  );

  return (
    <div className="space-y-5">
      {/* Standalone Header */}
      {!embedded ? (
        <section className="cs2-tactical-grid cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
                Bảng xếp hạng Swiss — {tournament.short_name}
              </h1>
              <p className="max-w-2xl text-sm text-text-secondary">
                Thể thức Swiss: thắng 3 trận đi tiếp (xanh lá), thua 3 trận bị
                loại (đỏ). Tự động cập nhật thành tích W-L, hiệu số map/round và
                chuỗi trận gần nhất.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Spoiler-Free Control Strip */}
      {isSpoilerFree ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-cs2-t/40 bg-cs2-t/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Shield
              className="mt-0.5 h-5 w-5 shrink-0 text-cs2-t"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-text-primary">
                {hideFullBoard
                  ? "Chống Spoiler đang ẩn thứ hạng, hiệu số & chuỗi kết quả Swiss"
                  : "Đang tạm hiện bảng Swiss (Chống Spoiler toàn cục vẫn bật)"}
              </p>
              <p className="text-xs text-text-secondary">
                {hideFullBoard
                  ? "Danh sách đội được sắp theo bảng chữ cái A → Z để tránh lộ kết quả. Bạn có thể mở từng đội hoặc mở toàn bộ bảng."
                  : "Bấm ẩn lại bất kỳ lúc nào để che toàn bộ kết quả."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleLocalReveal(SWISS_TABLE_REVEAL_KEY)}
            className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-md border border-cs2-t bg-cs2-t/15 px-4 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg sm:min-h-[38px]"
          >
            {hideFullBoard ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Hiện toàn bộ bảng Swiss</span>
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>Ẩn bảng Swiss lại</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      {/* View Mode A: Spoiler-Protected Neutral Team Roster */}
      {hideFullBoard ? (
        <section
          aria-label="Danh sách đội vòng Swiss (đang ẩn kết quả)"
          className="cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
        >
          <div className="flex items-center justify-between border-b border-border-subtle bg-bg-elevated/50 px-4 py-3">
            <h2 className="text-sm font-bold text-text-primary">
              {neutralTeams.length} đội tham dự (Xếp theo A → Z)
            </h2>
            <span className="font-mono text-xs text-text-muted">
              Hạng · W-L · Chuỗi trận đã ẩn
            </span>
          </div>

          <div className="divide-y divide-border-subtle">
            {neutralTeams.map((entry) => {
              const rowKey = `swiss-team:${tournament.id}:${entry.team.id}`;
              const rowRevealed = isLocallyRevealed(rowKey);
              const visuals = getBucketVisuals(entry.bucket, entry.status);

              return (
                <div
                  key={entry.team.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <Link
                    href={`/teams/${entry.team.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="group/team flex min-w-0 items-center gap-3"
                  >
                    <TeamLogo team={entry.team} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-text-primary transition-colors group-hover/team:text-cs2-t">
                        {entry.team.name}
                      </p>
                      <p className="text-xs text-text-muted">
                        {entry.team.acronym} · {entry.team.region ?? "Europe"}
                      </p>
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
                    {rowRevealed ? (
                      <>
                        <span
                          className={`inline-flex min-w-[44px] justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${visuals.badge}`}
                        >
                          {entry.wins}-{entry.losses}
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            entry.round_diff > 0
                              ? "text-status-qualified"
                              : entry.round_diff < 0
                                ? "text-status-eliminated"
                                : "text-text-secondary"
                          }`}
                        >
                          RD {formatSignedNumber(entry.round_diff)}
                        </span>
                        <RecentFormStrip
                          opponents={entry.recent_opponents}
                          teamId={entry.team.id}
                        />
                      </>
                    ) : (
                      <div
                        className="flex items-center gap-2.5 select-none"
                        aria-label="Kết quả đang được ẩn"
                      >
                        <span className="rounded border border-border-subtle bg-bg-primary px-2.5 py-1 font-mono text-xs text-text-muted blur-[4px]">
                          2-1
                        </span>
                        <span className="font-mono text-xs text-text-muted blur-[4px]">
                          +12
                        </span>
                        <span className="hidden gap-1 sm:inline-flex">
                          <span className="h-2.5 w-2.5 rounded-full bg-border-strong blur-[2px]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-border-strong blur-[2px]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-border-strong blur-[2px]" />
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleLocalReveal(rowKey)}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-cs2-t/60 hover:text-text-primary"
                    >
                      {rowRevealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ẩn</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xem</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        /* View Mode B: HLTV / Liquipedia-style 3-Zone Professional Esports Table */
        <div className="space-y-4">
          {/* 3-Zone Summary KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="cs2-card-shadow flex items-center justify-between rounded-xl border border-status-qualified/30 bg-bg-surface px-3.5 py-2.5 sm:px-4">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-status-qualified"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[11px] font-bold text-status-qualified sm:text-xs">
                    Đi tiếp
                  </p>
                  <p className="hidden font-mono text-[10px] text-text-muted sm:block">
                    3-0 · 3-1 · 3-2
                  </p>
                </div>
              </div>
              <span className="font-mono text-lg font-extrabold text-status-qualified tabular-nums sm:text-xl">
                {zoneCounts.qualified}
              </span>
            </div>

            <div className="cs2-card-shadow flex items-center justify-between rounded-xl border border-cs2-ct/30 bg-bg-surface px-3.5 py-2.5 sm:px-4">
              <div className="flex items-center gap-2">
                <Flame
                  className="h-4 w-4 shrink-0 text-cs2-t"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[11px] font-bold text-cs2-ct sm:text-xs">
                    Đang tranh vé
                  </p>
                  <p className="hidden font-mono text-[10px] text-text-muted sm:block">
                    2-1 · 1-1 · 1-2...
                  </p>
                </div>
              </div>
              <span className="font-mono text-lg font-extrabold text-text-primary tabular-nums sm:text-xl">
                {zoneCounts.contending}
              </span>
            </div>

            <div className="cs2-card-shadow flex items-center justify-between rounded-xl border border-status-eliminated/30 bg-bg-surface px-3.5 py-2.5 sm:px-4">
              <div className="flex items-center gap-2">
                <XCircle
                  className="h-4 w-4 shrink-0 text-status-eliminated"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[11px] font-bold text-status-eliminated sm:text-xs">
                    Bị loại
                  </p>
                  <p className="hidden font-mono text-[10px] text-text-muted sm:block">
                    2-3 · 1-3 · 0-3
                  </p>
                </div>
              </div>
              <span className="font-mono text-lg font-extrabold text-status-eliminated tabular-nums sm:text-xl">
                {zoneCounts.eliminated}
              </span>
            </div>
          </div>

          {/* Unified Zone-Grouped Standings Table */}
          <div className="space-y-4">
            {zoneSections.map((zone) => (
              <section
                key={zone.key}
                aria-label={zone.title}
                className="cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
              >
                {/* Zone Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${zone.headerBg}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${zone.dotColor}`}
                      aria-hidden="true"
                    />
                    <h2
                      className={`text-xs font-extrabold tracking-wide uppercase sm:text-sm ${zone.headerText}`}
                    >
                      {zone.title}
                    </h2>
                    <span className="rounded bg-bg-surface/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
                      {zone.rows.length} đội
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-text-muted">
                    {zone.description}
                  </span>
                </div>

                {/* Desktop Table Column Header */}
                <div className="hidden grid-cols-[48px_minmax(180px,1.4fr)_84px_92px_92px_minmax(220px,1.4fr)] items-center gap-3 border-b border-border-subtle bg-bg-elevated/45 px-4 py-2 text-[11px] font-bold tracking-wide text-text-muted uppercase md:grid">
                  <span>Hạng</span>
                  <span>Đội tuyển</span>
                  <span className="text-center">W - L</span>
                  <span className="text-right">Map</span>
                  <span className="text-right">Hiệu số</span>
                  <span className="text-right">3–5 trận gần nhất</span>
                </div>

                {/* Rows */}
                <div className="divide-y divide-border-subtle">
                  {zone.rows.map(({ rank, entry }) => {
                    const visuals = getBucketVisuals(
                      entry.bucket,
                      entry.status,
                    );
                    const mapDiff = entry.maps_won - entry.maps_lost;
                    const hasRoundData = entry.round_diff !== 0;

                    return (
                      <div
                        key={entry.team.id}
                        className={`px-4 py-3 transition-colors hover:bg-bg-elevated/45 ${visuals.rail}`}
                      >
                        {/* Desktop Row (md+) */}
                        <div className="hidden grid-cols-[48px_minmax(180px,1.4fr)_84px_92px_92px_minmax(220px,1.4fr)] items-center gap-3 md:grid">
                          {/* Rank */}
                          <span
                            className={`font-mono text-sm font-extrabold tabular-nums ${visuals.rankColor}`}
                          >
                            #{rank}
                          </span>

                          {/* Team Logo + Name */}
                          <Link
                            href={`/teams/${entry.team.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="group/team flex min-w-0 items-center gap-3"
                          >
                            <TeamLogo team={entry.team} size="md" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-text-primary transition-colors group-hover/team:text-cs2-t">
                                {entry.team.name}
                              </p>
                              <p className="truncate text-xs text-text-muted">
                                {entry.team.acronym}
                                {entry.buchholz !== 0
                                  ? ` · BH ${formatSignedNumber(entry.buchholz)}`
                                  : entry.team.region
                                    ? ` · ${entry.team.region}`
                                    : ""}
                              </p>
                            </div>
                          </Link>

                          {/* Prominent W-L Badge */}
                          <div className="flex justify-center">
                            <span
                              className={`inline-flex min-w-[54px] items-center justify-center rounded-md border px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums ${visuals.badge}`}
                            >
                              {entry.wins}-{entry.losses}
                            </span>
                          </div>

                          {/* Map Record + Diff */}
                          <div className="text-right font-mono tabular-nums">
                            <p className="text-xs font-bold text-text-primary">
                              {entry.maps_won}-{entry.maps_lost}
                            </p>
                            <p
                              className={`text-[11px] font-semibold ${
                                mapDiff > 0
                                  ? "text-status-qualified"
                                  : mapDiff < 0
                                    ? "text-status-eliminated"
                                    : "text-text-muted"
                              }`}
                            >
                              ({formatSignedNumber(mapDiff)})
                            </p>
                          </div>

                          {/* Round Diff (or Map Diff indicator when rounds unavailable) */}
                          <div className="text-right font-mono tabular-nums">
                            <span
                              className={`inline-block text-sm font-extrabold ${
                                entry.round_diff > 0
                                  ? "text-status-qualified"
                                  : entry.round_diff < 0
                                    ? "text-status-eliminated"
                                    : "text-text-secondary"
                              }`}
                            >
                              {formatSignedNumber(entry.round_diff)}
                            </span>
                            <p className="text-[10px] font-medium text-text-muted">
                              {hasRoundData ? "round" : "RD"}
                            </p>
                          </div>

                          {/* Recent 3-5 Match Form */}
                          <div className="flex justify-end">
                            <RecentFormStrip
                              opponents={entry.recent_opponents}
                              teamId={entry.team.id}
                            />
                          </div>
                        </div>

                        {/* Mobile Card Row (< md) */}
                        <div className="space-y-2.5 md:hidden">
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`w-6 shrink-0 font-mono text-xs font-extrabold tabular-nums ${visuals.rankColor}`}
                              >
                                #{rank}
                              </span>
                              <Link
                                href={`/teams/${entry.team.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="group/team flex min-w-0 items-center gap-2.5"
                              >
                                <TeamLogo team={entry.team} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-text-primary transition-colors group-hover/team:text-cs2-t">
                                    {entry.team.name}
                                  </p>
                                  <p className="font-mono text-[11px] text-text-muted">
                                    {entry.team.acronym} · Map {entry.maps_won}-
                                    {entry.maps_lost}
                                  </p>
                                </div>
                              </Link>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  entry.round_diff > 0
                                    ? "text-status-qualified"
                                    : entry.round_diff < 0
                                      ? "text-status-eliminated"
                                      : "text-text-muted"
                                }`}
                              >
                                {formatSignedNumber(entry.round_diff)}
                              </span>
                              <span
                                className={`inline-flex min-w-[46px] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums ${visuals.badge}`}
                              >
                                {entry.wins}-{entry.losses}
                              </span>
                            </div>
                          </div>

                          {entry.recent_opponents.length > 0 ? (
                            <div className="pl-8">
                              <RecentFormStrip
                                opponents={entry.recent_opponents}
                                teamId={entry.team.id}
                              />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {fullBoardRevealedLocally ? (
        <p className="text-center text-xs text-text-muted">
          Gợi ý: Bạn đang tạm mở bảng Swiss trong phiên này. Trạng thái Chống
          Spoiler toàn cục trên thanh menu vẫn được giữ nguyên cho các trang
          khác.
        </p>
      ) : null}
    </div>
  );
}

function RecentFormStrip({
  opponents,
  teamId,
}: {
  opponents: SwissStandingEntry["recent_opponents"];
  teamId: string;
}) {
  if (opponents.length === 0) {
    return (
      <span className="font-mono text-[11px] text-text-muted">
        Chưa thi đấu
      </span>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center justify-start gap-1 md:justify-end"
      aria-label="Chuỗi kết quả gần nhất"
    >
      {opponents.map((opp, idx) => {
        const isWin = opp.result === "W";
        return (
          <span
            key={`${teamId}-${opp.opponent_acronym}-${idx}`}
            title={`${isWin ? "Thắng" : "Thua"} ${opp.opponent_acronym} (${opp.score})`}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
              isWin
                ? "border-status-qualified/35 bg-status-qualified/12 text-status-qualified"
                : "border-status-eliminated/35 bg-status-eliminated/12 text-status-eliminated"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isWin ? "bg-status-qualified" : "bg-status-eliminated"
              }`}
              aria-hidden="true"
            />
            <span>{opp.opponent_acronym}</span>
            <span className="font-medium opacity-80">{opp.score}</span>
          </span>
        );
      })}
    </div>
  );
}
