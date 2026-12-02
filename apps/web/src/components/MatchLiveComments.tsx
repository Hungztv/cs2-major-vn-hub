"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Eye,
  EyeOff,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { useSpoilerFree } from "@/hooks/useSpoilerFree";
import { formatVnTime } from "@/lib/format-time";
import type { MatchWithRelations } from "@/types/database";

const CHAT_NAME_STORAGE_KEY = "cs2_vn_chat_name_v1";
const FAN_ID_STORAGE_KEY = "cs2_vn_fan_id_v1";
const POLL_INTERVAL_MS = 8_000;

type TeamFlair = "team_a" | "team_b" | "neutral";

interface MatchComment {
  id: string;
  author_name: string;
  team_flair: TeamFlair;
  content: string;
  created_at: string;
}

function subscribeNoop(): () => void {
  return () => {};
}

function getSavedChatName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CHAT_NAME_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerChatName(): string {
  return "";
}

function getOrCreateClientId(): string {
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
    return "";
  }
}

interface MatchLiveCommentsProps {
  match: MatchWithRelations;
}

export function MatchLiveComments({ match }: MatchLiveCommentsProps) {
  const { isSpoilerFree } = useSpoilerFree();
  const savedName = useSyncExternalStore(
    subscribeNoop,
    getSavedChatName,
    getServerChatName,
  );

  const [comments, setComments] = useState<MatchComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [authorNameOverride, setAuthorNameOverride] = useState<string | null>(
    null,
  );
  const [content, setContent] = useState("");
  const [teamFlair, setTeamFlair] = useState<TeamFlair>("neutral");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatUnlockedInSpoiler, setChatUnlockedInSpoiler] = useState(false);

  const authorName = authorNameOverride ?? savedName;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/matches/${encodeURIComponent(match.id)}/comments`,
        { cache: "no-store" },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        comments?: MatchComment[];
      };
      if (data.ok && Array.isArray(data.comments)) {
        setComments(data.comments);
      }
    } catch {
      // Keep last good list
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;

    const loadComments = async () => {
      try {
        const res = await fetch(
          `/api/matches/${encodeURIComponent(match.id)}/comments`,
          { cache: "no-store" },
        );
        const data = (await res.json()) as {
          ok?: boolean;
          comments?: MatchComment[];
        };
        if (active && data.ok && Array.isArray(data.comments)) {
          setComments(data.comments);
        }
      } catch {
        // Keep last good list on transient network hiccup
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadComments();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadComments();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [match.id]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const cleanAuthor = authorName.trim();
    const cleanContent = content.trim();

    if (cleanAuthor.length < 2) {
      setError("Nhập tên hiển thị tối thiểu 2 ký tự nhé.");
      return;
    }
    if (cleanContent.length < 1) {
      setError("Bạn chưa nhập nội dung bình luận.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      try {
        window.localStorage.setItem(CHAT_NAME_STORAGE_KEY, cleanAuthor);
      } catch {
        // Ignore storage errors
      }

      const res = await fetch(
        `/api/matches/${encodeURIComponent(match.id)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            authorName: cleanAuthor,
            content: cleanContent,
            teamFlair,
            clientId: getOrCreateClientId(),
          }),
        },
      );

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        comment?: MatchComment;
      };

      if (!res.ok || !data.ok || !data.comment) {
        setError(data.error ?? "Không thể gửi bình luận lúc này.");
        return;
      }

      const created = data.comment;
      setComments((prev) => [
        created,
        ...prev.filter((c) => c.id !== created.id),
      ]);
      setContent("");
      setChatUnlockedInSpoiler(true);
    } catch {
      setError("Mất kết nối khi gửi bình luận, vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  const shouldMaskComments = isSpoilerFree && !chatUnlockedInSpoiler;
  const teamAAcronym = match.team_a?.acronym ?? "Team A";
  const teamBAcronym = match.team_b?.acronym ?? "Team B";

  return (
    <section
      aria-label="Bình luận trực tiếp trong phòng xem"
      className="cs2-card-shadow flex flex-col rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cs2-ct/15 text-cs2-ct">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-text-primary">
              Bình luận trực tiếp
            </h2>
            <p className="text-[11px] text-text-muted">
              Tự động cập nhật · Chặn link &amp; spam cá cược
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-bg-elevated px-2.5 py-0.5 font-mono text-[11px] font-bold text-text-secondary tabular-nums">
            {comments.length}
          </span>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            aria-label="Tải lại bình luận"
            title="Làm mới bình luận"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border-subtle bg-bg-primary text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Composer Form */}
      <form onSubmit={handleSubmit} className="mt-3.5 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorNameOverride(e.target.value)}
            maxLength={24}
            placeholder="Tên của bạn (VD: Hùng CS2)"
            aria-label="Tên hiển thị khi bình luận"
            className="h-9 rounded-lg border border-border-subtle bg-bg-primary px-3 text-xs font-medium text-text-primary placeholder:text-text-muted focus:border-cs2-t focus:outline-none sm:w-44"
          />

          <div
            role="group"
            aria-label="Chọn nhãn cổ vũ đội tuyển"
            className="flex flex-wrap items-center gap-1"
          >
            <button
              type="button"
              aria-pressed={teamFlair === "neutral"}
              onClick={() => setTeamFlair("neutral")}
              className={`h-8 cursor-pointer rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                teamFlair === "neutral"
                  ? "border-border-strong bg-bg-elevated text-text-primary"
                  : "border-border-subtle bg-bg-primary text-text-muted hover:text-text-primary"
              }`}
            >
              Trung lập
            </button>
            {match.team_a ? (
              <button
                type="button"
                aria-pressed={teamFlair === "team_a"}
                onClick={() => setTeamFlair("team_a")}
                className={`h-8 cursor-pointer rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  teamFlair === "team_a"
                    ? "border-cs2-ct bg-cs2-ct/15 text-cs2-ct"
                    : "border-border-subtle bg-bg-primary text-text-muted hover:text-text-primary"
                }`}
              >
                Fan {teamAAcronym}
              </button>
            ) : null}
            {match.team_b ? (
              <button
                type="button"
                aria-pressed={teamFlair === "team_b"}
                onClick={() => setTeamFlair("team_b")}
                className={`h-8 cursor-pointer rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  teamFlair === "team_b"
                    ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                    : "border-border-subtle bg-bg-primary text-text-muted hover:text-text-primary"
                }`}
              >
                Fan {teamBAcronym}
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={280}
            placeholder="Bình luận trận đấu... (nhấn Enter để gửi)"
            aria-label="Nội dung bình luận"
            className="h-9 min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-primary px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-cs2-t focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-cs2-t px-3.5 text-xs font-bold text-cs2-t-fg transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{submitting ? "Đang gửi..." : "Gửi"}</span>
          </button>
        </div>

        {error ? (
          <p className="flex items-center gap-1.5 rounded-lg border border-status-eliminated/35 bg-status-eliminated/10 px-3 py-2 text-xs text-status-eliminated">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
      </form>

      {/* Comments Feed (Spoiler-Free Protected) */}
      <div className="mt-4">
        {shouldMaskComments ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-border-subtle bg-bg-primary/65 px-4 py-6 text-center">
            <EyeOff className="h-5 w-5 text-cs2-t" aria-hidden="true" />
            <p className="text-xs font-semibold text-text-secondary">
              Chế độ Chống Spoiler đang ẩn bình luận trực tiếp để tránh lộ kết
              quả trận đấu.
            </p>
            <button
              type="button"
              onClick={() => setChatUnlockedInSpoiler(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-cs2-t/45 bg-cs2-t/12 px-3 text-xs font-bold text-cs2-t transition-colors hover:bg-cs2-t/20"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hiện bình luận ({comments.length})</span>
            </button>
          </div>
        ) : loading ? (
          <p className="py-6 text-center text-xs text-text-muted">
            Đang tải bình luận phòng xem...
          </p>
        ) : comments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-subtle bg-bg-primary/40 px-4 py-6 text-center">
            <p className="text-xs font-semibold text-text-secondary">
              Chưa có bình luận nào cho trận đấu này
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Mở bát cổ vũ đội tuyển bạn yêu thích ngay phía trên!
            </p>
          </div>
        ) : (
          <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className="rounded-lg border border-border-subtle/75 bg-bg-primary/65 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-text-primary">
                      {comment.author_name}
                    </span>
                    {comment.team_flair === "team_a" ? (
                      <span className="shrink-0 rounded bg-cs2-ct/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-ct">
                        {teamAAcronym}
                      </span>
                    ) : comment.team_flair === "team_b" ? (
                      <span className="shrink-0 rounded bg-cs2-t/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cs2-t">
                        {teamBAcronym}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-text-muted tabular-nums">
                    {formatVnTime(comment.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed break-words text-text-secondary">
                  {comment.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
