/* Asha-Awaaz service worker: app shell works offline. */
const VERSION = 'asha-awaaz-v3';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    // Precache every hashed JS/CSS bundle AND the self-hosted font files
    // (listed in precache-manifest.json at build time), so the app looks
    // identical offline - including Devanagari text never shown online yet.
    try {
      const { files } = await (await fetch('/precache-manifest.json', { cache: 'no-store' })).json();
      await cache.addAll(files);
    } catch (e) {
      // fallback: at least the bundles referenced by index.html
      try {
        const html = await (await fetch('/index.html', { cache: 'no-store' })).text();
        const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll(assets);
      } catch (e2) { /* runtime caching will fill the gaps */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // the API and the ANM dashboard live on the backend (proxied): never cache them or treat them as the app shell
  if (url.pathname.startsWith('/api/') || url.pathname === '/anm' || url.pathname.startsWith('/anm/')) return;

  // pages: network first (fresh deploys), fall back to the cached shell offline
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put('/index.html', res.clone());
        return res;
      } catch (e) {
        return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }

  // static files: cache first, then network (and remember it)
  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
      return res;
    } catch (e) {
      return Response.error();
    }
  })());
});
