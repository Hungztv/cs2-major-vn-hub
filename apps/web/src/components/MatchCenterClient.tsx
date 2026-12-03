"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  MapPin,
  Play,
  Radio,
  Search,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import { useFollowedTeams } from "@/hooks/useFollowedTeams";
import { useLiveMatchSync } from "@/hooks/useLiveMatchSync";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type { YouTubeHighlightVideo } from "@/lib/adapters/youtube-rss";
import {
  formatVnFullDateTime,
  formatVnWeekdayDate,
  getVnDayKey,
} from "@/lib/format-time";
import type { MatchWithRelations, Tournament } from "@/types/database";

type FilterKey = "all" | "live" | "scheduled" | "finished" | "followed";

interface MatchCenterClientProps {
  tournament: Tournament;
  matches: readonly MatchWithRelations[];
  highlights?: readonly YouTubeHighlightVideo[];
}

interface TournamentFilterOption {
  tournament: Tournament;
  matchCount: number;
  liveCount: number;
  latestMs: number;
}

interface DayMatchGroup {
  dayKey: string;
  weekdayLabel: string;
  matches: MatchWithRelations[];
}

function groupMatchesByVnDay(
  list: readonly MatchWithRelations[],
): DayMatchGroup[] {
  const groups: DayMatchGroup[] = [];
  const byKey = new Map<string, DayMatchGroup>();

  for (const match of list) {
    const dayKey = getVnDayKey(match.scheduled_at);
    const existing = byKey.get(dayKey);
    if (existing) {
      existing.matches.push(match);
    } else {
      const created: DayMatchGroup = {
        dayKey,
        weekdayLabel: formatVnWeekdayDate(match.scheduled_at),
        matches: [match],
      };
      byKey.set(dayKey, created);
      groups.push(created);
    }
  }

  return groups;
}

function getRelativeVnDayTag(
  dayKey: string,
  nowMs: number | null,
): { label: string; tone: "today" | "tomorrow" | "yesterday" } | null {
  if (nowMs === null) return null;
  const ONE_DAY_MS = 86_400_000;
  if (dayKey === getVnDayKey(new Date(nowMs))) {
    return { label: "Hôm nay", tone: "today" };
  }
  if (dayKey === getVnDayKey(new Date(nowMs + ONE_DAY_MS))) {
    return { label: "Ngày mai", tone: "tomorrow" };
  }
  if (dayKey === getVnDayKey(new Date(nowMs - ONE_DAY_MS))) {
    return { label: "Hôm qua", tone: "yesterday" };
  }
  return null;
}

const INITIAL_HIGHLIGHTS_COUNT = 4;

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

