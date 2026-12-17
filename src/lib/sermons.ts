const CHANNEL_ID = 'UCSkJ9TGwrQNb0CJdP4lwItw';
const UPLOADS_PLAYLIST_ID = 'UUSkJ9TGwrQNb0CJdP4lwItw';
const FETCH_TIMEOUT_MS = 4500;
const MAX_FEED_BYTES = 512 * 1024;
const RAW_CACHE_TTL_MS = 60 * 60 * 1000;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

/** Validate YouTube video IDs strictly before interpolating into embed or thumbnail URLs. */
export function isValidYouTubeVideoId(videoId: string): boolean {
  return YOUTUBE_VIDEO_ID_RE.test(videoId);
}

export const FALLBACK_SERMON: Sermon = {
  videoId: 'dngkoXyTIFU',
  title: 'Sunday Worship Service',
  date: '',
  displayTitle: 'Sunday Worship Service',
};

export type Sermon = {
  videoId: string;
  title: string;
  date: string;
  displayTitle: string;
  isoDate?: string;
};

type RawSermon = {
  videoId: string;
  title: string;
  publishedDate: Date;
  link?: string;
  actualStartTime?: Date;
  actualEndTime?: Date;
  scheduledStartTime?: Date;
  liveBroadcastContent?: string;
};

type YouTubePlaylistItem = {
  snippet?: {
    title?: string;
    publishedAt?: string;
    resourceId?: { videoId?: string };
  };
};

type YouTubePlaylistResponse = {
  items?: YouTubePlaylistItem[];
  nextPageToken?: string;
};

type YouTubeVideoItem = {
  id?: string;
  snippet?: {
    title?: string;
    publishedAt?: string;
    liveBroadcastContent?: string;
  };
  liveStreamingDetails?: {
    actualStartTime?: string;
    actualEndTime?: string;
    scheduledStartTime?: string;
  };
};

type YouTubeVideoResponse = {
  items?: YouTubeVideoItem[];
};

let rawSermonsCache: { data: RawSermon[]; expiresAt: number } | null = null;
let inflightRawFetch: Promise<RawSermon[]> | null = null;

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(parseInt(decimal, 10)));
}

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function cleanTitle(title: string): string {
  return title
    .replace(/^[^|]*\|\|\s*/u, '')
    .replace(/🔴\s*🅻🅸🆅🅴\s*\|\|\s*/gu, '')
    .replace(/LIVE\s*\|\|\s*/gi, '')
    .replace(/\s*\|\|\s*Trinity Ministries\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEventDate(title: string): Date | null {
  const match = title.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})/i);
  if (!match) return null;
  const [, day, month, year] = match;
  return new Date(`${month} ${day}, ${year}`);
}

function shouldShowSermon(sermon: RawSermon, liveReplayBufferHours: number, now = new Date()): boolean {
  const titleLower = sermon.title.toLowerCase();
  const linkLower = sermon.link?.toLowerCase() ?? '';

  if (linkLower.includes('/shorts/') || titleLower.includes('#short') || titleLower.includes('#reel')) {
    return false;
  }

  const hashtagCount = (sermon.title.match(/#\w/g) ?? []).length;
  if (hashtagCount >= 2) return false;

  const titleWithoutTags = titleLower.replace(/#\S+/g, '').trim();
  const looksLikeService =
    titleWithoutTags.includes('service') ||
    titleWithoutTags.includes('sermon') ||
    titleWithoutTags.includes('bible study') ||
    titleWithoutTags.includes('message') ||
    titleWithoutTags.includes('worship') ||
    titleWithoutTags.includes('promise') ||
    titleWithoutTags.includes('communion');

  if (!looksLikeService) return false;

  const isLiveStream =
    sermon.liveBroadcastContent === 'upcoming' ||
    sermon.liveBroadcastContent === 'live' ||
    Boolean(sermon.scheduledStartTime || sermon.actualStartTime || sermon.actualEndTime);

  if (isLiveStream) {
    if (!sermon.actualEndTime) return false;
    const replayReadyTime = new Date(
      sermon.actualEndTime.getTime() + liveReplayBufferHours * 60 * 60 * 1000
    );
    return now >= replayReadyTime;
  }

  const eventDate = getEventDate(sermon.title);
  if (eventDate) {
    const safeDisplayHours = titleLower.includes('sunday') ? 17 : 26;
    const safeDisplayTime = new Date(eventDate.getTime() + safeDisplayHours * 60 * 60 * 1000);
    return now >= safeDisplayTime;
  }

  const ageInHours = (now.getTime() - sermon.publishedDate.getTime()) / (1000 * 60 * 60);
  return sermon.publishedDate <= now && ageInHours >= 7;
}

function formatSermons(sermons: RawSermon[], liveReplayBufferHours: number): Sermon[] {
  const seen = new Set<string>();

  return sermons
    .filter((sermon) => {
      if (!sermon.videoId || !isValidYouTubeVideoId(sermon.videoId) || seen.has(sermon.videoId)) {
        return false;
      }
      seen.add(sermon.videoId);
      return shouldShowSermon(sermon, liveReplayBufferHours);
    })
    .map((sermon) => {
      const displayTitle = cleanTitle(sermon.title);
      const validDate = Number.isNaN(sermon.publishedDate.getTime()) ? null : sermon.publishedDate;
      return {
        videoId: sermon.videoId,
        title: displayTitle,
        date: validDate
          ? validDate.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })
          : '',
        displayTitle,
        isoDate: validDate ? validDate.toISOString() : undefined,
      };
    });
}

async function getYouTubeVideoDetails(apiKey: string, videoIds: string[]) {
  if (videoIds.length === 0) return new Map<string, YouTubeVideoItem>();

  const params = new URLSearchParams({
    part: 'snippet,liveStreamingDetails',
    id: videoIds.join(','),
    key: apiKey,
  });

  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`YouTube videos API ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as YouTubeVideoResponse;
  const items = Array.isArray(data.items) ? data.items : [];
  return new Map(items.flatMap((item) => (item.id ? [[item.id, item]] : [])));
}

async function getSermonsFromYouTubeApi(apiKey: string): Promise<RawSermon[]> {
  const sermons: RawSermon[] = [];
  let pageToken = '';
  let pageCount = 0;

  // Fetch canonical 50-item batches so Home, Sermons, and /api/latest-sermon share the exact same Next.js fetch cache keys.
  while (pageCount < 2) {
    const params = new URLSearchParams({
      part: 'snippet',
      maxResults: '50',
      playlistId: UPLOADS_PLAYLIST_ID,
      key: apiKey,
    });
    if (pageToken) params.set('pageToken', pageToken);

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
    );

    if (!response.ok) {
      throw new Error(`YouTube API ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as YouTubePlaylistResponse;
    const items = Array.isArray(data.items) ? data.items : [];
    const videoIds = items.map((item) => String(item.snippet?.resourceId?.videoId ?? '')).filter(Boolean);
    const videoDetails = await getYouTubeVideoDetails(apiKey, videoIds);

    sermons.push(
      ...items.map((item): RawSermon => {
        const playlistSnippet = item.snippet ?? {};
        const videoId = String(playlistSnippet.resourceId?.videoId ?? '');
        const details = videoDetails.get(videoId);
        const snippet = details?.snippet ?? playlistSnippet;
        const liveStreamingDetails = details?.liveStreamingDetails ?? {};

        return {
          videoId,
          title: String(snippet.title ?? ''),
          publishedDate: parseDate(snippet.publishedAt) ?? new Date(0),
          actualStartTime: parseDate(liveStreamingDetails.actualStartTime),
          actualEndTime: parseDate(liveStreamingDetails.actualEndTime),
          scheduledStartTime: parseDate(liveStreamingDetails.scheduledStartTime),
          liveBroadcastContent: details?.snippet?.liveBroadcastContent,
        };
      })
    );

    pageCount += 1;
    pageToken = data.nextPageToken ?? '';

    if (!pageToken || pageCount >= 2 || formatSermons(sermons, 0.1).length >= 12) {
      break;
    }
  }

  return sermons;
}

