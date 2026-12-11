import { after, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { getSupabase } from '@/lib/supabase';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { verifySameOrigin } from '@/lib/server/origin';
import { readBoundedJson } from '@/lib/server/request';
import { checkMemoryRateLimit, checkRateLimit, getClientIpHash } from '@/lib/server/rateLimit';
import { escapeHtml, stripHeaderNewlines, validateContactInput } from '@/lib/server/validation';
import { logSecurityEvent } from '@/lib/server/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ipHash = getClientIpHash(request);

  if (!verifySameOrigin(request)) {
    after(() => logSecurityEvent('contact_bad_origin', ipHash));
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const burst = checkMemoryRateLimit(`contact_mem:${ipHash}`, 10, 60);
  if (!burst.allowed) {
    after(() => logSecurityEvent('contact_burst_limited', ipHash));
    return NextResponse.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(burst.retryAfterSeconds) } }
    );
  }

  const limit = await checkRateLimit(`contact:${ipHash}`, 5, 900);
  if (!limit.allowed) {
    after(() => logSecurityEvent('contact_rate_limited', ipHash));
    return NextResponse.json(
      { error: 'Too many messages sent. Please wait before trying again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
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
    return NextResponse.json({ success: true }, { status: 200 });
  }

  const { firstName, lastName, email, phone, message } = parsed.data;

  // Enforce zero-anon RLS in production; allow dev-only anon fallback when service key is unset locally
  const supabaseAdmin = getSupabaseAdmin();
  const dbClient =
    supabaseAdmin ?? (process.env.NODE_ENV !== 'production' ? getSupabase() : null);
  if (!supabaseAdmin) {
    console.warn(
      process.env.NODE_ENV === 'production'
        ? 'Contact DB persistence skipped: SUPABASE_SERVICE_ROLE_KEY is required in production'
        : 'Contact API falling back to anon client in dev — configure SUPABASE_SERVICE_ROLE_KEY to test zero-anon RLS'
    );
  }

  if (dbClient) {
    const { error: dbError } = await dbClient
      .from('contact_submissions')
      .insert({
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
        subject: 'General Enquiry',
        message,
        status: 'new',
      });

    if (dbError) {
      console.error('Supabase contact save error:', dbError);
    }
  } else {
    console.error('Supabase contact save skipped: missing environment variables');
  }

  // Send email asynchronously after returning response so SMTP latency does not block the user
  const gmailUser = process.env.GMAIL_USER;
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;

  if (gmailUser && gmailAppPassword) {
    const fullName = [firstName, lastName].filter(Boolean).join(' ');
    const safeName = escapeHtml(fullName);
    const safeEmail = escapeHtml(email);
    const safePhone = escapeHtml(phone);
    const safeMessage = escapeHtml(message);
    const safeSubjectName = stripHeaderNewlines(fullName);
    const safeReplyTo = stripHeaderNewlines(email);

    after(async () => {
      try {
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: gmailUser,
            pass: gmailAppPassword,
          },
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 10000,
        });

        await transporter.sendMail({
          from: `"TPH Website" <${gmailUser}>`,
          to: gmailUser,
          replyTo: safeReplyTo,
          subject: `[TPH Contact] New message from ${safeSubjectName}`,
          html: `
            <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #fafafa; border-radius: 12px; overflow: hidden; border: 1px solid #e0e0e0;">
              <div style="background: linear-gradient(135deg, #1a1a2e, #16213e); padding: 28px 32px;">
                <h2 style="margin: 0; color: #c7a760; font-size: 20px;">New Contact Message</h2>
                <p style="margin: 6px 0 0; color: #a0a0b8; font-size: 13px;">Trinity Prayer House Website</p>
              </div>
              <div style="padding: 28px 32px;">
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                  <tr>
                    <td style="padding: 10px 0; color: #666; width: 100px; vertical-align: top;"><strong>Name</strong></td>
                    <td style="padding: 10px 0; color: #222;">${safeName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; color: #666; vertical-align: top;"><strong>Email</strong></td>
                    <td style="padding: 10px 0; color: #222;"><a href="mailto:${safeEmail}" style="color: #1a73e8;">${safeEmail}</a></td>
                  </tr>
                  ${safePhone ? `<tr>
                    <td style="padding: 10px 0; color: #666; vertical-align: top;"><strong>Phone</strong></td>
                    <td style="padding: 10px 0; color: #222;"><a href="tel:${safePhone}" style="color: #1a73e8;">${safePhone}</a></td>
                  </tr>` : ''}
                </table>
                <hr style="border: none; border-top: 1px solid #e8e8e8; margin: 20px 0;" />
                <div style="background: #fff; border-radius: 8px; padding: 18px; border: 1px solid #eee;">
                  <p style="margin: 0 0 6px; color: #666; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;"><strong>Message</strong></p>
                  <p style="margin: 0; color: #222; line-height: 1.7; white-space: pre-wrap;">${safeMessage}</p>
                </div>
              </div>
              <div style="background: #f0f0f0; padding: 16px 32px; text-align: center;">
                <p style="margin: 0; color: #888; font-size: 12px;">Sent from trinityprayerhouse.com contact form</p>
              </div>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error('Gmail send error:', emailErr);
      }
    });
  } else {
    console.error('Gmail credentials not configured — skipping email send');
  }

  return NextResponse.json({ success: true }, { status: 200 });
}
