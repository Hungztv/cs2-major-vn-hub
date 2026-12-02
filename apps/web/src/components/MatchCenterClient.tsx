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
  CheckCircle2,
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
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type { YouTubeHighlightVideo } from "@/lib/adapters/youtube-rss";
import { formatVnFullDateTime } from "@/lib/format-time";
import type { MatchWithRelations, Team, Tournament } from "@/types/database";

type FilterKey = "all" | "live" | "scheduled" | "finished";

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
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [activeHighlight, setActiveHighlight] =
    useState<YouTubeHighlightVideo | null>(null);
  const [modalTitleRevealed, setModalTitleRevealed] = useState(false);

  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());
  const { followedTeamIds, followedSet, toggleFollowTeam } = useFollowedTeams();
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

  // Extract unique tournaments present in matches for quick tournament filter bar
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

  // Extract unique teams appearing in current tournament scope for quick-filter pills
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
    for (const m of tournamentScopedMatches) {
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
  }, [tournamentScopedMatches, followedSet]);

  const totalLiveCount = useMemo(() => {
    let live = 0;
    for (const m of tournamentScopedMatches) {
      if (m.status === "live") live += 1;
    }
    return live;
  }, [tournamentScopedMatches]);

  // Apply search, quick team pill, and followed-only filters
  const filteredPool = useMemo(() => {
    return tournamentScopedMatches.filter((m) => {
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
  }, [
    tournamentScopedMatches,
    onlyFollowed,
    followedSet,
    selectedTeamId,
    deferredSearch,
  ]);

  // Partition into 3 crisp, properly sorted status blocks: LIVE -> UPCOMING -> FINISHED
  const groupedMatches = useMemo(() => {
    const live: MatchWithRelations[] = [];
    const scheduled: MatchWithRelations[] = [];
    const finished: MatchWithRelations[] = [];

    for (const m of filteredPool) {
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
  }, [filteredPool]);

  const counts = {
    all:
      groupedMatches.live.length +
      groupedMatches.scheduled.length +
      groupedMatches.finished.length,
    live: groupedMatches.live.length,
    scheduled: groupedMatches.scheduled.length,
    finished: groupedMatches.finished.length,
  };

  const hasAnyFilter =
    selectedTournamentId !== null ||
    activeFilter !== "all" ||
    searchQuery.trim().length > 0 ||
    selectedTeamId !== null ||
    onlyFollowed;

  const resetAllFilters = () => {
    setSelectedTournamentId(null);
    setActiveFilter("all");
    setSearchQuery("");
    setSelectedTeamId(null);
    setOnlyFollowed(false);
  };

  const statusTabs: ReadonlyArray<{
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
    { key: "scheduled", label: "Sắp diễn ra", count: counts.scheduled },
    { key: "finished", label: "Đã kết thúc", count: counts.finished },
  ];

  const showLiveBlock =
    (activeFilter === "all" || activeFilter === "live") &&
    groupedMatches.live.length > 0;
  const showScheduledBlock =
    (activeFilter === "all" || activeFilter === "scheduled") &&
    groupedMatches.scheduled.length > 0;
  const showFinishedBlock =
    (activeFilter === "all" || activeFilter === "finished") &&
    groupedMatches.finished.length > 0;

  const hasVisibleMatches =
    showLiveBlock || showScheduledBlock || showFinishedBlock;

  return (
    <div className="space-y-7">
      {/* Tournament Broadcast Header */}
      <section className="cs2-tactical-grid cs2-card-shadow relative overflow-hidden rounded-xl border border-border-subtle bg-bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5 rounded bg-status-live/15 px-2.5 py-0.5 font-mono font-bold text-status-live">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {totalLiveCount} trận đang trực tiếp
              </span>
              {activeTournamentHeader.location ? (
                <span className="inline-flex items-center gap-1 text-text-secondary">
                  <MapPin
                    className="h-3.5 w-3.5 text-text-muted"
                    aria-hidden="true"
                  />
                  {activeTournamentHeader.location}
                </span>
              ) : null}
            </div>

            <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
              {selectedTournamentId
                ? activeTournamentHeader.name
                : `${activeTournamentHeader.name}${
                    activeTournamentHeader.current_stage
                      ? ` — ${activeTournamentHeader.current_stage}`
                      : ""
                  }`}
            </h1>

            <p className="max-w-2xl text-sm text-text-secondary">
              Lịch thi đấu quy đổi tự động sang giờ Việt Nam (GMT+7), ưu tiên
              luồng bình luận Tiếng Việt chính chủ và hỗ trợ Chống Spoiler tức
              thì.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 font-mono text-xs text-text-secondary">
              <CalendarClock
                className="h-3.5 w-3.5 text-cs2-ct"
                aria-hidden="true"
              />
              <span>Giờ VN (GMT+7)</span>
            </span>
            <Link
              href="/standings"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 text-xs font-bold text-text-primary transition-colors hover:border-cs2-t/60 sm:min-h-[38px]"
            >
              <Trophy className="h-4 w-4 text-cs2-t" aria-hidden="true" />
              <span>Bảng Swiss &amp; Playoffs</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Latest CS2 Highlights Section (4-col desktop grid / horizontal scroll mobile) */}
      {highlights.length > 0 ? (
        <section aria-label="Highlight mới nhất" className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cs2-t/15 text-cs2-t">
                <Film className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-text-primary sm:text-lg">
                Highlight mới nhất
              </h2>
              <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-xs font-bold text-text-secondary tabular-nums">
                {highlights.length}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs text-text-muted">
              {isSpoilerFree ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-cs2-t/40 bg-cs2-t/10 px-2 py-0.5 font-semibold text-cs2-t">
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Đang che spoiler</span>
                </span>
              ) : (
                <span className="font-mono">YouTube RSS · Tự động cập nhật</span>
              )}
            </div>
          </div>

          <div className="-mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:pb-0">
            {highlights.map((video) => (
              <button
                key={video.videoId}
                type="button"
                onClick={() => openHighlightModal(video)}
                className="cs2-card-shadow group flex w-[264px] shrink-0 snap-start cursor-pointer flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface text-left transition-all hover:border-cs2-t/60 sm:w-[280px] lg:w-auto lg:shrink"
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
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/65 text-cs2-t backdrop-blur-sm transition-transform group-hover:scale-105">
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] leading-snug font-semibold text-white/95">
                        Video Highlight — Bấm để xem (đã ẩn tiêu đề)
                      </span>
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white shadow-md transition-transform group-hover:scale-110 group-hover:bg-cs2-t group-hover:text-cs2-t-fg">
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

                <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                  <p className="line-clamp-2 text-xs leading-snug font-bold text-text-primary transition-colors group-hover:text-cs2-t sm:text-[13px]">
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

      {/* Filter Controls: Tournament Quick Filter + Status Tabs + Team Search */}
      <section aria-label="Bộ lọc trận đấu" className="space-y-3.5">
        {/* Quick Tournament Filter Pills */}
        {tournamentOptions.length > 1 ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="shrink-0 text-xs font-bold text-text-muted uppercase">
              Giải đấu:
            </span>
            <button
              type="button"
              aria-pressed={selectedTournamentId === null}
              onClick={() => {
                setSelectedTournamentId(null);
                setSelectedTeamId(null);
              }}
              className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                selectedTournamentId === null
                  ? "border-cs2-ct bg-cs2-ct/15 text-cs2-ct"
                  : "border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              <span>Tất cả giải</span>
              <span className="rounded bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] text-text-muted tabular-nums">
                {matches.length}
              </span>
            </button>

            {tournamentOptions.map((opt) => {
              const active = selectedTournamentId === opt.tournament.id;
              return (
                <button
                  key={opt.tournament.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedTournamentId((prev) =>
                      prev === opt.tournament.id ? null : opt.tournament.id,
                    );
                    setSelectedTeamId(null);
                  }}
                  className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-cs2-t bg-cs2-t/15 text-text-primary ring-1 ring-cs2-t/30"
                      : "border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
                  }`}
                >
                  {opt.liveCount > 0 ? (
                    <span className="animate-live-beacon h-2 w-2 rounded-full bg-status-live" />
                  ) : null}
                  <span className="max-w-[220px] truncate">
                    {opt.tournament.short_name || opt.tournament.name}
                  </span>
                  <span className="rounded bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] text-text-muted tabular-nums">
                    {opt.matchCount}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Status Tabs + Search & Followed Filter Card */}
        <div className="cs2-card-shadow space-y-3 rounded-xl border border-border-subtle bg-bg-surface p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Status Filter Tabs */}
            <div
              role="tablist"
              aria-label="Lọc trạng thái trận đấu"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
            >
              {statusTabs.map((opt) => {
                const selected = activeFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveFilter(opt.key)}
                    className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors sm:text-sm ${
                      selected
                        ? "border-cs2-t bg-bg-elevated text-text-primary"
                        : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    {opt.isLive && opt.count > 0 ? (
                      <span className="animate-live-beacon h-2 w-2 rounded-full bg-status-live" />
                    ) : null}
                    <span>{opt.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                        selected
                          ? opt.isLive
                            ? "bg-status-live/18 text-status-live"
                            : "bg-cs2-t/18 text-cs2-t"
                          : "bg-bg-elevated text-text-muted"
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search + Followed Toggle */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:min-w-[360px]">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm đội tuyển (NAVI, Spirit, Vitality...)"
                  aria-label="Tìm kiếm trận đấu theo tên đội tuyển"
                  className="min-h-[38px] w-full rounded-lg border border-border-subtle bg-bg-primary pr-9 pl-9 text-sm text-text-primary placeholder:text-text-muted focus:border-cs2-t focus:outline-none"
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                aria-pressed={onlyFollowed}
                onClick={() => setOnlyFollowed((prev) => !prev)}
                className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors sm:text-sm ${
                  onlyFollowed
                    ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                    : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    onlyFollowed || followedTeamIds.length > 0
                      ? "fill-cs2-t text-cs2-t"
                      : "text-text-muted"
                  }`}
                  aria-hidden="true"
                />
                <span>Theo dõi</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    onlyFollowed
                      ? "bg-cs2-t text-cs2-t-fg"
                      : "bg-bg-elevated text-text-muted"
                  }`}
                >
                  {followedTeamIds.length}
                </span>
              </button>

              {hasAnyFilter ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Đặt lại</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Quick-Select Team Pills */}
          {quickTeams.length > 0 ? (
            <div className="flex items-center gap-2 overflow-x-auto border-t border-border-subtle/70 pt-3">
              <span className="shrink-0 text-xs font-medium text-text-muted">
                Lọc nhanh đội:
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
                          : "border-border-subtle bg-bg-primary hover:border-border-strong"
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
                      className={`inline-flex min-h-[32px] cursor-pointer items-center px-2.5 font-mono text-xs font-bold transition-colors ${
                        isSelected
                          ? "text-cs2-t"
                          : "text-text-primary hover:text-cs2-t"
                      }`}
                    >
                      {team.acronym}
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
                      className={`inline-flex min-h-[32px] min-w-[28px] cursor-pointer items-center justify-center border-l transition-colors ${
                        isSelected
                          ? "border-cs2-t/35 hover:bg-cs2-t/20"
                          : "border-border-subtle hover:bg-bg-elevated"
                      }`}
                    >
                      <Star
                        className={`h-3 w-3 ${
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
      </section>

      {/* 3 Distinct Airy Match Sections: LIVE -> UPCOMING -> FINISHED */}
      {hasVisibleMatches ? (
        <div className="space-y-8">
          {/* Block 1: LIVE Matches (Prominent Top Block) */}
          {showLiveBlock ? (
            <section
              aria-label="Trận đấu đang diễn ra trực tiếp"
              className="space-y-3.5 rounded-2xl border border-status-live/30 bg-status-live/[0.04] p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-status-live/15 text-status-live">
                    <Radio className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-extrabold tracking-tight text-text-primary sm:text-lg">
                    Đang diễn ra (LIVE)
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-status-live/15 px-2.5 py-0.5 font-mono text-xs font-bold text-status-live tabular-nums">
                    <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                    {groupedMatches.live.length}
                  </span>
                </div>
                <span className="hidden text-xs font-medium text-status-live/85 sm:inline">
                  Cập nhật tỷ số trực tiếp
                </span>
              </div>

              <div className="space-y-3">
                {groupedMatches.live.map((match) => (
                  <MatchCard key={match.id} match={match} nowMs={nowMs} />
                ))}
              </div>
            </section>
          ) : null}

          {/* Block 2: Upcoming Matches */}
          {showScheduledBlock ? (
            <section aria-label="Trận đấu sắp diễn ra" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cs2-ct/15 text-cs2-ct">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-extrabold tracking-tight text-text-primary sm:text-lg">
                    Sắp diễn ra
                  </h2>
                  <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-xs font-bold text-text-secondary tabular-nums">
                    {groupedMatches.scheduled.length}
                  </span>
                </div>
                <span className="font-mono text-xs text-text-muted">
                  Sắp xếp gần nhất trước · GMT+7
                </span>
              </div>

              <div className="space-y-3">
                {groupedMatches.scheduled.map((match) => (
                  <MatchCard key={match.id} match={match} nowMs={nowMs} />
                ))}
              </div>
            </section>
          ) : null}

          {/* Block 3: Finished Matches */}
          {showFinishedBlock ? (
            <section aria-label="Trận đấu đã kết thúc" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-extrabold tracking-tight text-text-primary sm:text-lg">
                    Đã kết thúc
                  </h2>
                  <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-xs font-bold text-text-secondary tabular-nums">
                    {groupedMatches.finished.length}
                  </span>
                </div>
                <span className="font-mono text-xs text-text-muted">
                  Mới nhất trước
                </span>
              </div>

              <div className="space-y-3">
                {groupedMatches.finished.map((match) => (
                  <MatchCard key={match.id} match={match} nowMs={nowMs} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-8 text-center">
          <p className="text-sm font-bold text-text-primary">
            {onlyFollowed && followedTeamIds.length === 0
              ? "Bạn chưa theo dõi đội tuyển nào"
              : "Không tìm thấy trận đấu phù hợp"}
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            {onlyFollowed && followedTeamIds.length === 0
              ? "Bấm biểu tượng ngôi sao ★ cạnh tên đội ở thanh phía trên để ghim các đội yêu thích (ví dụ: NAVI, Spirit, G2)."
              : "Thử đổi giải đấu, từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ lịch thi đấu."}
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 inline-flex min-h-[40px] cursor-pointer items-center rounded-lg border border-cs2-t/50 bg-cs2-t/15 px-4 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg"
          >
            Xem tất cả trận đấu
          </button>
        </div>
      )}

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
