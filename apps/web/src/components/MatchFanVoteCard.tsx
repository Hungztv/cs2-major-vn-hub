"use client";

import { useEffect, useState } from "react";
import { Check, Flame, ShieldCheck } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import type { MatchWithRelations } from "@/types/database";

const FAN_ID_STORAGE_KEY = "cs2_vn_fan_id_v1";

type VoteChoice = "team_a" | "team_b";

interface VoteState {
  teamAVotes: number;
  teamBVotes: number;
  totalVotes: number;
  userChoice: VoteChoice | null;
  loading: boolean;
  submitting: boolean;
  error: string | null;
}

function getOrCreateFanId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(FAN_ID_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `fan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(FAN_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `fan_${Date.now().toString(36)}`;
  }
}

interface MatchFanVoteCardProps {
  match: MatchWithRelations;
}

export function MatchFanVoteCard({ match }: MatchFanVoteCardProps) {
  const [state, setState] = useState<VoteState>({
    teamAVotes: 0,
    teamBVotes: 0,
    totalVotes: 0,
    userChoice: null,
    loading: true,
    submitting: false,
    error: null,
  });

  useEffect(() => {
    if (!match.team_a || !match.team_b) return;
    let active = true;
    const fanId = getOrCreateFanId();

    const loadVotes = async () => {
      try {
        const query = fanId ? `?voterId=${encodeURIComponent(fanId)}` : "";
        const res = await fetch(
          `/api/matches/${encodeURIComponent(match.id)}/vote${query}`,
          { cache: "no-store" },
        );
        const data = (await res.json()) as {
          ok?: boolean;
          teamAVotes?: number;
          teamBVotes?: number;
          totalVotes?: number;
          userChoice?: VoteChoice | null;
        };
        if (!active || !data.ok) return;
        setState((prev) => ({
          ...prev,
          teamAVotes: data.teamAVotes ?? 0,
          teamBVotes: data.teamBVotes ?? 0,
          totalVotes: data.totalVotes ?? 0,
          userChoice: data.userChoice ?? null,
          loading: false,
        }));
      } catch {
        if (!active) return;
        setState((prev) => ({ ...prev, loading: false }));
      }
    };

    void loadVotes();
    return () => {
      active = false;
    };
  }, [match.id, match.team_a, match.team_b]);

  if (!match.team_a || !match.team_b) {
    return null;
  }

  const teamA = match.team_a;
  const teamB = match.team_b;

  const pctA =
    state.totalVotes > 0
      ? Math.round((state.teamAVotes / state.totalVotes) * 100)
      : 50;
  const pctB = state.totalVotes > 0 ? 100 - pctA : 50;

  const handleVote = async (choice: VoteChoice) => {
    if (state.submitting) return;
    const fanId = getOrCreateFanId();
    if (!fanId) return;

    setState((prev) => ({ ...prev, submitting: true, error: null }));

    try {
      const res = await fetch(
        `/api/matches/${encodeURIComponent(match.id)}/vote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ choice, voterId: fanId }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        teamAVotes?: number;
        teamBVotes?: number;
        totalVotes?: number;
        userChoice?: VoteChoice | null;
      };

      if (!res.ok || !data.ok) {
        setState((prev) => ({
          ...prev,
          submitting: false,
          error: data.error ?? "Không thể gửi bình chọn lúc này.",
        }));
        return;
      }

      setState({
        teamAVotes: data.teamAVotes ?? 0,
        teamBVotes: data.teamBVotes ?? 0,
        totalVotes: data.totalVotes ?? 0,
        userChoice: data.userChoice ?? choice,
        loading: false,
        submitting: false,
        error: null,
      });
    } catch {
      setState((prev) => ({
        ...prev,
        submitting: false,
        error: "Mất kết nối, vui lòng thử bình chọn lại.",
      }));
    }
  };

  return (
    <section
      aria-label="Bình chọn đội thắng từ cộng đồng"
      className="cs2-card-shadow flex flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cs2-t/15 text-cs2-t">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-text-primary">
                Bình chọn đội thắng
              </h2>
              <p className="text-[11px] text-text-muted">
                Fan Vote vui vẻ · Không cá cược
              </p>
            </div>
          </div>

          <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
            {state.totalVotes} lượt
          </span>
        </div>

        {/* Interactive Split Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="truncate text-cs2-ct">
              {pctA}% fan VN chọn {teamA.acronym}
            </span>
            <span className="truncate text-right text-cs2-t">
              {pctB}% chọn {teamB.acronym}
            </span>
          </div>

          <div
            className="flex h-3 w-full overflow-hidden rounded-full bg-bg-elevated ring-1 ring-border-subtle"
            role="img"
            aria-label={`${pctA}% chọn ${teamA.name}, ${pctB}% chọn ${teamB.name}`}
          >
            <div
              className="h-full bg-cs2-ct transition-all duration-500 ease-out"
              style={{ width: `${pctA}%` }}
            />
            <div
              className="h-full bg-cs2-t transition-all duration-500 ease-out"
              style={{ width: `${pctB}%` }}
            />
          </div>

          {state.totalVotes === 0 && !state.loading ? (
            <p className="text-center text-[11px] text-text-muted">
              Hãy là người đầu tiên dự đoán đội chiến thắng!
            </p>
          ) : null}
        </div>

        {/* Team Vote Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={state.submitting}
            onClick={() => handleVote("team_a")}
            aria-pressed={state.userChoice === "team_a"}
            className={`group flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all disabled:opacity-60 ${
              state.userChoice === "team_a"
                ? "border-cs2-ct bg-cs2-ct/12 ring-1 ring-cs2-ct/35"
                : "border-border-subtle bg-bg-primary/65 hover:border-cs2-ct/60 hover:bg-bg-elevated/60"
            }`}
          >
            <TeamLogo team={teamA} size="md" />
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-xs font-extrabold text-text-primary sm:text-sm">
                {teamA.name}
              </p>
              <p className="font-mono text-[11px] font-semibold text-cs2-ct tabular-nums">
                {state.userChoice === "team_a" ? (
                  <span className="inline-flex items-center gap-1">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Đã chọn ({state.teamAVotes})
                  </span>
                ) : (
                  <span>Chọn ({state.teamAVotes})</span>
                )}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={state.submitting}
            onClick={() => handleVote("team_b")}
            aria-pressed={state.userChoice === "team_b"}
            className={`group flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all disabled:opacity-60 ${
              state.userChoice === "team_b"
                ? "border-cs2-t bg-cs2-t/12 ring-1 ring-cs2-t/35"
                : "border-border-subtle bg-bg-primary/65 hover:border-cs2-t/60 hover:bg-bg-elevated/60"
            }`}
          >
            <TeamLogo team={teamB} size="md" />
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-xs font-extrabold text-text-primary sm:text-sm">
                {teamB.name}
              </p>
              <p className="font-mono text-[11px] font-semibold text-cs2-t tabular-nums">
                {state.userChoice === "team_b" ? (
                  <span className="inline-flex items-center gap-1">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Đã chọn ({state.teamBVotes})
                  </span>
                ) : (
                  <span>Chọn ({state.teamBVotes})</span>
                )}
              </p>
            </div>
          </button>
        </div>

        {state.error ? (
          <p className="rounded-lg border border-status-eliminated/35 bg-status-eliminated/10 px-3 py-2 text-xs text-status-eliminated">
            {state.error}
          </p>
        ) : null}
      </div>

      <p className="flex items-center gap-1.5 border-t border-border-subtle pt-3 text-[11px] text-text-muted">
        <ShieldCheck
          className="h-3.5 w-3.5 shrink-0 text-status-qualified"
          aria-hidden="true"
        />
        <span>Chỉ mang tính giải trí cộng đồng, có thể đổi lựa chọn bất kỳ lúc nào.</span>
      </p>
    </section>
  );
}
