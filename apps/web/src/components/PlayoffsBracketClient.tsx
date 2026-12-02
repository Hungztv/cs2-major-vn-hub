"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ChevronRight,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Lock,
  Shield,
  Trophy,
} from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import { formatVnMatchSchedule } from "@/lib/format-time";
import type {
  MatchWithRelations,
  PlayoffsBracket,
  PlayoffsRoundKey,
  PlayoffsSlot,
  PlayoffsSlotId,
  Team,
  Tournament,
} from "@/types/database";

interface PlayoffsBracketClientProps {
  tournament: Tournament;
  bracket: PlayoffsBracket;
  embedded?: boolean;
}

const PLAYOFFS_ALL_REVEAL_KEY = "playoffs-bracket:all";

interface MobileRoundTab {
  key: PlayoffsRoundKey;
  label: string;
  count: number;
}

const MOBILE_ROUND_TABS: readonly MobileRoundTab[] = [
  { key: "quarterfinals", label: "Tứ kết", count: 4 },
  { key: "semifinals", label: "Bán kết", count: 2 },
  { key: "grand_final", label: "Chung kết", count: 1 },
];

interface ResolvedSlotSide {
  team: Team | null;
  maskedBySpoiler: boolean;
  placeholderLabel: string;
}

export function PlayoffsBracketClient({
  tournament,
  bracket,
  embedded = false,
}: PlayoffsBracketClientProps) {
  const [mobileRound, setMobileRound] =
    useState<PlayoffsRoundKey>("quarterfinals");
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();

  const hideFullBracket = shouldHide(PLAYOFFS_ALL_REVEAL_KEY);
  const fullBracketRevealedLocally =
    isSpoilerFree && isLocallyRevealed(PLAYOFFS_ALL_REVEAL_KEY);

  const slotById = useMemo(() => {
    const map = new Map<PlayoffsSlotId, PlayoffsSlot>();
    for (const s of bracket.quarterfinals) map.set(s.slot_id, s);
    for (const s of bracket.semifinals) map.set(s.slot_id, s);
    map.set(bracket.grand_final.slot_id, bracket.grand_final);
    return map;
  }, [bracket]);

  const isSlotHidden = (slot: PlayoffsSlot): boolean => {
    if (!isSpoilerFree || !hideFullBracket) return false;
    const revealKey = slot.match ? slot.match.id : `playoffs-slot:${slot.slot_id}`;
    return !isLocallyRevealed(revealKey);
  };

  const resolveSide = (
    slot: PlayoffsSlot,
    sideIndex: 0 | 1,
  ): ResolvedSlotSide => {
    const realTeam =
      sideIndex === 0
        ? (slot.match?.team_a ?? null)
        : (slot.match?.team_b ?? null);
    const fallbackLabel = slot.source_labels?.[sideIndex] ?? "Chưa xác định";

    if (!realTeam) {
      return {
        team: null,
        maskedBySpoiler: false,
        placeholderLabel: fallbackLabel,
      };
    }

    // If Spoiler-Free is active and this slot itself isn't revealed yet,
    // mask any team that advanced from an upstream match whose result is still hidden.
    const sourceSlotId = slot.source_slot_ids?.[sideIndex];
    if (sourceSlotId && isSlotHidden(slot)) {
      const upstreamSlot = slotById.get(sourceSlotId);
      if (upstreamSlot && isSlotHidden(upstreamSlot)) {
        return {
          team: null,
          maskedBySpoiler: true,
          placeholderLabel: fallbackLabel,
        };
      }
    }

    return {
      team: realTeam,
      maskedBySpoiler: false,
      placeholderLabel: fallbackLabel,
    };
  };

  const qf1 = bracket.quarterfinals[0];
  const qf2 = bracket.quarterfinals[1];
  const qf3 = bracket.quarterfinals[2];
  const qf4 = bracket.quarterfinals[3];
  const sf1 = bracket.semifinals[0];
  const sf2 = bracket.semifinals[1];
  const gf = bracket.grand_final;

  const mobileSlots: readonly PlayoffsSlot[] =
    mobileRound === "quarterfinals"
      ? bracket.quarterfinals
      : mobileRound === "semifinals"
        ? bracket.semifinals
        : [bracket.grand_final];

  const showChampionBanner =
    bracket.champion_team !== null && !isSlotHidden(bracket.grand_final);

  const isConnectorHighlighted = (
    slotA?: PlayoffsSlot,
    slotB?: PlayoffsSlot,
  ): boolean => {
    const decidedA =
      slotA?.match?.status === "finished" && !isSlotHidden(slotA);
    const decidedB =
      slotB?.match?.status === "finished" && !isSlotHidden(slotB);
    return Boolean(decidedA || decidedB);
  };

  return (
    <div className="space-y-5">
      {!embedded ? (
        <section className="cs2-tactical-grid rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
              Nhánh Playoffs — {tournament.short_name}
            </h1>
            <p className="max-w-2xl text-sm text-text-secondary">
              Loại trực tiếp 8 đội mạnh nhất: Tứ kết và Bán kết đánh BO3, Chung
              kết tổng đánh BO5. Bấm vào từng trận để mở phòng xem livestream.
            </p>
          </div>
        </section>
      ) : null}

      {/* Spoiler-Free Control Strip */}
      {isSpoilerFree ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-cs2-t/40 bg-cs2-t/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Shield
              className="mt-0.5 h-5 w-5 shrink-0 text-cs2-t"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-text-primary">
                {hideFullBracket
                  ? "Chống Spoiler đang ẩn tỷ số và đội đi tiếp trên nhánh Playoffs"
                  : "Đang tạm hiện toàn bộ nhánh Playoffs (Chống Spoiler toàn cục vẫn bật)"}
              </p>
              <p className="text-xs text-text-secondary">
                {hideFullBracket
                  ? "Bấm nút Xem trên từng cặp đấu để mở lẻ kết quả mà không làm lộ các nhánh còn lại."
                  : "Bấm ẩn lại bất kỳ lúc nào để che kết quả."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleLocalReveal(PLAYOFFS_ALL_REVEAL_KEY)}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-md border border-cs2-t bg-cs2-t/20 px-4 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-cs2-t-fg sm:min-h-[40px]"
          >
            {hideFullBracket ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Hiện toàn bộ nhánh</span>
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>Ẩn nhánh Playoffs lại</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      {/* Champion Callout (only shown if Grand Final finished and unhidden) */}
      {showChampionBanner && bracket.champion_team ? (
        <Link
          href={`/teams/${bracket.champion_team.id}`}
          onClick={(e) => e.stopPropagation()}
          className="group/champ flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cs2-t/50 bg-cs2-t/10 px-4 py-3.5 transition-colors hover:border-cs2-t"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-cs2-t/50 bg-bg-surface text-cs2-t">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-cs2-t">
                Nhà vô địch {tournament.short_name}
              </p>
              <p className="text-base font-extrabold text-text-primary transition-colors group-hover/champ:text-cs2-t">
                {bracket.champion_team.name}
              </p>
            </div>
          </div>
          <TeamLogo team={bracket.champion_team} size="md" />
        </Link>
      ) : null}

      {/* Mobile View (< lg): One-handed Round Switcher */}
      <div className="space-y-4 lg:hidden">
        <div
          role="tablist"
          aria-label="Chọn vòng Playoffs"
          className="grid grid-cols-3 gap-1.5 rounded-lg border border-border-subtle bg-bg-surface p-1"
        >
          {MOBILE_ROUND_TABS.map((tab) => {
            const active = mobileRound === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileRound(tab.key)}
                className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-bg-elevated text-text-primary shadow-sm ring-1 ring-cs2-t/50"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    active
                      ? "bg-cs2-t/20 text-cs2-t"
                      : "bg-bg-primary text-text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {mobileSlots.map((slot) => (
            <BracketMatchCard
              key={slot.slot_id}
              slot={slot}
              sideA={resolveSide(slot, 0)}
              sideB={resolveSide(slot, 1)}
              isSpoilerFree={isSpoilerFree}
              hideFullBracket={hideFullBracket}
              hidden={isSlotHidden(slot)}
              onToggleReveal={toggleLocalReveal}
              isGrandFinal={slot.round === "grand_final"}
              showFeederHint
            />
          ))}
        </div>
      </div>

      {/* Desktop View (lg+): Clean 3-Column Elimination Tree with Orthogonal Connectors */}
      <section
        aria-label="Sơ đồ nhánh đấu Playoffs"
        className="hidden overflow-x-auto pb-2 lg:block"
      >
        <div className="min-w-[880px]">
          {/* Column Headers */}
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)_32px_minmax(0,1fr)] items-center">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-text-primary">Tứ kết</h2>
              <span className="font-mono text-xs text-text-muted">
                4 trận · BO3
              </span>
            </div>
            <div aria-hidden="true" />
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-text-primary">Bán kết</h2>
              <span className="font-mono text-xs text-text-muted">
                2 trận · BO3
              </span>
            </div>
            <div aria-hidden="true" />
            <div className="flex items-center justify-between px-1">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-cs2-t">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                <span>Chung kết tổng</span>
              </h2>
              <span className="font-mono text-xs text-cs2-t/80">
                1 trận · BO5
              </span>
            </div>
          </div>

          {/* 3-Column Tree Body */}
          <div className="grid grid-cols-[minmax(0,2fr)_32px_minmax(0,1fr)] items-stretch">
            {/* Left + Middle (QF -> SF) split into Top Half & Bottom Half */}
            <div className="flex flex-col">
              {/* Top Half: QF1 & QF2 -> SF1 */}
              <div className="grid flex-1 grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)] items-stretch py-2">
                <div className="flex flex-col justify-between">
                  {qf1 ? (
                    <div className="py-2">
                      <BracketMatchCard
                        slot={qf1}
                        sideA={resolveSide(qf1, 0)}
                        sideB={resolveSide(qf1, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(qf1)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                  {qf2 ? (
                    <div className="py-2">
                      <BracketMatchCard
                        slot={qf2}
                        sideA={resolveSide(qf2, 0)}
                        sideB={resolveSide(qf2, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(qf2)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                </div>

                <BracketConnector
                  highlighted={isConnectorHighlighted(qf1, qf2)}
                />

                <div className="flex items-center">
                  {sf1 ? (
                    <div className="w-full">
                      <BracketMatchCard
                        slot={sf1}
                        sideA={resolveSide(sf1, 0)}
                        sideB={resolveSide(sf1, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(sf1)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Bottom Half: QF3 & QF4 -> SF2 */}
              <div className="grid flex-1 grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)] items-stretch py-2">
                <div className="flex flex-col justify-between">
                  {qf3 ? (
                    <div className="py-2">
                      <BracketMatchCard
                        slot={qf3}
                        sideA={resolveSide(qf3, 0)}
                        sideB={resolveSide(qf3, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(qf3)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                  {qf4 ? (
                    <div className="py-2">
                      <BracketMatchCard
                        slot={qf4}
                        sideA={resolveSide(qf4, 0)}
                        sideB={resolveSide(qf4, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(qf4)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                </div>

                <BracketConnector
                  highlighted={isConnectorHighlighted(qf3, qf4)}
                />

                <div className="flex items-center">
                  {sf2 ? (
                    <div className="w-full">
                      <BracketMatchCard
                        slot={sf2}
                        sideA={resolveSide(sf2, 0)}
                        sideB={resolveSide(sf2, 1)}
                        isSpoilerFree={isSpoilerFree}
                        hideFullBracket={hideFullBracket}
                        hidden={isSlotHidden(sf2)}
                        onToggleReveal={toggleLocalReveal}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* SF -> Grand Final Connector */}
            <BracketConnector highlighted={isConnectorHighlighted(sf1, sf2)} />

            {/* Right Column: Grand Final */}
            <div className="flex items-center">
              <div className="w-full space-y-2.5">
                <BracketMatchCard
                  slot={gf}
                  sideA={resolveSide(gf, 0)}
                  sideB={resolveSide(gf, 1)}
                  isSpoilerFree={isSpoilerFree}
                  hideFullBracket={hideFullBracket}
                  hidden={isSlotHidden(gf)}
                  onToggleReveal={toggleLocalReveal}
                  isGrandFinal
                />
                <p className="px-1 text-center text-xs text-text-muted">
                  {tournament.location ?? "Playoffs Arena"} · Giờ VN (GMT+7)
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {fullBracketRevealedLocally ? (
        <p className="text-center text-xs text-text-muted">
          Bạn đang tạm mở nhánh Playoffs trong phiên này. Chế độ Chống Spoiler
          toàn cục vẫn giữ nguyên cho các trang khác.
        </p>
      ) : null}
    </div>
  );
}

/** Orthogonal 2-to-1 tournament elbow line aligned mathematically to 25% / 75% / 50% centers. */
function BracketConnector({ highlighted }: { highlighted: boolean }) {
  const borderColor = highlighted ? "border-cs2-t/45" : "border-border-subtle";
  const lineBg = highlighted ? "bg-cs2-t/45" : "bg-border-subtle";

  return (
    <div className="flex items-center" aria-hidden="true">
      <div
        className={`h-1/2 w-1/2 rounded-r-[3px] border-y border-r ${borderColor}`}
      />
      <div className={`h-px w-1/2 ${lineBg}`} />
    </div>
  );
}

interface BracketMatchCardProps {
  slot: PlayoffsSlot;
  sideA: ResolvedSlotSide;
  sideB: ResolvedSlotSide;
  isSpoilerFree: boolean;
  hideFullBracket: boolean;
  hidden: boolean;
  onToggleReveal: (key: string) => void;
  isGrandFinal?: boolean;
  showFeederHint?: boolean;
}

function getWinnerSide(match: MatchWithRelations | null): "a" | "b" | null {
  if (!match || match.status !== "finished") return null;
  if (match.winner_id) {
    if (match.winner_id === match.team_a_id) return "a";
    if (match.winner_id === match.team_b_id) return "b";
  }
  if (match.team_a_score > match.team_b_score) return "a";
  if (match.team_b_score > match.team_a_score) return "b";
  return null;
}

function BracketMatchCard({
  slot,
  sideA,
  sideB,
  isSpoilerFree,
  hideFullBracket,
  hidden,
  onToggleReveal,
  isGrandFinal = false,
  showFeederHint = false,
}: BracketMatchCardProps) {
  const router = useRouter();
  const match = slot.match;
  const isLive = match?.status === "live";
  const isFinished = match?.status === "finished";
  const hasScore = isLive || isFinished;

  const revealKey = match ? match.id : `playoffs-slot:${slot.slot_id}`;
  const hasSpoilerSensitiveContent =
    hasScore || sideA.maskedBySpoiler || sideB.maskedBySpoiler || Boolean(slot.source_slot_ids && (match?.team_a || match?.team_b));

  const showRevealToggle =
    isSpoilerFree && hideFullBracket && hasSpoilerSensitiveContent;

  const winnerSide = !hidden ? getWinnerSide(match) : null;
  const vnTime = match ? formatVnMatchSchedule(match.scheduled_at) : null;

  const containerClass = isGrandFinal
    ? "border-cs2-t/55 bg-bg-surface ring-1 ring-cs2-t/20 cs2-card-shadow"
    : isLive
      ? "border-status-live/55 bg-bg-surface cs2-card-shadow"
      : "border-border-subtle bg-bg-surface hover:border-border-strong cs2-card-shadow";

  const bodyContent = (
    <div className="divide-y divide-border-subtle/70">
      <TeamSlotRow
        side={sideA}
        score={match?.team_a_score ?? 0}
        hasScore={hasScore}
        hidden={hidden}
        isWinner={winnerSide === "a"}
        isLoser={winnerSide === "b"}
        isLive={isLive}
      />
      <TeamSlotRow
        side={sideB}
        score={match?.team_b_score ?? 0}
        hasScore={hasScore}
        hidden={hidden}
        isWinner={winnerSide === "b"}
        isLoser={winnerSide === "a"}
        isLive={isLive}
      />
    </div>
  );

  return (
    <article
      className={`overflow-hidden rounded-lg border transition-colors ${containerClass}`}
    >
      {/* Card Header Strip (kept separate from <Link> so the reveal button is valid HTML) */}
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle/80 bg-bg-primary/50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {isGrandFinal ? (
            <Trophy
              className="h-3.5 w-3.5 shrink-0 text-cs2-t"
              aria-hidden="true"
            />
          ) : null}
          <span
            className={`truncate text-xs font-bold ${
              isGrandFinal ? "text-cs2-t" : "text-text-primary"
            }`}
          >
            {slot.label}
          </span>

          {isLive ? (
            <span className="inline-flex items-center gap-1 rounded bg-status-live/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-live">
              <span className="animate-live-beacon h-1.5 w-1.5 rounded-full bg-status-live" />
              LIVE
            </span>
          ) : vnTime ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-text-muted tabular-nums">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{vnTime}</span>
            </span>
          ) : (
            <span className="font-mono text-[11px] text-text-muted">TBD</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded border border-border-subtle bg-bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
            BO{match?.best_of ?? (isGrandFinal ? 5 : 3)}
          </span>

          {showRevealToggle ? (
            <button
              type="button"
              onClick={() => onToggleReveal(revealKey)}
              aria-label={
                hidden
                  ? `Hiện kết quả ${slot.label}`
                  : `Ẩn kết quả ${slot.label}`
              }
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded border border-cs2-t/45 bg-cs2-t/12 px-2 text-[11px] font-semibold text-cs2-t transition-colors hover:bg-cs2-t/25"
            >
              {hidden ? (
                <>
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>Xem</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Ẩn</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Clickable Match Body -> Watch Hub (/matches/[id]); Team links stopPropagation cleanly */}
      {match ? (
        <div
          role="link"
          tabIndex={0}
          onClick={() => router.push(`/matches/${match.id}`)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              router.push(`/matches/${match.id}`);
            }
          }}
          className="group block cursor-pointer transition-colors hover:bg-bg-elevated/60 focus-visible:bg-bg-elevated/60"
        >
          {bodyContent}
          <Link
            href={`/matches/${match.id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between border-t border-border-subtle/70 bg-bg-primary/35 px-3 py-1.5 text-[11px] text-text-muted"
          >
            <span className="truncate">
              {showFeederHint && slot.source_labels
                ? `Nhánh: ${slot.source_labels[0].replace("Đội thắng ", "")} & ${slot.source_labels[1].replace("Đội thắng ", "")}`
                : isLive
                  ? "Đang phát trực tiếp · Mở phòng xem"
                  : isFinished
                    ? "Xem chi tiết & phát lại"
                    : "Vào phòng xem & lịch đấu"}
            </span>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-cs2-t"
              aria-hidden="true"
            />
          </Link>
        </div>
      ) : (
        <div>
          {bodyContent}
          <div className="border-t border-border-subtle/70 bg-bg-primary/35 px-3 py-1.5 text-[11px] text-text-muted">
            Chưa công bố lịch đấu
          </div>
        </div>
      )}
    </article>
  );
}

interface TeamSlotRowProps {
  side: ResolvedSlotSide;
  score: number;
  hasScore: boolean;
  hidden: boolean;
  isWinner: boolean;
  isLoser: boolean;
  isLive: boolean;
}

function TeamSlotRow({
  side,
  score,
  hasScore,
  hidden,
  isWinner,
  isLoser,
  isLive,
}: TeamSlotRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2.5 px-3 py-2.5 ${
        isWinner ? "bg-status-qualified/6" : ""
      }`}
    >
      {side.team && !side.maskedBySpoiler ? (
        <Link
          href={`/teams/${side.team.id}`}
          onClick={(e) => e.stopPropagation()}
          className="group/team flex min-w-0 items-center gap-2.5"
        >
          <TeamLogo team={side.team} size="sm" />
          <div className="min-w-0">
            <p
              className={`truncate text-sm font-bold transition-colors group-hover/team:text-cs2-t ${
                isLoser ? "text-text-muted" : "text-text-primary"
              }`}
            >
              {side.team.name}
            </p>
            <p className="font-mono text-[10px] text-text-muted">
              {side.team.acronym}
            </p>
          </div>
        </Link>
      ) : (
        <div className="flex min-w-0 items-center gap-2.5">
          {side.maskedBySpoiler ? (
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cs2-t/35 bg-bg-primary text-cs2-t/80"
              aria-hidden="true"
            >
              <Lock className="h-3.5 w-3.5" />
            </span>
          ) : (
            <TeamLogo team={null} size="sm" />
          )}

          <div className="min-w-0">
            {side.maskedBySpoiler ? (
              <>
                <p className="truncate text-xs font-semibold text-cs2-t/90 select-none">
                  {side.placeholderLabel}
                </p>
                <p className="text-[10px] text-text-muted select-none">
                  TBD · Đã ẩn để chống Spoiler
                </p>
              </>
            ) : (
              <>
                <p className="truncate text-xs font-medium text-text-muted">
                  {side.placeholderLabel}
                </p>
                <p className="font-mono text-[10px] text-text-muted/70">TBD</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Score Box */}
      <div className="shrink-0">
        {hasScore ? (
          hidden ? (
            <span
              className="inline-flex min-w-[28px] items-center justify-center rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 font-mono text-xs font-bold text-text-muted select-none"
              aria-label="Tỷ số đang ẩn"
            >
              <span className="blur-[4px]">0</span>
            </span>
          ) : (
            <span
              className={`inline-flex min-w-[28px] items-center justify-center rounded border px-1.5 py-0.5 font-mono text-sm font-bold tabular-nums ${
                isWinner
                  ? "border-status-qualified/45 bg-status-qualified/15 text-status-qualified"
                  : isLive
                    ? "border-status-live/40 bg-status-live/10 text-text-primary"
                    : "border-border-subtle bg-bg-primary text-text-muted"
              }`}
            >
              {score}
            </span>
          )
        ) : (
          <span className="inline-flex min-w-[28px] items-center justify-center font-mono text-xs text-text-muted/60">
            —
          </span>
        )}
      </div>
    </div>
  );
}
