const LOCAL_PART_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/**
 * Linear-time O(n) email validator immune to ReDoS and Unicode homoglyph spoofing.
 * Normalizes NFKC before validating strictly ASCII local/domain labels.
 */
export function isValidEmail(raw: string): boolean {
  const email = raw.normalize('NFKC').trim();
  if (email.length < 3 || email.length > 254) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (local.length > 64 || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!LOCAL_PART_RE.test(local)) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld)) return false;

  return labels.every((label) => DOMAIN_LABEL_RE.test(label));
}
