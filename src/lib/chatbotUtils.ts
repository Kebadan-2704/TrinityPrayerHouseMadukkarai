/**
 * Normalize chatbot user input while preserving Unicode letters (English, Tamil, Hindi)
 * so non-English queries never collapse to empty cache keys.
 */
export function normalizeChatQuery(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s&]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strip decorative leading emoji/symbols from quick suggestion labels without backtracking. */
export function cleanSuggestionText(suggestion: string): string {
  return suggestion.replace(/^[^\p{L}\p{N}]+/u, '').trim();
}

/** Restrict markdown links to safe HTTPS, mailto, tel, and single-slash internal paths. */
export function safeMarkdownUrlTransform(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return parsed.toString();
    }
  } catch { /* ignore malformed URLs */ }
  return '';
}
