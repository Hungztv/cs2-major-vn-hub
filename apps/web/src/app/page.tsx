import { MatchCenterClient } from "@/components/MatchCenterClient";
import { getMatches } from "@/lib/data-service";

export const revalidate = 60;

export default async function MatchCenterPage() {
  const { tournament, matches } = await getMatches();
  return <MatchCenterClient tournament={tournament} matches={matches} />;
}
