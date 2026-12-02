import type { Metadata } from "next";
import { StandingsHubClient } from "@/components/StandingsHubClient";
import { getStandingsHub } from "@/lib/data-service";

export const revalidate = 60;

export const metadata: Metadata = {
  title:
    "Bảng Swiss & Nhánh Playoffs — PGL Major Singapore 2026 | CS2 Major VN Hub",
  description:
    "Theo dõi bảng xếp hạng Swiss (3-0 Đi tiếp, 2-1, 1-2, 0-3 Bị loại) và cây nhánh đấu Playoffs (Tứ kết, Bán kết, Chung kết tổng) theo từng giải đấu/stage, hỗ trợ Chống Spoiler toàn diện.",
};

export default async function StandingsPage() {
  const hub = await getStandingsHub();

  return (
    <StandingsHubClient
      stages={hub.stages}
      defaultStageId={hub.default_stage_id}
    />
  );
}
