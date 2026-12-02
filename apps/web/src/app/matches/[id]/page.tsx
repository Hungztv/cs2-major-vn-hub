import { notFound } from "next/navigation";
import { WatchHubClient } from "@/components/WatchHubClient";
import { getMatchById, getMatches } from "@/lib/data-service";

interface WatchHubPageProps {
  params: Promise<{ id: string }>;
}

export async function generateStaticParams() {
  const { matches } = await getMatches();
  return matches.map((match) => ({ id: match.id }));
}

export default async function WatchHubPage({ params }: WatchHubPageProps) {
  const { id } = await params;
  const match = await getMatchById(id);

  if (!match) {
    notFound();
  }

  return <WatchHubClient key={match.id} match={match} />;
}
