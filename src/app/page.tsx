/**
 * Home page — React Server Component with ISR (1h).
 * Calls `getSermons()` directly on the server so initial HTML embeds latest sermon
 * without extra route-handler indirection or client waterfall.
 */
import HomeClient from './HomeClient';
import { FALLBACK_SERMON, getSermons } from '@/lib/sermons';

export const revalidate = 3600;

export default async function Home() {
  let latestSermon = FALLBACK_SERMON;
  try {
    const data = await getSermons({ count: 1, liveReplayBufferHours: 4 });
    latestSermon = data.latest ?? FALLBACK_SERMON;
  } catch (error) {
    console.error('Failed to get sermons during SSR', error);
  }

  return <HomeClient initialLatestSermon={latestSermon} />;
}
