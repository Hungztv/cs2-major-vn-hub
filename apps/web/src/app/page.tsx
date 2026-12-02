import { MatchCenterClient } from "@/components/MatchCenterClient";
import { getLatestHighlights, getMatches } from "@/lib/data-service";

export const revalidate = 60;

export default async function MatchCenterPage() {
  const [{ tournament, matches }, highlights] = await Promise.all([
    getMatches(),
    getLatestHighlights(8),
  ]);
  return (
    <MatchCenterClient
      tournament={tournament}
      matches={matches}
      highlights={highlights}
    />
  );
}
