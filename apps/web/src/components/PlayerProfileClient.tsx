"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  DollarSign,
  ExternalLink,
  Globe,
  Monitor,
  Mouse,
  Shield,
  Star,
  Swords,
  Trophy,
  User,
} from "lucide-react";
import { MatchCard } from "@/components/MatchCard";
import { TeamLogo } from "@/components/TeamLogo";
import type { PlayerFullProfileData } from "@/lib/data-service";

interface PlayerProfileClientProps {
  data: PlayerFullProfileData;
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

function formatDateVn(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const dd = String(parsed.getUTCDate()).padStart(2, "0");
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${parsed.getUTCFullYear()}`;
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

function formatUsd(amount: number | null | undefined): string | null {
  if (
    amount === null ||
    amount === undefined ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return null;
  }
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function formatRoleLabel(
  role: string | null | undefined,
  isCoach: boolean,
): string {
  if (isCoach) return "Coach";
  if (!role) return "Pro Player";
  const lower = role.trim().toLowerCase();
  if (lower === "awp" || lower === "awper" || lower === "sniper") return "AWPer";
  if (lower === "igl" || lower === "in-game leader" || lower === "captain") {
    return "IGL";
  }
  if (lower === "rifler" || lower === "rifle") return "Rifler";
  if (lower === "entry" || lower === "entry fragger") return "Entry";
  if (lower === "support") return "Support";
  if (lower === "lurker") return "Lurker";
  if (lower === "coach") return "Coach";
  return role.trim().charAt(0).toUpperCase() + role.trim().slice(1);
}

function getRoleBadgeClass(roleLabel: string): string {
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

function formatAchievementPlacement(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === "winner" || lower === "1st" || lower === "1") return "Vô địch (1st)";
  if (lower === "runner-up" || lower === "2nd" || lower === "2") return "Á quân (2nd)";
  if (lower === "3rd" || lower === "3" || lower === "3rd-4th") return "Hạng 3–4";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, "").trim();
  if (!cleaned) return "CS";
  return cleaned.slice(0, 2).toUpperCase();
}

export function PlayerProfileClient({ data }: PlayerProfileClientProps) {
  const { player, local_team: localTeam, matches } = data;
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  const [copiedCrosshair, setCopiedCrosshair] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const updateNow = () => setNowMs(Date.now());
    const initTimer = window.setTimeout(updateNow, 0);
    const interval = window.setInterval(updateNow, 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  const validPhoto =
    isValidImageUrl(player.image_url) && failedPhotoUrl !== player.image_url
      ? player.image_url
      : null;

  const fullName = [player.first_name, player.last_name]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p))
    .join(" ");

  const flag = countryCodeToFlag(player.country_code);
  const countryName =
    getCountryNameVi(player.country_code) ?? player.country_name ?? null;
  const roleLabel = formatRoleLabel(player.role, player.is_coach);
  const birthdayFormatted = formatDateVn(player.birthday);
  const joinedFormatted = formatDateVn(player.joined_team_at);
  const totalPrizeFormatted = formatUsd(player.total_prize);
  const ratingValue =
    typeof player.six_month_avg_rating === "number" &&
    Number.isFinite(player.six_month_avg_rating) &&
    player.six_month_avg_rating > 0
      ? player.six_month_avg_rating
      : null;

  const socialItems = useMemo(() => {
    const items: Array<{ key: string; label: string; url: string }> = [];
    if (player.socials.twitter) {
      items.push({ key: "x", label: "X / Twitter", url: player.socials.twitter });
    }
    if (player.socials.twitch) {
      items.push({ key: "tw", label: "Twitch", url: player.socials.twitch });
    }
    if (player.socials.instagram) {
      items.push({ key: "ig", label: "Instagram", url: player.socials.instagram });
    }
    if (player.socials.facebook) {
      items.push({ key: "fb", label: "Facebook", url: player.socials.facebook });
    }
    return items;
  }, [player.socials]);

  const tierSCount = useMemo(
    () => player.achievements.filter((a) => a.tier === "s").length,
    [player.achievements],
  );

  const visibleAchievements = showAllAchievements
    ? player.achievements
    : player.achievements.slice(0, 6);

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
    () => matches.filter((m) => m.status === "finished").slice(0, 6),
    [matches],
  );

  const handleCopyCrosshair = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCrosshair(true);
      window.setTimeout(() => setCopiedCrosshair(false), 2_200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {localTeam ? (
            <Link
              href={`/teams/${localTeam.id}`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại {localTeam.name}</span>
            </Link>
          ) : null}

          <Link
            href="/teams"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <Shield className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
            <span>Danh bạ Đội tuyển</span>
          </Link>
        </div>

        <span className="font-mono text-xs text-text-muted">
          Hồ sơ tuyển thủ · {player.nickname}
        </span>
      </div>

      {/* Pro Header */}
      <section
        aria-label={`Hồ sơ tuyển thủ ${player.nickname}`}
        className="cs2-tactical-grid cs2-card-shadow overflow-hidden rounded-xl border border-border-subtle bg-bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Portrait + Identity */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-border-subtle bg-bg-elevated/80 sm:h-32 sm:w-32">
              {validPhoto ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={validPhoto}
                  alt={player.nickname}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhotoUrl(validPhoto)}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-text-muted">
                  <User className="h-8 w-8" aria-hidden="true" />
                  <span className="font-mono text-xs font-extrabold uppercase">
                    {getInitials(player.nickname)}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-xs font-extrabold ${getRoleBadgeClass(roleLabel)}`}
                >
                  {roleLabel}
                </span>

