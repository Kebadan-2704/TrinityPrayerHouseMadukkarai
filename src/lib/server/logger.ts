import 'server-only';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  event: string;
  route?: string;
  requestId?: string;
  ipHash?: string | null;
  status?: number;
  durationMs?: number;
  code?: string;
  meta?: Record<string, string | number | boolean | null | undefined>;
}

const ANSI_ESCAPE_RE = /\x1B\[[0-9;]*[A-Za-z]/g;
const CTRL_CHARS_RE = /[\x00-\x1F\x7F]/g;
const CREDENTIAL_PATTERN_RE =
  /(postgres(?:ql)?:\/\/[^\s'"]+|Bearer\s+[A-Za-z0-9._-]+|eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})/gi;
const SENSITIVE_KEY_RE = /(password|secret|token|cookie|auth|email|phone|key)/i;
const MAX_LOG_STRING_LEN = 500;

function sanitizeLogString(raw: string): string {
  return raw
    .replace(ANSI_ESCAPE_RE, '')
    .replace(CTRL_CHARS_RE, ' ')
    .replace(CREDENTIAL_PATTERN_RE, '[REDACTED]')
    .slice(0, MAX_LOG_STRING_LEN);
}

function sanitizeMeta(
  meta: StructuredLogEntry['meta']
): Record<string, string | number | boolean | null | undefined> | undefined {
  if (!meta) return undefined;
  const out: Record<string, string | number | boolean | null | undefined> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      out[key] = sanitizeLogString(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Generate a short per-request correlation ID for server logs and traces. */
export function createRequestId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Emit single-line structured JSON logs to stdout/stderr for Vercel Logs & Log Drains.
 * Scrubs control/ANSI sequences, redacts sensitive keys/patterns, and caps string lengths.
 */
export function logStructured(level: LogLevel, entry: StructuredLogEntry): void {
  const payload: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    event: sanitizeLogString(entry.event),
  };
  if (entry.route !== undefined) payload.route = sanitizeLogString(entry.route);
  if (entry.requestId !== undefined) payload.requestId = sanitizeLogString(entry.requestId);
  if (entry.ipHash !== undefined) payload.ipHash = entry.ipHash ? sanitizeLogString(entry.ipHash) : entry.ipHash;
  if (entry.status !== undefined) payload.status = entry.status;
  if (entry.durationMs !== undefined) payload.durationMs = entry.durationMs;
  if (entry.code !== undefined) payload.code = sanitizeLogString(entry.code);
  if (entry.meta !== undefined) payload.meta = sanitizeMeta(entry.meta);

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
