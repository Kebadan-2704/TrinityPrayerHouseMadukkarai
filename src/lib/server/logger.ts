if (typeof window !== 'undefined') {
  throw new Error('logger is a server-only module');
}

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

/** Generate a short per-request correlation ID for server logs and traces. */
export function createRequestId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Emit single-line structured JSON logs to stdout/stderr for Vercel Logs & Log Drains.
 * Callers must only pass sanitized codes/counts in `meta` — never raw emails, IPs, or secrets.
 */
export function logStructured(level: LogLevel, entry: StructuredLogEntry): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    ...entry,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
