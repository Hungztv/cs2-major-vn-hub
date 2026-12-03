import type { ScannedStream } from "@/lib/adapters/twitch";
import type { Caster } from "@/types/database";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

interface PlaylistItemsResponse {
  items?: Array<{
    contentDetails?: {
      videoId?: string;
    };
  }>;
}

interface VideosListItem {
  id: string;
  snippet?: {
    title?: string;
    liveBroadcastContent?: "live" | "upcoming" | "none";
  };
  liveStreamingDetails?: {
    actualStartTime?: string;
    scheduledStartTime?: string;
    concurrentViewers?: string;
  };
  status?: {
    embeddable?: boolean;
  };
}

interface VideosListResponse {
  items?: VideosListItem[];
}

/**
 * Converts a YouTube channel ID (UC...) into its Uploads Playlist ID (UU...).
 * REQUIRED to obey the 2-unit quota rule (playlistItems.list + videos.list).
 */
export function resolveYouTubeUploadsPlaylistId(caster: Caster): string | null {
  const existing = caster.youtube_uploads_playlist_id?.trim();
  if (existing && existing.startsWith("UU")) {
    return existing;
  }

  const channelId = caster.channel_id.trim();
  if (channelId.startsWith("UC") && channelId.length > 2) {
    return `UU${channelId.slice(2)}`;
  }

  if (channelId.startsWith("UU")) {
    return channelId;
  }

  return null;
}

async function fetchRecentVideoIdsFromUploadsPlaylist(
  playlistId: string,
  apiKey: string,
): Promise<string[]> {
  const params = new URLSearchParams({
    part: "contentDetails",
    playlistId,
    maxResults: "5",
    key: apiKey,
  });

  // 1 quota unit per channel
  const response = await fetch(
    `${YOUTUBE_API_BASE}/playlistItems?${params.toString()}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    console.warn(
      `[youtube] playlistItems.list failed for ${playlistId}: HTTP ${response.status}`,
    );
    return [];
  }

  const data = (await response.json()) as PlaylistItemsResponse;
  const ids: string[] = [];
  for (const item of data.items ?? []) {
    const videoId = item.contentDetails?.videoId;
    if (videoId) ids.push(videoId);
  }
  return ids;
}

/**
 * Scans active YouTube casters strictly using the 2-unit quota combo:
 * 1. playlistItems.list (UU... uploads playlist, maxResults=5) -> 1 unit/channel
 * 2. videos.list?part=snippet,liveStreamingDetails,status (batch up to 50 IDs) -> 1 unit/batch
 * NEVER calls search.list (100 units).
 */
export async function scanYouTubeCasters(
  casters: readonly Caster[],
  apiKey: string,
): Promise<ScannedStream[]> {
  const ytCasters = casters.filter(
    (c) =>
      c.platform === "youtube" &&
      c.is_active &&
      !c.slug.startsWith("yt-hl-") &&
      !c.slug.startsWith("yt-custom-hl-"),
  );
  if (ytCasters.length === 0) {
    return [];
  }

  // Step 1: Parallel playlistItems.list on each channel's UU... uploads playlist
  const casterWithPlaylist = ytCasters
    .map((caster) => ({
      caster,
      playlistId: resolveYouTubeUploadsPlaylistId(caster),
    }))
    .filter(
      (entry): entry is { caster: Caster; playlistId: string } =>
        entry.playlistId !== null,
    );

  if (casterWithPlaylist.length === 0) {
    return [];
  }

  const playlistResults = await Promise.all(
    casterWithPlaylist.map(async ({ caster, playlistId }) => ({
      caster,
      videoIds: await fetchRecentVideoIdsFromUploadsPlaylist(
        playlistId,
        apiKey,
      ),
    })),
  );

  // Map each discovered videoId back to its caster
  const casterByVideoId = new Map<string, Caster>();
  const allVideoIds: string[] = [];

  for (const { caster, videoIds } of playlistResults) {
    for (const videoId of videoIds) {
      if (!casterByVideoId.has(videoId)) {
        casterByVideoId.set(videoId, caster);
        allVideoIds.push(videoId);
      }
    }
  }

  if (allVideoIds.length === 0) {
    return [];
  }

  // Step 2: Batch videos.list (up to 50 IDs per request -> 1 unit/batch)
  const scannedStreams: ScannedStream[] = [];

  for (let i = 0; i < allVideoIds.length; i += 50) {
    const batch = allVideoIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: "snippet,liveStreamingDetails,status",
      id: batch.join(","),
      key: apiKey,
    });

    const response = await fetch(
      `${YOUTUBE_API_BASE}/videos?${params.toString()}`,
      { cache: "no-store" },
    );

    if (!response.ok) {
      throw new Error(
        `YouTube videos.list failed: HTTP ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as VideosListResponse;
    for (const video of data.items ?? []) {
      const broadcastState = video.snippet?.liveBroadcastContent;
      if (broadcastState !== "live" && broadcastState !== "upcoming") {
        continue;
      }

      const caster = casterByVideoId.get(video.id);
      if (!caster) continue;

      const viewers = Number.parseInt(
        video.liveStreamingDetails?.concurrentViewers ?? "0",
        10,
      );
      const isEmbeddable = video.status?.embeddable ?? true;

      scannedStreams.push({
        caster_id: caster.id,
        platform: "youtube",
        external_stream_id: video.id,
        title: video.snippet?.title?.trim() || `${caster.name} — Live`,
        stream_url: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
        embed_url: `https://www.youtube.com/embed/${encodeURIComponent(video.id)}`,
        is_embeddable: isEmbeddable,
        status: broadcastState,
        viewer_count: Number.isFinite(viewers) && viewers > 0 ? viewers : 0,
        scheduled_start_at:
          video.liveStreamingDetails?.scheduledStartTime ?? null,
        started_at: video.liveStreamingDetails?.actualStartTime ?? null,
      });
    }
  }

  return scannedStreams;
}

