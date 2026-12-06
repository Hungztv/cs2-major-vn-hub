"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  DollarSign,
  Filter,
  Flame,
  Search,
  Star,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type {
  PlayerLeaderboardItem,
  PlayersLeaderboardDataset,
} from "@/lib/data-service";

interface PlayersLeaderboardClientProps {
  dataset: PlayersLeaderboardDataset;
}

type SortKey = "rating" | "prize" | "age";

function isValidImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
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

function formatUsdCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return "—";
  }
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${Math.round(amount)}`;
}

function getRatingBadgeClass(rating: number | null): string {
  if (rating === null) {
    return "border-border-subtle bg-bg-elevated text-text-muted";
  }
  if (rating >= 6.5) {
    return "border-cs2-t/50 bg-cs2-t/15 text-cs2-t";
  }
  if (rating >= 6.1) {
    return "border-status-qualified/45 bg-status-qualified/15 text-status-qualified";
  }
  if (rating >= 5.8) {
    return "border-cs2-ct/45 bg-cs2-ct/15 text-cs2-ct";
  }
  return "border-border-subtle bg-bg-elevated text-text-secondary";
}

function getRoleBadgeClass(role: string | null): string {
  switch (role) {
    case "AWPer":
      return "border-cs2-t/45 bg-cs2-t/15 text-cs2-t";
    case "IGL":
      return "border-cs2-ct/45 bg-cs2-ct/15 text-cs2-ct";
    case "Entry":
      return "border-status-live/45 bg-status-live/12 text-status-live";
    case "Lurker":
    case "Support":
      return "border-status-qualified/45 bg-status-qualified/12 text-status-qualified";
    default:
      return "border-border-subtle bg-bg-elevated text-text-secondary";
  }
}

function getInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, "").trim();
  if (!cleaned) return "CS";
  return cleaned.slice(0, 2).toUpperCase();
}

function PlayerAvatar({
  player,
  size = "md",
}: {
  player: PlayerLeaderboardItem;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const dim =
    size === "lg"
      ? "h-14 w-14 text-sm"
      : size === "md"
        ? "h-10 w-10 text-xs"
        : "h-8 w-8 text-[11px]";

  if (isValidImageUrl(player.image_url) && !failed) {
    return (
      <div
        className={`relative ${dim} shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-bg-elevated`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={player.image_url}
          alt={player.nickname}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex ${dim} shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated font-mono font-bold text-text-secondary`}
    >
      {getInitials(player.nickname)}
    </div>
  );
}

