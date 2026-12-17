import 'server-only';

function extractHostname(urlOrHost: string | null): string | null {
  if (!urlOrHost) return null;
  const trimmed = urlOrHost.normalize('NFKC').trim().toLowerCase();
  if (!trimmed || trimmed.includes(',')) return null;
  try {
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).host;
  } catch {
    return null;
  }
}

function getAllowedHosts(request: Request): Set<string> {
  const allowedHosts = new Set<string>();

  const envHosts = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
    'https://trinityprayerhouse.com',
    'https://www.trinityprayerhouse.com',
  ];

  for (const candidate of envHosts) {
    const host = extractHostname(candidate ?? null);
    if (host) allowedHosts.add(host);
  }

  // Only allow localhost/loopback dynamically in non-production environments.
  // In production, never add arbitrary Request `Host` headers to prevent Host Header / DNS rebinding bypasses.
  if (process.env.NODE_ENV !== 'production') {
    const reqHost = extractHostname(request.headers.get('host'));
    if (reqHost && /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(reqHost)) {
      allowedHosts.add(reqHost);
    }
  }

  return allowedHosts;
}

/**
 * Verify mutating requests originate from this site (CSRF & cross-site fetch guard).
 * Rejects `sec-fetch-site: cross-site` / `same-site` and checks Origin/Referer host against
 * canonical configured hosts rather than trusting arbitrary forwarded host headers.
 */
export function verifySameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const allowedHosts = getAllowedHosts(request);

  const origin = request.headers.get('origin');
  if (origin) {
    const originHost = extractHostname(origin);
    return Boolean(originHost && allowedHosts.has(originHost));
  }

  const referer = request.headers.get('referer');
  if (referer) {
    const refererHost = extractHostname(referer);
    return Boolean(refererHost && allowedHosts.has(refererHost));
  }

  return secFetchSite === 'same-origin';
}
