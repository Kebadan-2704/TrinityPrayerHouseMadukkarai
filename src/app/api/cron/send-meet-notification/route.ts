import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

const PUSH_BATCH_SIZE = 25;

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

  webpush.setVapidDetails('mailto:contact@trinityprayerhouse.com', publicKey, privateKey);
  return true;
}

export async function GET(request: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.error('CRON_SECRET is not configured');
    return new Response('Server misconfigured - CRON_SECRET not set', { status: 500 });
  }

  if (!verifyBearerSecret(request.headers.get('authorization'), expectedSecret)) {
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

    const { data: subscriptions, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth');

    if (error) {
      console.error('Failed to fetch subscriptions:', error);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ success: true, message: 'No subscriptions found' });
    }

    const payload = JSON.stringify({
      title: 'Trinity Prayer House',
      body: 'We will be having a meet in 10 minutes. Join us!',
      url: '/online-meet',
    });

    const expiredIds: string[] = [];

    for (let i = 0; i < subscriptions.length; i += PUSH_BATCH_SIZE) {
      const batch = subscriptions.slice(i, i + PUSH_BATCH_SIZE);
      await Promise.all(
        batch.map(async (sub: { id: string; endpoint: string; p256dh: string; auth: string }) => {
          const pushSubscription = {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          };

          try {
            await webpush.sendNotification(pushSubscription, payload);
          } catch (err: unknown) {
            if (typeof err === 'object' && err !== null && 'statusCode' in err) {
              const statusCode = (err as { statusCode: number }).statusCode;
              if (statusCode === 404 || statusCode === 410) {
                expiredIds.push(sub.id);
                return;
              }
            }
            console.error('Failed to send push to subscription:', sub.id, err);
          }
        })
      );
    }

    if (expiredIds.length > 0) {
      const { error: delErr } = await supabase
        .from('push_subscriptions')
        .delete()
        .in('id', expiredIds);
      if (delErr) console.error('Failed to prune expired push subscriptions:', delErr);
    }

    return NextResponse.json({
      success: true,
      count: subscriptions.length,
      pruned: expiredIds.length,
    });
  } catch (error) {
    console.error('Cron Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
