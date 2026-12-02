"use client";

import { useMemo } from "react";
import { CheckCircle2, Eye, EyeOff, Shield, XCircle } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import type {
  SwissRecordBucket,
  SwissStandingEntry,
  Tournament,
} from "@/types/database";

interface SwissStandingsClientProps {
  tournament: Tournament;
  standings: readonly SwissStandingEntry[];
  embedded?: boolean;
}

const SWISS_TABLE_REVEAL_KEY = "swiss-standings:all";

interface BucketConfig {
  bucket: SwissRecordBucket;
  title: string;
  subtitle: string;
  accentRail: string;
  badgeClass: string;
}

const BUCKET_CONFIGS: readonly BucketConfig[] = [
  {
    bucket: "3-0",
    title: "Nhóm 3-0 · Đi tiếp Playoffs",
    subtitle: "Toàn thắng 3 trận — chính thức giành vé vòng Playoffs",
    accentRail: "border-l-[3px] border-l-status-qualified",
    badgeClass:
      "border-status-qualified/40 bg-status-qualified/15 text-status-qualified",
  },
  {
    bucket: "3-1",
    title: "Nhóm 3-1 · Đi tiếp Playoffs",
    subtitle: "Đạt 3 chiến thắng — giành vé vào vòng Playoffs",
    accentRail: "border-l-[3px] border-l-status-qualified",
    badgeClass:
      "border-status-qualified/40 bg-status-qualified/15 text-status-qualified",
  },
  {
    bucket: "3-2",
    title: "Nhóm 3-2 · Đi tiếp Playoffs",
    subtitle: "Thắng trận sinh tử cuối cùng để góp mặt tại Playoffs",
    accentRail: "border-l-[3px] border-l-status-qualified",
    badgeClass:
      "border-status-qualified/40 bg-status-qualified/15 text-status-qualified",
  },
  {
    bucket: "2-0",
    title: "Nhóm 2-0 · Tranh vé sớm",
    subtitle: "Chỉ cần thắng thêm 1 trận BO3 để đi tiếp với thành tích 3-0",
    accentRail: "border-l-[3px] border-l-cs2-ct",
    badgeClass: "border-cs2-ct/40 bg-cs2-ct/15 text-cs2-ct",
  },
  {
    bucket: "2-1",
    title: "Nhóm 2-1 · Tranh vé đi tiếp",
    subtitle: "Cần thêm 1 chiến thắng BO3 để vượt qua vòng Swiss",
    accentRail: "border-l-[3px] border-l-cs2-ct",
    badgeClass: "border-cs2-ct/40 bg-cs2-ct/15 text-cs2-ct",
  },
  {
    bucket: "2-2",
    title: "Nhóm 2-2 · Trận sinh tử",
    subtitle: "Thắng BO3 vào Playoffs, thua rời giải ngay lập tức",
    accentRail: "border-l-[3px] border-l-cs2-t",
    badgeClass: "border-cs2-t/40 bg-cs2-t/15 text-cs2-t",
  },
  {
    bucket: "1-0",
    title: "Nhóm 1-0 · Nhánh thắng",
    subtitle: "Khởi đầu thuận lợi sau lượt trận đầu tiên",
    accentRail: "border-l-[3px] border-l-cs2-ct",
    badgeClass: "border-cs2-ct/40 bg-cs2-ct/15 text-cs2-ct",
  },
  {
    bucket: "1-1",
    title: "Nhóm 1-1 · Cân bằng",
    subtitle: "Đang chia đều 1 thắng 1 thua sau hai lượt đấu",
    accentRail: "border-l-[3px] border-l-border-subtle",
    badgeClass: "border-border-subtle bg-bg-elevated text-text-secondary",
  },
  {
    bucket: "1-2",
    title: "Nhóm 1-2 · Nguy cơ bị loại",
    subtitle: "Phải thắng liên tiếp các trận sinh tử BO3 để đi tiếp",
    accentRail: "border-l-[3px] border-l-cs2-t",
    badgeClass: "border-cs2-t/40 bg-cs2-t/15 text-cs2-t",
  },
  {
    bucket: "0-1",
    title: "Nhóm 0-1 · Nhánh thua",
    subtitle: "Cần nhanh chóng tìm lại chiến thắng ở lượt kế tiếp",
    accentRail: "border-l-[3px] border-l-cs2-t",
    badgeClass: "border-cs2-t/40 bg-cs2-t/15 text-cs2-t",
  },
  {
    bucket: "0-2",
    title: "Nhóm 0-2 · Bên bờ vực bị loại",
    subtitle: "Không được phép thua thêm bất kỳ trận BO3 nào",
    accentRail: "border-l-[3px] border-l-status-eliminated",
    badgeClass:
      "border-status-eliminated/40 bg-status-eliminated/15 text-red-400",
  },
  {
    bucket: "0-3",
    title: "Nhóm 0-3 · Bị loại",
    subtitle: "Dừng bước tại vòng Swiss",
    accentRail: "border-l-[3px] border-l-status-eliminated",
    badgeClass:
      "border-status-eliminated/40 bg-status-eliminated/15 text-red-400",
  },
  {
    bucket: "0-0",
    title: "Nhóm 0-0 · Chưa thi đấu",
    subtitle: "Các đội tuyển chuẩn bị ra quân tại vòng Swiss",
    accentRail: "border-l-[3px] border-l-border-subtle",
    badgeClass: "border-border-subtle bg-bg-elevated text-text-secondary",
  },
];

function formatRoundDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  return String(diff);
}

export function SwissStandingsClient({
  tournament,
  standings,
  embedded = false,
}: SwissStandingsClientProps) {
  const { isSpoilerFree, shouldHide, isLocallyRevealed, toggleLocalReveal } =
    useSpoilerFree();

  const hideFullBoard = shouldHide(SWISS_TABLE_REVEAL_KEY);
  const fullBoardRevealedLocally =
    isSpoilerFree && isLocallyRevealed(SWISS_TABLE_REVEAL_KEY);

  const activeBuckets = useMemo(() => {
    const map = new Map<SwissRecordBucket, SwissStandingEntry[]>();
    for (const entry of standings) {
      const list = map.get(entry.bucket);
      if (list) {
        list.push(entry);
      } else {
        map.set(entry.bucket, [entry]);
      }
    }
    return BUCKET_CONFIGS.filter((cfg) => (map.get(cfg.bucket)?.length ?? 0) > 0).map(
      (cfg) => ({
        config: cfg,
        entries: map.get(cfg.bucket) ?? [],
      }),
    );
  }, [standings]);

  // Neutral alphabetical order when global Spoiler-Free is ON so bucket position itself doesn't spoil results
  const neutralTeams = useMemo(
    () => [...standings].sort((a, b) => a.team.name.localeCompare(b.team.name)),
    [standings],
  );

  return (
    <div className="space-y-6">
      {/* Header (only when rendered standalone) */}
      {!embedded ? (
        <section className="cs2-tactical-grid rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
                Cục diện Swiss — {tournament.short_name}
              </h1>
              <p className="max-w-2xl text-sm text-text-secondary">
                Thể thức Swiss Stage 3: thắng 3 trận để tiến vào Playoffs (xanh),
                thua 3 trận bị loại (đỏ). Các trận tranh vé và sinh tử thi đấu
                BO3.
              </p>
            </div>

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
                {hideFullBoard
                  ? "Chế độ Chống Spoiler đang ẩn thứ hạng & nhóm điểm Swiss"
                  : "Đang tạm hiện bảng Swiss (Chống Spoiler toàn cục vẫn bật)"}
              </p>
              <p className="text-xs text-text-secondary">
                {hideFullBoard
                  ? "Danh sách đội được xếp theo bảng chữ cái để tránh lộ đội đi tiếp 3-0 hay bị loại 0-3. Bạn có thể mở từng đội hoặc mở toàn bộ bảng."
                  : "Bấm ẩn lại bất kỳ lúc nào để che kết quả."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleLocalReveal(SWISS_TABLE_REVEAL_KEY)}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-md border border-cs2-t bg-cs2-t/20 px-4 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t hover:text-bg-primary sm:min-h-[40px]"
          >
            {hideFullBoard ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Hiện toàn bộ bảng Swiss</span>
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>Ẩn bảng Swiss lại</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      {/* View Mode A: Spoiler-Protected Neutral Team Roster (with per-team reveal) */}
      {hideFullBoard ? (
        <section
          aria-label="Danh sách đội Stage 3 (đang ẩn kết quả)"
          className="overflow-hidden rounded-xl border border-border-subtle bg-bg-surface"
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <h2 className="text-sm font-bold text-text-primary">
              {neutralTeams.length} đội tham dự vòng Swiss (Xếp theo A → Z)
            </h2>
            <span className="font-mono text-xs text-text-muted">
              Hiệu số &amp; thứ hạng đã ẩn
            </span>
          </div>

          <div className="divide-y divide-border-subtle">
            {neutralTeams.map((entry) => {
              const rowKey = `swiss-team:${entry.team.id}`;
              const rowRevealed = isLocallyRevealed(rowKey);

              return (
                <div
                  key={entry.team.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <TeamLogo team={entry.team} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-text-primary">
                        {entry.team.name}
                      </p>
                      <p className="text-xs text-text-muted">
                        {entry.team.acronym} · {entry.team.region ?? "Europe"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
                    {rowRevealed ? (
                      <>
                        <StatusPill entry={entry} />
                        <span className="font-mono text-sm font-bold text-text-primary tabular-nums">
                          {entry.wins}-{entry.losses}
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            entry.round_diff > 0
                              ? "text-status-qualified"
                              : entry.round_diff < 0
                                ? "text-red-400"
                                : "text-text-secondary"
                          }`}
                        >
                          RD {formatRoundDiff(entry.round_diff)}
                        </span>
                      </>
                    ) : (
                      <div
                        className="flex items-center gap-3 select-none"
                        aria-label="Kết quả đang được ẩn"
                      >
                        <span className="rounded border border-border-subtle bg-bg-primary px-2.5 py-1 font-mono text-xs text-text-muted blur-[4px]">
                          2-1
                        </span>
                        <span className="font-mono text-xs text-text-muted blur-[4px]">
                          +12
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleLocalReveal(rowKey)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-cs2-t/60 hover:text-text-primary"
                    >
                      {rowRevealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ẩn</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xem</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        /* View Mode B: Dynamic Swiss Buckets */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {activeBuckets.map(({ config: cfg, entries }) => (
            <section
              key={cfg.bucket}
              aria-label={cfg.title}
              className={`overflow-hidden rounded-xl border border-border-subtle bg-bg-surface ${cfg.accentRail}`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-text-primary sm:text-base">
                    {cfg.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {cfg.subtitle}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${cfg.badgeClass}`}
                >
                  {cfg.bucket}
                </span>
              </div>

              <div className="divide-y divide-border-subtle">
                {entries.map((entry, idx) => (
                  <div
                    key={entry.team.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 font-mono text-xs font-semibold text-text-muted tabular-nums">
                        #{idx + 1}
                      </span>
                      <TeamLogo team={entry.team} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold text-text-primary">
                            {entry.team.name}
                          </p>
                          <StatusPill entry={entry} compact />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {entry.recent_opponents.map((opp, oppIdx) => (
                            <span
                              key={`${entry.team.id}-${opp.opponent_acronym}-${oppIdx}`}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                opp.result === "W"
                                  ? "bg-status-qualified/15 text-emerald-300"
                                  : "bg-status-eliminated/15 text-red-300"
                              }`}
                            >
                              <span>{opp.result}</span>
                              <span className="text-text-secondary">
                                {opp.opponent_acronym}
                              </span>
                              <span className="text-text-muted">
                                {opp.score}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Stats (Maps & Round Diff) */}
                    <div className="flex items-center justify-end gap-4 pl-8 sm:pl-0">
                      <div className="text-right">
                        <p className="text-[10px] text-text-muted">Map</p>
                        <p className="font-mono text-xs font-semibold text-text-primary tabular-nums">
                          {entry.maps_won}-{entry.maps_lost}
                        </p>
                      </div>
                      <div className="min-w-[52px] text-right">
                        <p className="text-[10px] text-text-muted">Hiệu số</p>
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${
                            entry.round_diff > 0
                              ? "text-status-qualified"
                              : entry.round_diff < 0
                                ? "text-red-400"
                                : "text-text-secondary"
                          }`}
                        >
                          {formatRoundDiff(entry.round_diff)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {fullBoardRevealedLocally ? (
        <p className="text-center text-xs text-text-muted">
          Gợi ý: Bạn đang tạm mở bảng Swiss trong phiên này. Trạng thái Chống
          Spoiler toàn cục trên thanh menu vẫn được giữ nguyên cho các trang
          khác.
        </p>
      ) : null}
    </div>
  );
}

function StatusPill({
  entry,
  compact = false,
}: {
  entry: SwissStandingEntry;
  compact?: boolean;
}) {
  if (entry.status === "qualified") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded border border-status-qualified/40 bg-status-qualified/15 font-semibold text-status-qualified ${
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
        }`}
      >
        Đi tiếp
      </span>
    );
  }
  if (entry.status === "eliminated") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded border border-status-eliminated/40 bg-status-eliminated/15 font-semibold text-red-400 ${
          compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
        }`}
      >
        Bị loại
      </span>
    );
  }
  return null;
}
