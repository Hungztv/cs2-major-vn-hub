import { notFound } from "next/navigation";
import { WatchHubClient } from "@/components/WatchHubClient";
import {
  getMatchById,
  getMatches,
  getMatchHeadToHead,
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

  const [headToHead, allMatchesDataset] = await Promise.all([
    getMatchHeadToHead(match),
    getMatches(),
  ]);

  const otherLiveMatches = allMatchesDataset.matches
    .filter((m) => m.status === "live" && m.id !== match.id)
    .slice(0, 6)
    .map((m) => ({
      id: m.id,
      team_a_name: m.team_a?.acronym || m.team_a?.name || "TBD",
      team_b_name: m.team_b?.acronym || m.team_b?.name || "TBD",
      team_a_score: m.team_a_score,
      team_b_score: m.team_b_score,
      best_of: m.best_of,
      stream_count: m.streams.length,
    }));

  return (
    <WatchHubClient
      key={match.id}
      match={match}
      headToHead={headToHead}
      otherLiveMatches={otherLiveMatches}
    />
  );
}
