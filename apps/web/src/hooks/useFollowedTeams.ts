"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const STORAGE_KEY = "cs2-major-vn-hub:followed-teams:v1";
const EMPTY_IDS: readonly string[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedIds: readonly string[] = EMPTY_IDS;

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function parseTeamIds(raw: string | null): readonly string[] {
  if (!raw) return EMPTY_IDS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_IDS;
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === "string" && item.trim().length > 0) {
        unique.add(item);
      }
    }
    return unique.size > 0 ? Array.from(unique) : EMPTY_IDS;
  } catch {
    return EMPTY_IDS;
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cachedRaw = null;
      cachedIds = EMPTY_IDS;
      callback();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getClientSnapshot(): readonly string[] {
  if (typeof window === "undefined") {
    return EMPTY_IDS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedIds = parseTeamIds(raw);
    }
    return cachedIds;
  } catch {
    return EMPTY_IDS;
  }
}

function getServerSnapshot(): readonly string[] {
  return EMPTY_IDS;
}

function writeFollowedIds(nextIds: readonly string[]): void {
  if (typeof window === "undefined") {
    return;
  }
  const serialized = JSON.stringify(nextIds);
  cachedRaw = serialized;
  cachedIds = nextIds.length > 0 ? [...nextIds] : EMPTY_IDS;
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota / private browsing restrictions
  }
  emitChange();
}

export function useFollowedTeams() {
  const followedTeamIds = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const followedSet = useMemo(
    () => new Set<string>(followedTeamIds),
    [followedTeamIds],
  );

  const isFollowing = useCallback(
    (teamId: string) => followedSet.has(teamId),
    [followedSet],
  );

  const toggleFollowTeam = useCallback((teamId: string) => {
    const current = getClientSnapshot();
    const exists = current.includes(teamId);
    const next = exists
      ? current.filter((id) => id !== teamId)
      : [...current, teamId];
    writeFollowedIds(next);
  }, []);

  const clearFollowedTeams = useCallback(() => {
    writeFollowedIds(EMPTY_IDS);
  }, []);

  return {
    followedTeamIds,
    followedSet,
    isFollowing,
    toggleFollowTeam,
    clearFollowedTeams,
  };
}
