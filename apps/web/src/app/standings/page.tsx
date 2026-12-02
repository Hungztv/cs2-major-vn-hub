import type { Metadata } from "next";
import { SwissStandingsClient } from "@/components/SwissStandingsClient";
import { MOCK_SWISS_STANDINGS, MOCK_TOURNAMENT } from "@/lib/mock-data";

export const metadata: Metadata = {
  title: "Cục diện Swiss — PGL Major Singapore 2026 | CS2 Major VN Hub",
  description:
    "Bảng xếp hạng Swiss Stage 3 (nhóm 3-0 Đi tiếp, 2-1, 1-2, 0-3 Bị loại) của PGL Major Singapore 2026, hỗ trợ đầy đủ Chống Spoiler.",
};

export default function SwissStandingsPage() {
  return (
    <SwissStandingsClient
      tournament={MOCK_TOURNAMENT}
      standings={MOCK_SWISS_STANDINGS}
    />
  );
}
