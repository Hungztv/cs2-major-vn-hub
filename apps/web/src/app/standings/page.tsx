import type { Metadata } from "next";
import { SwissStandingsClient } from "@/components/SwissStandingsClient";
import { getStandings } from "@/lib/data-service";

export const metadata: Metadata = {
  title: "Cục diện Swiss — PGL Major Singapore 2026 | CS2 Major VN Hub",
  description:
    "Bảng xếp hạng Swiss Stage 3 (nhóm 3-0 Đi tiếp, 2-1, 1-2, 0-3 Bị loại) của PGL Major Singapore 2026, hỗ trợ đầy đủ Chống Spoiler.",
};

export default async function SwissStandingsPage() {
  const { tournament, standings } = await getStandings();
  return (
    <SwissStandingsClient tournament={tournament} standings={standings} />
  );
}
