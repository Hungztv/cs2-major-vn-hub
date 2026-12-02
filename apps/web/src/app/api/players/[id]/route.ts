import { NextResponse } from "next/server";
import { getPlayerDetail } from "@/lib/data-service";

const SAFE_PLAYER_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const cleanId = id?.trim() ?? "";

  if (!SAFE_PLAYER_ID_PATTERN.test(cleanId)) {
    return NextResponse.json(
      { error: "Mã tuyển thủ không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    const player = await getPlayerDetail(cleanId);
    if (!player) {
      return NextResponse.json(
        { error: "Không tìm thấy thông tin tuyển thủ." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { player },
      {
        status: 200,
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (err) {
    console.error(`[api/players/${cleanId}] Failed to fetch player:`, err);
    return NextResponse.json(
      { error: "Không thể tải thông tin tuyển thủ lúc này." },
      { status: 500 },
    );
  }
}
