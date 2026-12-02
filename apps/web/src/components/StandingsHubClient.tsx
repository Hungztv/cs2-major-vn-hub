"use client";

import { useState } from "react";
import { CheckCircle2, GitBranch, Layers, XCircle } from "lucide-react";
import { PlayoffsBracketClient } from "@/components/PlayoffsBracketClient";
import { SwissStandingsClient } from "@/components/SwissStandingsClient";
import type {
  PlayoffsBracket,
  SwissStandingEntry,
  Tournament,
} from "@/types/database";

type StandingsTabKey = "swiss" | "playoffs";

interface StandingsHubClientProps {
  tournament: Tournament;
  standings: readonly SwissStandingEntry[];
  bracket: PlayoffsBracket;
}

export function StandingsHubClient({
  tournament,
  standings,
  bracket,
}: StandingsHubClientProps) {
  const [activeTab, setActiveTab] = useState<StandingsTabKey>("swiss");

  const hasLivePlayoffs =
    bracket.quarterfinals.some((s) => s.match?.status === "live") ||
    bracket.semifinals.some((s) => s.match?.status === "live") ||
    bracket.grand_final.match?.status === "live";

  return (
    <div className="space-y-6">
      {/* Unified Tournament Standings Header + Stage Tabs */}
      <section className="cs2-tactical-grid rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
              {activeTab === "swiss"
                ? `Cục diện Swiss — ${tournament.short_name}`
                : `Nhánh Playoffs — ${tournament.short_name}`}
            </h1>
            <p className="max-w-2xl text-sm text-text-secondary">
              {activeTab === "swiss"
                ? "Thể thức Swiss: thắng 3 trận giành vé Playoffs (xanh), thua 3 trận bị loại (đỏ). Tự động tính hiệu số map, round và Buchholz."
                : "Loại trực tiếp 8 đội mạnh nhất: Tứ kết & Bán kết đánh BO3, Chung kết tổng BO5. Bấm vào từng trận để mở phòng xem livestream."}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            {/* Compact Tab Switcher: Vòng Swiss | Nhánh Playoffs */}
            <div
              role="tablist"
              aria-label="Chuyển giai đoạn giải đấu"
              className="inline-grid w-full grid-cols-2 rounded-lg border border-border-subtle bg-bg-primary p-1 sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "swiss"}
                onClick={() => setActiveTab("swiss")}
                className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-xs font-bold transition-colors sm:min-h-[38px] sm:text-sm ${
                  activeTab === "swiss"
                    ? "bg-bg-elevated text-text-primary ring-1 ring-cs2-t/50"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <Layers className="h-4 w-4 text-cs2-ct" aria-hidden="true" />
                <span>Vòng Swiss</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "playoffs"}
                onClick={() => setActiveTab("playoffs")}
                className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-xs font-bold transition-colors sm:min-h-[38px] sm:text-sm ${
                  activeTab === "playoffs"
                    ? "bg-bg-elevated text-text-primary ring-1 ring-cs2-t/50"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <GitBranch className="h-4 w-4 text-cs2-t" aria-hidden="true" />
                <span>Nhánh Playoffs</span>
                {hasLivePlayoffs ? (
                  <span
                    className="animate-live-beacon h-2 w-2 rounded-full bg-status-live"
                    title="Đang có trận Playoffs trực tiếp"
                  />
                ) : null}
              </button>
            </div>

            {activeTab === "swiss" ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded border border-status-qualified/40 bg-status-qualified/15 px-2.5 py-1 font-semibold text-status-qualified">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  3 thắng · Đi tiếp
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border border-status-eliminated/40 bg-status-eliminated/15 px-2.5 py-1 font-semibold text-red-400">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  3 thua · Bị loại
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Active Stage View */}
      {activeTab === "swiss" ? (
        <SwissStandingsClient
          tournament={tournament}
          standings={standings}
          embedded
        />
      ) : (
        <PlayoffsBracketClient
          tournament={tournament}
          bracket={bracket}
          embedded
        />
      )}
    </div>
  );
}
