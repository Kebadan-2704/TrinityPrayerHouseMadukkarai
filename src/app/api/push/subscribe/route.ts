import { after, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { verifySameOrigin } from '@/lib/server/origin';
import { readBoundedJson } from '@/lib/server/request';
import { checkMemoryRateLimit, checkRateLimit, getClientIpHash } from '@/lib/server/rateLimit';
import { validatePushSubscription } from '@/lib/server/validation';
import { logSecurityEvent } from '@/lib/server/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ipHash = getClientIpHash(request);

  if (!verifySameOrigin(request)) {
    after(() => logSecurityEvent('push_subscribe_bad_origin', ipHash));
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const burst = checkMemoryRateLimit(`push_mem:${ipHash}`, 15, 60);
  if (!burst.allowed) {
    return NextResponse.json(
      { error: 'Too many requests.' },
      { status: 429, headers: { 'Retry-After': String(burst.retryAfterSeconds) } }
    );
  }

  const limit = await checkRateLimit(`push_sub:${ipHash}`, 10, 900);
  if (!limit.allowed) {
    after(() => logSecurityEvent('push_subscribe_rate_limited', ipHash));
    return NextResponse.json(
      { error: 'Too many subscription attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const bodyOutcome = await readBoundedJson(request, 8 * 1024);
  if (!bodyOutcome.ok) {
    return NextResponse.json({ error: bodyOutcome.error }, { status: bodyOutcome.status });
  }

  const parsed = validatePushSubscription(bodyOutcome.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: 'Push subscription storage is not configured' }, { status: 500 });
  }

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      {
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.p256dh,
        auth: parsed.data.auth,
      },
      { onConflict: 'endpoint' }
    );

  if (error) {
    console.error('Supabase Error:', error);
    return NextResponse.json({ error: 'Failed to save subscription' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
