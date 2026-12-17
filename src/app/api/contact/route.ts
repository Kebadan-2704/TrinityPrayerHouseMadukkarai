import { after, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { verifySameOrigin } from '@/lib/server/origin';
import { readBoundedJson } from '@/lib/server/request';
import { checkMemoryRateLimit, checkRateLimits, getClientIpHash } from '@/lib/server/rateLimit';
import { validateContactInput } from '@/lib/server/validation';
import { sendContactEmail } from '@/lib/server/contactMail';
import { logSecurityEvent } from '@/lib/server/audit';
import { createRequestId, logStructured } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = createRequestId();
  const ipHash = getClientIpHash(request);

  if (!verifySameOrigin(request)) {
    after(() => logSecurityEvent('contact_bad_origin', ipHash));
    logStructured('warn', { event: 'contact_bad_origin', route: '/api/contact', requestId, ipHash, status: 403 });
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const burst = checkMemoryRateLimit(`contact_mem:${ipHash}`, 10, 60);
  if (!burst.allowed) {
    after(() => logSecurityEvent('contact_burst_limited', ipHash));
    logStructured('warn', { event: 'contact_burst_limited', route: '/api/contact', requestId, ipHash, status: 429 });
    return NextResponse.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(burst.retryAfterSeconds) } }
    );
  }

  const bodyOutcome = await readBoundedJson(request, 16 * 1024);
  if (!bodyOutcome.ok) {
    return NextResponse.json({ error: bodyOutcome.error }, { status: bodyOutcome.status });
  }

  const parsed = validateContactInput(bodyOutcome.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if (parsed.data.honeypot) {
    after(() => logSecurityEvent('contact_honeypot', ipHash));
    logStructured('warn', { event: 'contact_honeypot', route: '/api/contact', requestId, ipHash, status: 200 });
    return NextResponse.json({ success: true }, { status: 200 });
  }

  const ipKey = `contact:${ipHash}`;
  const limits = await checkRateLimits([
    { key: ipKey, max: 5, windowSeconds: 900 },
    { key: 'global:contact', max: 60, windowSeconds: 3600 },
  ]);
  const blocked = limits.find((r) => !r.allowed);
  if (blocked) {
    const isGlobal = blocked.key === 'global:contact';
    after(() => logSecurityEvent(isGlobal ? 'contact_global_limited' : 'contact_rate_limited', ipHash));
    logStructured('warn', {
      event: isGlobal ? 'contact_global_limited' : 'contact_rate_limited',
      route: '/api/contact',
      requestId,
      ipHash,
      status: 429,
    });
    return NextResponse.json(
      {
        error: isGlobal
          ? 'Contact service is temporarily busy. Please email trinityprayerhouse.mdk@gmail.com or call +91 9786888999.'
          : 'Too many messages sent. Please wait before trying again.',
      },
      { status: 429, headers: { 'Retry-After': String(blocked.retryAfterSeconds) } }
    );
  }

  const { firstName, lastName, email, phone, message } = parsed.data;

  // Enforce zero-anon RLS consistently via server-only service_role client, concurrent with SMTP delivery
  const supabaseAdmin = getSupabaseAdmin();
  const dbInsertPromise = supabaseAdmin
    ? supabaseAdmin
        .from('contact_submissions')
        .insert({
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          subject: 'General Enquiry',
          message,
          status: 'new',
        })
        .then(({ error: dbError }) => {
          if (dbError) {
            logStructured('error', {
              event: 'contact_db_insert_failed',
              route: '/api/contact',
              requestId,
              ipHash,
              code: dbError.code || 'DB_ERROR',
            });
          }
        })
    : Promise.resolve().then(() => {
        logStructured('warn', {
          event: 'contact_db_skipped_unconfigured',
          route: '/api/contact',
          requestId,
        });
      });

  const [, mailOutcome] = await Promise.all([
    dbInsertPromise,
    sendContactEmail({
      firstName,
      lastName,
      email,
      phone,
      message,
    }),
  ]);

  if (!mailOutcome.ok) {
    after(() =>
      logSecurityEvent('contact_mail_failed', ipHash, {
        code: mailOutcome.code,
        status: mailOutcome.status,
      })
    );
    logStructured('error', {
      event: 'contact_mail_failed',
      route: '/api/contact',
      requestId,
      ipHash,
      status: mailOutcome.status,
      durationMs: Date.now() - startedAt,
      code: mailOutcome.code,
    });
    return NextResponse.json(
      {
        error:
          'Unable to send your message right now. Please email trinityprayerhouse.mdk@gmail.com or call +91 9786888999.',
      },
      { status: mailOutcome.status }
    );
  }

  logStructured('info', {
    event: 'contact_submitted',
    route: '/api/contact',
    requestId,
    ipHash,
    status: 200,
    durationMs: Date.now() - startedAt,
  });
  return NextResponse.json({ success: true }, { status: 200 });
}
