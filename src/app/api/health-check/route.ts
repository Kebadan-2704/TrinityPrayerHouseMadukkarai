import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { checkMemoryRateLimit, getClientIpHash } from '@/lib/server/rateLimit';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

function verifyBearerToken(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7);
  const digestA = crypto.createHash('sha256').update(provided).digest();
  const digestB = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export async function GET(request: Request) {
  const ipHash = getClientIpHash(request);
  const limit = checkMemoryRateLimit(`health:${ipHash}`, 60, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'private, no-store',
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const url = new URL(request.url);
  if (url.searchParams.get('deep') === '1') {
    const token = process.env.HEALTHCHECK_SECRET || process.env.CRON_SECRET || '';
    if (!token || !verifyBearerToken(request.headers.get('authorization'), token)) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, db: 'unconfigured', timestamp: new Date().toISOString() },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { error } = await supabase
      .from('rate_limits')
      .select('key', { head: true, count: 'exact' })
      .limit(1);

    return NextResponse.json(
      { ok: !error, db: error ? 'down' : 'up', timestamp: new Date().toISOString() },
      { status: error ? 503 : 200, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  return NextResponse.json(
    { ok: true, timestamp: new Date().toISOString() },
    { status: 200, headers: { 'Cache-Control': 'private, no-store' } }
  );
}
