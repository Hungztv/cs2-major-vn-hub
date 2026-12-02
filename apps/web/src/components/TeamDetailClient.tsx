"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Flag,
  Globe,
  Loader2,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import { TeamLogo } from "@/components/TeamLogo";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type {
  NormalizedPlayerDetail,
  NormalizedTeamPlayer,
} from "@/lib/adapters/pandascore";
import type { TeamWithRoster } from "@/lib/data-service";
import { formatVnMatchSchedule } from "@/lib/format-time";
import type { MatchWithRelations } from "@/types/database";

interface TeamDetailClientProps {
  data: TeamWithRoster;
}

function isConfiguredImageHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "cdn.pandascore.co" ||
      host === "bo3.gg" ||
      host.endsWith(".bo3.gg")
    );
  } catch {
    return false;
  }
}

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

function getCountryNameVi(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return upper;
  try {
    const displayNames = new Intl.DisplayNames(["vi"], { type: "region" });
    return displayNames.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

function formatBirthday(birthday: string | null | undefined): string | null {
  if (!birthday) return null;
  const match = birthday.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(birthday);
  if (Number.isNaN(parsed.getTime())) return birthday;
  const dd = String(parsed.getUTCDate()).padStart(2, "0");
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = parsed.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatRoleLabel(role: string | null | undefined): string | null {
  if (!role) return null;
  const clean = role.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (lower === "awp" || lower === "awper" || lower === "sniper") return "AWPer";
  if (lower === "igl" || lower === "in-game leader" || lower === "captain") {
    return "IGL";
  }
  if (lower === "rifler" || lower === "rifle") return "Rifler";
  if (lower === "entry" || lower === "entry fragger") return "Entry";
  if (lower === "support") return "Support";
  if (lower === "lurker") return "Lurker";
  if (lower === "coach") return "Coach";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function getRoleBadgeClass(roleLabel: string | null): string {
  switch (roleLabel) {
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

function getFullName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): string | null {
  const parts = [firstName, lastName]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part && part.length > 0));
  return parts.length > 0 ? parts.join(" ") : null;
}

function getPlayerInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, "").trim();
  if (!cleaned) return "CS";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function TeamDetailClient({ data }: TeamDetailClientProps) {
  const { team, players, matches, stats } = data;
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();

  const [nowMs, setNowMs] = useState<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] =
    useState<NormalizedTeamPlayer | null>(null);
  const [playerDetailsCache, setPlayerDetailsCache] = useState<
    Readonly<Record<string, NormalizedPlayerDetail>>
  >({});
  const [loadingPlayerId, setLoadingPlayerId] = useState<string | null>(null);

  useEffect(() => {
    const updateNow = () => setNowMs(Date.now());
    const initTimer = window.setTimeout(updateNow, 0);
    const interval = window.setInterval(updateNow, 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  // Fetch enriched player details on demand when modal opens
  useEffect(() => {
    if (!selectedPlayer) return;
    const targetId = selectedPlayer.id;
    if (playerDetailsCache[targetId]) {
      return;
    }

    const controller = new AbortController();
    const loadingTimer = window.setTimeout(() => {
      setLoadingPlayerId(targetId);
    }, 0);

    fetch(`/api/players/${encodeURIComponent(targetId)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as { player?: NormalizedPlayerDetail };
        return json.player ?? null;
      })
      .then((detail) => {
        if (!detail || controller.signal.aborted) return;
        setPlayerDetailsCache((prev) => ({
          ...prev,
          [targetId]: detail,
        }));
      })
      .catch(() => {
        // Keep baseline player info from roster gracefully
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingPlayerId((curr) => (curr === targetId ? null : curr));
        }
      });

    return () => {
      window.clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [selectedPlayer, playerDetailsCache]);

  // Escape key & scroll lock while Player Modal is open
  useEffect(() => {
    if (!selectedPlayer) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedPlayer(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedPlayer]);

  const statsRevealKey = `team-stats:${team.id}`;
  const hideTeamStats = stats.matches_played > 0 && shouldHide(statsRevealKey);
  const statsRevealedLocally =
    isSpoilerFree && isLocallyRevealed(statsRevealKey);

  const upcomingAndLiveMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.status === "live" ||
          m.status === "scheduled" ||
          m.status === "postponed",
      ),
    [matches],
  );

  const finishedMatches = useMemo(
    () => matches.filter((m) => m.status === "finished"),
    [matches],
  );

  const teamFlag = countryCodeToFlag(team.country_code);
  const teamCountry = getCountryNameVi(team.country_code);
  const regionLabel =
    team.region ?? teamCountry ?? "Quốc tế";

  const activePlayerDetail: NormalizedTeamPlayer | null = useMemo(() => {
    if (!selectedPlayer) return null;
    const fetched = playerDetailsCache[selectedPlayer.id];
    if (!fetched) return selectedPlayer;
    return {
      ...selectedPlayer,
      ...fetched,
      image_url: fetched.image_url ?? selectedPlayer.image_url,
      role: fetched.role ?? selectedPlayer.role,
      first_name: fetched.first_name ?? selectedPlayer.first_name,
      last_name: fetched.last_name ?? selectedPlayer.last_name,
      nationality: fetched.nationality ?? selectedPlayer.nationality,
      age: fetched.age ?? selectedPlayer.age,
      birthday: fetched.birthday ?? selectedPlayer.birthday,
    };
  }, [selectedPlayer, playerDetailsCache]);

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại Lịch đấu</span>
          </Link>
          <Link
            href="/standings"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <Trophy className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
            <span>Bảng xếp hạng</span>
          </Link>
        </div>

        <span className="font-mono text-xs text-text-muted">
          Hồ sơ đội tuyển · {team.acronym}
        </span>
      </div>

      {/* Team Hero Header */}
      <section
        aria-label={`Thông tin đội tuyển ${team.name}`}
        className="cs2-tactical-grid cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Identity: Large Real Logo + Name + Region */}
          <div className="flex items-center gap-4 sm:gap-5">
            <TeamLogo team={team} size="xl" />

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-cs2-t/40 bg-cs2-t/12 px-2 py-0.5 font-mono text-xs font-extrabold tracking-wide text-cs2-t">
                  {team.acronym}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated/80 px-2.5 py-0.5 text-xs font-semibold text-text-secondary">
                  {teamFlag ? (
                    <span aria-hidden="true">{teamFlag}</span>
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
                  )}
                  <span>{regionLabel}</span>
                  {team.country_code ? (
                    <span className="font-mono text-[10px] text-text-muted">
                      ({team.country_code})
                    </span>
                  ) : null}
                </span>
              </div>

              <h1 className="truncate text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
                {team.name}
              </h1>

              <p className="text-xs text-text-secondary sm:text-sm">
                Đội hình CS2 chuyên nghiệp · {players.length > 0 ? `${players.length} tuyển thủ` : "Đang cập nhật đội hình"} · {matches.length} trận trong hệ thống
              </p>
            </div>
          </div>

          {/* Recent Win/Loss Stats Panel (Spoiler-Free Aware) */}
          <div className="rounded-xl border border-border-subtle bg-bg-primary/75 p-4 lg:min-w-[320px]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                Phong độ gần đây
              </span>

              {isSpoilerFree && stats.matches_played > 0 ? (
                <button
                  type="button"
                  onClick={() => toggleLocalReveal(statsRevealKey)}
                  className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded border border-cs2-t/45 bg-cs2-t/12 px-2 text-[11px] font-semibold text-cs2-t transition-colors hover:bg-cs2-t/20"
                >
                  {hideTeamStats ? (
                    <>
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      <span>Hiện thống kê</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      <span>Ẩn lại</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {stats.matches_played === 0 ? (
              <p className="text-xs text-text-muted">
                Chưa có trận đã kết thúc gần đây trong cơ sở dữ liệu.
              </p>
            ) : hideTeamStats ? (
              <div className="flex items-center gap-2.5 py-2 text-xs text-text-secondary">
                <Shield
                  className="h-4 w-4 shrink-0 text-cs2-t"
                  aria-hidden="true"
                />
                <span>
                  Chống Spoiler đang ẩn thành tích thắng/thua gần đây của{" "}
                  <strong className="text-text-primary">{team.acronym}</strong>.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-2">
                    <p className="text-[10px] font-semibold text-text-muted uppercase">
                      Thắng - Thua
                    </p>
                    <p className="mt-0.5 font-mono text-base font-extrabold tabular-nums">
                      <span className="text-status-qualified">{stats.wins}</span>
                      <span className="mx-1 text-text-muted">-</span>
                      <span className="text-status-eliminated">
                        {stats.losses}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-2">
                    <p className="text-[10px] font-semibold text-text-muted uppercase">
                      Tỷ lệ thắng
                    </p>
                    <p className="mt-0.5 font-mono text-base font-extrabold text-text-primary tabular-nums">
                      {stats.win_rate}%
                    </p>
                  </div>

                  <div className="rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-2">
                    <p className="text-[10px] font-semibold text-text-muted uppercase">
                      Map W-L
                    </p>
                    <p className="mt-0.5 font-mono text-base font-extrabold text-text-secondary tabular-nums">
                      {stats.maps_won}-{stats.maps_lost}
                    </p>
                  </div>
                </div>

                {stats.recent_form.length > 0 ? (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] font-medium text-text-muted">
                      5 trận gần nhất
                    </span>
                    <div className="flex items-center gap-1.5">
                      {stats.recent_form.map((res, idx) => (
                        <span
                          key={`${team.id}-form-${idx}`}
                          className={`inline-flex h-6 w-6 items-center justify-center rounded font-mono text-[11px] font-extrabold ${
                            res === "W"
                              ? "border border-status-qualified/40 bg-status-qualified/15 text-status-qualified"
                              : "border border-status-eliminated/40 bg-status-eliminated/15 text-status-eliminated"
                          }`}
                          title={res === "W" ? "Thắng" : "Thua"}
                        >
                          {res}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {statsRevealedLocally ? (
                  <p className="text-[10px] text-text-muted">
                    Đang tạm mở thống kê (Chống Spoiler toàn cục vẫn bật).
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5-Player Roster Grid */}
      <section aria-label="Đội hình thi đấu" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-cs2-ct" aria-hidden="true" />
            <h2 className="text-lg font-extrabold tracking-tight text-text-primary">
              Đội hình thi đấu
            </h2>
            {players.length > 0 ? (
              <span className="rounded-md border border-border-subtle bg-bg-surface px-2 py-0.5 font-mono text-xs font-bold text-text-secondary tabular-nums">
                {players.length} tuyển thủ
              </span>
            ) : null}
          </div>

          {players.length > 0 ? (
            <p className="text-xs text-text-muted">
              Bấm vào từng tuyển thủ để xem hồ sơ chi tiết
            </p>
          ) : null}
        </div>

        {players.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {players.map((player) => (
              <PlayerRosterCard
                key={player.id}
                player={player}
                onSelect={() => setSelectedPlayer(player)}
              />
            ))}
          </div>
        ) : (
          <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-6 text-center">
            <Users
              className="mx-auto h-7 w-7 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-bold text-text-primary">
              Đội hình đang được cập nhật
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Dữ liệu tuyển thủ cho {team.name} chưa sẵn sàng từ nguồn API chính
              thức. Hãy quay lại sau nhé!
            </p>
          </div>
        )}
      </section>

      {/* Team Matches & Results */}
      <section aria-label="Lịch đấu và kết quả của đội" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-cs2-t" aria-hidden="true" />
            <h2 className="text-lg font-extrabold tracking-tight text-text-primary">
              Lịch đấu & Kết quả
            </h2>
          </div>
          <span className="font-mono text-xs text-text-muted tabular-nums">
            {matches.length} trận · Giờ VN (GMT+7)
          </span>
        </div>

        {matches.length === 0 ? (
          <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-6 text-center">
            <Calendar
              className="mx-auto h-7 w-7 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-bold text-text-primary">
              Chưa có lịch thi đấu sắp tới
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Hiện chưa có trận đấu nào của {team.name} trong các giải Tier S/A
              đang theo dõi.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {upcomingAndLiveMatches.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                  Đang diễn ra & Sắp thi đấu ({upcomingAndLiveMatches.length})
                </h3>
                <div className="space-y-3">
                  {upcomingAndLiveMatches.map((match) => (
                    <MatchCard key={match.id} match={match} nowMs={nowMs} />
                  ))}
                </div>
              </div>
            ) : null}

            {finishedMatches.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                  Kết quả gần đây ({finishedMatches.length})
                </h3>
                <div className="space-y-3">
                  {finishedMatches.map((match) => (
                    <MatchCard key={match.id} match={match} nowMs={nowMs} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Interactive Player Detail Slide-Over Modal */}
      {activePlayerDetail ? (
        <PlayerDetailModal
          player={activePlayerDetail}
          team={team}
          teamMatches={matches}
          isLoadingDetail={loadingPlayerId === activePlayerDetail.id}
          onClose={() => setSelectedPlayer(null)}
        />
      ) : null}
    </div>
  );
}

interface PlayerAvatarProps {
  name: string;
  imageUrl: string | null;
  sizeClass: string;
  sizesAttr: string;
}

function PlayerAvatar({
  name,
  imageUrl,
  sizeClass,
  sizesAttr,
}: PlayerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const validUrl = isValidImageUrl(imageUrl) ? imageUrl : null;
  const showImage = Boolean(validUrl && failedUrl !== validUrl);

  if (showImage && validUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-bg-elevated/80 ${sizeClass}`}
      >
        <Image
          src={validUrl}
          alt={name}
          fill
          sizes={sizesAttr}
          unoptimized={!isConfiguredImageHost(validUrl)}
          className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
          onError={() => setFailedUrl(validUrl)}
        />
      </div>
    );
  }

  return (
    <div
      className={`cs2-tactical-grid relative flex flex-col items-center justify-center overflow-hidden bg-bg-elevated/70 ${sizeClass}`}
      aria-hidden="true"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-border-strong bg-bg-surface text-text-secondary shadow-sm">
        <User className="h-6 w-6" />
      </div>
      <span className="mt-2 font-mono text-xs font-extrabold tracking-widest text-text-muted uppercase">
        {getPlayerInitials(name)}
      </span>
    </div>
  );
}

interface PlayerRosterCardProps {
  player: NormalizedTeamPlayer;
  onSelect: () => void;
}

function PlayerRosterCard({ player, onSelect }: PlayerRosterCardProps) {
  const fullName = getFullName(player.first_name, player.last_name);
  const roleLabel = formatRoleLabel(player.role);
  const flag = countryCodeToFlag(player.nationality);
  const countryName = getCountryNameVi(player.nationality);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group cs2-card-shadow flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface text-left transition-all hover:-translate-y-0.5 hover:border-cs2-t/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cs2-t"
    >
      {/* Portrait Area */}
      <div className="relative aspect-[4/4] w-full border-b border-border-subtle/80">
        <PlayerAvatar
          name={player.name}
          imageUrl={player.image_url}
          sizeClass="h-full w-full"
          sizesAttr="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 220px"
        />

        {/* Top Badges Overlay */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
          {player.nationality ? (
            <span
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle/80 bg-bg-surface/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-primary backdrop-blur-sm"
              title={countryName ?? player.nationality}
            >
              {flag ? <span aria-hidden="true">{flag}</span> : null}
              <span>{player.nationality}</span>
            </span>
          ) : (
            <span />
          )}

          {roleLabel ? (
            <span
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-extrabold backdrop-blur-sm ${getRoleBadgeClass(roleLabel)}`}
            >
              {roleLabel}
            </span>
          ) : null}
        </div>
      </div>

      {/* Player Meta Body */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-sm font-extrabold text-text-primary transition-colors group-hover:text-cs2-t sm:text-base">
            {player.name}
          </p>
          <p className="truncate text-xs text-text-secondary">
            {fullName ?? "Tuyển thủ CS2"}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[11px] text-text-muted">
          <span className="truncate font-mono tabular-nums">
            {player.age ? `${player.age} tuổi` : (countryName ?? "Pro Player")}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-cs2-ct transition-transform group-hover:translate-x-0.5">
            <span>Chi tiết</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </button>
  );
}

interface PlayerDetailModalProps {
  player: NormalizedTeamPlayer;
  team: TeamWithRoster["team"];
  teamMatches: MatchWithRelations[];
  isLoadingDetail: boolean;
  onClose: () => void;
}

function PlayerDetailModal({
  player,
  team,
  teamMatches,
  isLoadingDetail,
  onClose,
}: PlayerDetailModalProps) {
  const { shouldHide } = useSpoilerFree();

  const fullName = getFullName(player.first_name, player.last_name);
  const roleLabel = formatRoleLabel(player.role);
  const flag = countryCodeToFlag(player.nationality);
  const countryName = getCountryNameVi(player.nationality);
  const birthdayFormatted = formatBirthday(player.birthday);
  const recentMatches = teamMatches.slice(0, 5);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-stretch sm:justify-end"
      onClick={onClose}
    >
      <div
        className="cs2-card-shadow flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border-subtle bg-bg-surface sm:max-h-none sm:h-full sm:max-w-lg sm:rounded-none sm:border-y-0 sm:border-r-0 sm:border-l"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-bg-elevated/50 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <Crosshair
              className="h-4 w-4 shrink-0 text-cs2-t"
              aria-hidden="true"
            />
            <span className="truncate text-xs font-bold tracking-wide text-text-secondary uppercase">
              Hồ sơ Tuyển thủ
            </span>
            {isLoadingDetail ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-cs2-ct"
                aria-label="Đang tải thêm thông tin"
              />
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết tuyển thủ"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-bg-surface text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Player Portrait + Identity */}
          <div className="flex flex-col items-center gap-4 rounded-xl border border-border-subtle bg-bg-primary/65 p-4 text-center sm:flex-row sm:items-center sm:text-left">
            <PlayerAvatar
              name={player.name}
              imageUrl={player.image_url}
              sizeClass="h-32 w-32 shrink-0 rounded-xl border border-border-subtle sm:h-36 sm:w-36"
              sizesAttr="144px"
            />

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                {roleLabel ? (
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-extrabold ${getRoleBadgeClass(roleLabel)}`}
                  >
                    {roleLabel}
                  </span>
                ) : (
                  <span className="rounded-md border border-border-subtle bg-bg-elevated px-2 py-0.5 font-mono text-[11px] font-semibold text-text-secondary">
                    Tuyển thủ CS2
                  </span>
                )}
                {player.active ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-status-qualified/35 bg-status-qualified/12 px-2 py-0.5 text-[11px] font-semibold text-status-qualified">
                    <span className="h-1.5 w-1.5 rounded-full bg-status-qualified" />
                    Đội hình chính
                  </span>
                ) : null}
              </div>

              <h3
                id="player-modal-title"
                className="text-2xl font-extrabold tracking-tight text-text-primary"
              >
                {player.name}
              </h3>

              <p className="text-sm font-medium text-text-secondary">
                {fullName ?? "Chưa cập nhật họ tên"}
              </p>
            </div>
          </div>

          {/* Info Grid: Birthday/Age, Nationality, Current Team */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-border-subtle bg-bg-primary/50 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-text-muted uppercase">
                <Calendar className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
                <span>Ngày sinh & Tuổi</span>
              </p>
              <p className="mt-1.5 font-mono text-sm font-bold text-text-primary tabular-nums">
                {birthdayFormatted ?? "Đang cập nhật"}
              </p>
              {player.age ? (
                <p className="mt-0.5 text-xs text-text-secondary">
                  {player.age} tuổi
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-border-subtle bg-bg-primary/50 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-text-muted uppercase">
                <Flag className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
                <span>Quốc tịch</span>
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-text-primary">
                {flag ? <span aria-hidden="true">{flag}</span> : null}
                <span>{countryName ?? "Đang cập nhật"}</span>
              </p>
              {player.nationality ? (
                <p className="mt-0.5 font-mono text-xs text-text-muted">
                  Mã quốc gia: {player.nationality}
                </p>
              ) : null}
            </div>
          </div>

          {/* Current Team Card */}
          <div className="rounded-xl border border-border-subtle bg-bg-primary/50 p-3.5">
            <p className="mb-2 text-[11px] font-semibold text-text-muted uppercase">
              Đội tuyển hiện tại
            </p>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <TeamLogo team={team} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-text-primary">
                    {team.name}
                  </p>
                  <p className="font-mono text-xs text-text-muted">
                    {team.acronym}
                    {team.region ? ` · ${team.region}` : ""}
                  </p>
                </div>
              </div>
              {roleLabel ? (
                <span className="shrink-0 rounded-md border border-border-subtle bg-bg-surface px-2 py-1 font-mono text-[11px] font-semibold text-text-secondary">
                  {roleLabel}
                </span>
              ) : null}
            </div>
          </div>

          {/* Recent Matches with Team */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                Các trận gần đây cùng {team.acronym}
              </h4>
              <span className="font-mono text-[11px] text-text-muted tabular-nums">
                {recentMatches.length} trận
              </span>
            </div>

            {recentMatches.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-bg-primary/40 p-3.5 text-xs text-text-muted">
                Chưa có trận đấu gần đây trong hệ thống.
              </p>
            ) : (
              <div className="space-y-2">
                {recentMatches.map((m) => {
                  const isTeamA = m.team_a_id === team.id;
                  const opponent = isTeamA ? m.team_b : m.team_a;
                  const teamScore = isTeamA ? m.team_a_score : m.team_b_score;
                  const oppScore = isTeamA ? m.team_b_score : m.team_a_score;
                  const hasScore =
                    m.status === "live" || m.status === "finished";
                  const hideScore = hasScore && shouldHide(m.id);
                  const teamWon =
                    !hideScore &&
                    m.status === "finished" &&
                    (m.winner_id
                      ? m.winner_id === team.id
                      : teamScore > oppScore);
                  const teamLost =
                    !hideScore && m.status === "finished" && !teamWon;

                  return (
                    <Link
                      key={m.id}
                      href={`/matches/${m.id}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-primary/55 px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-bg-elevated/60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TeamLogo team={opponent} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-text-primary">
                            vs {opponent?.name ?? "Chưa xác định"}
                          </p>
                          <p className="truncate text-[11px] text-text-muted">
                            {m.tournament.short_name} ·{" "}
                            {formatVnMatchSchedule(m.scheduled_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {hasScore ? (
                          hideScore ? (
                            <span className="rounded border border-border-subtle bg-bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-text-muted select-none">
                              <span className="blur-[4px]">0-0</span>
                            </span>
                          ) : (
                            <span
                              className={`rounded border px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                                teamWon
                                  ? "border-status-qualified/40 bg-status-qualified/15 text-status-qualified"
                                  : teamLost
                                    ? "border-status-eliminated/40 bg-status-eliminated/15 text-status-eliminated"
                                    : "border-status-live/45 bg-status-live/12 text-status-live"
                              }`}
                            >
                              {teamScore}-{oppScore}
                            </span>
                          )
                        ) : (
                          <span className="rounded border border-cs2-ct/35 bg-cs2-ct/12 px-2 py-0.5 font-mono text-[10px] font-bold text-cs2-ct">
                            BO{m.best_of}
                          </span>
                        )}
                        <ChevronRight
                          className="h-3.5 w-3.5 text-text-muted"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
