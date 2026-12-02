import { notFound } from "next/navigation";
import { WatchHubClient } from "@/components/WatchHubClient";
import {
  getMatchById,
  getMatches,
  getPlayoffsBracket,
} from "@/lib/data-service";

export const revalidate = 60;

interface WatchHubPageProps {
  params: Promise<{ id: string }>;
}

export async function generateStaticParams() {
  const [{ matches }, { bracket }] = await Promise.all([
    getMatches(),
    getPlayoffsBracket(),
  ]);

  const ids = new Set<string>(matches.map((match) => match.id));
  const playoffSlots = [
    ...bracket.quarterfinals,
    ...bracket.semifinals,
    bracket.grand_final,
  ];
  for (const slot of playoffSlots) {
    if (slot.match) {
      ids.add(slot.match.id);
    }
  }

  return Array.from(ids).map((id) => ({ id }));
}

export default async function WatchHubPage({ params }: WatchHubPageProps) {
  const { id } = await params;
  const match = await getMatchById(id);

  if (!match) {
    notFound();
  }

  return <WatchHubClient key={match.id} match={match} />;
}
