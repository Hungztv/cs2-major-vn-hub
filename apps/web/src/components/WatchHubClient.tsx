"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Globe,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Shuffle,
  Tv,
  Users,
} from "lucide-react";
import { MatchFanVoteCard } from "@/components/MatchFanVoteCard";
import { MatchHeadToHeadCard } from "@/components/MatchHeadToHeadCard";
import { MatchLiveComments } from "@/components/MatchLiveComments";
import { TeamLogo } from "@/components/TeamLogo";
import { useLiveMatchSync } from "@/hooks/useLiveMatchSync";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type { YouTubeHighlightVideo } from "@/lib/adapters/youtube-rss";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import type { MatchHeadToHeadData } from "@/lib/data-service";
import {
  formatMapName,
  formatViewerCount,
  formatVnFullDateTime,
} from "@/lib/format-time";
import type { MatchWithRelations, StreamWithCaster } from "@/types/database";

export interface ConcurrentLiveMatchItem {
  id: string;
  team_a_name: string;
  team_b_name: string;
  team_a_score: number;
  team_b_score: number;
  best_of: number;
  stream_count: number;
}

interface WatchHubClientProps {
  match: MatchWithRelations & {
    highlightVideo?: YouTubeHighlightVideo | null;
    highlightVideos?: YouTubeHighlightVideo[];
  };
  headToHead?: MatchHeadToHeadData | null;
  otherLiveMatches?: ConcurrentLiveMatchItem[];
}

const PREFERRED_CASTER_STORAGE_KEY = "cs2_preferred_caster_slug";
const THEATER_MODE_STORAGE_KEY = "cs2_watch_theater_mode";

function pickSmartInitialStreamId(
  streams: readonly StreamWithCaster[],
  preferredCasterSlug: string | null,
): string {
  if (streams.length === 0) return "";

  if (preferredCasterSlug) {
    const preferredLive = streams.find(
      (s) =>
        s.caster.slug === preferredCasterSlug &&
        s.is_embeddable &&
        s.status === "live",
    );
    if (preferredLive) return preferredLive.id;

    const preferredAny = streams.find(
      (s) => s.caster.slug === preferredCasterSlug && s.is_embeddable,
    );
    if (preferredAny) return preferredAny.id;
  }

  const firstLiveEmbeddable = streams.find(
    (s) => s.is_embeddable && s.status === "live",
  );
  if (firstLiveEmbeddable) return firstLiveEmbeddable.id;

  const firstEmbeddable = streams.find((s) => s.is_embeddable);
  if (firstEmbeddable) return firstEmbeddable.id;

  return streams[0]?.id ?? "";
}

function subscribeNoop(): () => void {
  return () => {};
}

function getClientHostname(): string | null {
  if (typeof window === "undefined") return null;
  return window.location.hostname || "localhost";
}

function getServerHostname(): string | null {
  return null;
}

