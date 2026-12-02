"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Layers,
  MapPin,
  Trophy,
  XCircle,
} from "lucide-react";
import { PlayoffsBracketClient } from "@/components/PlayoffsBracketClient";
import { SwissStandingsClient } from "@/components/SwissStandingsClient";
import type { StandingsStageView } from "@/types/database";

type StandingsTabKey = "swiss" | "playoffs";

interface StandingsHubClientProps {
  stages: readonly StandingsStageView[];
  defaultStageId: string;
}

export function StandingsHubClient({
  stages,
  defaultStageId,
}: StandingsHubClientProps) {
  const initialStage =
    stages.find((s) => s.id === defaultStageId) ?? stages[0] ?? null;

  const [selectedStageId, setSelectedStageId] = useState<string>(
    initialStage?.id ?? "",
  );
  const [activeTab, setActiveTab] = useState<StandingsTabKey>(
    initialStage?.default_tab ?? "swiss",
  );

  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? stages[0] ?? null,
    [stages, selectedStageId],
  );

  const stagesWithPlayoffs = useMemo(
    () => stages.filter((s) => s.has_playoffs && s.playoffs_bracket !== null),
    [stages],
  );

  const stagesWithSwiss = useMemo(
    () => stages.filter((s) => s.has_swiss && s.swiss_standings.length > 0),
    [stages],
  );

  const handleSelectStage = (stage: StandingsStageView) => {
    setSelectedStageId(stage.id);
    // Keep current tab if the chosen stage supports it; otherwise switch to its primary tab
    if (activeTab === "swiss" && !stage.has_swiss && stage.has_playoffs) {
      setActiveTab("playoffs");
    } else if (
      activeTab === "playoffs" &&
      !stage.has_playoffs &&
      stage.has_swiss
    ) {
      setActiveTab("swiss");
    }
  };

  if (!selectedStage) {
    return (
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-8 text-center">
        <p className="text-sm font-bold text-text-primary">
          Chưa có dữ liệu bảng xếp hạng cho giải đấu nào.
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          Hệ thống sẽ tự động cập nhật ngay khi các trận đấu bắt đầu.
        </p>
      </div>
    );
  }

  const bracket = selectedStage.playoffs_bracket;
  const hasLivePlayoffs = Boolean(
    bracket &&
      (bracket.quarterfinals.some((s) => s.match?.status === "live") ||
        bracket.semifinals.some((s) => s.match?.status === "live") ||
        bracket.grand_final.match?.status === "live"),
  );

  return (
    <div className="space-y-6">
      {/* Tournament / Stage Selector Bar */}
      {stages.length > 0 ? (
        <section
          aria-label="Chọn giải đấu và vòng đấu"
          className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-3 sm:p-4"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-cs2-t" aria-hidden="true" />
              <span className="text-xs font-bold tracking-wide text-text-secondary uppercase">
                Giải đấu &amp; Stage ({stages.length})
              </span>
            </div>
            <span className="text-[11px] text-text-muted">
              Dữ liệu Swiss &amp; Playoffs được tách chuẩn theo từng Stage
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Danh sách Giải đấu và Stage"
            className="flex flex-wrap items-center gap-2"
          >
            {stages.map((stage) => {
              const isSelected = stage.id === selectedStage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectStage(stage)}
                  className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold transition-colors sm:text-sm ${
                    isSelected
                      ? "border-cs2-t bg-cs2-t/12 text-text-primary ring-1 ring-cs2-t/30"
                      : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                  }`}
                >
                  {stage.has_live ? (
                    <span
                      className="animate-live-beacon h-2 w-2 shrink-0 rounded-full bg-status-live"
                      title="Đang có trận trực tiếp"
                    />
                  ) : null}
                  <span className="max-w-[260px] truncate">{stage.label}</span>
                  {stage.stage_badge ? (
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        stage.has_playoffs && !stage.has_swiss
                          ? "bg-cs2-t/18 text-cs2-t"
                          : isSelected
                            ? "bg-cs2-ct/18 text-cs2-ct"
                            : "bg-bg-elevated text-text-muted"
                      }`}
                    >
                      {stage.stage_badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Unified Tournament Standings Header + Stage Tabs */}
      <section className="cs2-tactical-grid cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              {selectedStage.stage_badge ? (
                <span className="rounded border border-cs2-ct/35 bg-cs2-ct/12 px-2 py-0.5 font-mono text-[11px] font-bold text-cs2-ct">
                  {selectedStage.stage_badge}
                </span>
              ) : null}
              {selectedStage.tournament.location ? (
                <span className="inline-flex items-center gap-1 text-text-muted">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedStage.tournament.location}
                </span>
              ) : null}
              <span className="font-mono text-[11px] text-text-muted">
                · {selectedStage.match_count} trận
              </span>
            </div>

            <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
              {activeTab === "swiss"
                ? `Bảng xếp hạng Swiss — ${selectedStage.label}`
                : `Nhánh Playoffs — ${selectedStage.label}`}
            </h1>
            <p className="max-w-2xl text-sm text-text-secondary">
              {activeTab === "swiss"
                ? "Thể thức Swiss: thắng 3 trận đi tiếp (xanh lá), thua 3 trận bị loại (đỏ). Tự động tính hiệu số map, hiệu số round và điểm Buchholz riêng cho vòng đang chọn."
                : "Loại trực tiếp cho các đội thực sự góp mặt tại vòng Playoffs của giải đấu đang chọn. Bấm vào từng trận để mở phòng xem livestream."}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            {/* Compact Tab Switcher: Vòng Swiss | Nhánh Playoffs */}
            <div
              role="tablist"
              aria-label="Chuyển giữa bảng Swiss và nhánh Playoffs"
              className="inline-grid w-full grid-cols-2 rounded-lg border border-border-subtle bg-bg-primary p-1 sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "swiss"}
                onClick={() => setActiveTab("swiss")}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-xs font-bold transition-colors sm:min-h-[38px] sm:text-sm ${
                  activeTab === "swiss"
                    ? "bg-bg-elevated text-text-primary ring-1 ring-cs2-t/50"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <Layers className="h-4 w-4 text-cs2-ct" aria-hidden="true" />
                <span>Vòng Swiss</span>
                {selectedStage.has_swiss ? (
                  <span className="rounded bg-bg-primary px-1.5 py-0.5 font-mono text-[10px] text-text-muted tabular-nums">
                    {selectedStage.swiss_standings.length}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "playoffs"}
                onClick={() => setActiveTab("playoffs")}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-xs font-bold transition-colors sm:min-h-[38px] sm:text-sm ${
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

            {activeTab === "swiss" && selectedStage.has_swiss ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded border border-status-qualified/35 bg-status-qualified/12 px-2.5 py-1 font-semibold text-status-qualified">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  3 thắng · Đi tiếp
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border border-status-eliminated/35 bg-status-eliminated/12 px-2.5 py-1 font-semibold text-status-eliminated">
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
        selectedStage.has_swiss ? (
          <SwissStandingsClient
            key={selectedStage.id}
            tournament={selectedStage.tournament}
            standings={selectedStage.swiss_standings}
            embedded
          />
        ) : (
          <section className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-6 text-center sm:p-8">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-cs2-ct/35 bg-cs2-ct/12 text-cs2-ct">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-bold text-text-primary">
              {selectedStage.label} là vòng Playoffs loại trực tiếp
            </h2>
            <p className="mx-auto mt-1 max-w-lg text-xs text-text-secondary sm:text-sm">
              Vòng đấu này không thi đấu thể thức Swiss. Bạn có thể xem nhánh
              Playoffs của giải này hoặc chuyển sang một vòng Swiss khác.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {selectedStage.has_playoffs ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("playoffs")}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-cs2-t px-4 text-xs font-bold text-cs2-t-fg transition-opacity hover:opacity-90 sm:text-sm"
                >
                  <GitBranch className="h-4 w-4" aria-hidden="true" />
                  <span>Xem nhánh Playoffs</span>
                </button>
              ) : null}

              {stagesWithSwiss.map((swissStage) => (
                <button
                  key={swissStage.id}
                  type="button"
                  onClick={() => {
                    setSelectedStageId(swissStage.id);
                    setActiveTab("swiss");
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 text-xs font-semibold text-text-primary transition-colors hover:border-cs2-ct/60 sm:text-sm"
                >
                  <span>{swissStage.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )
      ) : bracket ? (
        <PlayoffsBracketClient
          key={selectedStage.id}
          tournament={selectedStage.tournament}
          bracket={bracket}
          embedded
        />
      ) : (
        <section className="cs2-card-shadow rounded-xl border border-border-subtle bg-bg-surface p-6 text-center sm:p-8">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-cs2-t/35 bg-cs2-t/12 text-cs2-t">
            <GitBranch className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-bold text-text-primary">
            {selectedStage.label} chưa bước vào vòng Playoffs
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-xs text-text-secondary sm:text-sm">
            Nhánh Playoffs chỉ hiển thị các đội tuyển thực sự thi đấu ở vòng
            loại trực tiếp của giải đang chọn.{" "}
            {stagesWithPlayoffs.length > 0
              ? "Bạn có thể chuyển nhanh sang giải / stage đã có Playoffs bên dưới:"
              : "Lịch và cặp đấu Playoffs sẽ xuất hiện tự động ngay khi vòng bảng kết thúc."}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {stagesWithPlayoffs.map((poStage) => (
              <button
                key={poStage.id}
                type="button"
                onClick={() => {
                  setSelectedStageId(poStage.id);
                  setActiveTab("playoffs");
                }}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-cs2-t px-4 text-xs font-bold text-cs2-t-fg transition-opacity hover:opacity-90 sm:text-sm"
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
                <span>Chuyển sang {poStage.label}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}

            {selectedStage.has_swiss ? (
              <button
                type="button"
                onClick={() => setActiveTab("swiss")}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3.5 text-xs font-semibold text-text-primary transition-colors hover:border-border-strong sm:text-sm"
              >
                <Layers className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
                <span>Quay lại bảng Swiss</span>
              </button>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}
