import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlayerProfileClient } from "@/components/PlayerProfileClient";
import { getPlayerFullProfile } from "@/lib/data-service";

export const revalidate = 3600;

interface PlayerPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PlayerPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPlayerFullProfile(slug);

  if (!data) {
    return {
      title: "Không tìm thấy tuyển thủ | CS2 Major VN Hub",
    };
  }

  const { player, local_team } = data;
  const teamLabel = local_team?.name ?? player.team?.name ?? "CS2 Pro";
  const title = `${player.nickname} (${teamLabel}) - Thống kê, Gear & Lịch đấu CS2 | CS2 Major VN Hub`;
  const description = `Hồ sơ tuyển thủ CS2 ${player.nickname}${
    player.first_name || player.last_name
      ? ` (${[player.first_name, player.last_name].filter(Boolean).join(" ")})`
      : ""
  } thuộc ${teamLabel}: Rating 6 tháng, tổng tiền thưởng sự nghiệp, danh hiệu và lịch thi đấu theo giờ Việt Nam (GMT+7).`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      ...(player.image_url ? { images: [{ url: player.image_url }] } : {}),
    },
  };
}

export default async function PlayerProfilePage({ params }: PlayerPageProps) {
  const { slug } = await params;
  const data = await getPlayerFullProfile(slug);

  if (!data) {
    notFound();
  }

  return <PlayerProfileClient data={data} />;
}
