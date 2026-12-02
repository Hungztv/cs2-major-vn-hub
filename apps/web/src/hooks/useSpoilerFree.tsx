"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const STORAGE_KEY = "cs2-major-vn-hub:spoiler-free:v1";

const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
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

function getClientSnapshot(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

function writeStorage(next: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Ignore storage quota / private-browsing errors
  }
  emitChange();
}

interface SpoilerFreeContextValue {
  /** Global spoiler protection state persisted in localStorage. */
  isSpoilerFree: boolean;
  /** Toggle global Spoiler-Free mode. */
  toggleSpoilerFree: () => void;
  /** Explicitly set global Spoiler-Free mode. */
  setSpoilerFree: (value: boolean) => void;
  /** Check if a specific item (matchId or table key) has been temporarily revealed locally. */
  isLocallyRevealed: (key: string) => boolean;
  /** Reveal or hide a single item locally without turning off global Spoiler-Free. */
  toggleLocalReveal: (key: string) => void;
  /** Helper: true when content should currently be hidden/blurred. */
  shouldHide: (key?: string) => boolean;
}

const SpoilerFreeContext = createContext<SpoilerFreeContextValue | null>(null);

export function SpoilerFreeProvider({ children }: { children: ReactNode }) {
  const isSpoilerFree = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [revealedKeys, setRevealedKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const setSpoilerFree = useCallback((value: boolean) => {
    writeStorage(value);
    setRevealedKeys(new Set());
  }, []);

  const toggleSpoilerFree = useCallback(() => {
    const next = !getClientSnapshot();
    writeStorage(next);
    setRevealedKeys(new Set());
  }, []);

  const toggleLocalReveal = useCallback((key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const isLocallyRevealed = useCallback(
    (key: string) => revealedKeys.has(key),
    [revealedKeys],
  );

  const shouldHide = useCallback(
    (key?: string) => {
      if (!isSpoilerFree) return false;
      if (key && revealedKeys.has(key)) return false;
      return true;
    },
    [isSpoilerFree, revealedKeys],
  );

  const value = useMemo<SpoilerFreeContextValue>(
    () => ({
      isSpoilerFree,
      toggleSpoilerFree,
      setSpoilerFree,
      isLocallyRevealed,
      toggleLocalReveal,
      shouldHide,
    }),
    [
      isSpoilerFree,
      toggleSpoilerFree,
      setSpoilerFree,
      isLocallyRevealed,
      toggleLocalReveal,
      shouldHide,
    ],
  );

  return (
    <SpoilerFreeContext.Provider value={value}>
      {children}
    </SpoilerFreeContext.Provider>
  );
}

export function useSpoilerFree(): SpoilerFreeContextValue {
  const ctx = useContext(SpoilerFreeContext);
  if (!ctx) {
    throw new Error("useSpoilerFree must be used inside SpoilerFreeProvider");
  }
  return ctx;
}
