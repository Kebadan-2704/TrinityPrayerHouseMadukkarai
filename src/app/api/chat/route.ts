import { after, NextResponse } from 'next/server';
import { verifySameOrigin } from '@/lib/server/origin';
import { readBoundedJson } from '@/lib/server/request';
import { checkMemoryRateLimit, checkRateLimit, getClientIpHash } from '@/lib/server/rateLimit';
import { logSecurityEvent } from '@/lib/server/audit';
import { createRequestId, logStructured } from '@/lib/server/logger';
import { buildServerChatPrompt, type ChatTurnInput } from '@/lib/server/chatPrompt';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DEFAULT_CHATBOT_API_URL = 'https://chatbot.codexapi.workers.dev/';
const MAX_MESSAGE_LEN = 500;
const MAX_HISTORY_ITEMS = 4;
const UPSTREAM_TIMEOUT_MS = 18_000;

function validateChatPayload(
  body: unknown
): { ok: true; message: string; history: ChatTurnInput[] } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid request body.' };
  }
  const record = body as Record<string, unknown>;
  const rawMessage = typeof record.message === 'string' ? record.message.normalize('NFC').trim() : '';
  if (!rawMessage || rawMessage.length > MAX_MESSAGE_LEN) {
    return { ok: false, error: `Message must be between 1 and ${MAX_MESSAGE_LEN} characters.` };
  }

  const rawHistory = Array.isArray(record.history) ? record.history : [];
  const history: ChatTurnInput[] = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const turn = item as Record<string, unknown>;
    const role = turn.role === 'bot' ? 'bot' : turn.role === 'user' ? 'user' : null;
    const text = typeof turn.text === 'string' ? turn.text.normalize('NFC').trim().slice(0, 600) : '';
    if (role && text) {
      history.push({ role, text });
    }
  }

  return { ok: true, message: rawMessage, history };
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = createRequestId();
  const ipHash = getClientIpHash(request);

  if (!verifySameOrigin(request)) {
    after(() => logSecurityEvent('chat_bad_origin', ipHash));
    logStructured('warn', { event: 'chat_bad_origin', route: '/api/chat', requestId, ipHash, status: 403 });
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const burst = checkMemoryRateLimit(`chat_mem:${ipHash}`, 12, 60);
  if (!burst.allowed) {
    after(() => logSecurityEvent('chat_burst_limited', ipHash));
    return NextResponse.json(
      { error: 'Too many messages. Please slow down.' },
      { status: 429, headers: { 'Retry-After': String(burst.retryAfterSeconds) } }
    );
  }

  const limit = await checkRateLimit(`chat:${ipHash}`, 30, 900);
  if (!limit.allowed) {
    after(() => logSecurityEvent('chat_rate_limited', ipHash));
    return NextResponse.json(
      { error: 'Chat limit reached. Please try again in a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const bodyOutcome = await readBoundedJson(request, 8 * 1024);
  if (!bodyOutcome.ok) {
    return NextResponse.json({ error: bodyOutcome.error }, { status: bodyOutcome.status });
  }

  const parsed = validateChatPayload(bodyOutcome.data);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const baseUrl = (process.env.CHATBOT_API_URL || DEFAULT_CHATBOT_API_URL).trim();
  let targetUrl: URL;
  try {
    targetUrl = new URL(baseUrl);
    if (targetUrl.protocol !== 'https:') {
      throw new Error('CHATBOT_API_URL must use HTTPS');
    }
  } catch (err) {
    logStructured('error', {
      event: 'chat_misconfigured_upstream',
      route: '/api/chat',
      requestId,
      status: 500,
      code: err instanceof Error ? err.message : 'INVALID_URL',
    });
    return NextResponse.json({ error: 'Chat service unavailable.' }, { status: 503 });
  }

  const prompt = buildServerChatPrompt(parsed.message, parsed.history);
  targetUrl.searchParams.set('prompt', prompt);
  targetUrl.searchParams.set('model', 'gpt-5.1');

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      logStructured('warn', {
        event: 'chat_upstream_error',
        route: '/api/chat',
        requestId,
        ipHash,
        status: upstream.status,
        durationMs: Date.now() - startedAt,
      });
      return NextResponse.json({ error: 'Chat service temporarily unavailable.' }, { status: 502 });
    }

    const data = (await upstream.json()) as Record<string, unknown>;
    const rawAnswer =
      typeof data?.answer === 'string'
        ? data.answer
        : typeof data?.text === 'string'
          ? data.text
          : null;
    const answer = rawAnswer?.trim();

    if (!answer) {
      return NextResponse.json({ error: 'Empty response from chat service.' }, { status: 502 });
    }

    logStructured('info', {
      event: 'chat_reply_ok',
      route: '/api/chat',
      requestId,
      ipHash,
      status: 200,
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({ answer }, { status: 200 });
  } catch (err) {
    logStructured('error', {
      event: 'chat_upstream_exception',
      route: '/api/chat',
      requestId,
      ipHash,
      status: 504,
      durationMs: Date.now() - startedAt,
      code: err instanceof Error ? err.name : 'FETCH_ERROR',
    });
    return NextResponse.json({ error: 'Chat request timed out.' }, { status: 504 });
  }
}
