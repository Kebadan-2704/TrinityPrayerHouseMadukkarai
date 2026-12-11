const CACHE_NAME = 'tph-shell-v5';
const ASSETS_TO_CACHE = [
  '/manifest.json',
  '/tph-logo.png',
  '/tph-icon-192.png',
  '/tph-icon-512.png',
];

function sanitizeInternalPath(rawUrl) {
  if (typeof rawUrl !== 'string') return '/online-meet';
  if (!rawUrl.startsWith('/') || rawUrl.startsWith('//') || rawUrl.startsWith('/\\')) {
    return '/online-meet';
  }
  return rawUrl;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : Promise.resolve(),
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
            return undefined;
          })
        )
      ),
    ])
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Cache-first for immutable Next.js static chunks and app icons
  if (url.pathname.startsWith('/_next/static/') || ASSETS_TO_CACHE.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first with navigation preload & offline fallback for HTML navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          const res = preload || (await fetch(request));
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        } catch {
          return (await caches.match(request)) || Response.error();
        }
      })()
    );
  }
});

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let data = {};
      try {
        data = event.data ? await event.data.json() : {};
      } catch { /* ignore malformed push payload */ }

      const targetUrl = sanitizeInternalPath(data.url);

      try {
        await self.registration.showNotification(
          typeof data.title === 'string' && data.title ? data.title : 'Trinity Prayer House',
          {
            body: typeof data.body === 'string' && data.body
              ? data.body
              : 'We will have a meet in 10 minutes. Join us!',
            icon: '/tph-icon-192.png',
            badge: '/tph-icon-192.png',
            data: { url: targetUrl },
          }
        );
      } catch { /* ignore notification permission errors */ }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeInternalPath(event.notification?.data?.url);

  event.waitUntil(
    (async () => {
      try {
        const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          const clientPath = new URL(client.url).pathname;
          if (clientPath === targetUrl && 'focus' in client) {
            return client.focus();
          }
        }
        await clients.openWindow(targetUrl);
      } catch { /* ignore */ }
    })()
  );
});