export interface YouTubeLiveVideoDetails {
  videoId: string;
  title: string | null;
  liveBroadcastContent: "live" | "upcoming" | "none";
  viewerCount: number;
  isEmbeddable: boolean;
  actualStartTime: string | null;
  scheduledStartTime: string | null;
}

/**
 * Fetches live broadcast status, concurrent viewer count, and embeddable flag
 * for up to 50 YouTube video IDs in a single 1-unit `videos.list` request.
 * Never throws: returns an empty Map on API/network error so RSS fallback still works.
 */
export async function fetchYouTubeVideoLiveDetails(
  videoIds: readonly string[],
  apiKey: string,
): Promise<Map<string, YouTubeLiveVideoDetails>> {
  const detailsById = new Map<string, YouTubeLiveVideoDetails>();
  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean)));
  if (uniqueIds.length === 0 || !apiKey.trim()) {
    return detailsById;
  }

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const batch = uniqueIds.slice(i, i + 50);
    try {
      const params = new URLSearchParams({
        part: "snippet,liveStreamingDetails,status",
        id: batch.join(","),
        key: apiKey.trim(),
      });

      const response = await fetch(
        `${YOUTUBE_API_BASE}/videos?${params.toString()}`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        console.warn(
          `[youtube] videos.list enrichment failed: HTTP ${response.status}`,
        );
        continue;
      }

      const data = (await response.json()) as VideosListResponse;
      for (const video of data.items ?? []) {
        const viewers = Number.parseInt(
          video.liveStreamingDetails?.concurrentViewers ?? "0",
          10,
        );
        detailsById.set(video.id, {
          videoId: video.id,
          title: video.snippet?.title?.trim() ?? null,
          liveBroadcastContent: video.snippet?.liveBroadcastContent ?? "none",
          viewerCount: Number.isFinite(viewers) && viewers > 0 ? viewers : 0,
          isEmbeddable: video.status?.embeddable ?? true,
          actualStartTime: video.liveStreamingDetails?.actualStartTime ?? null,
          scheduledStartTime:
            video.liveStreamingDetails?.scheduledStartTime ?? null,
        });
      }
    } catch (err) {
      console.warn("[youtube] videos.list enrichment error:", err);
    }
  }

  return detailsById;
}
