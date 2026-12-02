import { Redis } from "@upstash/redis";

/**
 * Cache keys & TTLs aligned with project-rules.md:
 * - LIVE matches: 20s (15-30s)
 * - Schedule / Standings: 300s (5 min)
 * - Match detail: 30s
 */
export const CACHE_KEYS = {
  matchesAll: "cs2vn:matches:all:v1",
  matchById: (id: string) => `cs2vn:match:${id}:v1`,
  standings: "cs2vn:standings:swiss:v1",
  playoffs: "cs2vn:standings:playoffs:v1",
  twitchAppToken: "cs2vn:twitch:app-token:v1",
} as const;

export const CACHE_TTL_SECONDS = {
  liveMatches: 20,
  schedule: 300,
  matchDetail: 30,
  standings: 300,
} as const;

let redisInstance: Redis | null | undefined;

function getRedisClient(): Redis | null {
  if (redisInstance !== undefined) {
    return redisInstance;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    redisInstance = null;
    return null;
  }

  redisInstance = new Redis({ url, token });
  return redisInstance;
}

export function isRedisConfigured(): boolean {
  return getRedisClient() !== null;
}

/**
 * Safely reads a JSON value from Upstash Redis.
 * Never throws: returns null when Redis is unconfigured or unreachable.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const value = await client.get<T>(key);
    return value ?? null;
  } catch (err) {
    console.warn(`[redis] cacheGet failed for ${key}:`, err);
    return null;
  }
}

/**
 * Safely writes a JSON value to Upstash Redis with TTL (seconds).
 * Never throws: silently skips when Redis is unconfigured or unreachable.
 */
export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number,
): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.set(key, value, { ex: ttlSeconds });
  } catch (err) {
    console.warn(`[redis] cacheSet failed for ${key}:`, err);
  }
}

/**
 * Safely deletes one or more cache keys.
 */
export async function cacheDelete(...keys: string[]): Promise<void> {
  const client = getRedisClient();
  if (!client || keys.length === 0) return;

  try {
    await client.del(...keys);
  } catch (err) {
    console.warn(`[redis] cacheDelete failed:`, err);
  }
}
