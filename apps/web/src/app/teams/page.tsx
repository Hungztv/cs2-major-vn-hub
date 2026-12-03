import type { Metadata } from "next";
import { TeamsDirectoryClient } from "@/components/TeamsDirectoryClient";
import { getAllTeamsDirectory } from "@/lib/data-service";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Danh bạ Đội tuyển CS2 & World Ranking | CS2 Major VN Hub",
  description:
    "Khám phá toàn bộ đội tuyển CS2 tham dự Major và các giải Tier S/A: bảng xếp hạng World Rank, biến động thứ hạng, phong độ 5 trận gần nhất và theo dõi đội yêu thích.",
};

export default async function TeamsDirectoryPage() {
  const dataset = await getAllTeamsDirectory();
  return <TeamsDirectoryClient dataset={dataset} />;
}