export function PlayersLeaderboardClient({
  dataset,
}: PlayersLeaderboardClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [onlyTournamentPlayers, setOnlyTournamentPlayers] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("rating");

  const activeTournamentCount = useMemo(
    () => dataset.players.filter((p) => p.in_active_tournament).length,
    [dataset.players],
  );

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = dataset.players.filter((p) => {
      if (onlyTournamentPlayers && !p.in_active_tournament) return false;
      if (selectedRole !== "all" && p.role !== selectedRole) return false;
      if (selectedRegion !== "all" && p.region_label !== selectedRegion) {
        return false;
      }
      if (q) {
        const hay = [
          p.nickname,
          p.first_name ?? "",
          p.last_name ?? "",
          p.team_name ?? "",
          p.team_acronym ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "prize") {
        return (b.total_prize ?? -1) - (a.total_prize ?? -1);
      }
      if (sortBy === "age") {
        const ageA = a.age ?? 99;
        const ageB = b.age ?? 99;
        if (ageA !== ageB) return ageA - ageB;
        return (b.six_month_avg_rating ?? 0) - (a.six_month_avg_rating ?? 0);
      }
      return (b.six_month_avg_rating ?? 0) - (a.six_month_avg_rating ?? 0);
    });
  }, [
    dataset.players,
    onlyTournamentPlayers,
    selectedRole,
    selectedRegion,
    searchQuery,
    sortBy,
  ]);

  const showPodium =
    !searchQuery.trim() &&
    selectedRole === "all" &&
    selectedRegion === "all" &&
    sortBy === "rating" &&
    filteredPlayers.length >= 3;

  const topThree = showPodium ? filteredPlayers.slice(0, 3) : [];
  const topPlayer = dataset.players[0] ?? null;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedRole !== "all" ||
    selectedRegion !== "all" ||
    onlyTournamentPlayers;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedRole("all");
    setSelectedRegion("all");
    setOnlyTournamentPlayers(false);
    setSortBy("rating");
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-xl border border-border-subtle bg-bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-cs2-t/40 bg-cs2-t/12 px-2.5 py-1 font-mono text-[11px] font-bold text-cs2-t uppercase">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>BXH Tuyển thủ &amp; MVP Race</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
              Bảng xếp hạng Tuyển thủ CS2
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-text-secondary sm:text-sm">
              Xếp hạng theo chỉ số Rating trung bình 6 tháng gần nhất. Bấm vào
              từng tuyển thủ để xem hồ sơ chi tiết, danh hiệu, đội tuyển và lịch
              thi đấu sắp tới.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:shrink-0">
            <div className="rounded-lg border border-border-subtle bg-bg-primary/70 px-3 py-2 text-center">
              <p className="font-mono text-base font-bold text-cs2-t tabular-nums sm:text-lg">
                {topPlayer?.six_month_avg_rating?.toFixed(2) ?? "—"}
              </p>
              <p className="text-[10px] font-semibold text-text-muted">
                Top #1 ({topPlayer?.nickname ?? "—"})
              </p>
            </div>
            <div className="rounded-lg border border-border-subtle bg-bg-primary/70 px-3 py-2 text-center">
              <p className="font-mono text-base font-bold text-text-primary tabular-nums sm:text-lg">
                {dataset.players.length}
              </p>
              <p className="text-[10px] font-semibold text-text-muted">
                Tuyển thủ
              </p>
            </div>
            <div className="rounded-lg border border-border-subtle bg-bg-primary/70 px-3 py-2 text-center">
              <p className="font-mono text-base font-bold text-cs2-ct tabular-nums sm:text-lg">
                {activeTournamentCount}
              </p>
              <p className="text-[10px] font-semibold text-text-muted">
                Đang dự giải
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Top 3 Spotlight Podium */}
      {showPodium ? (
        <section aria-label="Top 3 tuyển thủ dẫn đầu">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {topThree.map((player, index) => {
              const medalStyles =
                index === 0
                  ? "border-cs2-t/60 bg-gradient-to-b from-cs2-t/12 to-bg-surface"
                  : index === 1
                    ? "border-cs2-ct/50 bg-gradient-to-b from-cs2-ct/10 to-bg-surface"
                    : "border-border-strong bg-bg-surface";
              const rankBadge =
                index === 0
                  ? "bg-cs2-t text-cs2-t-fg"
                  : index === 1
                    ? "bg-cs2-ct text-white"
                    : "bg-bg-elevated text-text-primary";
              const flag = countryCodeToFlag(player.country_code);
              const fullName = [player.first_name, player.last_name]
                .filter(Boolean)
                .join(" ");

              return (
                <Link
                  key={player.slug}
                  href={`/players/${encodeURIComponent(player.slug)}`}
                  className={`group flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors hover:border-cs2-t ${medalStyles}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar player={player} size="lg" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${rankBadge}`}
                          >
                            #{index + 1}
                          </span>
                          {flag ? (
                            <span aria-hidden="true" className="text-sm">
                              {flag}
                            </span>
                          ) : null}
                          <span className="truncate text-base font-bold text-text-primary transition-colors group-hover:text-cs2-t">
                            {player.nickname}
                          </span>
                        </div>
                        {fullName ? (
                          <p className="mt-0.5 truncate text-xs text-text-muted">
                            {fullName}
                          </p>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {player.role ? (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getRoleBadgeClass(player.role)}`}
                            >
                              {player.role}
                            </span>
                          ) : null}
                          {player.team_name ? (
                            <span className="truncate text-[11px] font-semibold text-text-secondary">
                              {player.team_name}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-sm font-bold tabular-nums ${getRatingBadgeClass(player.six_month_avg_rating)}`}
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        {player.six_month_avg_rating?.toFixed(2) ?? "—"}
                      </span>
                      <p className="mt-1 text-[10px] text-text-muted">
                        Rating 6T
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border-subtle/70 pt-2.5 text-[11px] text-text-secondary">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <DollarSign
                        className="h-3.5 w-3.5 text-status-qualified"
                        aria-hidden="true"
                      />
                      {formatUsdCompact(player.total_prize)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-text-muted transition-colors group-hover:text-cs2-t">
                      <span>Xem hồ sơ</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Filter & Search Toolbar */}
      <section
        aria-label="Bộ lọc bảng xếp hạng tuyển thủ"
        className="space-y-3 rounded-xl border border-border-subtle bg-bg-surface p-4"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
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
              placeholder="Tìm tuyển thủ (donk, ZywOo, m0NESY...) hoặc đội tuyển..."
              className="h-10 w-full rounded-lg border border-border-subtle bg-bg-primary pr-3 pl-9 text-xs text-text-primary placeholder:text-text-muted focus:border-cs2-t focus:outline-none sm:text-sm"
            />
          </div>

          {/* Tournament Only Toggle + Region + Sort */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTournamentCount > 0 ? (
              <button
                type="button"
                onClick={() => setOnlyTournamentPlayers((prev) => !prev)}
                className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                  onlyTournamentPlayers
                    ? "border-cs2-ct bg-cs2-ct/15 text-cs2-ct"
                    : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đang dự giải ({activeTournamentCount})</span>
              </button>
            ) : null}

            <select
              aria-label="Lọc theo khu vực"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="h-10 cursor-pointer rounded-lg border border-border-subtle bg-bg-primary px-3 text-xs font-semibold text-text-primary focus:border-cs2-t focus:outline-none"
            >
              <option value="all">Mọi khu vực</option>
              {dataset.regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>

            <select
              aria-label="Sắp xếp theo"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="h-10 cursor-pointer rounded-lg border border-border-subtle bg-bg-primary px-3 text-xs font-semibold text-text-primary focus:border-cs2-t focus:outline-none"
            >
              <option value="rating">Sắp xếp: Rating 6 tháng</option>
              <option value="prize">Sắp xếp: Tiền thưởng</option>
              <option value="age">Sắp xếp: Trẻ nhất</option>
            </select>
          </div>
        </div>

        {/* Role Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted">
              <Filter className="h-3 w-3" aria-hidden="true" />
              Vai trò:
            </span>
            <button
              type="button"
              onClick={() => setSelectedRole("all")}
              className={`inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                selectedRole === "all"
                  ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                  : "border-border-subtle bg-bg-primary/60 text-text-secondary hover:border-border-strong hover:text-text-primary"
              }`}
            >
              Tất cả
            </button>
            {dataset.roles.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                  selectedRole === role
                    ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                    : "border-border-subtle bg-bg-primary/60 text-text-secondary hover:border-border-strong hover:text-text-primary"
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-text-muted">
            <span className="font-mono tabular-nums">
              {filteredPlayers.length} / {dataset.players.length} tuyển thủ
            </span>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border-subtle bg-bg-primary px-2 py-0.5 text-[11px] font-semibold text-text-secondary hover:text-text-primary"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Xóa lọc</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Leaderboard List / Table */}
      {filteredPlayers.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-bg-surface p-8 text-center">
          <Users
            className="mx-auto h-8 w-8 text-text-muted"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-semibold text-text-primary">
            Không tìm thấy tuyển thủ phù hợp
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Hãy thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc vai trò / khu
            vực.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
          {/* Desktop Table Header */}
          <div className="hidden grid-cols-[56px_minmax(0,1.6fr)_minmax(0,1.1fr)_90px_70px_100px_96px] items-center gap-3 border-b border-border-subtle bg-bg-primary/70 px-4 py-2.5 font-mono text-[11px] font-bold text-text-muted uppercase md:grid">
            <span>Hạng</span>
            <span>Tuyển thủ</span>
            <span>Đội tuyển</span>
            <span>Vai trò</span>
            <span className="text-center">Tuổi</span>
            <span className="text-right">Tiền thưởng</span>
            <span className="text-right">Rating 6T</span>
          </div>

          <div className="divide-y divide-border-subtle/80">
            {filteredPlayers.map((player, idx) => {
              const displayRank = idx + 1;
              const flag = countryCodeToFlag(player.country_code);
              const fullName = [player.first_name, player.last_name]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={player.slug}
                  className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3 transition-colors hover:bg-bg-elevated/50 md:grid-cols-[56px_minmax(0,1.6fr)_minmax(0,1.1fr)_90px_70px_100px_96px] md:px-4"
                >
                  {/* Rank */}
                  <div className="font-mono text-xs font-bold tabular-nums md:text-sm">
                    <span
                      className={
                        displayRank <= 3
                          ? "text-cs2-t"
                          : displayRank <= 10
                            ? "text-text-primary"
                            : "text-text-muted"
                      }
                    >
                      #{displayRank}
                    </span>
                  </div>

                  {/* Player Info */}
                  <Link
                    href={`/players/${encodeURIComponent(player.slug)}`}
                    className="group flex min-w-0 items-center gap-2.5"
                  >
                    <PlayerAvatar player={player} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {flag ? (
                          <span aria-hidden="true" className="text-xs">
                            {flag}
                          </span>
                        ) : null}
                        <span className="truncate text-sm font-bold text-text-primary transition-colors group-hover:text-cs2-t">
                          {player.nickname}
                        </span>
                        {player.in_active_tournament ? (
                          <span
                            title="Đội tuyển đang tham gia giải hiện tại"
                            className="hidden rounded bg-cs2-ct/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cs2-ct uppercase sm:inline"
                          >
                            Major
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-[11px] text-text-muted">
                        {fullName || player.region_label}
                        <span className="md:hidden">
                          {player.team_name ? ` • ${player.team_name}` : ""}
                        </span>
                      </p>
                    </div>
                  </Link>

                  {/* Team (Desktop) */}
                  <div className="hidden min-w-0 md:block">
                    {player.team_name ? (
                      player.local_team_id ? (
                        <Link
                          href={`/teams/${player.local_team_id}`}
                          className="group/team inline-flex max-w-full items-center gap-2 text-xs font-semibold text-text-secondary transition-colors hover:text-cs2-t"
                        >
                          {isValidImageUrl(player.team_logo_url) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={player.team_logo_url}
                              alt={player.team_name}
                              loading="lazy"
                              className="h-5 w-5 shrink-0 object-contain"
                            />
                          ) : null}
                          <span className="truncate">{player.team_name}</span>
                        </Link>
                      ) : (
                        <span className="inline-flex max-w-full items-center gap-2 text-xs font-semibold text-text-secondary">
                          {isValidImageUrl(player.team_logo_url) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={player.team_logo_url}
                              alt={player.team_name}
                              loading="lazy"
                              className="h-5 w-5 shrink-0 object-contain"
                            />
                          ) : null}
                          <span className="truncate">{player.team_name}</span>
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-text-muted">Tự do</span>
                    )}
                  </div>

                  {/* Role (Desktop) */}
                  <div className="hidden md:block">
                    {player.role ? (
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold ${getRoleBadgeClass(player.role)}`}
                      >
                        {player.role}
                      </span>
                    ) : (
                      <span className="text-xs text-text-muted">—</span>
                    )}
                  </div>

                  {/* Age (Desktop) */}
                  <div className="hidden text-center font-mono text-xs text-text-secondary tabular-nums md:block">
                    {player.age ?? "—"}
                  </div>

                  {/* Prize (Desktop) */}
                  <div className="hidden text-right font-mono text-xs font-semibold text-text-secondary tabular-nums md:block">
                    {formatUsdCompact(player.total_prize)}
                  </div>

                  {/* Rating (Always visible) */}
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      href={`/players/${encodeURIComponent(player.slug)}`}
                      className={`inline-flex min-w-[58px] items-center justify-center rounded-md border px-2 py-1 font-mono text-xs font-bold tabular-nums transition-opacity hover:opacity-85 ${getRatingBadgeClass(player.six_month_avg_rating)}`}
                    >
                      {player.six_month_avg_rating?.toFixed(2) ?? "—"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Attribution Footer Note */}
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-text-muted">
        <Award className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Dữ liệu xếp hạng tuyển thủ tổng hợp từ BO3.gg (thang điểm Rating 6
          tháng, cập nhật tự động mỗi giờ — không chứa dữ liệu cá cược).
        </span>
      </p>
    </div>
  );
}
