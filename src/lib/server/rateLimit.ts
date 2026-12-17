import 'server-only';
import crypto from 'node:crypto';
import net from 'node:net';
import { getSupabaseAdmin } from './supabaseAdmin';
import { logStructured } from './logger';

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

// Unpredictable per-process fallback secret if RATE_LIMIT_SECRET is not configured
const EPHEMERAL_PROCESS_SALT = crypto.randomBytes(32).toString('hex');
let warnedMissingSecret = false;

function getHmacSecret(): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (secret) return secret;

  if (!warnedMissingSecret && process.env.NODE_ENV === 'production') {
    warnedMissingSecret = true;
    logStructured('warn', { event: 'rate_limit_secret_missing' });
  }
  return EPHEMERAL_PROCESS_SALT;
}

/**
 * Extract trusted client IP without honoring spoofable leftmost `X-Forwarded-For` values.
 * On Vercel, `x-vercel-forwarded-for` is edge-injected and tamper-resistant.
 * Outside Vercel, only trust `x-real-ip` or rightmost proxy hop when `TRUST_PROXY_HEADERS=1`.
 * Falls back to a shared untrusted bucket so attackers cannot bypass limits by rotating User-Agent.
 */
function extractTrustedClientIdentifier(request: Request): string {
  const vercelFwd = request.headers.get('x-vercel-forwarded-for');
  if (vercelFwd) {
    const first = vercelFwd.split(',')[0]?.trim();
    if (first && net.isIP(first) !== 0) return `ip:${first}`;
  }

  if (process.env.VERCEL === '1') {
    const vercelRealIp = request.headers.get('x-real-ip')?.trim();
    if (vercelRealIp && net.isIP(vercelRealIp) !== 0) return `ip:${vercelRealIp}`;
  }

  if (process.env.VERCEL !== '1' && process.env.TRUST_PROXY_HEADERS === '1') {
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp && net.isIP(realIp) !== 0) return `ip:${realIp}`;

    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) {
      const hops = forwardedFor.split(',').map((s) => s.trim()).filter(Boolean);
      const lastHop = hops[hops.length - 1];
      if (lastHop && net.isIP(lastHop) !== 0) return `ip:${lastHop}`;
    }
  }

  return 'fp:untrusted';
}

/** Hash client identity using HMAC-SHA256 for privacy-preserving rate limiting & audit logs. */
export function getClientIpHash(request: Request): string {
  const identifier = extractTrustedClientIdentifier(request);
  return crypto
    .createHmac('sha256', getHmacSecret())
    .update(identifier)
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
      if (error) {
        logStructured('warn', {
          event: 'rate_limit_rpc_error',
          code: error.code || 'RPC_ERROR',
          meta: { message: error.message },
        });
      }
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
    logStructured('error', {
      event: 'rate_limit_exception',
      code: err instanceof Error ? err.name : 'RATE_LIMIT_ERROR',
    });
    return checkMemoryRateLimit(key, max, windowSeconds);
  }
}

export interface RateLimitCheck {
  key: string;
  max: number;
  windowSeconds: number;
}

export interface NamedRateLimitResult extends RateLimitResult {
  key: string;
}

/**
 * Evaluate multiple rate-limit buckets in a single PostgreSQL round-trip via `consume_rate_limits`.
 * Short-circuits on the first blocked check so rejected requests do not burn downstream quotas.
 * Falls back gracefully to sequential `checkRateLimit` if the batch RPC is not yet deployed.
 */
export async function checkRateLimits(
  checks: RateLimitCheck[]
): Promise<NamedRateLimitResult[]> {
  if (checks.length === 0) return [];

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const results: NamedRateLimitResult[] = [];
    for (const c of checks) {
      const res = checkMemoryRateLimit(c.key, c.max, c.windowSeconds);
      results.push({ key: c.key, ...res });
      if (!res.allowed) break;
    }
    return results;
  }

  try {
    const { data, error } = await supabase.rpc('consume_rate_limits', {
      p_checks: checks.map((c) => ({
        key: c.key,
        max: c.max,
        window_seconds: c.windowSeconds,
      })),
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      const fallback: NamedRateLimitResult[] = [];
      for (const c of checks) {
        const res = await checkRateLimit(c.key, c.max, c.windowSeconds);
        fallback.push({ key: c.key, ...res });
        if (!res.allowed) break;
      }
      return fallback;
    }

    return data.map((row: { key?: string; allowed?: boolean; remaining?: number; retry_after_seconds?: number }) => ({
      key: String(row.key ?? ''),
      allowed: Boolean(row.allowed),
      remaining: Number(row.remaining ?? 0),
      retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
    }));
  } catch {
    return checks.map((c) => ({ key: c.key, ...checkMemoryRateLimit(c.key, c.max, c.windowSeconds) }));
  }
}
