import { MatchCenterClient } from "@/components/MatchCenterClient";
import { HYDRATED_MATCHES, MOCK_TOURNAMENT } from "@/lib/mock-data";

export default function MatchCenterPage() {
  return (
    <MatchCenterClient
      tournament={MOCK_TOURNAMENT}
      matches={HYDRATED_MATCHES}
    />
  );
}
