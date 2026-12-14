// Service worker del Gestionale: rende l'app installabile e apribile anche senza rete.
const CACHE = 'gestionale-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const base = new URL('./', self.registration.scope).pathname;
  const app = (u.origin === location.origin && u.pathname.startsWith(base)) || u.hostname === 'cdn.jsdelivr.net';
  if (!app) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
      return r;
    }).catch(() => caches.match(e.request))
  );
});
