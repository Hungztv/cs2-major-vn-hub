import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type VoteChoice = "team_a" | "team_b";

function hashVoterId(voterId: string): string {
  const salt = process.env.CRON_SECRET?.slice(0, 16) || "cs2-major-vn-vote-v1";
  return createHash("sha256").update(`${salt}:${voterId}`).digest("hex");
}

function sanitizeVoterId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 80) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

async function fetchVoteStats(
  matchId: string,
  voterHash: string | null,
): Promise<{
  teamAVotes: number;
  teamBVotes: number;
  totalVotes: number;
  userChoice: VoteChoice | null;
  teamAId: string | null;
  teamBId: string | null;
} | null> {
  const supabase = getSupabaseAdminClient();

  const { data: matchRow, error: matchErr } = await supabase
    .from("matches")
    .select("id,team_a_id,team_b_id")
    .eq("id", matchId)
    .maybeSingle();

  if (matchErr || !matchRow) {
    return null;
  }

  const teamAId =
    typeof matchRow.team_a_id === "string" ? matchRow.team_a_id : null;
  const teamBId =
    typeof matchRow.team_b_id === "string" ? matchRow.team_b_id : null;

  if (!teamAId || !teamBId) {
    return {
      teamAVotes: 0,
      teamBVotes: 0,
      totalVotes: 0,
      userChoice: null,
      teamAId,
      teamBId,
    };
  }

  const [countARes, countBRes, existingVoteRes] = await Promise.all([
    supabase
      .from("match_votes")
      .select("id", { count: "exact", head: true })
      .eq("match_id", matchId)
      .eq("selected_team_id", teamAId),
    supabase
      .from("match_votes")
      .select("id", { count: "exact", head: true })
      .eq("match_id", matchId)
      .eq("selected_team_id", teamBId),
    voterHash
      ? supabase
          .from("match_votes")
          .select("selected_team_id")
          .eq("match_id", matchId)
          .eq("voter_fingerprint_hash", voterHash)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const teamAVotes = countARes.count ?? 0;
  const teamBVotes = countBRes.count ?? 0;
  const selectedId =
    existingVoteRes.data &&
    typeof existingVoteRes.data.selected_team_id === "string"
      ? existingVoteRes.data.selected_team_id
      : null;

  const userChoice: VoteChoice | null =
    selectedId === teamAId
      ? "team_a"
      : selectedId === teamBId
        ? "team_b"
        : null;

  return {
    teamAVotes,
    teamBVotes,
    totalVotes: teamAVotes + teamBVotes,
    userChoice,
    teamAId,
    teamBId,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;

  if (!UUID_PATTERN.test(id) || !isSupabaseAdminConfigured()) {
    return NextResponse.json({
      ok: true,
      teamAVotes: 0,
      teamBVotes: 0,
      totalVotes: 0,
      userChoice: null,
      persisted: false,
    });
  }

  try {
    const url = new URL(request.url);
    const voterId = sanitizeVoterId(url.searchParams.get("voterId"));
    const voterHash = voterId ? hashVoterId(voterId) : null;

    const stats = await fetchVoteStats(id, voterHash);
    if (!stats) {
      return NextResponse.json(
        { ok: false, error: "Không tìm thấy trận đấu." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      ok: true,
      teamAVotes: stats.teamAVotes,
      teamBVotes: stats.teamBVotes,
      totalVotes: stats.totalVotes,
      userChoice: stats.userChoice,
      persisted: true,
    });
  } catch (err) {
    console.error("[api/matches/vote] GET failed:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể tải kết quả bình chọn." },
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
      { ok: false, error: "Trận đấu này chưa hỗ trợ lưu bình chọn." },
      { status: 400 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Hệ thống bình chọn đang tạm bảo trì." },
      { status: 503 },
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      choice?: unknown;
      voterId?: unknown;
    } | null;

    const choice = body?.choice;
    if (choice !== "team_a" && choice !== "team_b") {
      return NextResponse.json(
        { ok: false, error: "Lựa chọn bình chọn không hợp lệ." },
        { status: 400 },
      );
    }

    const voterId = sanitizeVoterId(
      typeof body?.voterId === "string" ? body.voterId : null,
    );
    if (!voterId) {
      return NextResponse.json(
        { ok: false, error: "Thiếu mã định danh bình chọn hợp lệ." },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdminClient();
    const { data: matchRow, error: matchErr } = await supabase
      .from("matches")
      .select("id,team_a_id,team_b_id")
      .eq("id", id)
      .maybeSingle();

    if (matchErr || !matchRow) {
      return NextResponse.json(
        { ok: false, error: "Không tìm thấy trận đấu." },
        { status: 404 },
      );
    }

    const selectedTeamId =
      choice === "team_a" ? matchRow.team_a_id : matchRow.team_b_id;
    if (typeof selectedTeamId !== "string") {
      return NextResponse.json(
        { ok: false, error: "Đội tuyển chưa xác định để bình chọn." },
        { status: 400 },
      );
    }

    const voterHash = hashVoterId(voterId);

    const { error: upsertErr } = await supabase.from("match_votes").upsert(
      {
        match_id: id,
        selected_team_id: selectedTeamId,
        voter_fingerprint_hash: voterHash,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "match_id,voter_fingerprint_hash" },
    );

    if (upsertErr) {
      throw new Error(`Upsert vote failed: ${upsertErr.message}`);
    }

    const updated = await fetchVoteStats(id, voterHash);
    return NextResponse.json({
      ok: true,
      teamAVotes: updated?.teamAVotes ?? 0,
      teamBVotes: updated?.teamBVotes ?? 0,
      totalVotes: updated?.totalVotes ?? 0,
      userChoice: choice,
      persisted: true,
    });
  } catch (err) {
    console.error("[api/matches/vote] POST failed:", err);
    return NextResponse.json(
      { ok: false, error: "Không thể lưu bình chọn lúc này." },
      { status: 500 },
    );
  }
}
