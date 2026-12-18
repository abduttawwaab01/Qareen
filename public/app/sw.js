/* Qareen service worker — app-shell precache + runtime cache.
   The Qur'an text/translations/tajweed are bundled files and get cached on first load,
   after which the app works fully offline. Audio is cached in IndexedDB by the app itself. */

const CACHE = 'qareen-v1.6.1';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // navigation requests: network-first (always fresh shell), cache fallback for offline
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(r => {
        caches.open(CACHE).then(c => c.put('./index.html', r.clone()));
        return r;
      }).catch(() => caches.open(CACHE).then(c => c.match('./index.html')).then(m => m || Response.error()))
    );
    return;
  }
  // same-origin app assets: cache-first, refresh in background
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE).then(async cache => {
        const hit = await cache.match(e.request);
        const fetching = fetch(e.request).then(r => {
          if (r.ok) cache.put(e.request, r.clone());
          return r;
        }).catch(() => hit);
        return hit || fetching;
      })
    );
    return;
  }
  // cross-origin (audio streams): network-first with opportunistic cache
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const hit = await cache.match(e.request);
      try {
        const r = await fetch(e.request);
        if (r.ok && r.headers.get('content-type')?.includes('audio')) cache.put(e.request, r.clone());
        return r;
      } catch {
        return hit || Response.error();
      }
    })
  );
});

/* notification click → focus or open the app */
self.addEventListener('notificationclick', (e: any) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) return c.focus();
    }
    return self.clients.openWindow('./');
  })());
});
