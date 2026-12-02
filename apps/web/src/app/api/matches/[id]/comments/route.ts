import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COMMENT_COOLDOWN_MS = 5_000;
const MAX_COMMENTS_RETURNED = 60;

// Zero-tolerance filter: block URLs, betting/gambling spam & solicitation
const URL_SPAM_PATTERN =
  /(https?:\/\/|www\.|t\.me\/|zalo\.me\/|\b[a-z0-9-]+\.(com|net|org|vip|bet|win|club|xyz|top|live|gg|io)\b)/i;

const BETTING_SPAM_PATTERN =
  /\b(nhà\s*cái|nha\s*cai|cá\s*cược|ca\s*cuoc|đánh\s*bạc|danh\s*bac|tài\s*xỉu|tai\s*xiu|xóc\s*đĩa|xoc\s*dia|nổ\s*hũ|no\s*hu|kubet|8xbet|188bet|fb88|w88|fun88|jun88|hi88|789bet|m88|sbobet|soi\s*kèo|soi\s*keo|kèo\s*bóng|keo\s*bong|lô\s*đề|lo\s*de|tặng\s*code|tang\s*code|nạp\s*rút|nap\s*rut|link\s*vào)\b/i;

export interface MatchCommentItem {
  id: string;
  author_name: string;
  team_flair: "team_a" | "team_b" | "neutral";
  content: string;
  created_at: string;
}

function cleanText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function computeClientHash(request: Request, clientId: string | null): string {
  const salt = process.env.CRON_SECRET?.slice(0, 16) || "cs2-major-vn-chat-v1";
  const ip = getClientIp(request);
  return createHash("sha256")
    .update(`${salt}:${ip}:${clientId ?? "anon"}`)
    .digest("hex");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;

  if (!UUID_PATTERN.test(id) || !isSupabaseAdminConfigured()) {
    return NextResponse.json({
      ok: true,
      comments: [] as MatchCommentItem[],
      persisted: false,
    });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("match_comments")
      .select("id,author_name,team_flair,content,created_at")
      .eq("match_id", id)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(MAX_COMMENTS_RETURNED);

    if (error) {
      throw new Error(`Fetch comments failed: ${error.message}`);
    }

    const comments: MatchCommentItem[] = (data ?? []).map((row) => ({
      id: String(row.id),
      author_name: String(row.author_name),
      team_flair:
        row.team_flair === "team_a" || row.team_flair === "team_b"
          ? row.team_flair
          : "neutral",
      content: String(row.content),
      created_at: String(row.created_at),
    }));

    return NextResponse.json({
      ok: true,
      comments,
      persisted: true,
    });
  } catch (err) {
    console.error("[api/matches/comments] GET failed:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể tải bình luận lúc này." },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;

  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { ok: false, error: "Phòng xem này chưa hỗ trợ lưu bình luận trực tiếp." },
      { status: 400 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Hệ thống bình luận đang tạm bảo trì." },
      { status: 503 },
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      authorName?: unknown;
      content?: unknown;
      teamFlair?: unknown;
      clientId?: unknown;
    } | null;

    const authorName =
      typeof body?.authorName === "string" ? cleanText(body.authorName) : "";
    const content =
      typeof body?.content === "string" ? cleanText(body.content) : "";
    const teamFlair: "team_a" | "team_b" | "neutral" =
      body?.teamFlair === "team_a" || body?.teamFlair === "team_b"
        ? body.teamFlair
        : "neutral";
    const clientId =
      typeof body?.clientId === "string" && body.clientId.trim().length >= 8
        ? body.clientId.trim().slice(0, 64)
        : null;

    if (authorName.length < 2 || authorName.length > 24) {
      return NextResponse.json(
        { ok: false, error: "Tên hiển thị cần từ 2 đến 24 ký tự." },
        { status: 400 },
      );
    }

    if (content.length < 1 || content.length > 280) {
      return NextResponse.json(
        { ok: false, error: "Bình luận cần từ 1 đến 280 ký tự." },
        { status: 400 },
      );
    }

    const combinedCheck = `${authorName} ${content}`;
    if (
      URL_SPAM_PATTERN.test(combinedCheck) ||
      BETTING_SPAM_PATTERN.test(combinedCheck)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Không cho phép chèn đường dẫn hoặc nội dung cá cược/quảng cáo trong phòng xem.",
        },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdminClient();
    const clientHash = computeClientHash(request, clientId);

    // Rate limit check (5s cooldown per client)
    const { data: recentComment } = await supabase
      .from("match_comments")
      .select("created_at")
      .eq("client_hash", clientHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentComment && typeof recentComment.created_at === "string") {
      const lastMs = Date.parse(recentComment.created_at);
      if (Number.isFinite(lastMs) && Date.now() - lastMs < COMMENT_COOLDOWN_MS) {
        return NextResponse.json(
          {
            ok: false,
            error: "Bạn gửi hơi nhanh, vui lòng chờ vài giây rồi thử lại nhé.",
          },
          { status: 429 },
        );
      }
    }

    // Confirm match exists
    const { data: matchExists } = await supabase
      .from("matches")
      .select("id")
      .eq("id", id)
      .maybeSingle();

    if (!matchExists) {
      return NextResponse.json(
        { ok: false, error: "Không tìm thấy trận đấu." },
        { status: 404 },
      );
    }

    const { data: inserted, error: insertErr } = await supabase
      .from("match_comments")
      .insert({
        match_id: id,
        author_name: authorName,
        team_flair: teamFlair,
        content,
        client_hash: clientHash,
      })
      .select("id,author_name,team_flair,content,created_at")
      .single();

    if (insertErr || !inserted) {
      throw new Error(insertErr?.message ?? "Insert comment failed");
    }

    const comment: MatchCommentItem = {
      id: String(inserted.id),
      author_name: String(inserted.author_name),
      team_flair:
        inserted.team_flair === "team_a" || inserted.team_flair === "team_b"
          ? inserted.team_flair
          : "neutral",
      content: String(inserted.content),
      created_at: String(inserted.created_at),
    };

    return NextResponse.json({ ok: true, comment }, { status: 201 });
  } catch (err) {
    console.error("[api/matches/comments] POST failed:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể gửi bình luận lúc này." },
      { status: 500 },
    );
  }
}