                {countryName ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated/80 px-2.5 py-0.5 text-xs font-semibold text-text-secondary">
                    {flag ? (
                      <span aria-hidden="true">{flag}</span>
                    ) : (
                      <Globe className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
                    )}
                    <span>{countryName}</span>
                    {player.country_code ? (
                      <span className="font-mono text-[10px] text-text-muted">
                        ({player.country_code})
                      </span>
                    ) : null}
                  </span>
                ) : null}

                {player.age ? (
                  <span className="rounded-md border border-border-subtle bg-bg-primary/70 px-2 py-0.5 font-mono text-xs font-semibold text-text-secondary tabular-nums">
                    {player.age} tuổi
                  </span>
                ) : null}
              </div>

              <h1 className="truncate text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
                {player.nickname}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary sm:text-sm">
                {fullName ? <span className="font-medium">{fullName}</span> : null}
                {birthdayFormatted ? (
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-text-muted tabular-nums">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {birthdayFormatted}
                  </span>
                ) : null}
              </div>

              {socialItems.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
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

          {/* Right: Current Team Card */}
          {localTeam || player.team ? (
            <div className="rounded-xl border border-border-subtle bg-bg-primary/75 p-4 lg:min-w-[270px]">
              <p className="mb-2 text-[11px] font-bold tracking-wide text-text-muted uppercase">
                Đội tuyển hiện tại
              </p>

              {localTeam ? (
                <Link
                  href={`/teams/${localTeam.id}`}
                  className="group flex items-center gap-3 rounded-lg border border-border-subtle/80 bg-bg-surface p-2.5 transition-colors hover:border-cs2-t/60"
                >
                  <TeamLogo team={localTeam} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-text-primary transition-colors group-hover:text-cs2-t">
                        {localTeam.name}
                      </p>
                      {player.team?.rank ? (
                        <span className="shrink-0 rounded bg-cs2-t/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
                          #{player.team.rank}
                        </span>
                      ) : null}
                    </div>
                    <p className="font-mono text-[11px] text-text-muted">
                      {joinedFormatted
                        ? `Gia nhập ${joinedFormatted}`
                        : localTeam.acronym}
                    </p>
                  </div>
                </Link>
              ) : player.team ? (
                <div className="flex items-center gap-3 rounded-lg border border-border-subtle/80 bg-bg-surface p-2.5">
                  <TeamLogo
                    team={{
                      name: player.team.name,
                      acronym: player.team.acronym ?? player.team.name.slice(0, 3),
                      logo_url: player.team.image_url,
                    }}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-text-primary">
                        {player.team.name}
                      </p>
                      {player.team.rank ? (
                        <span className="shrink-0 rounded bg-cs2-t/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t tabular-nums">
                          #{player.team.rank}
                        </span>
                      ) : null}
                    </div>
                    {joinedFormatted ? (
                      <p className="font-mono text-[11px] text-text-muted">
                        Gia nhập {joinedFormatted}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {/* Highlight Stats Grid */}
      <section
        aria-label="Chỉ số nổi bật của tuyển thủ"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-text-muted uppercase">
            <Star className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
            <span>Rating 6 tháng</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-cs2-t tabular-nums">
            {ratingValue !== null ? ratingValue.toFixed(1) : "—"}
            {ratingValue !== null ? (
              <span className="ml-1 text-xs font-semibold text-text-muted">
                / 10
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Thang điểm BO3.gg
          </p>
        </div>

        <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-text-muted uppercase">
            <DollarSign
              className="h-3.5 w-3.5 text-status-qualified"
              aria-hidden="true"
            />
            <span>Tổng tiền thưởng</span>
          </div>
          <p className="mt-1.5 truncate font-mono text-xl font-extrabold text-status-qualified tabular-nums sm:text-2xl">
            {totalPrizeFormatted ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Sự nghiệp thi đấu
          </p>
        </div>

        <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-text-muted uppercase">
            <Trophy className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
            <span>Danh hiệu</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-text-primary tabular-nums">
            {player.achievements.length}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {tierSCount > 0 ? `${tierSCount} giải Tier S` : "Các giải đấu lớn"}
          </p>
        </div>

        <div className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-text-muted uppercase">
            <Calendar className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
            <span>Gia nhập đội</span>
          </div>
          <p className="mt-1.5 font-mono text-lg font-extrabold text-text-primary tabular-nums sm:text-xl">
            {formatMonthYear(player.joined_team_at) ?? "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {localTeam?.name ?? player.team?.name ?? "Tự do"}
          </p>
        </div>
      </section>

      {/* Pro Settings & Gear (Only rendered when actual settings/gear values are available) */}
      {player.pro_settings ? (
        <section
          aria-label="Cấu hình Pro Settings và Gear"
          className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-cs2-t" aria-hidden="true" />
              <h2 className="text-base font-extrabold tracking-tight text-text-primary">
                Pro Settings &amp; Gear
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {player.pro_settings.mouse ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase">
                  <Mouse className="h-3 w-3" aria-hidden="true" />
                  Chuột
                </p>
                <p className="mt-1 truncate text-xs font-bold text-text-primary">
                  {player.pro_settings.mouse}
                </p>
              </div>
            ) : null}

            {player.pro_settings.dpi ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="text-[10px] font-bold text-text-muted uppercase">
                  DPI
                </p>
                <p className="mt-1 font-mono text-sm font-extrabold text-text-primary tabular-nums">
                  {player.pro_settings.dpi}
                </p>
              </div>
            ) : null}

            {player.pro_settings.sensitivity ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="text-[10px] font-bold text-text-muted uppercase">
                  Sensitivity
                </p>
                <p className="mt-1 font-mono text-sm font-extrabold text-text-primary tabular-nums">
                  {player.pro_settings.sensitivity}
                </p>
              </div>
            ) : null}

            {player.pro_settings.edpi ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="text-[10px] font-bold text-text-muted uppercase">
                  eDPI
                </p>
                <p className="mt-1 font-mono text-sm font-extrabold text-cs2-t tabular-nums">
                  {player.pro_settings.edpi}
                </p>
              </div>
            ) : null}

            {player.pro_settings.resolution ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="flex items-center gap-1 text-[10px] font-bold text-text-muted uppercase">
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  Độ phân giải
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-text-primary tabular-nums">
                  {player.pro_settings.resolution}
                </p>
              </div>
            ) : null}

            {player.pro_settings.aspect_ratio ? (
              <div className="rounded-lg border border-border-subtle bg-bg-primary/70 p-3">
                <p className="text-[10px] font-bold text-text-muted uppercase">
                  Tỷ lệ khung hình
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-text-primary">
                  {player.pro_settings.aspect_ratio}
                </p>
              </div>
            ) : null}
          </div>

          {player.pro_settings.crosshair_code ? (
            <div className="mt-3 flex flex-col gap-2 rounded-lg border border-border-subtle bg-bg-primary/80 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-text-muted uppercase">
                  Crosshair Code
                </p>
                <code className="mt-0.5 block truncate font-mono text-xs font-semibold text-cs2-ct">
                  {player.pro_settings.crosshair_code}
                </code>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleCopyCrosshair(player.pro_settings!.crosshair_code!)
                }
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cs2-t/50 bg-cs2-t/15 px-3 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg"
              >
                {copiedCrosshair ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Đã sao chép!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Crosshair</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Achievements & Trophies */}
      {player.achievements.length > 0 ? (
        <section
          aria-label="Thành tích và danh hiệu của tuyển thủ"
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
              {player.achievements.length} giải đấu
            </span>
          </div>

          <div className="divide-y divide-border-subtle/70">
            {visibleAchievements.map((ach) => {
              const prizeText = formatUsd(ach.prize);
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

          {player.achievements.length > 6 ? (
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
                    Xem thêm ({player.achievements.length - 6} danh hiệu)
                  </span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          ) : null}
        </section>
      ) : null}

      {/* Recent & Upcoming Matches of Current Team */}
      {matches.length > 0 ? (
        <section
          aria-label="Lịch đấu và kết quả gần đây của tuyển thủ"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-cs2-t" aria-hidden="true" />
              <h2 className="text-lg font-extrabold tracking-tight text-text-primary">
                Lịch đấu &amp; Kết quả cùng{" "}
                {localTeam?.name ?? player.team?.name}
              </h2>
            </div>
            <span className="font-mono text-xs text-text-muted tabular-nums">
              Giờ VN (GMT+7)
            </span>
          </div>

          {upcomingAndLiveMatches.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                Đang diễn ra &amp; Sắp thi đấu ({upcomingAndLiveMatches.length})
              </h3>
              <div className="space-y-2.5">
                {upcomingAndLiveMatches.map((match) => (
                  <MatchCard key={match.id} match={match} nowMs={nowMs} />
                ))}
              </div>
            </div>
          ) : null}

          {finishedMatches.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                Kết quả gần đây ({finishedMatches.length})
              </h3>
              <div className="space-y-2.5">
                {finishedMatches.map((match) => (
                  <MatchCard key={match.id} match={match} nowMs={nowMs} />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
