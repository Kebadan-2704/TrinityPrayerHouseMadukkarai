import crypto from 'node:crypto';
import { getSupabaseAdmin } from './supabaseAdmin';

interface MemoryBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const MEMORY_LIMIT_MAX_KEYS = 2000;
const memoryBuckets = new Map<string, MemoryBucket>();

function getHmacSecret(): string {
  return (
    process.env.RATE_LIMIT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    'tph-ephemeral-local-salt'
  );
}

/** Hash raw client IP using HMAC-SHA256; prioritizes trusted proxy headers. */
export function getClientIpHash(request: Request): string {
  const vercelFwd = request.headers.get('x-vercel-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const forwardedFor = request.headers.get('x-forwarded-for');

  const rawIp =
    (vercelFwd || realIp || forwardedFor || 'unknown').split(',')[0]?.trim() || 'unknown';

  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(`ip:${rawIp}`)
    .digest('hex')
    .slice(0, 32);
}

/** Bounded in-memory fixed-window rate limiter with zero DB overhead. */
export function checkMemoryRateLimit(
  key: string,
  max: number,
  windowSeconds: number
): RateLimitResult {
  const now = Date.now();
  const existing = memoryBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (memoryBuckets.size >= MEMORY_LIMIT_MAX_KEYS) {
      for (const [k, bucket] of memoryBuckets.entries()) {
        if (bucket.resetAt <= now) memoryBuckets.delete(k);
      }
      if (memoryBuckets.size >= MEMORY_LIMIT_MAX_KEYS) {
        const oldestKey = memoryBuckets.keys().next().value;
        if (oldestKey) memoryBuckets.delete(oldestKey);
      }
    }
    memoryBuckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: Math.max(0, max - 1), retryAfterSeconds: 0 };
  }

  existing.count += 1;
  if (existing.count > max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    remaining: Math.max(0, max - existing.count),
    retryAfterSeconds: 0,
  };
}

/**
 * Check distributed Postgres fixed-window rate limit (`consume_rate_limit` RPC),
 * gracefully falling back to bounded in-memory limiter if `SUPABASE_SERVICE_ROLE_KEY` is unconfigured.
 */
export async function checkRateLimit(
  key: string,
  max: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return checkMemoryRateLimit(key, max, windowSeconds);
  }

  try {
    const { data, error } = await supabase.rpc('consume_rate_limit', {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      if (error) console.error('Rate limit RPC error:', error.message);
      return checkMemoryRateLimit(key, max, windowSeconds);
    }

    const row = data[0] as {
      allowed?: boolean;
      remaining?: number;
      retry_after_seconds?: number;
    };

    return {
      allowed: Boolean(row.allowed),
      remaining: Number(row.remaining ?? 0),
      retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
    };
  } catch (err) {
    console.error('Rate limit check exception:', err);
    return checkMemoryRateLimit(key, max, windowSeconds);
  }
}
