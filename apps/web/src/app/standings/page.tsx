import type { Metadata } from "next";
import { StandingsHubClient } from "@/components/StandingsHubClient";
import { getPlayoffsBracket, getStandings } from "@/lib/data-service";

export const revalidate = 60;

export const metadata: Metadata = {
  title:
    "Bảng Swiss & Nhánh Playoffs — PGL Major Singapore 2026 | CS2 Major VN Hub",
  description:
    "Theo dõi bảng xếp hạng Swiss (3-0 Đi tiếp, 2-1, 1-2, 0-3 Bị loại) và cây nhánh đấu Playoffs (Tứ kết, Bán kết, Chung kết tổng) hỗ trợ Chống Spoiler toàn diện.",
};

export default async function StandingsPage() {
  const [standingsData, playoffsData] = await Promise.all([
    getStandings(),
    getPlayoffsBracket(),
  ]);

  return (
    <StandingsHubClient
      tournament={standingsData.tournament}
      standings={standingsData.standings}
      bracket={playoffsData.bracket}
    />
  );
}