function getClientPreferredCaster(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PREFERRED_CASTER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerPreferredCaster(): string | null {
  return null;
}

function getClientTheaterMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(THEATER_MODE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerTheaterMode(): boolean {
  return false;
}

function getPlatformDisplayName(platform: StreamWithCaster["platform"]): string {
  if (platform === "youtube") return "YouTube";
  if (platform === "twitch") return "Twitch";
  return "Kick";
}

function buildOfficialEmbedSrc(
  stream: StreamWithCaster,
  hostname: string | null,
  shouldAutoplay: boolean,
): string | null {
  if (!stream.is_embeddable) return null;

  if (stream.platform === "youtube") {
    const separator = stream.embed_url.includes("?") ? "&" : "?";
    const autoplayParam = shouldAutoplay ? "&autoplay=1" : "";
    return `${stream.embed_url}${separator}rel=0&modestbranding=1&playsinline=1${autoplayParam}`;
  }

  if (stream.platform === "twitch") {
    if (!hostname) return null;
    const parents = new Set<string>([hostname]);
    const configuredDomain = process.env.NEXT_PUBLIC_APP_DOMAIN;
    if (configuredDomain && configuredDomain.trim().length > 0) {
      parents.add(configuredDomain.trim());
    }
    const parentQuery = Array.from(parents)
      .map((host) => `parent=${encodeURIComponent(host)}`)
      .join("&");
    const channel = encodeURIComponent(stream.external_stream_id);
    return `https://player.twitch.tv/?channel=${channel}&${parentQuery}&autoplay=${shouldAutoplay ? "true" : "false"}`;
  }

  return stream.embed_url;
}

export function WatchHubClient({
  match,
  headToHead = null,
  otherLiveMatches = [],
}: WatchHubClientProps) {
  const router = useRouter();
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();
  const hostname = useSyncExternalStore(
    subscribeNoop,
    getClientHostname,
    getServerHostname,
  );

  const isLive = match.status === "live";
  const isFinished = match.status === "finished";

  // Keep live match scoreboard and YouTube/Twitch streams auto-updated
  useLiveMatchSync(
    isLive || match.status === "scheduled",
    isLive ? null : match.scheduled_at,
  );

  const storedPreferredCaster = useSyncExternalStore(
    subscribeNoop,
    getClientPreferredCaster,
    getServerPreferredCaster,
  );
  const storedTheaterMode = useSyncExternalStore(
    subscribeNoop,
    getClientTheaterMode,
    getServerTheaterMode,
  );

  const [theaterOverride, setTheaterOverride] = useState<boolean | null>(null);
  const isTheaterMode = theaterOverride ?? storedTheaterMode;
  const [userInitiatedAutoplay, setUserInitiatedAutoplay] = useState(false);
  const [loadedIframeKey, setLoadedIframeKey] = useState<string | null>(null);
  const [slowLoadIframeKey, setSlowLoadIframeKey] = useState<string | null>(
    null,
  );
  const [isRefreshingStreams, setIsRefreshingStreams] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  const highlightVideos = useMemo<YouTubeHighlightVideo[]>(() => {
    const rawList =
      match.highlightVideos && match.highlightVideos.length > 0
        ? match.highlightVideos
        : match.highlightVideo
          ? [match.highlightVideo]
          : [];

    const deduped: YouTubeHighlightVideo[] = [];
    const seen = new Set<string>();
    for (const video of rawList) {
      if (seen.has(video.videoId)) continue;
      seen.add(video.videoId);
      deduped.push(video);
    }

    return deduped.sort((a, b) => {
      if (Boolean(a.isCustomChannel) !== Boolean(b.isCustomChannel)) {
        return a.isCustomChannel ? -1 : 1;
      }
      return (
        (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)
      );
    });
  }, [match.highlightVideos, match.highlightVideo]);

  const [manualStreamId, setManualStreamId] = useState<string | null>(null);
  const selectedStreamId = useMemo(
    () =>
      manualStreamId ??
      pickSmartInitialStreamId(match.streams, storedPreferredCaster),
    [manualStreamId, match.streams, storedPreferredCaster],
  );
  const [selectedHighlightId, setSelectedHighlightId] = useState<string>(
    () => highlightVideos[0]?.videoId ?? "",
  );
  const [fallbackIds, setFallbackIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [playerMode, setPlayerMode] = useState<"live" | "highlight">(() =>
    match.status === "finished" && highlightVideos.length > 0
      ? "highlight"
      : "live",
  );
  const [isHighlightPlayUnlocked, setIsHighlightPlayUnlocked] = useState(false);
  const [isHighlightTitleRevealed, setIsHighlightTitleRevealed] =
    useState(false);

  const handleSelectStream = (stream: StreamWithCaster) => {
    setPlayerMode("live");
    setUserInitiatedAutoplay(true);
    setManualStreamId(stream.id);
    setSlowLoadIframeKey(null);
    try {
      window.localStorage.setItem(
        PREFERRED_CASTER_STORAGE_KEY,
        stream.caster.slug,
      );
    } catch {
      // Ignore storage access errors
    }
  };

  const handleToggleTheaterMode = () => {
    const next = !isTheaterMode;
    setTheaterOverride(next);
    try {
      window.localStorage.setItem(THEATER_MODE_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage access errors
    }
  };

  const handleManualStreamRefresh = async () => {
    if (isRefreshingStreams) return;
    setIsRefreshingStreams(true);
    setRefreshMessage(null);
    try {
      await fetch("/api/matches/live-sync", {
        method: "GET",
        cache: "no-store",
      });
      router.refresh();
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      setRefreshMessage(`Đã làm mới lúc ${hh}:${mm}`);
    } catch {
      setRefreshMessage("Không thể đồng bộ, thử lại sau");
    } finally {
      setIsRefreshingStreams(false);
    }
  };

  const activeHighlight = useMemo(
    () =>
      highlightVideos.find((v) => v.videoId === selectedHighlightId) ??
      highlightVideos[0] ??
      null,
    [highlightVideos, selectedHighlightId],
  );

  const isViewingHighlight =
    playerMode === "highlight" && activeHighlight !== null;
  const shouldMaskHighlightPlayer =
    isSpoilerFree && !isHighlightPlayUnlocked;
  const shouldMaskHighlightTitle =
    isSpoilerFree && !isHighlightTitleRevealed;

  const handleSelectHighlight = (videoId: string) => {
    setPlayerMode("highlight");
    if (videoId !== activeHighlight?.videoId) {
      setSelectedHighlightId(videoId);
      setIsHighlightTitleRevealed(false);
      if (isSpoilerFree) {
        setIsHighlightPlayUnlocked(false);
      }
    }
  };

  const youtubeHighlightSearchUrl = useMemo(() => {
    const teamAName = match.team_a?.name ?? match.team_a?.acronym ?? "";
    const teamBName = match.team_b?.name ?? match.team_b?.acronym ?? "";
    const query =
      teamAName && teamBName
        ? `${teamAName} vs ${teamBName} highlights CS2`
        : `${match.tournament.name} highlights CS2`;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(query).replace(/%20/g, "+")}`;
  }, [match.team_a, match.team_b, match.tournament.name]);

  const [selectedPlatform, setSelectedPlatform] = useState<
    "all" | "youtube" | "twitch" | "kick"
  >("all");
  const [showOtherLangStreams, setShowOtherLangStreams] = useState(false);

  const platformCounts = useMemo(() => {
    const counts = {
      all: match.streams.length,
      youtube: 0,
      twitch: 0,
      kick: 0,
    };
    for (const s of match.streams) {
      if (s.platform === "youtube") counts.youtube += 1;
      else if (s.platform === "twitch") counts.twitch += 1;
      else if (s.platform === "kick") counts.kick += 1;
    }
    return counts;
  }, [match.streams]);

  const availablePlatformTabs = useMemo(() => {
    const tabs: Array<{
      key: "all" | "youtube" | "twitch" | "kick";
      label: string;
      count: number;
    }> = [{ key: "all", label: "Tất cả", count: platformCounts.all }];
    if (platformCounts.youtube > 0) {
      tabs.push({ key: "youtube", label: "YouTube", count: platformCounts.youtube });
    }
    if (platformCounts.twitch > 0) {
      tabs.push({ key: "twitch", label: "Twitch", count: platformCounts.twitch });
    }
    if (platformCounts.kick > 0) {
      tabs.push({ key: "kick", label: "Kick", count: platformCounts.kick });
    }
    return tabs;
  }, [platformCounts]);

  const filteredStreams = useMemo(() => {
    if (selectedPlatform === "all") return match.streams;
    return match.streams.filter((s) => s.platform === selectedPlatform);
  }, [match.streams, selectedPlatform]);

  const vnStreams = useMemo(
    () => filteredStreams.filter((s) => s.caster.language === "vi"),
    [filteredStreams],
  );
  const officialStreams = useMemo(
    () =>
      filteredStreams.filter(
        (s) =>
          s.caster.language !== "vi" &&
          (s.caster.language === "en" || s.caster.is_official),
      ),
    [filteredStreams],
  );
  const otherLangStreams = useMemo(
    () =>
      filteredStreams.filter(
        (s) =>
          s.caster.language !== "vi" &&
          s.caster.language !== "en" &&
          !s.caster.is_official,
      ),
    [filteredStreams],
  );

  const activeStream = useMemo(
    () =>
      match.streams.find((s) => s.id === selectedStreamId) ??
      match.streams[0] ??
      null,
    [match.streams, selectedStreamId],
  );

  const hasScore = isLive || isFinished;
  const hideResult = hasScore && shouldHide(match.id);
  const revealedLocally = isSpoilerFree && isLocallyRevealed(match.id);

  const teamAWon =
    !hideResult && isFinished && match.winner_id === match.team_a_id;
  const teamBWon =
    !hideResult && isFinished && match.winner_id === match.team_b_id;

  const isManuallyFallback = activeStream
    ? fallbackIds.has(activeStream.id)
    : false;
  const embedSrc = activeStream
    ? buildOfficialEmbedSrc(activeStream, hostname, userInitiatedAutoplay)
    : null;
  const showFallback =
    !activeStream || !activeStream.is_embeddable || isManuallyFallback;

  const activeIframeKey = activeStream
    ? activeStream.platform === "twitch"
      ? `${activeStream.id}-${hostname ?? "ssr"}`
      : activeStream.id
    : null;

  const isIframeLoading =
    !isViewingHighlight &&
    !showFallback &&
    Boolean(embedSrc) &&
    Boolean(activeIframeKey) &&
    loadedIframeKey !== activeIframeKey;

  const isSlowLoadHintVisible =
    isIframeLoading && slowLoadIframeKey === activeIframeKey;

  // Next best embeddable backup stream for 1-click failover
  const backupStream = useMemo<StreamWithCaster | null>(() => {
    if (match.streams.length <= 1) return null;
    const candidates = match.streams.filter(
      (s) =>
        s.id !== activeStream?.id &&
        s.is_embeddable &&
        !fallbackIds.has(s.id),
    );
    return (
      candidates.find((s) => s.status === "live") ?? candidates[0] ?? null
    );
  }, [match.streams, activeStream?.id, fallbackIds]);

  useEffect(() => {
    if (!isIframeLoading || !activeIframeKey) return;
    const timer = window.setTimeout(() => {
      setSlowLoadIframeKey(activeIframeKey);
    }, 8_000);
    return () => window.clearTimeout(timer);
  }, [isIframeLoading, activeIframeKey]);

  const platformName = activeStream
    ? getPlatformDisplayName(activeStream.platform)
    : "Nền tảng gốc";

  const handleTriggerFallback = (streamId: string) => {
    setFallbackIds((prev) => {
      const next = new Set(prev);
      next.add(streamId);
      return next;
    });
  };

  const handleRetryEmbed = (streamId: string) => {
    setFallbackIds((prev) => {
      const next = new Set(prev);
      next.delete(streamId);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-[#394254] hover:text-text-primary sm:min-h-[38px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại Lịch đấu</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <span>{match.tournament.short_name}</span>
          <span className="text-text-muted">/</span>
          <span className="font-mono font-semibold text-text-primary">
            BO{match.best_of}
          </span>
          {match.swiss_record ? (
            <>
              <span className="text-text-muted">/</span>
              <span className="font-mono text-text-secondary">
                Nhánh {match.swiss_record}
              </span>
            </>
          ) : null}
          {match.status === "scheduled" ? (
            <a
              href={buildGoogleCalendarUrl(match)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-md border border-cs2-t/45 bg-cs2-t/12 px-2.5 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg"
              title="Thêm trận đấu này vào Google Calendar để nhắc giờ"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thêm vào Lịch</span>
            </a>
          ) : null}
        </div>
      </div>

      {/* Concurrent Live Matches Quick Switcher (e.g. Swiss Stream A / Stream B) */}
      {otherLiveMatches.length > 0 ? (
        <div
          aria-label="Các trận đang trực tiếp song song"
          className="flex items-center gap-2 overflow-x-auto rounded-xl border border-status-live/30 bg-status-live/5 px-3 py-2"
        >
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-bold text-status-live uppercase">
            <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
            Đang LIVE khác:
          </span>
          <div className="flex items-center gap-1.5">
            {otherLiveMatches.map((other) => (
              <Link
                key={other.id}
                href={`/matches/${other.id}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-2.5 py-1 text-xs font-semibold text-text-primary transition-colors hover:border-status-live/60 hover:bg-bg-elevated"
              >
                <span>
                  {other.team_a_name} vs {other.team_b_name}
                </span>
                {!isSpoilerFree ? (
                  <span className="rounded bg-bg-primary px-1 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
                    {other.team_a_score}-{other.team_b_score}
                  </span>
                ) : null}
                <span className="font-mono text-[10px] text-text-muted">
                  BO{other.best_of}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Main Watch Grid: Player (left/top) + Stream Switcher (right/below, or stacked in Theater Mode) */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          isTheaterMode ? "" : "lg:grid-cols-[1fr_340px]"
        }`}
      >
        {/* Left Column: Video Player + Action Bar */}
        <div className="space-y-3">
          {/* Live vs Highlight Mode Switcher + Desktop Theater Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {activeHighlight ? (
              <div
                role="tablist"
                aria-label="Chế độ phát trận đấu"
                className={`flex flex-wrap items-center gap-2 ${
                  isFinished ? "flex-row-reverse justify-end" : ""
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isViewingHighlight}
                  onClick={() => setPlayerMode("live")}
                  className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                    !isViewingHighlight
                      ? "border-cs2-t bg-bg-elevated text-text-primary"
                      : "border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
                  }`}
                >
                  <Radio
                    className={`h-4 w-4 ${
                      !isViewingHighlight ? "text-status-live" : "text-text-muted"
                    }`}
                    aria-hidden="true"
                  />
                  <span>{isFinished ? "Luồng VOD / Twitch" : "Luồng Live / VOD"}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={isViewingHighlight}
                  onClick={() => setPlayerMode("highlight")}
                  className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                    isViewingHighlight
                      ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                      : "border-border-subtle bg-bg-surface text-text-secondary hover:border-cs2-t/60 hover:text-text-primary"
                  }`}
                >
                  <Film className="h-4 w-4" aria-hidden="true" />
                  <span>Highlight trận đấu</span>
                  <span className="rounded bg-cs2-t/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t uppercase">
                    {highlightVideos.length > 1
                      ? `${highlightVideos.length} YT`
                      : "YT"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                <Radio
                  className={`h-4 w-4 ${
                    isLive ? "text-status-live" : "text-text-muted"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isLive
                    ? "Đang phát trực tiếp — tự động cập nhật luồng"
                    : "Khung xem chính thức"}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleTheaterMode}
              className="hidden min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary lg:inline-flex"
              title={
                isTheaterMode
                  ? "Thu gọn khung xem về chế độ mặc định"
                  : "Mở rộng khung xem toàn chiều ngang (Chế độ Rạp hát)"
              }
            >
              {isTheaterMode ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thu gọn khung</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Chế độ Rạp hát</span>
                </>
              )}
            </button>
          </div>

          {/* Sticky 16:9 Player on Mobile */}
          <div className="sticky top-14 z-20 -mx-4 overflow-hidden border-y border-border-subtle bg-black sm:mx-0 sm:rounded-xl sm:border lg:static">
            <div className="relative aspect-video w-full bg-bg-primary">
              {isViewingHighlight && activeHighlight ? (
                shouldMaskHighlightPlayer ? (
                  <button
                    type="button"
                    onClick={() => setIsHighlightPlayUnlocked(true)}
                    className="group relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden p-5 text-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeHighlight.thumbnailUrl}
                      alt="Video Highlight đã làm mờ chống spoiler"
                      className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl brightness-40 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="relative z-10 flex max-w-md flex-col items-center gap-3 rounded-xl border border-white/15 bg-black/75 px-5 py-4 text-white backdrop-blur-md">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cs2-t text-cs2-t-fg shadow-lg transition-transform group-hover:scale-105">
                        <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white sm:text-base">
                          Video Highlight — Bấm để xem (đã ẩn tiêu đề)
                        </p>
                        <p className="text-xs text-white/75">
                          Chế độ Chống Spoiler đang che tiêu đề &amp; ảnh bìa gốc
                          từ {activeHighlight.channelName} để tránh lộ kết quả.
                        </p>
                      </div>
                    </div>
                  </button>
                ) : (
                  <iframe
                    key={`highlight-${activeHighlight.videoId}`}
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeHighlight.videoId)}?rel=0&modestbranding=1${isHighlightPlayUnlocked ? "&autoplay=1" : ""}`}
                    title={
                      shouldMaskHighlightTitle
                        ? "Video Highlight CS2"
                        : activeHighlight.title
                    }
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                )
              ) : showFallback ? (
                <div className="cs2-tactical-grid flex h-full w-full flex-col items-center justify-center p-5 text-center sm:p-8">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-status-eliminated/40 bg-status-eliminated/15 text-status-eliminated">
                    <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                  </div>

                  <h2 className="mt-3 text-base font-bold text-text-primary sm:text-lg">
                    {activeStream && !activeStream.is_embeddable
                      ? "Kênh phát sóng đã tắt quyền nhúng (Embed)"
                      : "Không thể tải trình phát nhúng"}
                  </h2>

                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-text-secondary sm:text-sm">
                    {activeStream && !activeStream.is_embeddable
                      ? `${activeStream.caster.name} chỉ cho phép xem trực tiếp trên ${platformName}. Bạn có thể mở luồng chính chủ bằng nút bên dưới hoặc chọn một kênh khác.`
                      : `Trình duyệt hoặc trình chặn quảng cáo có thể đang ngăn khung phát từ ${platformName}. Hãy mở trực tiếp trên nền tảng gốc để ủng hộ caster.`}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    {backupStream ? (
                      <button
                        type="button"
                        onClick={() => handleSelectStream(backupStream)}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md bg-cs2-ct px-4 text-sm font-bold text-white transition-colors hover:bg-cs2-ct/90"
                      >
                        <Shuffle className="h-4 w-4" aria-hidden="true" />
                        <span>Chuyển nhanh: {backupStream.caster.name}</span>
                      </button>
                    ) : null}

                    {activeStream ? (
                      <a
                        href={activeStream.stream_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-cs2-t px-4 text-sm font-bold text-bg-primary transition-colors hover:bg-[#f0b454]"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span>Mở trên {platformName}</span>
                      </a>
                    ) : null}

                    {activeStream &&
                    activeStream.is_embeddable &&
                    isManuallyFallback ? (
                      <button
                        type="button"
                        onClick={() => handleRetryEmbed(activeStream.id)}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border border-border-subtle bg-bg-elevated px-4 text-xs font-semibold text-text-primary hover:border-text-muted"
                      >
                        Thử tải lại khung phát
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : embedSrc && activeIframeKey ? (
                <>
                  <iframe
                    key={activeIframeKey}
                    src={embedSrc}
                    title={activeStream.title}
                    onLoad={() => {
                      setLoadedIframeKey(activeIframeKey);
                      setSlowLoadIframeKey(null);
                    }}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />

                  {isIframeLoading ? (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-bg-primary/85 backdrop-blur-[2px]">
                      <Loader2
                        className="h-6 w-6 animate-spin text-cs2-t"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-text-secondary">
                        Đang kết nối {activeStream.caster.name} ({platformName})...
                      </span>
                    </div>
                  ) : null}

                  {isSlowLoadHintVisible ? (
                    <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-strong bg-bg-primary/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
                      <span className="text-text-secondary">
                        Khung phát tải chậm?
                      </span>
                      <div className="flex items-center gap-2">
                        {backupStream ? (
                          <button
                            type="button"
                            onClick={() => handleSelectStream(backupStream)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-cs2-ct/20 px-2.5 py-1 font-bold text-cs2-ct hover:bg-cs2-ct/30"
                          >
                            <Shuffle className="h-3 w-3" aria-hidden="true" />
                            <span>Đổi sang {backupStream.caster.name}</span>
                          </button>
                        ) : null}
                        <a
                          href={activeStream.stream_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-cs2-t/20 px-2.5 py-1 font-bold text-cs2-t hover:bg-cs2-t/30"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>Mở gốc</span>
                        </a>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                  <Tv className="h-6 w-6 text-cs2-ct" aria-hidden="true" />
                  <span>Đang khởi tạo trình phát {platformName}...</span>
                </div>
              )}
            </div>
          </div>

          {/* Stream or Highlight Info & Open Original Platform Bar */}
          {isViewingHighlight && activeHighlight ? (
            <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-cs2-t/15 px-2 py-0.5 font-mono text-[11px] font-bold text-cs2-t">
                    <Film className="h-3 w-3" aria-hidden="true" />
                    HIGHLIGHT
                  </span>
                  {activeHighlight.isCustomChannel ? (
                    <span className="rounded bg-cs2-ct/15 px-2 py-0.5 text-[11px] font-bold text-cs2-ct">
                      Kênh riêng
                    </span>
                  ) : null}
                  <span className="text-xs font-semibold text-text-primary">
                    {activeHighlight.channelName}
                  </span>
                  <span className="font-mono text-xs text-text-muted tabular-nums">
                    {formatVnFullDateTime(activeHighlight.publishedAt)}
                  </span>
                </div>

                {shouldMaskHighlightTitle ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs text-text-secondary sm:text-sm">
                      <EyeOff
                        className="h-3.5 w-3.5 shrink-0 text-cs2-t"
                        aria-hidden="true"
                      />
                      <span>Video Highlight — Đã ẩn tiêu đề chống spoiler</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsHighlightTitleRevealed(true)}
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded border border-cs2-t/40 bg-cs2-t/10 px-2 text-[11px] font-semibold text-cs2-t hover:bg-cs2-t/20"
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      <span>Hiện tiêu đề</span>
                    </button>
                  </div>
                ) : (
                  <p className="truncate text-xs text-text-secondary sm:text-sm">
                    {activeHighlight.title}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isSpoilerFree && isHighlightTitleRevealed ? (
                  <button
                    type="button"
                    onClick={() => setIsHighlightTitleRevealed(false)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-bg-primary px-3 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ẩn tiêu đề</span>
                  </button>
                ) : null}

                <a
                  href={activeHighlight.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-cs2-t/60 bg-cs2-t/15 px-3.5 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg sm:min-h-[40px]"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Mở trên YouTube</span>
                </a>
              </div>
            </div>
          ) : activeStream ? (
            <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {activeStream.status === "live" ? (
                    <span className="inline-flex items-center gap-1.5 rounded bg-status-live/15 px-2 py-0.5 font-mono text-[11px] font-bold text-status-live">
                      <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                      LIVE
                    </span>
                  ) : activeStream.status === "upcoming" ? (
                    <span className="rounded bg-cs2-t/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-cs2-t">
                      SẮP CHIẾU
                    </span>
                  ) : (
                    <span className="rounded bg-bg-elevated px-2 py-0.5 font-mono text-[11px] font-semibold text-text-secondary">
                      VOD / PHÁT LẠI
                    </span>
                  )}

                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                      activeStream.caster.language === "vi"
                        ? "bg-cs2-ct/20 text-cs2-ct"
                        : "bg-bg-elevated text-text-secondary"
                    }`}
                  >
                    {activeStream.caster.language === "vi"
                      ? "Tiếng Việt"
                      : "Chính thức (EN)"}
                  </span>

                  <span className="text-xs font-semibold text-text-primary">
                    {activeStream.caster.name}
                  </span>

                  {activeStream.viewer_count > 0 ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-text-muted tabular-nums">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatViewerCount(activeStream.viewer_count)}
                    </span>
                  ) : null}
                </div>

                <p className="truncate text-xs text-text-secondary sm:text-sm">
                  {activeStream.title}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {activeStream.is_embeddable && !isManuallyFallback ? (
                  <button
                    type="button"
                    onClick={() => handleTriggerFallback(activeStream.id)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-bg-primary px-3 text-xs font-medium text-text-secondary transition-colors hover:border-text-muted hover:text-text-primary sm:min-h-[40px]"
                    title="Chuyển sang giao diện dự phòng nếu trình phát không tải"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lỗi phát?</span>
                  </button>
                ) : null}

                <a
                  href={activeStream.stream_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-cs2-t/60 bg-cs2-t/15 px-3.5 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-bg-primary sm:min-h-[40px]"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Mở trên {platformName}</span>
                </a>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right Column: 1-Click Stream Switcher */}
        <aside
          aria-label="Chọn luồng phát sóng"
          className="space-y-4 rounded-xl border border-border-subtle bg-bg-surface p-4"
        >
          <div className="space-y-2.5 border-b border-border-subtle pb-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-text-primary">
                <Radio className="h-4 w-4 text-status-live" aria-hidden="true" />
                <span>Chuyển luồng 1 chạm</span>
              </h2>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-text-muted tabular-nums">
                  {match.streams.length + highlightVideos.length} luồng
                </span>
                {!isFinished ? (
                  <button
                    type="button"
                    onClick={() => void handleManualStreamRefresh()}
                    disabled={isRefreshingStreams}
                    title="Quét lại luồng livestream mới mà không tải lại video đang xem"
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-bg-primary/70 px-2 text-[11px] font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isRefreshingStreams ? "animate-spin text-cs2-t" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Làm mới</span>
                  </button>
                ) : null}
              </div>
            </div>
            {refreshMessage ? (
              <p className="text-[11px] text-text-muted">{refreshMessage}</p>
            ) : null}

            {availablePlatformTabs.length > 2 ? (
              <div
                role="tablist"
                aria-label="Lọc luồng theo nền tảng"
                className="flex flex-wrap items-center gap-1"
              >
                {availablePlatformTabs.map((tab) => {
                  const active = selectedPlatform === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedPlatform(tab.key)}
                      className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-bold transition-colors ${
                        active
                          ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                          : "border-border-subtle bg-bg-primary/60 text-text-secondary hover:border-border-strong hover:text-text-primary"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Finished Match Priority: Highlight First (supports switching between Custom & Official) */}
          {isFinished ? (
            highlightVideos.length > 0 ? (
              <div className="space-y-2 border-b border-border-subtle pb-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-cs2-t">
                    <span aria-hidden="true">🎬</span>
                    <span>Highlight trận đấu (YouTube)</span>
                  </p>
                  <span className="rounded bg-cs2-t/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t">
                    {highlightVideos.length > 1
                      ? `${highlightVideos.length} nguồn`
                      : "Ưu tiên"}
                  </span>
                </div>
                <div className="space-y-2">
                  {highlightVideos.map((video) => (
                    <HighlightOptionButton
                      key={video.videoId}
                      video={video}
                      isSelected={
                        isViewingHighlight &&
                        activeHighlight?.videoId === video.videoId
                      }
                      isSpoilerFree={isSpoilerFree}
                      showSourceBadge={
                        Boolean(video.isCustomChannel) ||
                        highlightVideos.length > 1
                      }
                      onSelect={() => handleSelectHighlight(video.videoId)}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2 border-b border-border-subtle pb-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-cs2-t">
                  <span aria-hidden="true">🎬</span>
                  <span>Tìm Highlight trên YouTube</span>
                </p>
                <a
                  href={youtubeHighlightSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-lg border border-cs2-t/45 bg-cs2-t/10 px-3 py-2.5 text-left transition-colors hover:border-cs2-t hover:bg-cs2-t/15"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                      <Search
                        className="h-3.5 w-3.5 shrink-0 text-cs2-t"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {match.team_a?.acronym ?? match.team_a?.name ?? "CS2"}{" "}
                        vs{" "}
                        {match.team_b?.acronym ?? match.team_b?.name ?? "Match"}{" "}
                        Highlights
                      </span>
                    </p>
                    <p className="text-[11px] text-text-muted">
                      Mở tìm kiếm nhanh trên YouTube
                    </p>
                  </div>
                  <ExternalLink
                    className="h-4 w-4 shrink-0 text-cs2-t transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>
              </div>
            )
          ) : null}

          {/* Group 1: Vietnamese Casters */}
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-cs2-ct">
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bình luận Tiếng Việt</span>
            </p>
            {vnStreams.length > 0 ? (
              <div className="space-y-2">
                {vnStreams.map((stream) => (
                  <StreamOptionButton
                    key={stream.id}
                    stream={stream}
                    isSelected={
                      !isViewingHighlight && activeStream?.id === stream.id
                    }
                    onSelect={() => handleSelectStream(stream)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-border-subtle bg-bg-primary/60 p-3 text-xs text-text-muted">
                Chưa phát hiện luồng BLV Việt Nam cho trận này.
              </p>
            )}
          </div>

          {/* Group 2: Official Broadcast (EN) */}
          <div className="space-y-2 pt-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Luồng chính thức (EN)</span>
            </p>
            {officialStreams.length > 0 ? (
              <div className="space-y-2">
                {officialStreams.map((stream) => (
                  <StreamOptionButton
                    key={stream.id}
                    stream={stream}
                    isSelected={
                      !isViewingHighlight && activeStream?.id === stream.id
                    }
                    onSelect={() => handleSelectStream(stream)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-border-subtle bg-bg-primary/60 p-3 text-xs text-text-muted">
                {selectedPlatform === "all"
                  ? "Chưa có luồng quốc tế chính thức."
                  : `Không có luồng chính thức trên ${getPlatformDisplayName(selectedPlatform)}.`}
              </p>
            )}
          </div>

          {/* Group 2b: Other Foreign Language Co-Streams (Collapsed by default to avoid clutter) */}
          {otherLangStreams.length > 0 ? (
            <div className="space-y-2 border-t border-border-subtle pt-3">
              <button
                type="button"
                onClick={() => setShowOtherLangStreams((prev) => !prev)}
                aria-expanded={showOtherLangStreams}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-bg-primary/50 px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
              >
                <span>
                  Kênh ngôn ngữ khác ({otherLangStreams.length})
                </span>
                {showOtherLangStreams ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              {showOtherLangStreams ? (
                <div className="space-y-2">
                  {otherLangStreams.map((stream) => (
                    <StreamOptionButton
                      key={stream.id}
                      stream={stream}
                      isSelected={
                        !isViewingHighlight && activeStream?.id === stream.id
                      }
                      onSelect={() => handleSelectStream(stream)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Group 3: Matched Highlight Videos (for non-finished matches) */}
          {!isFinished && highlightVideos.length > 0 ? (
            <div className="space-y-2 border-t border-border-subtle pt-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-cs2-t">
                <span aria-hidden="true">🎬</span>
                <span>Highlight trận đấu (YouTube)</span>
              </p>
              <div className="space-y-2">
                {highlightVideos.map((video) => (
                  <HighlightOptionButton
                    key={video.videoId}
                    video={video}
                    isSelected={
                      isViewingHighlight &&
                      activeHighlight?.videoId === video.videoId
                    }
                    isSpoilerFree={isSpoilerFree}
                    showSourceBadge={
                      Boolean(video.isCustomChannel) ||
                      highlightVideos.length > 1
                    }
                    onSelect={() => handleSelectHighlight(video.videoId)}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Bottom Match Information & Scoreboard Bar (Spoiler-Free Aware) */}
      <section
        aria-label="Thông tin trận đấu"
        className="rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-bold text-text-primary sm:text-base">
              {match.team_a?.name ?? "TBD"} vs {match.team_b?.name ?? "TBD"}
            </h1>
            {match.round_label ? (
              <span className="rounded border border-border-subtle bg-bg-elevated px-2 py-0.5 text-xs font-semibold text-text-secondary">
                {match.round_label}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs text-text-secondary tabular-nums">
            <Clock className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
            <span>{formatVnFullDateTime(match.scheduled_at)}</span>
          </div>
        </div>

        {/* Scoreboard Row */}
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {match.team_a ? (
            <Link
              href={`/teams/${match.team_a.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-end gap-3 text-right"
            >
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-bold transition-colors group-hover/team:text-cs2-t sm:text-lg ${
                    teamBWon ? "text-text-secondary" : "text-text-primary"
                  }`}
                >
                  {match.team_a.name}
                </p>
                <p className="text-xs text-text-muted">
                  {match.team_a.region ?? "Europe"}
                </p>
              </div>
              <TeamLogo team={match.team_a} size="lg" />
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-end gap-3 text-right">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-text-secondary sm:text-lg">
                  Chưa xác định
                </p>
                <p className="text-xs text-text-muted">TBD</p>
              </div>
              <TeamLogo team={null} size="lg" />
            </div>
          )}

          <div className="flex flex-col items-center gap-1.5 px-2">
            {hasScore ? (
              hideResult ? (
                <>
                  <div className="rounded-md border border-border-subtle bg-bg-primary px-4 py-1.5 font-mono text-xl font-bold text-text-muted select-none">
                    <span className="blur-[6px]">0 - 0</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLocalReveal(match.id)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border border-cs2-t/50 bg-cs2-t/15 px-3 text-xs font-semibold text-cs2-t hover:bg-cs2-t/25"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bấm để xem tỷ số</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 rounded-md border border-border-subtle bg-bg-primary px-4 py-1.5 font-mono text-2xl font-bold tabular-nums">
                    <span
                      className={
                        teamAWon
                          ? "text-status-qualified"
                          : "text-text-primary"
                      }
                    >
                      {match.team_a_score}
                    </span>
                    <span className="text-text-muted">-</span>
                    <span
                      className={
                        teamBWon
                          ? "text-status-qualified"
                          : "text-text-primary"
                      }
                    >
                      {match.team_b_score}
                    </span>
                  </div>
                  {revealedLocally ? (
                    <button
                      type="button"
                      onClick={() => toggleLocalReveal(match.id)}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs text-text-muted hover:text-text-secondary"
                    >
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ẩn tỷ số lại</span>
                    </button>
                  ) : null}
                </>
              )
            ) : (
              <span className="rounded-md border border-border-subtle bg-bg-primary px-4 py-1.5 font-mono text-sm font-bold text-text-secondary">
                VS
              </span>
            )}
          </div>

          {match.team_b ? (
            <Link
              href={`/teams/${match.team_b.id}`}
              onClick={(e) => e.stopPropagation()}
              className="group/team flex min-w-0 items-center justify-start gap-3 text-left"
            >
              <TeamLogo team={match.team_b} size="lg" />
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-bold transition-colors group-hover/team:text-cs2-t sm:text-lg ${
                    teamAWon ? "text-text-secondary" : "text-text-primary"
                  }`}
                >
                  {match.team_b.name}
                </p>
                <p className="text-xs text-text-muted">
                  {match.team_b.region ?? "Europe"}
                </p>
              </div>
            </Link>
          ) : (
            <div className="flex min-w-0 items-center justify-start gap-3 text-left">
              <TeamLogo team={null} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-text-secondary sm:text-lg">
                  Chưa xác định
                </p>
                <p className="text-xs text-text-muted">TBD</p>
              </div>
            </div>
          )}
        </div>

        {/* Map-by-Map Breakdown */}
        {match.map_scores.length > 0 ? (
          <div className="mt-5 border-t border-border-subtle pt-4">
            <h3 className="mb-3 text-xs font-semibold text-text-secondary">
              Chi tiết từng map thi đấu
            </h3>

            {hideResult ? (
              <div className="flex flex-col items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-primary/70 p-4 text-center sm:flex-row sm:text-left">
                <div className="flex items-center gap-2.5 text-xs text-text-secondary">
                  <EyeOff
                    className="h-4 w-4 shrink-0 text-cs2-t"
                    aria-hidden="true"
                  />
                  <span>
                    Chế độ Chống Spoiler đang ẩn tỷ số từng map để tránh lộ kết
                    quả trận đấu.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLocalReveal(match.id)}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-cs2-t/50 bg-cs2-t/15 px-3.5 text-xs font-semibold text-cs2-t hover:bg-cs2-t/25 sm:min-h-[38px]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hiện chi tiết map</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {match.map_scores.map((map) => (
                  <div
                    key={map.map_number}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 ${
                      map.status === "live"
                        ? "border-status-live/50 bg-status-live/10"
                        : "border-border-subtle bg-bg-primary/70"
                    }`}
                  >
                    <div>
                      <p className="text-xs text-text-muted">
                        Map {map.map_number}
                      </p>
                      <p className="text-sm font-bold text-text-primary">
                        {formatMapName(map.map_name)}
                      </p>
                    </div>

                    <div className="text-right">
                      {map.status === "scheduled" ? (
                        <span className="font-mono text-xs text-text-muted">
                          Chưa đấu
                        </span>
                      ) : (
                        <>
                          <p className="font-mono text-base font-bold text-text-primary tabular-nums">
                            {map.team_a_rounds} - {map.team_b_rounds}
                          </p>
                          <p
                            className={`text-[11px] font-medium ${
                              map.status === "live"
                                ? "text-status-live"
                                : "text-text-muted"
                            }`}
                          >
                            {map.status === "live"
                              ? "Đang thi đấu"
                              : "Hoàn thành"}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Map Pool & Historical Head-to-Head Analysis */}
      {headToHead && match.team_a && match.team_b ? (
        <MatchHeadToHeadCard
          teamA={match.team_a}
          teamB={match.team_b}
          data={headToHead}
        />
      ) : null}

      {/* Community Engagement: Fan Vote (Non-Betting) + Live Match Room Comments */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <MatchFanVoteCard match={match} />
        <MatchLiveComments match={match} />
      </div>
    </div>
  );
}

interface HighlightOptionButtonProps {
  video: YouTubeHighlightVideo;
  isSelected: boolean;
  isSpoilerFree: boolean;
  showSourceBadge: boolean;
  onSelect: () => void;
}

function HighlightOptionButton({
  video,
  isSelected,
  isSpoilerFree,
  showSourceBadge,
  onSelect,
}: HighlightOptionButtonProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex w-full cursor-pointer items-center gap-3 rounded-lg border p-2 text-left transition-colors ${
        isSelected
          ? "border-cs2-t bg-bg-elevated text-text-primary ring-1 ring-cs2-t/30"
          : "border-border-subtle bg-bg-primary/60 text-text-secondary hover:border-cs2-t/60 hover:text-text-primary"
      }`}
    >
      <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={video.thumbnailUrl}
          alt={
            isSpoilerFree ? "Thumbnail highlight đã làm mờ" : video.title
          }
          loading="lazy"
          className={`h-full w-full object-cover ${
            isSpoilerFree ? "scale-110 blur-md brightness-50" : ""
          }`}
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
          {isSpoilerFree ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          )}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-xs font-bold text-text-primary">
          {isSpoilerFree
            ? "Video Highlight — Bấm để xem (đã ẩn tiêu đề)"
            : video.title}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {showSourceBadge ? (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                video.isCustomChannel
                  ? "bg-cs2-ct/15 text-cs2-ct"
                  : "bg-bg-elevated text-text-secondary"
              }`}
            >
              {video.isCustomChannel ? "Kênh riêng" : "Chính thức"}
            </span>
          ) : null}
          <span className="truncate font-mono text-[11px] text-text-muted">
            {video.channelName}
          </span>
        </div>
      </div>
    </button>
  );
}

interface StreamOptionButtonProps {
  stream: StreamWithCaster;
  isSelected: boolean;
  onSelect: () => void;
}

function StreamOptionButton({
  stream,
  isSelected,
  onSelect,
}: StreamOptionButtonProps) {
  const platformLabel = getPlatformDisplayName(stream.platform);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        isSelected
          ? "border-cs2-t bg-bg-elevated text-text-primary"
          : "border-border-subtle bg-bg-primary/60 text-text-secondary hover:border-[#394254] hover:text-text-primary"
      }`}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-text-primary sm:text-sm">
            {stream.caster.name}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-muted">
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
              stream.platform === "youtube"
                ? "bg-red-500/15 text-red-400"
                : stream.platform === "twitch"
                  ? "bg-purple-500/15 text-purple-400"
                  : "bg-emerald-500/15 text-emerald-400"
            }`}
          >
            {platformLabel}
          </span>
          {!stream.is_embeddable ? (
            <span className="rounded bg-status-eliminated/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
              Tắt nhúng
            </span>
          ) : null}
          {stream.status === "live" ? (
            <span className="font-semibold text-status-live">● Live</span>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 text-right">
        {stream.viewer_count > 0 ? (
          <span className="font-mono text-xs font-semibold text-text-secondary tabular-nums">
            {formatViewerCount(stream.viewer_count)}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-text-muted">VOD</span>
        )}
      </div>
    </button>
  );
}
