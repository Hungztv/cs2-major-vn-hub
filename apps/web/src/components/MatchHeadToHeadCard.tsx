"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Flame,
  Map as MapIcon,
  ShieldAlert,
  Swords,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import type { MatchHeadToHeadData } from "@/lib/data-service";
import { formatVnDate } from "@/lib/format-time";
import type { Team } from "@/types/database";

interface MatchHeadToHeadCardProps {
  teamA: Team;
  teamB: Team;
  data: MatchHeadToHeadData;
}

function RankPill({
  rank,
  rankDiff,
}: {
  rank: number | null;
  rankDiff: number | null;
}) {
  if (rank === null) {
    return (
      <span className="rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-muted">
        Unranked
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[11px] font-bold text-text-primary tabular-nums">
      <span>#{rank}</span>
      {rankDiff !== null && rankDiff !== 0 ? (
        <span
          className={`inline-flex items-center text-[10px] ${
            rankDiff > 0 ? "text-status-qualified" : "text-status-eliminated"
          }`}
        >
          {rankDiff > 0 ? (
            <TrendingUp className="h-2.5 w-2.5" aria-hidden="true" />
          ) : (
            <TrendingDown className="h-2.5 w-2.5" aria-hidden="true" />
          )}
          {Math.abs(rankDiff)}
        </span>
      ) : null}
    </span>
  );
}

function FormStrip({ form }: { form: Array<"W" | "L"> }) {
  if (form.length === 0) {
    return (
      <span className="text-[11px] text-text-muted">Chưa có dữ liệu gần đây</span>
    );
  }

  return (
    <div className="flex items-center gap-1" aria-label="Phong độ 5 trận gần nhất">
      {form.map((res, idx) => (
        <span
          key={`${res}-${idx}`}
          className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-bold ${
            res === "W"
              ? "bg-status-qualified/20 text-status-qualified"
              : "bg-status-eliminated/20 text-red-400"
          }`}
        >
          {res}
        </span>
      ))}
    </div>
  );
}

export function MatchHeadToHeadCard({
  teamA,
  teamB,
  data,
}: MatchHeadToHeadCardProps) {
  const [activeTab, setActiveTab] = useState<"maps" | "h2h">("maps");
  const { team_a_summary: sumA, team_b_summary: sumB, h2h, map_comparison, veto_insights } =
    data;

  const hasAnyMapData = map_comparison.some(
    (row) => row.team_a.played > 0 || row.team_b.played > 0,
  );

  return (
    <section
      aria-label="Phân tích đối đầu và Map Pool"
      className="rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
    >
      {/* Header + Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-cs2-ct/35 bg-cs2-ct/12 text-cs2-ct">
            <Swords className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-text-primary sm:text-base">
              So sánh đối đầu &amp; Map Pool
            </h2>
            <p className="text-[11px] text-text-muted">
              Thống kê trước trận (tự động loại trừ kết quả trận hiện tại)
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Chọn góc nhìn phân tích"
          className="inline-flex rounded-lg border border-border-subtle bg-bg-primary/70 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "maps"}
            onClick={() => setActiveTab("maps")}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-bold transition-colors ${
              activeTab === "maps"
                ? "bg-bg-elevated text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
            <span>Map Pool</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "h2h"}
            onClick={() => setActiveTab("h2h")}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-bold transition-colors ${
              activeTab === "h2h"
                ? "bg-bg-elevated text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Flame className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
            <span>Lịch sử H2H ({h2h.total_meetings})</span>
          </button>
        </div>
      </div>

      {/* Team Snapshot Banner: World Rank + Recent Form + Winrate */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Team A Snapshot */}
        <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-cs2-ct/25 bg-bg-primary/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/teams/${teamA.id}`}
              className="group flex min-w-0 items-center gap-2.5"
            >
              <TeamLogo team={teamA} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-text-primary transition-colors group-hover:text-cs2-ct sm:text-sm">
                  {teamA.name}
                </p>
                <p className="font-mono text-[11px] text-text-muted tabular-nums">
                  {sumA.matches_played > 0
                    ? `${sumA.wins}W - ${sumA.losses}L (${sumA.win_rate}%)`
                    : "Chưa có dữ liệu giải"}
                </p>
              </div>
            </Link>
            <RankPill rank={sumA.world_rank} rankDiff={sumA.rank_diff} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2">
            <FormStrip form={sumA.recent_form} />
            {veto_insights.team_a_best_map ? (
              <span className="inline-flex items-center gap-1 rounded bg-cs2-ct/15 px-2 py-0.5 text-[11px] font-semibold text-cs2-ct">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Map tủ: {veto_insights.team_a_best_map}
              </span>
            ) : null}
          </div>
        </div>

        {/* Team B Snapshot */}
        <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-cs2-t/25 bg-bg-primary/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/teams/${teamB.id}`}
              className="group flex min-w-0 items-center gap-2.5"
            >
              <TeamLogo team={teamB} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-text-primary transition-colors group-hover:text-cs2-t sm:text-sm">
                  {teamB.name}
                </p>
                <p className="font-mono text-[11px] text-text-muted tabular-nums">
                  {sumB.matches_played > 0
                    ? `${sumB.wins}W - ${sumB.losses}L (${sumB.win_rate}%)`
                    : "Chưa có dữ liệu giải"}
                </p>
              </div>
            </Link>
            <RankPill rank={sumB.world_rank} rankDiff={sumB.rank_diff} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2">
            <FormStrip form={sumB.recent_form} />
            {veto_insights.team_b_best_map ? (
              <span className="inline-flex items-center gap-1 rounded bg-cs2-t/15 px-2 py-0.5 text-[11px] font-semibold text-cs2-t">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Map tủ: {veto_insights.team_b_best_map}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Tab 1: Active Duty 7-Map Pool Head-to-Head */}
      {activeTab === "maps" ? (
        <div className="mt-4 space-y-3">
          {/* Veto Ban Hints */}
          {(veto_insights.team_a_weak_map || veto_insights.team_b_weak_map) &&
          hasAnyMapData ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-bg-primary/50 px-3 py-2 text-[11px] text-text-secondary">
              <ShieldAlert
                className="h-3.5 w-3.5 shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <span className="font-semibold text-text-primary">
                Gợi ý Map Ban:
              </span>
              {veto_insights.team_a_weak_map ? (
                <span>
                  {teamA.acronym || teamA.name} dễ né{" "}
                  <strong className="text-cs2-ct">
                    {veto_insights.team_a_weak_map}
                  </strong>
                </span>
              ) : null}
              {veto_insights.team_a_weak_map &&
              veto_insights.team_b_weak_map ? (
                <span className="text-text-muted">•</span>
              ) : null}
              {veto_insights.team_b_weak_map ? (
                <span>
                  {teamB.acronym || teamB.name} dễ né{" "}
                  <strong className="text-cs2-t">
                    {veto_insights.team_b_weak_map}
                  </strong>
                </span>
              ) : null}
            </div>
          ) : null}

          {!hasAnyMapData ? (
            <div className="rounded-lg border border-border-subtle bg-bg-primary/60 p-4 text-center text-xs text-text-muted">
              Chưa có đủ dữ liệu map hoàn thành của hai đội trong hệ thống giải
              hiện tại. Bảng sẽ tự động cập nhật ngay khi các trận đấu có tỷ số
              từng map.
            </div>
          ) : (
            <div className="space-y-2">
              {/* Column Legend */}
              <div className="grid grid-cols-[1fr_92px_1fr] items-center gap-2 px-1 text-[11px] font-bold">
                <span className="truncate text-right text-cs2-ct">
                  {teamA.acronym || teamA.name}
                </span>
                <span className="text-center font-mono text-[10px] tracking-wider text-text-muted uppercase">
                  Active Duty
                </span>
                <span className="truncate text-left text-cs2-t">
                  {teamB.acronym || teamB.name}
                </span>
              </div>

              {map_comparison.map((row) => {
                const aPlayed = row.team_a.played;
                const bPlayed = row.team_b.played;
                const aWidth = aPlayed > 0 ? Math.max(6, row.team_a.win_rate) : 0;
                const bWidth = bPlayed > 0 ? Math.max(6, row.team_b.win_rate) : 0;

                return (
                  <div
                    key={row.map_name}
                    className="grid grid-cols-[1fr_92px_1fr] items-center gap-2 rounded-lg border border-border-subtle/80 bg-bg-primary/50 px-2.5 py-2 sm:px-3"
                  >
                    {/* Team A Side (Right-aligned bar growing left) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-end gap-1.5 font-mono text-[11px] tabular-nums">
                        {aPlayed > 0 ? (
                          <>
                            <span className="hidden text-[10px] text-text-muted sm:inline">
                              {row.team_a.wins}W-{row.team_a.losses}L
                            </span>
                            <span
                              className={`font-bold ${
                                row.edge === "team_a"
                                  ? "text-cs2-ct"
                                  : "text-text-primary"
                              }`}
                            >
                              {row.team_a.win_rate}%
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] text-text-muted">—</span>
                        )}
                      </div>
                      <div className="flex h-2 w-full justify-end overflow-hidden rounded-full bg-bg-elevated">
                        <div
                          className={`h-full rounded-full transition-all ${
                            row.edge === "team_a"
                              ? "bg-cs2-ct"
                              : "bg-cs2-ct/55"
                          }`}
                          style={{ width: `${aWidth}%` }}
                        />
                      </div>
                    </div>

                    {/* Center Map Name */}
                    <div className="flex flex-col items-center justify-center text-center">
                      <span className="text-xs font-bold text-text-primary">
                        {row.map_name}
                      </span>
                      {row.edge === "team_a" || row.edge === "team_b" ? (
                        <span
                          className={`mt-0.5 rounded px-1 py-0.2 font-mono text-[9px] font-bold uppercase ${
                            row.edge === "team_a"
                              ? "bg-cs2-ct/15 text-cs2-ct"
                              : "bg-cs2-t/15 text-cs2-t"
                          }`}
                        >
                          Ưu {row.edge === "team_a" ? teamA.acronym || "A" : teamB.acronym || "B"}
                        </span>
                      ) : (
                        <span className="text-[9px] text-text-muted">
                          {aPlayed + bPlayed > 0 ? "Cân bằng" : "Chưa đấu"}
                        </span>
                      )}
                    </div>

                    {/* Team B Side (Left-aligned bar growing right) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-start gap-1.5 font-mono text-[11px] tabular-nums">
                        {bPlayed > 0 ? (
                          <>
                            <span
                              className={`font-bold ${
                                row.edge === "team_b"
                                  ? "text-cs2-t"
                                  : "text-text-primary"
                              }`}
                            >
                              {row.team_b.win_rate}%
                            </span>
                            <span className="hidden text-[10px] text-text-muted sm:inline">
                              {row.team_b.wins}W-{row.team_b.losses}L
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] text-text-muted">—</span>
                        )}
                      </div>
                      <div className="flex h-2 w-full justify-start overflow-hidden rounded-full bg-bg-elevated">
                        <div
                          className={`h-full rounded-full transition-all ${
                            row.edge === "team_b" ? "bg-cs2-t" : "bg-cs2-t/55"
                          }`}
                          style={{ width: `${bWidth}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Tab 2: Historical Head-to-Head Series */
        <div className="mt-4 space-y-3">
          {h2h.total_meetings === 0 ? (
            <div className="rounded-lg border border-border-subtle bg-bg-primary/60 p-4 text-center text-xs text-text-muted">
              Hai đội chưa có lịch sử đối đầu trực tiếp trong các giải đấu được
              đồng bộ gần đây.
            </div>
          ) : (
            <>
              {/* Summary Bar */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-primary/60 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-cs2-ct">
                    {teamA.acronym || teamA.name}
                  </span>
                  <span className="font-mono text-lg font-bold text-text-primary tabular-nums">
                    {h2h.team_a_wins}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-text-muted uppercase">
                  {h2h.total_meetings} lần gặp gần đây
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-text-primary tabular-nums">
                    {h2h.team_b_wins}
                  </span>
                  <span className="text-xs font-bold text-cs2-t">
                    {teamB.acronym || teamB.name}
                  </span>
                </div>
              </div>

              {/* Recent Meetings List */}
              <div className="space-y-2">
                {h2h.recent_meetings.map((meeting) => (
                  <Link
                    key={meeting.id}
                    href={`/matches/${meeting.id}`}
                    className="group flex flex-col gap-2 rounded-lg border border-border-subtle bg-bg-primary/50 p-3 transition-colors hover:border-border-strong hover:bg-bg-elevated/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-muted">
                        <span className="font-mono tabular-nums">
                          {formatVnDate(meeting.scheduled_at)}
                        </span>
                        <span>•</span>
                        <span className="truncate font-semibold text-text-secondary">
                          {meeting.tournament_name}
                        </span>
                        <span className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold">
                          BO{meeting.best_of}
                        </span>
                      </div>

                      {meeting.map_scores.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {meeting.map_scores.map((ms) => (
                            <span
                              key={`${meeting.id}-${ms.map_number}`}
                              className="rounded border border-border-subtle bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-secondary tabular-nums"
                            >
                              {ms.map_name}: {ms.team_a_rounds}-{ms.team_b_rounds}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                      <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-2.5 py-1 font-mono text-sm font-bold tabular-nums">
                        <span
                          className={
                            meeting.winner_side === "team_a"
                              ? "text-status-qualified"
                              : "text-text-secondary"
                          }
                        >
                          {meeting.team_a_score}
                        </span>
                        <span className="text-text-muted">-</span>
                        <span
                          className={
                            meeting.winner_side === "team_b"
                              ? "text-status-qualified"
                              : "text-text-secondary"
                          }
                        >
                          {meeting.team_b_score}
                        </span>
                      </div>
                      <ArrowUpRight
                        className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cs2-t"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
