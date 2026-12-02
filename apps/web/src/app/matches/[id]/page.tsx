import { notFound } from "next/navigation";
import { WatchHubClient } from "@/components/WatchHubClient";
import { getMatchByIdOrSlug, HYDRATED_MATCHES } from "@/lib/mock-data";

interface WatchHubPageProps {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return HYDRATED_MATCHES.map((match) => ({ id: match.id }));
}

export default async function WatchHubPage({ params }: WatchHubPageProps) {
  const { id } = await params;
  const match = getMatchByIdOrSlug(id);

  if (!match) {
    notFound();
  }

  return <WatchHubClient match={match} />;
}
