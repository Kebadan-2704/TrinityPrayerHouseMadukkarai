import 'server-only';
import { isValidEmail } from '../emailValidation';

const BASE64URL_REGEX = /^[A-Za-z0-9\-_+=]+$/;
const PHONE_REGEX = /^[+\d\s().-]{5,24}$/;
const BIDI_ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
]);

const ALLOWED_PUSH_SUFFIX_HOSTS = [
  '.notify.windows.com',
  '.push.apple.com',
  '.push.samsungosp.com',
  '.push.sec.samsung.com',
];

function isIpLiteralHostname(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean)) return true;
  if (/^\d+$/.test(clean) || /^0x[0-9a-f]+$/i.test(clean)) return true;
  if (clean.includes(':')) return true;
  return false;
}

/**
 * Restrict Web Push endpoints strictly to known browser push service providers
 * over HTTPS port 443 to prevent SSRF and push-amplification abuse via cron delivery.
 */
export function isAllowedPushEndpointUrl(url: URL): boolean {
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;

  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || isIpLiteralHostname(host)) return false;
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  return ALLOWED_PUSH_SUFFIX_HOSTS.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

function decodeBase64UrlByteLength(value: string): number {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').length;
}

function hasPrototypePollutionKeys(value: unknown, depth = 0): boolean {
  if (depth > 6 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKeys(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    const child = (value as Record<string, unknown>)[key];
    if (hasPrototypePollutionKeys(child, depth + 1)) return true;
  }
  return false;
}

function readPlainRecord(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (hasPrototypePollutionKeys(body)) return null;
  return body as Record<string, unknown>;
}

function normalizeAndClean(
  value: unknown,
  allowNewlines = false,
  form: 'NFC' | 'NFKC' = 'NFC'
): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;

  const normalized = value.normalize(form).replace(BIDI_ZERO_WIDTH_REGEX, '');
  const stripped = allowNewlines
    ? normalized.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : normalized.replace(/[\x00-\x1F\x7F]/g, ' ');
  return stripped.trim();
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

/** Strip CR/LF and bidi controls from email header fields to block SMTP header injection. */
export function stripHeaderNewlines(str: string): string {
  return str.replace(BIDI_ZERO_WIDTH_REGEX, '').replace(/[\r\n]+/g, ' ').trim();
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

/** Strictly validate and sanitize contact form submissions without silent truncation of identity fields. */
export function validateContactInput(body: unknown): ValidationOutcome<ValidContactInput> {
  const record = readPlainRecord(body);
  if (!record) {
    return { ok: false, error: 'Invalid request body.' };
  }

  const website = Object.hasOwn(record, 'website')
    ? (normalizeAndClean(record.website) ?? '')
    : '';
  const reason = Object.hasOwn(record, 'reason')
    ? (normalizeAndClean(record.reason) ?? '')
    : '';

  if (website.slice(0, 200) || (reason && reason.slice(0, 100) !== 'General Enquiry')) {
    return {
      ok: true,
      data: { honeypot: true, firstName: '', lastName: '', email: '', phone: '', message: '' },
    };
  }

  const firstName = normalizeAndClean(Object.hasOwn(record, 'firstName') ? record.firstName : undefined);
  const lastName = normalizeAndClean(Object.hasOwn(record, 'lastName') ? record.lastName : undefined);
  const rawEmail = normalizeAndClean(Object.hasOwn(record, 'email') ? record.email : undefined, false, 'NFKC');
  const phone = normalizeAndClean(Object.hasOwn(record, 'phone') ? record.phone : undefined, false, 'NFKC');
  const message = normalizeAndClean(Object.hasOwn(record, 'message') ? record.message : undefined, true);

  if (
    firstName === null ||
    lastName === null ||
    rawEmail === null ||
    phone === null ||
    message === null
  ) {
    return { ok: false, error: 'Invalid field types in request.' };
  }

  if (firstName.length > 80 || lastName.length > 80) {
    return { ok: false, error: 'Name must be 80 characters or fewer.' };
  }
  if (rawEmail.length > 254) {
    return { ok: false, error: 'Email address is too long.' };
  }
  if (phone.length > 24 || (phone && !PHONE_REGEX.test(phone))) {
    return { ok: false, error: 'Please provide a valid phone number.' };
  }
  if (message.length > 3000) {
    return { ok: false, error: 'Message must be 3000 characters or fewer.' };
  }

  const email = rawEmail.toLowerCase();
  if (!firstName || !email || !message) {
    return { ok: false, error: 'First name, email, and message are required.' };
  }

  if (!isValidEmail(email)) {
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
  const record = readPlainRecord(body);
  if (!record) {
    return { ok: false, error: 'Invalid subscription.' };
  }

  const rawEndpoint = normalizeAndClean(
    Object.hasOwn(record, 'endpoint') ? record.endpoint : undefined,
    false,
    'NFKC'
  );
  if (!rawEndpoint || rawEndpoint.length > 2048) {
    return { ok: false, error: 'Invalid subscription.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawEndpoint);
  } catch {
    return { ok: false, error: 'Invalid push endpoint URL.' };
  }
  if (!isAllowedPushEndpointUrl(parsedUrl)) {
    return { ok: false, error: 'Unsupported push endpoint provider.' };
  }

  const keys = Object.hasOwn(record, 'keys') ? readPlainRecord(record.keys) : null;
  if (!keys) {
    return { ok: false, error: 'Missing push encryption keys.' };
  }

  const p256dh = normalizeAndClean(Object.hasOwn(keys, 'p256dh') ? keys.p256dh : undefined, false, 'NFKC');
  const auth = normalizeAndClean(Object.hasOwn(keys, 'auth') ? keys.auth : undefined, false, 'NFKC');

  if (
    !p256dh ||
    !auth ||
    p256dh.length > 256 ||
    auth.length > 128 ||
    !BASE64URL_REGEX.test(p256dh) ||
    !BASE64URL_REGEX.test(auth) ||
    decodeBase64UrlByteLength(p256dh) < 65 ||
    decodeBase64UrlByteLength(auth) < 16
  ) {
    return { ok: false, error: 'Invalid push encryption keys.' };
  }

  return {
    ok: true,
    data: { endpoint: parsedUrl.toString(), p256dh, auth },
  };
}
