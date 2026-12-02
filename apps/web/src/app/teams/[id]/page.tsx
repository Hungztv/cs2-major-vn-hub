import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TeamDetailClient } from "@/components/TeamDetailClient";
import { getTeamWithRoster } from "@/lib/data-service";

export const dynamic = "force-dynamic";

interface TeamPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: TeamPageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getTeamWithRoster(id);

  if (!data) {
    return {
      title: "Không tìm thấy đội tuyển | CS2 Major VN Hub",
    };
  }

  return {
    title: `${data.team.name} (${data.team.acronym}) — Đội hình & Lịch đấu CS2 | CS2 Major VN Hub`,
    description: `Xem đội hình 5 tuyển thủ, hồ sơ cá nhân, phong độ thắng thua và lịch thi đấu CS2 mới nhất của ${data.team.name} theo giờ Việt Nam (GMT+7).`,
  };
}

export default async function TeamDetailPage({ params }: TeamPageProps) {
  const { id } = await params;
  const data = await getTeamWithRoster(id);

  if (!data) {
    notFound();
  }

  return <TeamDetailClient data={data} />;
}
