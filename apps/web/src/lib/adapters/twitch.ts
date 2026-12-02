import { CACHE_KEYS, cacheGet, cacheSet } from "@/lib/redis";
import type { Caster, StreamStatus } from "@/types/database";

const TWITCH_OAUTH_URL = "https://id.twitch.tv/oauth2/token";
const TWITCH_HELIX_STREAMS_URL = "https://api.twitch.tv/helix/streams";

interface TwitchTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
}

interface TwitchHelixStreamItem {
  id: string;
  user_id: string;
  user_login: string;
  user_name: string;
  game_id: string;
  game_name: string;
  type: string;
  title: string;
  viewer_count: number;
  started_at: string;
  language: string;
}

interface TwitchHelixResponse {
  data: TwitchHelixStreamItem[];
}

export interface ScannedStream {
  caster_id: string;
  platform: "twitch" | "youtube";
  external_stream_id: string;
  title: string;
  stream_url: string;
  embed_url: string;
  is_embeddable: boolean;
  status: StreamStatus;
  viewer_count: number;
  scheduled_start_at: string | null;
  started_at: string | null;
}

/**
 * Fetches (and caches) a Twitch App Access Token using Client Credentials flow.
 */
async function getTwitchAppAccessToken(
  clientId: string,
  clientSecret: string,
): Promise<string> {
  const cachedToken = await cacheGet<string>(CACHE_KEYS.twitchAppToken);
  if (cachedToken) {
    return cachedToken;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  });

  const response = await fetch(TWITCH_OAUTH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Twitch OAuth failed: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const json = (await response.json()) as TwitchTokenResponse;
  if (!json.access_token) {
    throw new Error("Twitch OAuth returned empty access_token.");
  }

  // Keep a 5-minute safety margin before token expiration
  const ttl = Math.max(60, Math.min(json.expires_in - 300, 3600 * 24));
  await cacheSet(CACHE_KEYS.twitchAppToken, json.access_token, ttl);

  return json.access_token;
}

/**
 * Scans active Twitch casters via Helix GET /helix/streams (batched up to 100 logins/req).
 */
export async function scanTwitchCasters(
  casters: readonly Caster[],
  clientId: string,
  clientSecret: string,
): Promise<ScannedStream[]> {
  const twitchCasters = casters.filter(
    (c) => c.platform === "twitch" && c.is_active,
  );
  if (twitchCasters.length === 0) {
    return [];
  }

  const casterByLogin = new Map<string, Caster>();
  const logins: string[] = [];

  for (const caster of twitchCasters) {
    const login = (caster.channel_handle ?? caster.channel_id)
      .replace(/^@/, "")
      .trim()
      .toLowerCase();
    if (!login || casterByLogin.has(login)) continue;
    casterByLogin.set(login, caster);
    logins.push(login);
  }

  if (logins.length === 0) {
    return [];
  }

  const accessToken = await getTwitchAppAccessToken(clientId, clientSecret);
  const results: ScannedStream[] = [];

  // Twitch Helix allows up to 100 user_login params per request
  for (let i = 0; i < logins.length; i += 100) {
    const batch = logins.slice(i, i + 100);
    const params = new URLSearchParams();
    for (const login of batch) {
      params.append("user_login", login);
    }

    const response = await fetch(
      `${TWITCH_HELIX_STREAMS_URL}?${params.toString()}`,
      {
        headers: {
          "Client-Id": clientId,
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      throw new Error(
        `Twitch Helix /streams failed: HTTP ${response.status} ${response.statusText}`,
      );
    }

    const payload = (await response.json()) as TwitchHelixResponse;
    for (const item of payload.data ?? []) {
      if (item.type !== "live") continue;
      const loginKey = item.user_login.toLowerCase();
      const caster = casterByLogin.get(loginKey);
      if (!caster) continue;

      results.push({
        caster_id: caster.id,
        platform: "twitch",
        external_stream_id: loginKey,
        title: item.title || `${caster.name} — Live`,
        stream_url: `https://www.twitch.tv/${loginKey}`,
        embed_url: `https://player.twitch.tv/?channel=${encodeURIComponent(loginKey)}`,
        is_embeddable: true,
        status: "live",
        viewer_count: Math.max(0, item.viewer_count ?? 0),
        scheduled_start_at: null,
        started_at: item.started_at || new Date().toISOString(),
      });
    }
  }

  return results;
}
