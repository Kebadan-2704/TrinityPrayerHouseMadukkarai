const DEFAULT_MAX_JSON_BYTES = 16 * 1024;

export type JsonBodyOutcome =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Read and parse a JSON request body with a strict byte ceiling before `JSON.parse`
 * to mitigate oversized-payload memory pressure and aborted-stream amplification.
 */
export async function readBoundedJson(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BYTES
): Promise<JsonBodyOutcome> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body.' };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: 'Invalid JSON payload.' };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) as unknown };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON payload.' };
  }
}
