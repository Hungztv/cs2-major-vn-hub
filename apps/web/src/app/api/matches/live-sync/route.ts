import { NextResponse } from "next/server";
import { runThrottledLiveSync } from "@/lib/live-sync";

export const dynamic = "force-dynamic";

/**
 * Public, self-throttled live score & stream refresh endpoint.
 * Internally guarded by a 45-second cross-instance DB throttle and only runs
 * when there are LIVE matches or scheduled matches near/past kickoff time.
 */
export async function GET(): Promise<NextResponse> {
  const result = await runThrottledLiveSync();
  return NextResponse.json(result, {
    status: result.ok ? 200 : 500,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
