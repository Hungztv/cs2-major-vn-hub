import type { Metadata } from "next";
import { PlayersLeaderboardClient } from "@/components/PlayersLeaderboardClient";
import { getPlayersLeaderboard } from "@/lib/data-service";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Bảng xếp hạng Tuyển thủ CS2 & MVP Race | CS2 Major VN Hub",
  description:
    "Bảng xếp hạng Top 100 tuyển thủ Counter-Strike 2 theo chỉ số Rating 6 tháng gần nhất, lọc theo vai trò (AWPer, Rifler, IGL, Entry), khu vực và đội tuyển đang dự giải.",
};

export default async function PlayersLeaderboardPage() {
  const dataset = await getPlayersLeaderboard();
  return <PlayersLeaderboardClient dataset={dataset} />;
}
