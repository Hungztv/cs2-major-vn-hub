"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Globe,
  Search,
  Shield,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useFollowedTeams } from "@/hooks/useFollowedTeams";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type { TeamDirectoryDataset, TeamDirectoryItem } from "@/lib/data-service";

interface TeamsDirectoryClientProps {
  dataset: TeamDirectoryDataset;
}

function countryCodeToFlag(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return null;
  const codePoints = Array.from(upper).map(
    (char) => 0x1f1e6 + char.charCodeAt(0) - 65,
  );
  return String.fromCodePoint(...codePoints);
}

function formatUsdCompact(amount: number | null): string | null {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) return null;
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${amount.toLocaleString("en-US")}`;
}

export function TeamsDirectoryClient({ dataset }: TeamsDirectoryClientProps) {
  const { teams, tournaments, regions } = dataset;
  const { isFollowing, toggleFollowTeam, followedTeamIds } = useFollowedTeams();
  const { isSpoilerFree } = useSpoilerFree();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>("all");
  const [onlyFollowed, setOnlyFollowed] = useState(false);

  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());

  const filteredTeams = useMemo<TeamDirectoryItem[]>(() => {
    return teams.filter((item) => {
      if (onlyFollowed && !isFollowing(item.team.id)) {
        return false;
      }
      if (selectedRegion !== "all" && item.region_label !== selectedRegion) {
        return false;
      }
      if (
        selectedTournamentId !== "all" &&
        !item.tournament_ids.includes(selectedTournamentId)
      ) {
        return false;
      }
      if (deferredSearch.length > 0) {
        const hay =
          `${item.team.name} ${item.team.acronym} ${item.region_label} ${item.team.country_code ?? ""}`.toLowerCase();
        if (!hay.includes(deferredSearch)) {
          return false;
        }
      }
      return true;
    });
  }, [
    teams,
    onlyFollowed,
    isFollowing,
    selectedRegion,
    selectedTournamentId,
    deferredSearch,
  ]);

  const rankedCount = useMemo(
    () => teams.filter((t) => t.rank !== null).length,
    [teams],
  );

  const hasAnyFilter =
    searchQuery.trim().length > 0 ||
    selectedRegion !== "all" ||
    selectedTournamentId !== "all" ||
    onlyFollowed;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedRegion("all");
    setSelectedTournamentId("all");
    setOnlyFollowed(false);
  };

  return (
    <div className="space-y-4">
      {/* Compact Hero Header */}
      <header className="cs2-tactical-grid cs2-card-shadow relative overflow-hidden rounded-xl border border-border-subtle bg-bg-surface px-4 py-3.5 sm:px-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cs2-t via-cs2-ct to-transparent opacity-85"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cs2-t/15 text-cs2-t">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </span>
              <h1 className="text-lg font-extrabold tracking-tight text-text-primary sm:text-xl">
                Danh bạ Đội tuyển CS2
              </h1>
              <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
                {teams.length} đội
              </span>
              {rankedCount > 0 ? (
                <span className="hidden items-center gap-1 rounded-full bg-cs2-ct/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-cs2-ct sm:inline-flex">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  World Rank BO3.gg
                </span>
              ) : null}
            </div>
            <p className="text-xs text-text-secondary">
              Sắp xếp theo thứ hạng thế giới (World Rank), tra cứu đội hình, tỷ
              lệ thắng map và theo dõi nhanh các đội tuyển yêu thích.
            </p>
          </div>

          {isSpoilerFree ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-cs2-t/45 bg-cs2-t/12 px-2.5 py-1.5 text-[11px] font-bold text-cs2-t">
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chống Spoiler đang ẩn chuỗi W/L</span>
            </span>
          ) : null}
        </div>
      </header>

      {/* Filter & Search Toolbar */}
      <section
        aria-label="Tìm kiếm và lọc đội tuyển"
        className="cs2-card-shadow flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-bg-surface p-2.5 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          {/* Search Input */}
          <div className="relative flex-1 sm:max-w-[260px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên đội hoặc tag (VD: Spirit, NAVI)..."
              aria-label="Tìm kiếm đội tuyển"
              className="h-9 w-full rounded-lg border border-border-subtle bg-bg-primary pr-7 pl-8 text-xs text-text-primary transition-colors placeholder:text-text-muted focus:border-cs2-t focus:outline-none"
            />
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute top-1/2 right-1 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-text-muted hover:bg-bg-elevated hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Region Filter */}
          {regions.length > 1 ? (
            <div className="relative sm:w-[165px]">
              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                aria-label="Lọc theo khu vực"
                className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-border-subtle bg-bg-primary pr-8 pl-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-border-strong focus:border-cs2-t focus:outline-none"
              >
                <option value="all" className="bg-bg-surface text-text-primary">
                  Tất cả khu vực
                </option>
                {regions.map((region) => (
                  <option
                    key={region}
                    value={region}
                    className="bg-bg-surface text-text-primary"
                  >
                    {region}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
            </div>
          ) : null}

          {/* Tournament Filter */}
          {tournaments.length > 0 ? (
            <div className="relative sm:w-[215px]">
              <select
                value={selectedTournamentId}
                onChange={(e) => setSelectedTournamentId(e.target.value)}
                aria-label="Lọc theo giải đấu"
                className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-border-subtle bg-bg-primary pr-8 pl-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-border-strong focus:border-cs2-t focus:outline-none"
              >
                <option value="all" className="bg-bg-surface text-text-primary">
                  Tất cả giải đấu
                </option>
                {tournaments.map((t) => (
                  <option
                    key={t.id}
                    value={t.id}
                    className="bg-bg-surface text-text-primary"
                  >
                    {t.short_name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
            </div>
          ) : null}
        </div>

        {/* Right: Followed Toggle + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFollowed((prev) => !prev)}
            aria-pressed={onlyFollowed}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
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
            <span>Đang theo dõi</span>
            <span className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
              {followedTeamIds.length}
            </span>
          </button>

          {hasAnyFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Teams List / Grid */}
      {filteredTeams.length > 0 ? (
        <section
          aria-label="Danh sách đội tuyển CS2"
          className="cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
        >
          {/* Desktop Table Header */}
          <div className="hidden grid-cols-[82px_minmax(0,1fr)_120px_150px_130px_44px] items-center gap-3 border-b border-border-subtle bg-bg-elevated/55 px-4 py-2.5 text-[11px] font-bold tracking-wide text-text-muted uppercase md:grid">
            <span>Hạng</span>
            <span>Đội tuyển</span>
            <span>Khu vực</span>
            <span>Phong độ (5 trận)</span>
            <span className="text-right">Theo dõi</span>
            <span className="sr-only">Chi tiết</span>
          </div>

          <div className="divide-y divide-border-subtle/75">
            {filteredTeams.map((item) => {
              const followed = isFollowing(item.team.id);
              const flag = countryCodeToFlag(item.team.country_code);
              const earnedText = formatUsdCompact(item.six_month_earned);
              const rankDiff = item.rank_diff;

              return (
                <div
                  key={item.team.id}
                  className="group relative flex flex-col gap-3 px-3.5 py-3 transition-colors hover:bg-bg-elevated/45 md:grid md:grid-cols-[82px_minmax(0,1fr)_120px_150px_130px_44px] md:items-center md:gap-3 md:px-4 md:py-2.5"
                >
                  {/* Column 1 (Desktop) + Mobile Top Row: Rank + Team Identity + Follow */}
                  <div className="flex items-center justify-between gap-2 md:contents">
                    {/* Rank Badge */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex min-w-[42px] items-center justify-center rounded-md border px-2 py-1 font-mono text-xs font-extrabold tabular-nums ${
                          item.rank !== null && item.rank <= 5
                            ? "border-cs2-t/45 bg-cs2-t/12 text-cs2-t"
                            : item.rank !== null && item.rank <= 15
                              ? "border-cs2-ct/40 bg-cs2-ct/10 text-cs2-ct"
                              : "border-border-subtle bg-bg-primary text-text-secondary"
                        }`}
                      >
                        {item.rank !== null ? `#${item.rank}` : "—"}
                      </span>

                      {rankDiff !== null && rankDiff !== 0 ? (
                        <span
                          className={`inline-flex items-center font-mono text-[11px] font-bold tabular-nums ${
                            rankDiff > 0
                              ? "text-status-qualified"
                              : "text-status-eliminated"
                          }`}
                          title={
                            rankDiff > 0
                              ? `Tăng ${rankDiff} bậc`
                              : `Giảm ${Math.abs(rankDiff)} bậc`
                          }
                        >
                          {rankDiff > 0 ? (
                            <ArrowUpRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowDownRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          {Math.abs(rankDiff)}
                        </span>
                      ) : null}
                    </div>

                    {/* Team Identity (clickable link) */}
                    <Link
                      href={`/teams/${item.team.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3 focus-visible:outline-none"
                    >
                      <TeamLogo team={item.team} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-extrabold text-text-primary transition-colors group-hover:text-cs2-t">
                            {item.team.name}
                          </span>
                          <span className="shrink-0 rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-muted">
                            {item.team.acronym}
                          </span>
                          {item.has_live_match ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-status-live/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-live">
                              <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
                              LIVE
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                          {flag ? (
                            <span>
                              {flag} {item.team.country_code}
                            </span>
                          ) : item.team.country_code ? (
                            <span>{item.team.country_code}</span>
                          ) : null}
                          <span className="md:hidden">· {item.region_label}</span>
                          {earnedText ? (
                            <span className="font-mono text-[11px] text-text-secondary">
                              {earnedText} (6T)
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Link>

                    {/* Mobile Follow Button */}
                    <button
                      type="button"
                      onClick={() => toggleFollowTeam(item.team.id)}
                      aria-label={
                        followed
                          ? `Bỏ theo dõi ${item.team.name}`
                          : `Theo dõi ${item.team.name}`
                      }
                      aria-pressed={followed}
                      className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors md:hidden ${
                        followed
                          ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                          : "border-border-subtle bg-bg-primary text-text-muted hover:border-border-strong hover:text-text-primary"
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${followed ? "fill-cs2-t" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Column 3 (Desktop): Region */}
                  <div className="hidden items-center gap-1.5 text-xs font-semibold text-text-secondary md:flex">
                    <Globe
                      className="h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.region_label}</span>
                  </div>

                  {/* Column 4: 5-Match Recent Form (Spoiler-Free Aware!) */}
                  <div className="flex items-center justify-between gap-2 md:justify-start">
                    <span className="text-[11px] font-semibold text-text-muted md:hidden">
                      Phong độ 5 trận:
                    </span>
                    {item.recent_form.length > 0 ? (
                      <div
                        className="flex items-center gap-1"
                        title={
                          isSpoilerFree
                            ? "Đã ẩn chuỗi thắng/thua bởi chế độ Chống Spoiler"
                            : "5 trận gần nhất (mới nhất bên trái)"
                        }
                      >
                        {item.recent_form.map((res, idx) =>
                          isSpoilerFree ? (
                            <span
                              key={idx}
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-cs2-t/30 bg-cs2-t/10 font-mono text-[11px] font-bold text-cs2-t"
                            >
                              ?
                            </span>
                          ) : (
                            <span
                              key={idx}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded font-mono text-[11px] font-extrabold ${
                                res === "W"
                                  ? "border border-status-qualified/40 bg-status-qualified/15 text-status-qualified"
                                  : "border border-status-eliminated/40 bg-status-eliminated/15 text-status-eliminated"
                              }`}
                            >
                              {res}
                            </span>
                          ),
                        )}
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-text-muted">
                        Chưa có dữ liệu
                      </span>
                    )}
                  </div>

                  {/* Column 5 (Desktop): Follow Button */}
                  <div className="hidden justify-end md:flex">
                    <button
                      type="button"
                      onClick={() => toggleFollowTeam(item.team.id)}
                      aria-pressed={followed}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                        followed
                          ? "border-cs2-t bg-cs2-t/15 text-cs2-t hover:bg-cs2-t/25"
                          : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${followed ? "fill-cs2-t text-cs2-t" : ""}`}
                        aria-hidden="true"
                      />
                      <span>{followed ? "Đang theo dõi" : "Theo dõi"}</span>
                    </button>
                  </div>

                  {/* Column 6 (Desktop): Chevron link */}
                  <div className="hidden justify-end md:flex">
                    <Link
                      href={`/teams/${item.team.id}`}
                      aria-label={`Xem hồ sơ ${item.team.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-text-muted transition-colors hover:border-border-subtle hover:bg-bg-primary hover:text-cs2-t"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="cs2-card-shadow flex flex-col items-center justify-center gap-3 rounded-xl border border-border-subtle bg-bg-surface px-6 py-12 text-center">
          <Shield className="h-8 w-8 text-text-muted" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-text-primary">
              Không tìm thấy đội tuyển phù hợp
            </p>
            <p className="text-xs text-text-secondary">
              Thử đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc khu vực / giải đấu.
            </p>
          </div>
          {hasAnyFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-cs2-t/50 bg-cs2-t/15 px-3.5 text-xs font-bold text-cs2-t hover:bg-cs2-t hover:text-cs2-t-fg"
            >
              Đặt lại bộ lọc
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
