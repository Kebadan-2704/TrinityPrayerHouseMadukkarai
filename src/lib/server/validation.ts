const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BASE64URL_REGEX = /^[A-Za-z0-9\-_+=]+$/;

function sanitizeText(value: unknown, maxLen: number, allowNewlines = false): string {
  if (typeof value !== 'string') return '';
  // Strip ASCII control chars except \n / \t when multiline is permitted
  const stripped = allowNewlines
    ? value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : value.replace(/[\x00-\x1F\x7F]/g, ' ');
  return stripped.trim().slice(0, maxLen);
}

/** Escape HTML special characters before interpolating user input into email markup. */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Strip CR/LF from email header fields to block SMTP header injection. */
export function stripHeaderNewlines(str: string): string {
  return str.replace(/[\r\n]+/g, ' ').trim();
}

export interface ValidContactInput {
  honeypot: boolean;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message: string;
}

export type ValidationOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** Strictly validate and sanitize contact form submissions. */
export function validateContactInput(body: unknown): ValidationOutcome<ValidContactInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid request body.' };
  }

  const record = body as Record<string, unknown>;
  const website = sanitizeText(record.website, 200);
  const reason = sanitizeText(record.reason, 100);
  if (website || (reason && reason !== 'General Enquiry')) {
    return {
      ok: true,
      data: { honeypot: true, firstName: '', lastName: '', email: '', phone: '', message: '' },
    };
  }

  const firstName = sanitizeText(record.firstName, 80);
  const lastName = sanitizeText(record.lastName, 80);
  const email = sanitizeText(record.email, 254).toLowerCase();
  const phone = sanitizeText(record.phone, 24);
  const message = sanitizeText(record.message, 3000, true);

  if (!firstName || !email || !message) {
    return { ok: false, error: 'First name, email, and message are required.' };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Please provide a valid email address.' };
  }

  return {
    ok: true,
    data: { honeypot: false, firstName, lastName, email, phone, message },
  };
}

export interface ValidPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Strictly validate Web Push subscription payloads before persistence. */
export function validatePushSubscription(body: unknown): ValidationOutcome<ValidPushSubscription> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid subscription.' };
  }

  const record = body as Record<string, unknown>;
  const rawEndpoint = sanitizeText(record.endpoint, 2048);
  if (!rawEndpoint) {
    return { ok: false, error: 'Invalid subscription.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawEndpoint);
  } catch {
    return { ok: false, error: 'Invalid push endpoint URL.' };
  }
  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, error: 'Push endpoint must use HTTPS.' };
  }

  const keys = record.keys;
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
    return { ok: false, error: 'Missing push encryption keys.' };
  }

  const keysRecord = keys as Record<string, unknown>;
  const p256dh = sanitizeText(keysRecord.p256dh, 256);
  const auth = sanitizeText(keysRecord.auth, 128);

  if (!p256dh || !auth || !BASE64URL_REGEX.test(p256dh) || !BASE64URL_REGEX.test(auth)) {
    return { ok: false, error: 'Invalid push encryption keys.' };
  }

  return {
    ok: true,
    data: { endpoint: parsedUrl.toString(), p256dh, auth },
  };
}