function formatTournamentHeading(
  name: string,
  currentStage?: string | null,
): string {
  const rawParts = name
    .split(/\s*(?:—|–)\s*|\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const dedupedParts: string[] = [];
  for (const part of rawParts) {
    const prev = dedupedParts[dedupedParts.length - 1];
    const partLower = part.toLowerCase();
    if (
      prev &&
      (prev.toLowerCase() === partLower ||
        prev.toLowerCase().endsWith(partLower))
    ) {
      continue;
    }
    dedupedParts.push(part);
  }

  const cleanName = dedupedParts.join(" — ") || name.trim();
  const stage = currentStage?.trim();
  if (!stage) return cleanName;

  if (cleanName.toLowerCase().includes(stage.toLowerCase())) {
    return cleanName;
  }

  return `${cleanName} — ${stage}`;
}

function matchesSearchQuery(match: MatchWithRelations, query: string): boolean {
  const teamAName = match.team_a?.name.toLowerCase() ?? "";
  const teamAAcronym = match.team_a?.acronym.toLowerCase() ?? "";
  const teamBName = match.team_b?.name.toLowerCase() ?? "";
  const teamBAcronym = match.team_b?.acronym.toLowerCase() ?? "";
  const tourName = match.tournament.name.toLowerCase();
  return (
    teamAName.includes(query) ||
    teamAAcronym.includes(query) ||
    teamBName.includes(query) ||
    teamBAcronym.includes(query) ||
    tourName.includes(query)
  );
}

export function MatchCenterClient({
  tournament,
  matches,
  highlights = [],
}: MatchCenterClientProps) {
  const [selectedTournamentId, setSelectedTournamentId] = useState<
    string | null
  >(null);
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllHighlights, setShowAllHighlights] = useState(false);
  const [activeHighlight, setActiveHighlight] =
    useState<YouTubeHighlightVideo | null>(null);
  const [modalTitleRevealed, setModalTitleRevealed] = useState(false);

  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());
  const { followedTeamIds, followedSet } = useFollowedTeams();
  const { isSpoilerFree } = useSpoilerFree();

  useEffect(() => {
    if (!activeHighlight) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveHighlight(null);
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeHighlight]);

  const openHighlightModal = (video: YouTubeHighlightVideo) => {
    setModalTitleRevealed(false);
    setActiveHighlight(video);
  };

  const closeHighlightModal = () => {
    setActiveHighlight(null);
    setModalTitleRevealed(false);
  };

  const nowMs = useSyncExternalStore(
    subscribeClock,
    getClientClockSnapshot,
    getServerClockSnapshot,
  );

  // Auto-sync live scores & streams when any match is live or near/past kickoff time
  const hasLiveOrDueMatch = useMemo(() => {
    const refMs = nowMs ?? 0;
    return matches.some((m) => {
      if (m.status === "live") return true;
      if (m.status !== "scheduled" || refMs === 0) return false;
      const schedMs = Date.parse(m.scheduled_at);
      if (!Number.isFinite(schedMs)) return false;
      return (
        schedMs <= refMs + 10 * 60 * 1_000 &&
        schedMs >= refMs - 8 * 60 * 60 * 1_000
      );
    });
  }, [matches, nowMs]);

  useLiveMatchSync(hasLiveOrDueMatch);

  // Extract unique tournaments present in matches for dropdown filter
  const tournamentOptions = useMemo<TournamentFilterOption[]>(() => {
    const byId = new Map<string, TournamentFilterOption>();
    for (const m of matches) {
      const ms = Date.parse(m.scheduled_at) || 0;
      const existing = byId.get(m.tournament_id);
      if (existing) {
        existing.matchCount += 1;
        if (m.status === "live") existing.liveCount += 1;
        if (ms > existing.latestMs) existing.latestMs = ms;
      } else {
        byId.set(m.tournament_id, {
          tournament: m.tournament,
          matchCount: 1,
          liveCount: m.status === "live" ? 1 : 0,
          latestMs: ms,
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) => {
      if (b.liveCount !== a.liveCount) return b.liveCount - a.liveCount;
      const rank = (s: Tournament["status"]) =>
        s === "ongoing" ? 0 : s === "upcoming" ? 1 : 2;
      const rDiff = rank(a.tournament.status) - rank(b.tournament.status);
      if (rDiff !== 0) return rDiff;
      return b.latestMs - a.latestMs;
    });
  }, [matches]);

  // Scope matches by selected tournament first
  const tournamentScopedMatches = useMemo(() => {
    if (!selectedTournamentId) return matches;
    return matches.filter((m) => m.tournament_id === selectedTournamentId);
  }, [matches, selectedTournamentId]);

  const activeTournamentHeader = useMemo(() => {
    if (!selectedTournamentId) return tournament;
    return (
      tournamentOptions.find((o) => o.tournament.id === selectedTournamentId)
        ?.tournament ?? tournament
    );
  }, [selectedTournamentId, tournamentOptions, tournament]);

  const heroTitle = useMemo(
    () =>
      formatTournamentHeading(
        activeTournamentHeader.name,
        activeTournamentHeader.current_stage,
      ),
    [activeTournamentHeader.name, activeTournamentHeader.current_stage],
  );

  const totalLiveCount = useMemo(() => {
    let live = 0;
    for (const m of tournamentScopedMatches) {
      if (m.status === "live") live += 1;
    }
    return live;
  }, [tournamentScopedMatches]);

  // Apply search query before tab counts
  const searchScopedMatches = useMemo(() => {
    if (deferredSearch.length === 0) return tournamentScopedMatches;
    return tournamentScopedMatches.filter((m) =>
      matchesSearchQuery(m, deferredSearch),
    );
  }, [tournamentScopedMatches, deferredSearch]);

  // Count per status tab + followed matches
  const tabCounts = useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let finished = 0;
    let followed = 0;

    for (const m of searchScopedMatches) {
      if (m.status === "live") live += 1;
      else if (m.status === "scheduled") scheduled += 1;
      else if (m.status === "finished") finished += 1;

      const hasFollowedTeam =
        (m.team_a !== null && followedSet.has(m.team_a.id)) ||
        (m.team_b !== null && followedSet.has(m.team_b.id));
      if (hasFollowedTeam) followed += 1;
    }

    return {
      all: live + scheduled + finished,
      live,
      scheduled,
      finished,
      followed,
    };
  }, [searchScopedMatches, followedSet]);

  // Partition visible matches into LIVE -> UPCOMING -> FINISHED
  const groupedMatches = useMemo(() => {
    const pool =
      activeFilter === "followed"
        ? searchScopedMatches.filter(
            (m) =>
              (m.team_a !== null && followedSet.has(m.team_a.id)) ||
              (m.team_b !== null && followedSet.has(m.team_b.id)),
          )
        : searchScopedMatches;

    const live: MatchWithRelations[] = [];
    const scheduled: MatchWithRelations[] = [];
    const finished: MatchWithRelations[] = [];

    for (const m of pool) {
      if (m.status === "live") live.push(m);
      else if (m.status === "scheduled") scheduled.push(m);
      else if (m.status === "finished") finished.push(m);
    }

    live.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
    scheduled.sort(
      (a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at),
    );
    finished.sort(
      (a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at),
    );

    return { live, scheduled, finished };
  }, [searchScopedMatches, activeFilter, followedSet]);

  const scheduledDayGroups = useMemo(
    () => groupMatchesByVnDay(groupedMatches.scheduled),
    [groupedMatches.scheduled],
  );
  const finishedDayGroups = useMemo(
    () => groupMatchesByVnDay(groupedMatches.finished),
    [groupedMatches.finished],
  );

  const hasAnyFilter =
    selectedTournamentId !== null ||
    activeFilter !== "all" ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setSelectedTournamentId(null);
    setActiveFilter("all");
    setSearchQuery("");
  };

  const statusTabs: ReadonlyArray<{
    key: FilterKey;
    label: string;
    count: number;
    isLive?: boolean;
    isFollowed?: boolean;
  }> = [
    { key: "all", label: "Tất cả", count: tabCounts.all },
    {
      key: "live",
      label: "Đang diễn ra",
      count: tabCounts.live,
      isLive: true,
    },
    { key: "scheduled", label: "Sắp diễn ra", count: tabCounts.scheduled },
    { key: "finished", label: "Đã kết thúc", count: tabCounts.finished },
    {
      key: "followed",
      label: "Theo dõi",
      count: tabCounts.followed,
      isFollowed: true,
    },
  ];

  const showLiveBlock =
    (activeFilter === "all" ||
      activeFilter === "live" ||
      activeFilter === "followed") &&
    groupedMatches.live.length > 0;
  const showScheduledBlock =
    (activeFilter === "all" ||
      activeFilter === "scheduled" ||
      activeFilter === "followed") &&
    groupedMatches.scheduled.length > 0;
  const showFinishedBlock =
    (activeFilter === "all" ||
      activeFilter === "finished" ||
      activeFilter === "followed") &&
    groupedMatches.finished.length > 0;

  const hasVisibleMatches =
    showLiveBlock || showScheduledBlock || showFinishedBlock;

  const visibleHighlights = showAllHighlights
    ? highlights
    : highlights.slice(0, INITIAL_HIGHLIGHTS_COUNT);
  const hiddenHighlightCount = Math.max(
    0,
    highlights.length - INITIAL_HIGHLIGHTS_COUNT,
  );

  return (
    <div className="space-y-4">
      {/* Compact Broadcast Hero Strip */}
      <header className="cs2-tactical-grid cs2-card-shadow relative overflow-hidden rounded-xl border border-border-subtle bg-bg-surface px-4 py-3 sm:px-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cs2-t via-cs2-ct to-transparent opacity-85"
        />
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="truncate text-base font-extrabold tracking-tight text-text-primary sm:text-xl">
              {heroTitle}
            </h1>

            {totalLiveCount > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-status-live/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-status-live ring-1 ring-status-live/30 tabular-nums">
                <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                {totalLiveCount} trận trực tiếp
              </span>
            ) : null}

            {activeTournamentHeader.location ? (
              <span className="hidden items-center gap-1 text-xs font-medium text-text-secondary sm:inline-flex">
                <MapPin
                  className="h-3.5 w-3.5 text-text-muted"
                  aria-hidden="true"
                />
                {activeTournamentHeader.location}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary/90 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-text-secondary md:inline-flex">
              <CalendarClock
                className="h-3.5 w-3.5 text-cs2-ct"
                aria-hidden="true"
              />
              <span>Giờ VN · GMT+7</span>
            </span>
            <Link
              href="/standings"
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-cs2-t/40 bg-bg-elevated px-3 text-xs font-bold text-text-primary transition-colors hover:border-cs2-t hover:text-cs2-t"
            >
              <Trophy className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
              <span>Bảng Swiss &amp; Playoffs</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Unified Single-Row Filter Toolbar (No horizontal scrollbars) */}
      <section
        aria-label="Bộ lọc trận đấu"
        className="cs2-card-shadow flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-bg-surface p-2.5 lg:flex-row lg:items-center lg:justify-between"
      >
        {/* Left: Status Tabs + Followed */}
        <div
          role="tablist"
          aria-label="Lọc trạng thái trận đấu"
          className="flex flex-wrap items-center gap-1"
        >
          {statusTabs.map((tab) => {
            const selected = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                  selected
                    ? tab.isFollowed
                      ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                      : "border-cs2-t/80 bg-bg-elevated text-text-primary"
                    : "border-transparent bg-transparent text-text-secondary hover:bg-bg-elevated/60 hover:text-text-primary"
                }`}
              >
                {tab.isLive && tab.count > 0 ? (
                  <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                ) : null}
                {tab.isFollowed ? (
                  <Star
                    className={`h-3.5 w-3.5 ${
                      selected || followedTeamIds.length > 0
                        ? "fill-cs2-t text-cs2-t"
                        : "text-text-muted"
                    }`}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{tab.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    selected
                      ? tab.isLive
                        ? "bg-status-live/18 text-status-live"
                        : tab.isFollowed
                          ? "bg-cs2-t text-cs2-t-fg"
                          : "bg-cs2-t/18 text-cs2-t"
                      : "bg-bg-primary text-text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Tournament/Stage Dropdown + Team Search + Reset */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
          {tournamentOptions.length > 0 ? (
            <div className="relative sm:w-[210px]">
              <select
                value={selectedTournamentId ?? ""}
                onChange={(e) =>
                  setSelectedTournamentId(e.target.value || null)
                }
                aria-label="Chọn giải đấu hoặc giai đoạn"
                className="h-8 w-full cursor-pointer appearance-none rounded-lg border border-border-subtle bg-bg-primary pr-8 pl-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-border-strong focus:border-cs2-t focus:outline-none"
              >
                <option value="" className="bg-bg-surface text-text-primary">
                  Tất cả giải đấu ({matches.length})
                </option>
                {tournamentOptions.map((opt) => {
                  const optionLabel = formatTournamentHeading(
                    opt.tournament.short_name || opt.tournament.name,
                    opt.tournament.current_stage,
                  );
                  return (
                    <option
                      key={opt.tournament.id}
                      value={opt.tournament.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {opt.liveCount > 0 ? "● " : ""}
                      {optionLabel} ({opt.matchCount})
                    </option>
                  );
                })}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
            </div>
          ) : null}

          <div className="relative sm:w-[200px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đội tuyển..."
              aria-label="Tìm kiếm trận đấu theo tên đội tuyển"
              className="h-8 w-full rounded-lg border border-border-subtle bg-bg-primary pr-7 pl-8 text-xs text-text-primary transition-colors placeholder:text-text-muted focus:border-cs2-t focus:outline-none"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute top-1/2 right-1 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {hasAnyFilter ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Primary Content: Broadcast LIVE Spotlight + Day-Grouped HLTV/VLR Schedule */}
      {hasVisibleMatches ? (
        <div className="space-y-6">
          {/* Block 1: LIVE Matches Spotlight */}
          {showLiveBlock ? (
            <section
              aria-label="Trận đấu đang diễn ra trực tiếp"
              className="cs2-card-shadow overflow-hidden rounded-xl border border-status-live/35 bg-bg-surface"
            >
              <div className="flex items-center justify-between gap-2 border-b border-status-live/20 bg-status-live/[0.07] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-status-live/15 text-status-live">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-extrabold tracking-tight text-text-primary">
                    Đang trực tiếp
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-status-live/15 px-2 py-0.5 font-mono text-[11px] font-bold text-status-live tabular-nums">
                    <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                    {groupedMatches.live.length}
                  </span>
                </div>
                <span className="hidden text-[11px] font-semibold text-status-live/85 sm:inline">
                  Cập nhật tỷ số &amp; map trực tiếp
                </span>
              </div>

              <div className="divide-y divide-border-subtle/75">
                {groupedMatches.live.map((match) => (
                  <MatchCard
                    key={match.id}
                    match={match}
                    nowMs={nowMs}
                    variant="row"
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Block 2: Upcoming Matches (Grouped by VN Calendar Day) */}
          {showScheduledBlock ? (
            <section aria-label="Trận đấu sắp diễn ra" className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-cs2-ct/15 text-cs2-ct">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-extrabold tracking-tight text-text-primary sm:text-[15px]">
                    Lịch thi đấu sắp tới
                  </h2>
                  <span className="rounded-full bg-bg-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
                    {groupedMatches.scheduled.length}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-text-muted">
                  Sắp xếp theo giờ VN (GMT+7)
                </span>
              </div>

              <div className="space-y-3">
                {scheduledDayGroups.map((dayGroup) => {
                  const relTag = getRelativeVnDayTag(dayGroup.dayKey, nowMs);
                  return (
                    <div
                      key={dayGroup.dayKey}
                      className="cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-bg-elevated/55 px-4 py-2">
                        <div className="flex items-center gap-2">
                          <CalendarDays
                            className="h-3.5 w-3.5 text-cs2-ct"
                            aria-hidden="true"
                          />
                          {relTag ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                relTag.tone === "today"
                                  ? "bg-cs2-t/18 text-cs2-t"
                                  : "bg-cs2-ct/15 text-cs2-ct"
                              }`}
                            >
                              {relTag.label}
                            </span>
                          ) : null}
                          <h3 className="text-xs font-bold text-text-primary sm:text-[13px]">
                            {dayGroup.weekdayLabel}
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-text-muted tabular-nums">
                          {dayGroup.matches.length} trận
                        </span>
                      </div>

                      <div className="divide-y divide-border-subtle/75">
                        {dayGroup.matches.map((match) => (
                          <MatchCard
                            key={match.id}
                            match={match}
                            nowMs={nowMs}
                            variant="row"
                            hideDateInTime
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Block 3: Finished Matches (Grouped by VN Calendar Day) */}
          {showFinishedBlock ? (
            <section aria-label="Trận đấu đã kết thúc" className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-bg-elevated text-text-secondary">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-extrabold tracking-tight text-text-primary sm:text-[15px]">
                    Kết quả gần đây
                  </h2>
                  <span className="rounded-full bg-bg-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
                    {groupedMatches.finished.length}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-text-muted">
                  Mới nhất trước
                </span>
              </div>

              <div className="space-y-3">
                {finishedDayGroups.map((dayGroup) => {
                  const relTag = getRelativeVnDayTag(dayGroup.dayKey, nowMs);
                  return (
                    <div
                      key={dayGroup.dayKey}
                      className="cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-bg-elevated/45 px-4 py-2">
                        <div className="flex items-center gap-2">
                          <CalendarDays
                            className="h-3.5 w-3.5 text-text-muted"
                            aria-hidden="true"
                          />
                          {relTag ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                                relTag.tone === "today"
                                  ? "bg-cs2-t/18 text-cs2-t"
                                  : "bg-bg-primary text-text-secondary"
                              }`}
                            >
                              {relTag.label}
                            </span>
                          ) : null}
                          <h3 className="text-xs font-bold text-text-primary sm:text-[13px]">
                            {dayGroup.weekdayLabel}
                          </h3>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-text-muted tabular-nums">
                          {dayGroup.matches.length} trận
                        </span>
                      </div>

                      <div className="divide-y divide-border-subtle/75">
                        {dayGroup.matches.map((match) => (
                          <MatchCard
                            key={match.id}
                            match={match}
                            nowMs={nowMs}
                            variant="row"
                            hideDateInTime
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border border-border-subtle bg-bg-surface p-8 text-center">
          <p className="text-sm font-bold text-text-primary">
            {activeFilter === "followed" && followedTeamIds.length === 0
              ? "Bạn chưa theo dõi đội tuyển nào"
              : "Không tìm thấy trận đấu phù hợp"}
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            {activeFilter === "followed" && followedTeamIds.length === 0
              ? "Mở trang đội tuyển từ bất kỳ trận đấu nào để theo dõi và lọc nhanh lịch thi đấu của họ tại đây."
              : "Thử đổi giải đấu, từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ lịch thi đấu."}
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 inline-flex h-9 cursor-pointer items-center rounded-lg border border-cs2-t/50 bg-cs2-t/15 px-4 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg"
          >
            Xem tất cả trận đấu
          </button>
        </div>
      )}

      {/* Secondary Content: Latest CS2 Highlights (Below Match List, 1 Row of 4 + Expand) */}
      {highlights.length > 0 ? (
        <section
          aria-label="Highlight mới nhất"
          className="space-y-3 border-t border-border-subtle pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-cs2-t" aria-hidden="true" />
              <h2 className="text-sm font-extrabold tracking-tight text-text-primary sm:text-base">
                Highlight mới nhất
              </h2>
              <span className="rounded-full bg-bg-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
                {highlights.length}
              </span>
              {isSpoilerFree ? (
                <span className="inline-flex items-center gap-1 rounded border border-cs2-t/40 bg-cs2-t/10 px-1.5 py-0.5 text-[11px] font-semibold text-cs2-t">
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Chống spoiler</span>
                </span>
              ) : null}
            </div>

            {hiddenHighlightCount > 0 ? (
              <button
                type="button"
                onClick={() => setShowAllHighlights((prev) => !prev)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-surface px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
              >
                {showAllHighlights ? (
                  <>
                    <span>Thu gọn</span>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <span>Xem thêm ({hiddenHighlightCount})</span>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                )}
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleHighlights.map((video) => (
              <button
                key={video.videoId}
                type="button"
                onClick={() => openHighlightModal(video)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface text-left transition-colors hover:border-cs2-t/60"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={video.thumbnailUrl}
                    alt={
                      isSpoilerFree
                        ? "Thumbnail video highlight đã làm mờ chống spoiler"
                        : video.title
                    }
                    loading="lazy"
                    className={`h-full w-full object-cover transition-transform duration-300 ${
                      isSpoilerFree
                        ? "scale-110 blur-lg brightness-45"
                        : "group-hover:scale-105"
                    }`}
                  />

                  {isSpoilerFree ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/45 p-3 text-center text-white">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/65 text-cs2-t backdrop-blur-sm transition-transform group-hover:scale-105">
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] leading-snug font-semibold text-white/95">
                        Bấm để xem (đã ẩn tiêu đề)
                      </span>
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white shadow-md transition-transform group-hover:scale-110 group-hover:bg-cs2-t group-hover:text-cs2-t-fg">
                        <Play
                          className="h-4 w-4 translate-x-0.5 fill-current"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  )}

                  <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-sm">
                    {video.channelName}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                  <p className="line-clamp-2 text-xs leading-snug font-bold text-text-primary transition-colors group-hover:text-cs2-t">
                    {isSpoilerFree
                      ? "Video Highlight — Bấm để xem (đã ẩn tiêu đề)"
                      : video.title}
                  </p>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-text-muted tabular-nums">
                    <span className="truncate">{video.channelName}</span>
                    <span className="shrink-0">
                      {formatVnFullDateTime(video.publishedAt).split(" ")[0]}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Direct In-Page YouTube Highlight Player Modal */}
      {activeHighlight ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trình phát Video Highlight CS2"
          onClick={closeHighlightModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-border-subtle bg-bg-surface shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3 sm:px-5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-cs2-t/15 px-2 py-0.5 font-mono text-[11px] font-bold text-cs2-t">
                    <Film className="h-3 w-3" aria-hidden="true" />
                    HIGHLIGHT
                  </span>
                  <span className="text-xs font-semibold text-text-primary">
                    {activeHighlight.channelName}
                  </span>
                  <span className="font-mono text-xs text-text-muted tabular-nums">
                    {formatVnFullDateTime(activeHighlight.publishedAt)}
                  </span>
                </div>

                {isSpoilerFree && !modalTitleRevealed ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary sm:text-sm">
                      <EyeOff
                        className="h-3.5 w-3.5 shrink-0 text-cs2-t"
                        aria-hidden="true"
                      />
                      <span>Video Highlight — Đã ẩn tiêu đề chống spoiler</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setModalTitleRevealed(true)}
                      className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded border border-cs2-t/40 bg-cs2-t/10 px-2 text-[11px] font-semibold text-cs2-t hover:bg-cs2-t/20"
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      <span>Hiện tiêu đề</span>
                    </button>
                  </div>
                ) : (
                  <h3 className="line-clamp-2 text-sm font-bold text-text-primary sm:text-base">
                    {activeHighlight.title}
                  </h3>
                )}
              </div>

              <button
                type="button"
                onClick={closeHighlightModal}
                aria-label="Đóng trình phát highlight"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-bg-primary text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Embedded 16:9 YouTube No-Cookie Player */}
            <div className="relative aspect-video w-full bg-black">
              <iframe
                key={activeHighlight.videoId}
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeHighlight.videoId)}?rel=0&modestbranding=1&autoplay=1`}
                title={
                  isSpoilerFree && !modalTitleRevealed
                    ? "Video Highlight CS2"
                    : activeHighlight.title
                }
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-bg-primary/60 px-4 py-2.5 sm:px-5">
              <span className="text-xs text-text-muted">
                Nhấn ESC hoặc bấm ra ngoài để đóng
              </span>
              <a
                href={activeHighlight.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-cs2-t/50 bg-cs2-t/15 px-3 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mở trên YouTube</span>
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
