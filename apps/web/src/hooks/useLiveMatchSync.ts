"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const POLL_INTERVAL_MS = 45_000;
const VISIBILITY_COOLDOWN_MS = 20_000;

interface LiveSyncApiResponse {
  ok?: boolean;
  synced?: boolean;
  reason?: string;
}

/**
 * Automatically triggers the self-throttled `/api/matches/live-sync` endpoint
 * and refreshes the Next.js App Router data whenever there are live matches
 * or scheduled matches past/near kickoff time.
 *
 * When `scheduledAt` is provided, polling only activates within
 * `[scheduledAt - 10min, scheduledAt + 8h]`.
 */
export function useLiveMatchSync(
  shouldPoll: boolean,
  scheduledAt?: string | null,
): void {
  const router = useRouter();
  const lastCheckMsRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (!shouldPoll) return;

    let cancelled = false;

    const isWithinScheduleWindow = (): boolean => {
      if (!scheduledAt) return true;
      const schedMs = Date.parse(scheduledAt);
      if (!Number.isFinite(schedMs)) return false;
      const now = Date.now();
      return (
        schedMs <= now + 10 * 60 * 1_000 &&
        schedMs >= now - 8 * 60 * 60 * 1_000
      );
    };

    const triggerSyncAndRefresh = async (refreshEvenIfThrottled: boolean) => {
      if (cancelled || inFlightRef.current || !isWithinScheduleWindow()) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }

      inFlightRef.current = true;
      lastCheckMsRef.current = Date.now();

      try {
        const res = await fetch("/api/matches/live-sync", {
          method: "GET",
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as LiveSyncApiResponse;
        if (cancelled) return;

        if (
          data.synced ||
          (refreshEvenIfThrottled && data.reason === "throttled")
        ) {
          router.refresh();
        }
      } catch {
        // Silent fail: next poll will retry automatically
      } finally {
        inFlightRef.current = false;
      }
    };

    // Kick off an immediate check on mount if a match is live or past kickoff
    void triggerSyncAndRefresh(false);

    const intervalId = window.setInterval(() => {
      void triggerSyncAndRefresh(true);
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastCheckMsRef.current >= VISIBILITY_COOLDOWN_MS
      ) {
        void triggerSyncAndRefresh(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [shouldPoll, scheduledAt, router]);
}
