"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Crosshair,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Globe,
  Loader2,
  Map as MapIcon,
  Shield,
  Star,
  Swords,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import { TeamLogo } from "@/components/TeamLogo";
import { useFollowedTeams } from "@/hooks/useFollowedTeams";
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

function formatUsdAmount(amount: number | null | undefined): string | null {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function formatMonthYear(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[2]}/${match[1]}`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  return `${mm}/${parsed.getUTCFullYear()}`;
}

function formatYearOnly(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})/);
  if (match) return match[1]!;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return String(parsed.getUTCFullYear());
}

function formatAchievementPlacement(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === "winner" || lower === "1st" || lower === "1") return "Vô địch (1st)";
  if (lower === "runner-up" || lower === "2nd" || lower === "2") return "Á quân (2nd)";
  if (lower === "3rd" || lower === "3" || lower === "3rd-4th") return "Hạng 3–4";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function TeamDetailClient({ data }: TeamDetailClientProps) {
  const { team, players, matches, stats, map_pool: mapPool, pro_meta: proMeta } = data;
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();
  const { isFollowing, toggleFollowTeam } = useFollowedTeams();

  const [nowMs, setNowMs] = useState<number | null>(null);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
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
    proMeta.region_name ?? team.region ?? teamCountry ?? "Quốc tế";
  const foundedYear = formatYearOnly(proMeta.est_date);
  const earnedFormatted = formatUsdAmount(proMeta.six_month_earned);
  const followed = isFollowing(team.id);

  const socialItems = useMemo(() => {
    const items: Array<{ key: string; label: string; url: string }> = [];
    if (proMeta.socials.twitter) {
      items.push({ key: "x", label: "X / Twitter", url: proMeta.socials.twitter });
    }
    if (proMeta.socials.youtube) {
      items.push({ key: "yt", label: "YouTube", url: proMeta.socials.youtube });
    }
    if (proMeta.socials.twitch) {
      items.push({ key: "tw", label: "Twitch", url: proMeta.socials.twitch });
    }
    if (proMeta.socials.instagram) {
      items.push({ key: "ig", label: "Instagram", url: proMeta.socials.instagram });
    }
    if (proMeta.socials.website) {
      items.push({ key: "web", label: "Website", url: proMeta.socials.website });
    }
    return items;
  }, [proMeta.socials]);

  const activePlayersList = useMemo(
    () =>
      players.filter(
        (p) => !p.is_coach && p.role?.toLowerCase() !== "coach",
      ),
    [players],
  );
  const coachesList = useMemo(
    () =>
      players.filter(
        (p) => Boolean(p.is_coach) || p.role?.toLowerCase() === "coach",
      ),
    [players],
  );

  const visibleAchievements = showAllAchievements
    ? proMeta.achievements
    : proMeta.achievements.slice(0, 6);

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
            href="/teams"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Danh bạ Đội tuyển</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <span>Lịch đấu</span>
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
          {/* Identity: Large Real Logo + World Rank + Name + Region + Earnings + Follow + Socials */}
          <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center sm:gap-5">
            <TeamLogo team={team} size="xl" />

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {proMeta.rank !== null ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-cs2-t/50 bg-cs2-t/15 px-2 py-0.5 font-mono text-xs font-extrabold text-cs2-t tabular-nums">
                    <span>World #{proMeta.rank}</span>
                    {proMeta.rank_diff !== null && proMeta.rank_diff !== 0 ? (
                      <span
                        className={`inline-flex items-center text-[11px] ${
                          proMeta.rank_diff > 0
                            ? "text-status-qualified"
                            : "text-status-eliminated"
                        }`}
                        title={
                          proMeta.rank_diff > 0
                            ? `Tăng ${proMeta.rank_diff} bậc`
                            : `Giảm ${Math.abs(proMeta.rank_diff)} bậc`
                        }
                      >
                        {proMeta.rank_diff > 0 ? (
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                        )}
                        {Math.abs(proMeta.rank_diff)}
                      </span>
                    ) : null}
                  </span>
                ) : null}

                <span className="rounded-md border border-border-subtle bg-bg-elevated px-2 py-0.5 font-mono text-xs font-extrabold tracking-wide text-text-primary">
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

                {foundedYear ? (
                  <span className="rounded-md border border-border-subtle bg-bg-primary/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-text-muted">
                    Est. {foundedYear}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
                  {team.name}
                </h1>

                <button
                  type="button"
                  onClick={() => toggleFollowTeam(team.id)}
                  aria-pressed={followed}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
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

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-secondary sm:text-sm">
                <span>
                  {activePlayersList.length > 0
                    ? `${activePlayersList.length} tuyển thủ${coachesList.length > 0 ? ` · ${coachesList.length} HLV` : ""}`
                    : "Đang cập nhật đội hình"}
                </span>

                {earnedFormatted ? (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-status-qualified tabular-nums">
                    <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{earnedFormatted.slice(1)}</span>
                    <span className="font-sans text-[11px] font-medium text-text-muted">
                      (thưởng 6 tháng)
                    </span>
                  </span>
                ) : null}
              </div>

              {socialItems.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {socialItems.map((social) => (
                    <a
                      key={social.key}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-border-subtle bg-bg-primary/70 px-2.5 text-[11px] font-semibold text-text-secondary transition-colors hover:border-cs2-t/60 hover:text-cs2-t"
                    >
                      <span>{social.label}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              ) : null}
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

      {/* 5-Player Roster & Coach Grid */}
      <section aria-label="Đội hình thi đấu và huấn luyện viên" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-cs2-ct" aria-hidden="true" />
            <h2 className="text-lg font-extrabold tracking-tight text-text-primary">
              Đội hình &amp; HLV
            </h2>
            {players.length > 0 ? (
              <span className="rounded-md border border-border-subtle bg-bg-surface px-2 py-0.5 font-mono text-xs font-bold text-text-secondary tabular-nums">
                {activePlayersList.length} tuyển thủ
                {coachesList.length > 0 ? ` + ${coachesList.length} HLV` : ""}
              </span>
            ) : null}
          </div>

          {players.length > 0 ? (
            <p className="text-xs text-text-muted">
              Bấm vào từng thành viên để xem hồ sơ chi tiết
            </p>
          ) : null}
        </div>

        {players.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {[...activePlayersList, ...coachesList].map((player) => (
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

      {/* Map Pool & Winrate + Achievements (2-column on desktop when both exist) */}
      {(mapPool.length > 0 || proMeta.achievements.length > 0) ? (
        <div
          className={`grid grid-cols-1 gap-5 ${
            mapPool.length > 0 && proMeta.achievements.length > 0
              ? "lg:grid-cols-2"
              : ""
          }`}
        >
          {/* Map Pool & Winrate */}
          {mapPool.length > 0 ? (
            <section
              aria-label="Bảng Map Pool và tỷ lệ thắng"
              className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
            >
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapIcon className="h-4 w-4 text-cs2-t" aria-hidden="true" />
                  <h2 className="text-base font-extrabold tracking-tight text-text-primary">
                    Map Pool &amp; Tỷ lệ thắng
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-text-muted tabular-nums">
                  {mapPool.length} map đã đấu
                </span>
              </div>

              {hideTeamStats ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-cs2-t/30 bg-cs2-t/8 p-3.5 text-xs text-text-secondary">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 shrink-0 text-cs2-t" aria-hidden="true" />
                    <span>
                      Tỷ lệ thắng Map Pool đang ẩn bởi Chống Spoiler.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLocalReveal(statsRevealKey)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-cs2-t/45 bg-cs2-t/15 px-2.5 py-1 text-[11px] font-bold text-cs2-t hover:bg-cs2-t/25"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Hiện</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {mapPool.map((entry) => {
                    const barColor =
                      entry.win_rate >= 60
                        ? "bg-status-qualified"
                        : entry.win_rate >= 45
                          ? "bg-cs2-t"
                          : "bg-status-eliminated";
                    const textColor =
                      entry.win_rate >= 60
                        ? "text-status-qualified"
                        : entry.win_rate >= 45
                          ? "text-cs2-t"
                          : "text-status-eliminated";

                    return (
                      <div key={entry.map_name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-text-primary">
                              {entry.map_name}
                            </span>
                            <span className="font-mono text-[11px] text-text-muted tabular-nums">
                              {entry.played} trận ({entry.wins}W-{entry.losses}L)
                            </span>
                          </div>
                          <span
                            className={`font-mono text-xs font-extrabold tabular-nums ${textColor}`}
                          >
                            {entry.win_rate}%
                          </span>
                        </div>

                        <div className="h-2 w-full overflow-hidden rounded-full bg-bg-primary">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.max(4, entry.win_rate)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* Achievements & Trophies */}
          {proMeta.achievements.length > 0 ? (
            <section
              aria-label="Thành tích và danh hiệu"
              className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
            >
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-cs2-t" aria-hidden="true" />
                  <h2 className="text-base font-extrabold tracking-tight text-text-primary">
                    Thành tích &amp; Danh hiệu
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-text-muted tabular-nums">
                  {proMeta.achievements.length} giải
                </span>
              </div>

              <div className="divide-y divide-border-subtle/70">
                {visibleAchievements.map((ach) => {
                  const prizeText = formatUsdAmount(ach.prize);
                  const dateText = formatMonthYear(ach.date);
                  const isTierS = ach.tier === "s";
                  const isTierA = ach.tier === "a";

                  return (
                    <div
                      key={ach.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-cs2-t/15 px-1.5 py-0.5 text-[10px] font-extrabold text-cs2-t">
                            {formatAchievementPlacement(ach.title)}
                          </span>
                          {isTierS ? (
                            <span className="rounded border border-cs2-t/40 bg-cs2-t/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t">
                              Tier S
                            </span>
                          ) : isTierA ? (
                            <span className="rounded border border-cs2-ct/40 bg-cs2-ct/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-ct">
                              Tier A
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs font-bold text-text-primary sm:text-sm">
                          {ach.tournament_name}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        {prizeText ? (
                          <p className="font-mono text-xs font-bold text-status-qualified tabular-nums">
                            {prizeText}
                          </p>
                        ) : null}
                        {dateText ? (
                          <p className="font-mono text-[10px] text-text-muted tabular-nums">
                            {dateText}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {proMeta.achievements.length > 6 ? (
                <button
                  type="button"
                  onClick={() => setShowAllAchievements((prev) => !prev)}
                  className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary/70 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                >
                  {showAllAchievements ? (
                    <>
                      <span>Thu gọn</span>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <span>
                        Xem thêm ({proMeta.achievements.length - 6} danh hiệu)
                      </span>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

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
}

function PlayerAvatar({
  name,
  imageUrl,
  sizeClass,
}: PlayerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const validUrl = isValidImageUrl(imageUrl) ? imageUrl : null;
  const showImage = Boolean(validUrl && failedUrl !== validUrl);

  if (showImage && validUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-bg-elevated/80 ${sizeClass}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={validUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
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
  const roleLabel = formatRoleLabel(
    player.is_coach ? "coach" : player.role,
  );
  const flag = countryCodeToFlag(player.nationality);
  const countryName = getCountryNameVi(player.nationality);
  const joinedLabel = formatMonthYear(player.joined_team_at);
  const ratingText =
    typeof player.six_month_avg_rating === "number" &&
    Number.isFinite(player.six_month_avg_rating) &&
    player.six_month_avg_rating > 0
      ? player.six_month_avg_rating.toFixed(1)
      : null;

  const cardClassName =
    "group cs2-card-shadow flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface text-left transition-all hover:-translate-y-0.5 hover:border-cs2-t/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cs2-t";

  const cardInner = (
    <>
      {/* Portrait Area */}
      <div className="relative aspect-[4/4] w-full border-b border-border-subtle/80">
        <PlayerAvatar
          name={player.name}
          imageUrl={player.image_url}
          sizeClass="h-full w-full"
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

        {/* Bottom-right 6-month BO3 Rating Badge */}
        {ratingText ? (
          <span
            title="Rating trung bình 6 tháng (BO3.gg, thang 10)"
            className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md border border-cs2-t/45 bg-bg-primary/90 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cs2-t tabular-nums backdrop-blur-sm"
          >
            <span>★ {ratingText}</span>
          </span>
        ) : null}
      </div>

      {/* Player Meta Body */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-sm font-extrabold text-text-primary transition-colors group-hover:text-cs2-t sm:text-base">
            {player.name}
          </p>
          <p className="truncate text-xs text-text-secondary">
            {fullName ?? (player.is_coach ? "Huấn luyện viên" : "Tuyển thủ CS2")}
          </p>
          {joinedLabel ? (
            <p className="truncate font-mono text-[10px] text-text-muted tabular-nums">
              Gia nhập {joinedLabel}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[11px] text-text-muted">
          <span className="truncate font-mono tabular-nums">
            {player.age ? `${player.age} tuổi` : (countryName ?? "Pro")}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-cs2-ct transition-transform group-hover:translate-x-0.5">
            <span>Hồ sơ</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </>
  );

  const cleanSlug = player.slug?.trim();
  if (cleanSlug) {
    return (
      <Link
        href={`/players/${encodeURIComponent(cleanSlug)}`}
        data-player-slug={cleanSlug}
        className={cardClassName}
      >
        {cardInner}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cardClassName}
    >
      {cardInner}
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
