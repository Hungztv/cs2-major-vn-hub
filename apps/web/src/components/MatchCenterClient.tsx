"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CalendarClock,
  MapPin,
  Radio,
  Search,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import { useFollowedTeams } from "@/hooks/useFollowedTeams";
import type { MatchWithRelations, Team, Tournament } from "@/types/database";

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

function matchesSearchQuery(match: MatchWithRelations, query: string): boolean {
  const teamAName = match.team_a?.name.toLowerCase() ?? "";
  const teamAAcronym = match.team_a?.acronym.toLowerCase() ?? "";
  const teamBName = match.team_b?.name.toLowerCase() ?? "";
  const teamBAcronym = match.team_b?.acronym.toLowerCase() ?? "";
  return (
    teamAName.includes(query) ||
    teamAAcronym.includes(query) ||
    teamBName.includes(query) ||
    teamBAcronym.includes(query)
  );
}

export function MatchCenterClient({
  tournament,
  matches,
}: MatchCenterClientProps) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [onlyFollowed, setOnlyFollowed] = useState(false);

  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());

  const { followedTeamIds, followedSet, toggleFollowTeam } = useFollowedTeams();

  const nowMs = useSyncExternalStore(
    subscribeClock,
    getClientClockSnapshot,
    getServerClockSnapshot,
  );

  // Extract unique teams appearing in matches for quick-filter pills (followed teams float first)
  const quickTeams = useMemo(() => {
    const byId = new Map<string, { team: Team; matchCount: number }>();
    const addTeam = (team: Team | null) => {
      if (!team) return;
      const existing = byId.get(team.id);
      if (existing) {
        existing.matchCount += 1;
      } else {
        byId.set(team.id, { team, matchCount: 1 });
      }
    };
    for (const m of matches) {
      addTeam(m.team_a);
      addTeam(m.team_b);
    }

    return Array.from(byId.values())
      .sort((a, b) => {
        const aFollowed = followedSet.has(a.team.id) ? 1 : 0;
        const bFollowed = followedSet.has(b.team.id) ? 1 : 0;
        if (bFollowed !== aFollowed) return bFollowed - aFollowed;
        if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
        return a.team.acronym.localeCompare(b.team.acronym);
      })
      .map((item) => item.team);
  }, [matches, followedSet]);

  const totalLiveCount = useMemo(() => {
    let live = 0;
    for (const m of matches) {
      if (m.status === "live") live += 1;
    }
    return live;
  }, [matches]);

  // Apply team search, quick team pill, and followed-only filters first
  const teamFilteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (onlyFollowed) {
        const hasFollowedTeam =
          (m.team_a !== null && followedSet.has(m.team_a.id)) ||
          (m.team_b !== null && followedSet.has(m.team_b.id));
        if (!hasFollowedTeam) return false;
      }

      if (selectedTeamId) {
        if (
          m.team_a?.id !== selectedTeamId &&
          m.team_b?.id !== selectedTeamId
        ) {
          return false;
        }
      }

      if (deferredSearch.length > 0 && !matchesSearchQuery(m, deferredSearch)) {
        return false;
      }

      return true;
    });
  }, [matches, onlyFollowed, followedSet, selectedTeamId, deferredSearch]);

  const counts = useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let finished = 0;
    for (const m of teamFilteredMatches) {
      if (m.status === "live") live += 1;
      else if (m.status === "scheduled") scheduled += 1;
      else if (m.status === "finished") finished += 1;
    }
    return { all: teamFilteredMatches.length, live, scheduled, finished };
  }, [teamFilteredMatches]);

  const filteredMatches = useMemo(() => {
    const list =
      activeFilter === "all"
        ? [...teamFilteredMatches]
        : teamFilteredMatches.filter((m) => m.status === activeFilter);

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
  }, [teamFilteredMatches, activeFilter]);

  const hasActiveTeamFilter =
    searchQuery.trim().length > 0 || selectedTeamId !== null || onlyFollowed;

  const resetAllFilters = () => {
    setActiveFilter("all");
    setSearchQuery("");
    setSelectedTeamId(null);
    setOnlyFollowed(false);
  };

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
                {totalLiveCount} trận đang trực tiếp
              </span>
              {tournament.location ? (
                <span className="inline-flex items-center gap-1 text-text-secondary">
                  <MapPin
                    className="h-3.5 w-3.5 text-text-muted"
                    aria-hidden="true"
                  />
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
              <span>Bảng Swiss &amp; Playoffs</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Filter Bar + Quick Team Search & Follow Pins */}
      <section aria-label="Bộ lọc trận đấu" className="space-y-4">
        {/* Row 1: Status Tabs */}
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

        {/* Row 2: Team Search Input + Followed Filter + Quick Team Pills */}
        <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-surface p-3.5 sm:p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh theo tên đội hoặc viết tắt (NAVI, Spirit, G2, MOUZ...)"
                aria-label="Tìm kiếm trận đấu theo tên đội tuyển"
                className="min-h-[44px] w-full rounded-md border border-border-subtle bg-bg-primary pr-10 pl-9 text-sm text-text-primary placeholder:text-text-muted focus:border-cs2-t focus:outline-none sm:min-h-[40px]"
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Followed Teams Toggle */}
            <button
              type="button"
              aria-pressed={onlyFollowed}
              onClick={() => setOnlyFollowed((prev) => !prev)}
              className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border px-3.5 text-xs font-semibold transition-colors sm:min-h-[40px] sm:text-sm ${
                onlyFollowed
                  ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                  : "border-border-subtle bg-bg-primary text-text-secondary hover:border-[#3a4254] hover:text-text-primary"
              }`}
            >
              <Star
                className={`h-4 w-4 ${
                  onlyFollowed || followedTeamIds.length > 0
                    ? "fill-cs2-t text-cs2-t"
                    : "text-text-muted"
                }`}
                aria-hidden="true"
              />
              <span>Đang theo dõi</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                  onlyFollowed
                    ? "bg-cs2-t text-bg-primary"
                    : "bg-bg-elevated text-text-muted"
                }`}
              >
                {followedTeamIds.length}
              </span>
            </button>

            {hasActiveTeamFilter ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary sm:min-h-[40px]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa lọc</span>
              </button>
            ) : null}
          </div>

          {/* Quick-Select Team Pills with Star/Pin Toggle */}
          {quickTeams.length > 0 ? (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="shrink-0 text-xs font-medium text-text-muted">
                Đội nổi bật:
              </span>
              {quickTeams.map((team) => {
                const isSelected = selectedTeamId === team.id;
                const isStarred = followedSet.has(team.id);

                return (
                  <div
                    key={team.id}
                    className={`inline-flex shrink-0 items-center overflow-hidden rounded-md border transition-colors ${
                      isSelected
                        ? "border-cs2-t bg-cs2-t/15"
                        : isStarred
                          ? "border-cs2-t/40 bg-bg-primary"
                          : "border-border-subtle bg-bg-primary hover:border-[#3a4254]"
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedTeamId((prev) =>
                          prev === team.id ? null : team.id,
                        )
                      }
                      title={`Lọc các trận đấu của ${team.name}`}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 px-2.5 text-xs font-semibold transition-colors ${
                        isSelected
                          ? "text-cs2-t"
                          : "text-text-primary hover:text-cs2-t"
                      }`}
                    >
                      <span className="font-mono font-bold">
                        {team.acronym}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isStarred}
                      aria-label={
                        isStarred
                          ? `Bỏ theo dõi ${team.name}`
                          : `Theo dõi ${team.name}`
                      }
                      title={
                        isStarred
                          ? `Đang theo dõi ${team.name} — bấm để bỏ ghim`
                          : `Theo dõi / ghim ${team.name}`
                      }
                      onClick={() => toggleFollowTeam(team.id)}
                      className={`inline-flex min-h-[36px] min-w-[32px] cursor-pointer items-center justify-center border-l transition-colors ${
                        isSelected
                          ? "border-cs2-t/35 hover:bg-cs2-t/20"
                          : "border-border-subtle hover:bg-bg-elevated"
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isStarred
                            ? "fill-cs2-t text-cs2-t"
                            : "text-text-muted hover:text-cs2-t"
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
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
              {onlyFollowed && followedTeamIds.length === 0
                ? "Bạn chưa theo dõi đội tuyển nào"
                : "Không tìm thấy trận đấu phù hợp"}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              {onlyFollowed && followedTeamIds.length === 0
                ? "Bấm biểu tượng ngôi sao ★ cạnh tên đội ở thanh phía trên để ghim các đội yêu thích (ví dụ: NAVI, Spirit, G2)."
                : "Thử đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ lịch thi đấu."}
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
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
