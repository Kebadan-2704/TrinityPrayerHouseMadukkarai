import { NextResponse } from 'next/server';
import { getSermons } from '@/lib/sermons';

// Cache the route for 1 hour — Vercel/Next.js serves the cached response instantly
// and revalidates in the background so users never wait on YouTube API.
export const revalidate = 3600;

export async function GET() {
  const data = await getSermons({ count: 10, liveReplayBufferHours: 4 });
  return NextResponse.json(data, {
    headers: {
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
      'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