/** Stream-read response body up to `maxBytes` to prevent memory amplification from chunked feeds. */
async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`YouTube feed exceeded size limit: ${contentLength}`);
  }

  if (!response.body) {
    return (await response.text()).slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      const keep = value.byteLength - (total - maxBytes);
      if (keep > 0) chunks.push(value.subarray(0, keep));
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

async function getSermonsFromPublicFeed(): Promise<RawSermon[]> {
  const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`, {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`YouTube feed ${response.status} ${response.statusText}`);
  }

  const xml = await readBoundedText(response, MAX_FEED_BYTES);
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];

  return entries.map((entry): RawSermon => {
    const videoId = entry.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/)?.[1] ?? '';
    const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
    const published = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1] ?? '';
    const link = entry.match(/<link rel="alternate" href="([^"]+)"/)?.[1] ?? '';

    return {
      videoId: decodeXml(videoId),
      title: decodeXml(title),
      publishedDate: parseDate(decodeXml(published)) ?? new Date(0),
      link: decodeXml(link),
    };
  });
}

async function loadSharedRawSermons(): Promise<RawSermon[]> {
  const now = Date.now();
  if (rawSermonsCache && rawSermonsCache.expiresAt > now) {
    return rawSermonsCache.data;
  }
  if (inflightRawFetch) {
    return inflightRawFetch;
  }

  inflightRawFetch = (async () => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (apiKey) {
      try {
        const apiSermons = await getSermonsFromYouTubeApi(apiKey);
        if (apiSermons.length > 0) {
          rawSermonsCache = { data: apiSermons, expiresAt: Date.now() + RAW_CACHE_TTL_MS };
          return apiSermons;
        }
      } catch (error) {
        console.error('Error fetching sermons from YouTube API:', error);
      }
    }

    const feedSermons = await getSermonsFromPublicFeed();
    rawSermonsCache = { data: feedSermons, expiresAt: Date.now() + RAW_CACHE_TTL_MS };
    return feedSermons;
  })().finally(() => {
    inflightRawFetch = null;
  });

  return inflightRawFetch;
}

/** Fetch filtered sermons from YouTube Data API or RSS feed fallback with shared cache & request deduplication. */
export async function getSermons(options?: {
  count?: number;
  liveReplayBufferHours?: number;
}): Promise<{ latest: Sermon; archive: Sermon[] }> {
  const count = options?.count ?? 10;
  const liveReplayBufferHours = options?.liveReplayBufferHours ?? 4;

  try {
    const rawSermons = await loadSharedRawSermons();
    const formatted = formatSermons(rawSermons, liveReplayBufferHours);
    const archive = formatted.slice(0, count);
    return { latest: archive[0] ?? FALLBACK_SERMON, archive: archive.length > 0 ? archive : [FALLBACK_SERMON] };
  } catch (error) {
    console.error('Error fetching sermons:', error);
    return { latest: FALLBACK_SERMON, archive: [FALLBACK_SERMON] };
  }
}
