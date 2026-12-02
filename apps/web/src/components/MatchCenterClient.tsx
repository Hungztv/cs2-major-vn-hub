"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { CalendarClock, MapPin, Radio, Trophy } from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import type { MatchWithRelations, Tournament } from "@/types/database";

type FilterKey = "all" | "live" | "scheduled" | "finished";

interface MatchCenterClientProps {
  tournament: Tournament;
  matches: readonly MatchWithRelations[];
}

let cachedNowMs = 0;
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(callback: () => void): () => void {
  clockListeners.add(callback);
  if (typeof window !== "undefined") {
    if (cachedNowMs === 0) {
      cachedNowMs = Date.now();
    }
    if (!clockTimer) {
      clockTimer = setInterval(() => {
        cachedNowMs = Date.now();
        for (const listener of clockListeners) {
          listener();
        }
      }, 30_000);
    }
  }
  return () => {
    clockListeners.delete(callback);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function getClientClockSnapshot(): number | null {
  if (typeof window === "undefined") return null;
  if (cachedNowMs === 0) {
    cachedNowMs = Date.now();
  }
  return cachedNowMs;
}

function getServerClockSnapshot(): number | null {
  return null;
}

export function MatchCenterClient({
  tournament,
  matches,
}: MatchCenterClientProps) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const nowMs = useSyncExternalStore(
    subscribeClock,
    getClientClockSnapshot,
    getServerClockSnapshot,
  );

  const counts = useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let finished = 0;
    for (const m of matches) {
      if (m.status === "live") live += 1;
      else if (m.status === "scheduled") scheduled += 1;
      else if (m.status === "finished") finished += 1;
    }
    return { all: matches.length, live, scheduled, finished };
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const list =
      activeFilter === "all"
        ? [...matches]
        : matches.filter((m) => m.status === activeFilter);

    // Order: LIVE first, then UPCOMING (soonest first), then FINISHED (latest first)
    const statusWeight = (status: MatchWithRelations["status"]): number => {
      if (status === "live") return 0;
      if (status === "scheduled") return 1;
      return 2;
    };

    return list.sort((a, b) => {
      const weightDiff = statusWeight(a.status) - statusWeight(b.status);
      if (weightDiff !== 0) return weightDiff;
      const timeA = Date.parse(a.scheduled_at);
      const timeB = Date.parse(b.scheduled_at);
      if (a.status === "finished") return timeB - timeA;
      return timeA - timeB;
    });
  }, [matches, activeFilter]);

  const filterOptions: ReadonlyArray<{
    key: FilterKey;
    label: string;
    count: number;
    isLive?: boolean;
  }> = [
    { key: "all", label: "Tất cả", count: counts.all },
    {
      key: "live",
      label: "Đang diễn ra",
      count: counts.live,
      isLive: true,
    },
    { key: "scheduled", label: "Sắp tới", count: counts.scheduled },
    { key: "finished", label: "Đã kết thúc", count: counts.finished },
  ];

  return (
    <div className="space-y-6">
      {/* Tournament Broadcast Header */}
      <section className="cs2-tactical-grid relative overflow-hidden rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5 rounded bg-status-live/15 px-2 py-0.5 font-mono font-bold text-status-live">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {counts.live} trận đang trực tiếp
              </span>
              {tournament.location ? (
                <span className="inline-flex items-center gap-1 text-text-secondary">
                  <MapPin className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  {tournament.location}
                </span>
              ) : null}
            </div>

            <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
              {tournament.name} — {tournament.current_stage}
            </h1>

            <p className="max-w-2xl text-sm text-text-secondary">
              Lịch thi đấu quy đổi tự động sang giờ Việt Nam (GMT+7), ưu tiên
              luồng bình luận Tiếng Việt chính chủ và hỗ trợ Chống Spoiler tức
              thì.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border-subtle bg-bg-primary/90 px-3 font-mono text-xs text-text-secondary">
              <CalendarClock
                className="h-3.5 w-3.5 text-cs2-ct"
                aria-hidden="true"
              />
              <span>Giờ VN (GMT+7)</span>
            </span>
            <Link
              href="/standings"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border-subtle bg-bg-elevated px-3.5 text-xs font-semibold text-text-primary transition-colors hover:border-cs2-t/60 sm:min-h-[38px]"
            >
              <Trophy className="h-4 w-4 text-cs2-t" aria-hidden="true" />
              <span>Xem bảng Swiss</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section aria-label="Bộ lọc trận đấu" className="space-y-4">
        <div
          role="tablist"
          aria-label="Lọc trạng thái trận đấu"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {filterOptions.map((opt) => {
            const selected = activeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveFilter(opt.key)}
                className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                  selected
                    ? "border-cs2-t bg-bg-elevated text-text-primary"
                    : "border-border-subtle bg-bg-surface text-text-secondary hover:border-[#3a4254] hover:text-text-primary"
                }`}
              >
                {opt.isLive ? (
                  <span className="animate-live-beacon h-2 w-2 rounded-full bg-status-live" />
                ) : null}
                <span>{opt.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    selected
                      ? opt.isLive
                        ? "bg-status-live/20 text-status-live"
                        : "bg-cs2-t/20 text-cs2-t"
                      : "bg-bg-primary text-text-muted"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Match List */}
        {filteredMatches.length > 0 ? (
          <div className="space-y-3">
            {filteredMatches.map((match) => (
              <MatchCard key={match.id} match={match} nowMs={nowMs} />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-border-subtle bg-bg-surface p-8 text-center">
            <p className="text-sm font-semibold text-text-primary">
              Không có trận đấu nào trong mục này
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Chuyển sang bộ lọc &ldquo;Tất cả&rdquo; để xem trọn bộ lịch thi đấu
              Stage 3.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-md border border-cs2-t/50 bg-cs2-t/15 px-4 text-xs font-semibold text-cs2-t hover:bg-cs2-t/25"
            >
              Xem tất cả trận đấu
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
