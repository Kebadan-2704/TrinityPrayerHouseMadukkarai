function extractHostname(urlOrHost: string | null): string | null {
  if (!urlOrHost) return null;
  const trimmed = urlOrHost.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).host;
  } catch {
    return null;
  }
}

/**
 * Verify mutating requests originate from this site (CSRF & cross-site fetch guard).
 * Rejects `sec-fetch-site: cross-site` / `same-site` and checks Origin/Referer host against
 * the request host or `NEXT_PUBLIC_SITE_URL`.
 */
export function verifySameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const allowedHosts = new Set<string>();
  const reqHost = extractHostname(
    request.headers.get('x-forwarded-host') || request.headers.get('host')
  );
  if (reqHost) allowedHosts.add(reqHost);

  const siteHost = extractHostname(process.env.NEXT_PUBLIC_SITE_URL || null);
  if (siteHost) allowedHosts.add(siteHost);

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

  // Require at least Origin or Referer for browser mutations unless sec-fetch-site explicitly confirms same-origin/none
  return secFetchSite === 'same-origin';
}
