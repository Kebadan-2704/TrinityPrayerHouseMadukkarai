import 'server-only';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { isValidEmail } from '../emailValidation';
import { escapeHtml, stripHeaderNewlines } from './validation';
import { logStructured } from './logger';

export interface ContactEmailInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message: string;
}

export interface ContactMailConfig {
  gmailUser: string;
  gmailAppPassword: string;
  recipientEmail: string;
}

export interface MailPayload {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailSendInfo {
  accepted?: unknown[];
  rejected?: unknown[];
  messageId?: string;
}

export interface MailTransportLike {
  sendMail(payload: MailPayload): Promise<MailSendInfo>;
}

export type SendContactEmailResult =
  | { ok: true; messageId?: string }
  | { ok: false; status: 502 | 503; code: string; message: string };

export interface SendContactEmailOptions {
  env?: NodeJS.ProcessEnv;
  createTransport?: (config: ContactMailConfig) => MailTransportLike;
}

function normalizeEnvValue(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Resolve and sanitize Gmail SMTP credentials and recipient address from environment variables.
 * Returns `null` when required credentials are missing or syntactically invalid.
 */
export function resolveContactMailConfig(
  env: NodeJS.ProcessEnv = process.env
): ContactMailConfig | null {
  const gmailUser = normalizeEnvValue(env.GMAIL_USER);
  const gmailAppPassword = normalizeEnvValue(env.GMAIL_APP_PASSWORD).replace(/\s+/g, '');
  const recipientOverride = normalizeEnvValue(env.CONTACT_TO_EMAIL);
  const recipientEmail = recipientOverride || gmailUser;

  if (!gmailUser || !gmailAppPassword) {
    return null;
  }

  if (!isValidEmail(gmailUser) || !isValidEmail(recipientEmail)) {
    return null;
  }

  return {
    gmailUser,
    gmailAppPassword,
    recipientEmail,
  };
}

/** Build sanitized plain-text and HTML email payloads for a contact submission. */
export function buildContactMailPayload(
  config: ContactMailConfig,
  input: ContactEmailInput
): MailPayload {
  const fullName = [input.firstName, input.lastName].filter(Boolean).join(' ');
  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(input.email);
  const safePhone = escapeHtml(input.phone);
  const safeMessage = escapeHtml(input.message);
  const safeSubjectName = stripHeaderNewlines(fullName);
  const safeReplyTo = stripHeaderNewlines(input.email);

  const textLines = [
    'New Contact Message - Trinity Prayer House Website',
    '',
    `Name: ${fullName}`,
    `Email: ${input.email}`,
    ...(input.phone ? [`Phone: ${input.phone}`] : []),
    '',
    'Message:',
    input.message,
  ];

  return {
    from: `"TPH Website" <${config.gmailUser}>`,
    to: config.recipientEmail,
    replyTo: safeReplyTo,
    subject: `[TPH Contact] New message from ${safeSubjectName}`,
    text: textLines.join('\n'),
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
  };
}

let cachedTransportKey = '';
let cachedTransport: MailTransportLike | null = null;

function createDefaultGmailTransport(config: ContactMailConfig): MailTransportLike {
  const key = crypto
    .createHash('sha256')
    .update(`${config.gmailUser}\0${config.gmailAppPassword}`)
    .digest('hex');
  if (cachedTransport && cachedTransportKey === key) {
    return cachedTransport;
  }

  cachedTransportKey = key;
  cachedTransport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: config.gmailUser,
      pass: config.gmailAppPassword,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return cachedTransport;
}

function formatSafeSmtpError(err: unknown): { code: string; responseCode?: number; command?: string } {
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    return {
      code: typeof record.code === 'string' && record.code ? record.code : 'SMTP_ERROR',
      responseCode: typeof record.responseCode === 'number' ? record.responseCode : undefined,
      command: typeof record.command === 'string' ? record.command : undefined,
    };
  }
  return { code: 'SMTP_ERROR' };
}

/**
 * Send a contact form notification email synchronously and report explicit success or failure
 * so callers never treat unconfigured credentials or SMTP rejections as successful delivery.
 */
export async function sendContactEmail(
  input: ContactEmailInput,
  options: SendContactEmailOptions = {}
): Promise<SendContactEmailResult> {
  const config = resolveContactMailConfig(options.env);
  if (!config) {
    logStructured('error', {
      event: 'contact_mail_not_configured',
      code: 'MAIL_NOT_CONFIGURED',
    });
    return {
      ok: false,
      status: 503,
      code: 'MAIL_NOT_CONFIGURED',
      message: 'Gmail credentials are missing or invalid.',
    };
  }

  const transport = options.createTransport
    ? options.createTransport(config)
    : createDefaultGmailTransport(config);
  const payload = buildContactMailPayload(config, input);

  try {
    const info = await transport.sendMail(payload);
    const accepted = Array.isArray(info?.accepted) ? info.accepted : [];
    const rejected = Array.isArray(info?.rejected) ? info.rejected : [];

    if (rejected.length > 0 || accepted.length === 0) {
      logStructured('error', {
        event: 'contact_mail_rejected',
        code: 'MAIL_REJECTED',
        meta: { acceptedCount: accepted.length, rejectedCount: rejected.length },
      });
      return {
        ok: false,
        status: 502,
        code: 'MAIL_REJECTED',
        message: 'Email server rejected recipient.',
      };
    }

    return { ok: true, messageId: info?.messageId };
  } catch (err) {
    const details = formatSafeSmtpError(err);
    logStructured('error', {
      event: 'contact_mail_smtp_error',
      code: details.code,
      meta: { responseCode: details.responseCode, command: details.command },
    });
    return {
      ok: false,
      status: 502,
      code: details.code,
      message: 'SMTP delivery failed.',
    };
  }
}
