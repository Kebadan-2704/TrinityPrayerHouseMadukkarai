import crypto from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { sendNotification, setVapidDetails } from 'web-push';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { getClientIpHash } from '@/lib/server/rateLimit';
import { logSecurityEvent } from '@/lib/server/audit';
import { createRequestId, logStructured } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PUSH_BATCH_SIZE = 25;
const SUBSCRIPTIONS_PAGE_SIZE = 500;
const DELETE_CHUNK_SIZE = 100;

function verifyBearerSecret(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7);
  const digestA = crypto.createHash('sha256').update(provided).digest();
  const digestB = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function configureWebPush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY || '';

  if (!publicKey || !privateKey) return false;

  setVapidDetails('mailto:contact@trinityprayerhouse.com', publicKey, privateKey);
  return true;
}

export async function GET(request: Request) {
  const startedAt = Date.now();
  const requestId = createRequestId();
  const ipHash = getClientIpHash(request);

  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    logStructured('error', { event: 'cron_secret_missing', route: '/api/cron/send-meet-notification', requestId, status: 500 });
    return new Response('Server misconfigured - CRON_SECRET not set', { status: 500 });
  }

  if (!verifyBearerSecret(request.headers.get('authorization'), expectedSecret)) {
    after(() => logSecurityEvent('cron_unauthorized', ipHash));
    logStructured('warn', { event: 'cron_unauthorized', route: '/api/cron/send-meet-notification', requestId, ipHash, status: 401 });
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Push subscription storage is not configured' }, { status: 500 });
    }

    if (!configureWebPush()) {
      return NextResponse.json({ error: 'Web push is not configured' }, { status: 500 });
    }

    const payload = JSON.stringify({
      title: 'Trinity Prayer House',
      body: 'We will be having a meet in 10 minutes. Join us!',
      url: '/online-meet',
    });

    let totalSent = 0;
    let totalFailed = 0;
    const expiredIds: string[] = [];
    let lastSeenId: string | null = null;

    while (true) {
      let query = supabase
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .order('id', { ascending: true })
        .limit(SUBSCRIPTIONS_PAGE_SIZE);

      if (lastSeenId !== null) {
        query = query.gt('id', lastSeenId);
      }

      const { data: page, error } = await query;

      if (error) {
        logStructured('error', {
          event: 'cron_db_fetch_failed',
          route: '/api/cron/send-meet-notification',
          requestId,
          status: 500,
          code: error.code || 'DB_ERROR',
        });
        return NextResponse.json({ error: 'Database error' }, { status: 500 });
      }

      if (!page || page.length === 0) break;
      lastSeenId = page[page.length - 1].id;

      for (let i = 0; i < page.length; i += PUSH_BATCH_SIZE) {
        const batch = page.slice(i, i + PUSH_BATCH_SIZE);
        await Promise.all(
          batch.map(async (sub: { id: string; endpoint: string; p256dh: string; auth: string }) => {
            const pushSubscription = {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            };

            try {
              await sendNotification(pushSubscription, payload);
              totalSent += 1;
            } catch (err: unknown) {
              if (typeof err === 'object' && err !== null && 'statusCode' in err) {
                const statusCode = (err as { statusCode: number }).statusCode;
                if (statusCode === 404 || statusCode === 410) {
                  expiredIds.push(sub.id);
                  return;
                }
              }
              totalFailed += 1;
              logStructured('warn', {
                event: 'cron_push_delivery_failed',
                route: '/api/cron/send-meet-notification',
                requestId,
                meta: { subId: sub.id },
              });
            }
          })
        );
      }

      if (page.length < SUBSCRIPTIONS_PAGE_SIZE) break;
    }

    const deleteChunks: string[][] = [];
    for (let i = 0; i < expiredIds.length; i += DELETE_CHUNK_SIZE) {
      deleteChunks.push(expiredIds.slice(i, i + DELETE_CHUNK_SIZE));
    }

    for (let i = 0; i < deleteChunks.length; i += 4) {
      await Promise.all(
        deleteChunks.slice(i, i + 4).map(async (chunk) => {
          const { error: delErr } = await supabase
            .from('push_subscriptions')
            .delete()
            .in('id', chunk);
          if (delErr) {
            logStructured('warn', {
              event: 'cron_prune_expired_failed',
              route: '/api/cron/send-meet-notification',
              requestId,
              code: delErr.code || 'DB_ERROR',
            });
          }
        })
      );
    }

    // Best-effort retention cleanup & audit logging concurrently in background
    after(async () => {
      await Promise.allSettled([
        supabase.rpc('prune_security_events', { p_retention_days: 90 }),
        supabase.rpc('prune_rate_limits', { p_max_age_hours: 2 }),
        logSecurityEvent('cron_push_broadcast', null, {
          sent: totalSent,
          failed: totalFailed,
          pruned: expiredIds.length,
        }),
      ]);
    });

    logStructured('info', {
      event: 'cron_push_completed',
      route: '/api/cron/send-meet-notification',
      requestId,
      status: 200,
      durationMs: Date.now() - startedAt,
      meta: { sent: totalSent, failed: totalFailed, pruned: expiredIds.length },
    });

    return NextResponse.json({
      success: true,
      count: totalSent,
      failed: totalFailed,
      pruned: expiredIds.length,
    });
  } catch (err) {
    logStructured('error', {
      event: 'cron_unhandled_error',
      route: '/api/cron/send-meet-notification',
      requestId,
      status: 500,
      durationMs: Date.now() - startedAt,
      code: err instanceof Error ? err.name : 'CRON_ERROR',
    });
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
