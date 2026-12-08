const CACHE_NAME = 'tph-shell-v4';
const ASSETS_TO_CACHE = [
  '/',
  '/manifest.json',
  '/tph-logo.png',
  '/prayer.webp',
  '/youth.webp',
  '/tph-icon-192.png',
  '/tph-icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
          return undefined;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Cache-first for immutable Next.js static chunks and cached icons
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

  // Network-first with offline shell fallback for navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('/')))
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

      const targetUrl =
        typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/online-meet';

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
  const rawUrl = event.notification?.data?.url;
  const targetUrl = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/online-meet';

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
