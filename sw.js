// Service worker for the Hokm PWA.
// - index.html / manifest: network first (you always get the newest version when online), cache as fallback offline
// - icons, three.module.js (local or CDN copy): cache first
const VER = 'hokm-v16';
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './three.module.js'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    // each file separately: a missing optional file (like three.module.js) must not break the install
    await Promise.allSettled([...CORE, CDN].map(async (u) => {
      try {
        const r = await fetch(u, { cache: 'no-cache' });
        if (r && r.ok) await c.put(u, r);
      } catch (_) { /* offline or missing: skip */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req) {
  const c = await caches.open(VER);
  try {
    const r = await fetch(req);
    if (r && r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const m = await c.match(req, { ignoreSearch: true });
    if (m) return m;
    if (req.mode === 'navigate') {
      const i = await c.match('./index.html');
      if (i) return i;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const c = await caches.open(VER);
  const m = await c.match(req);
  if (m) return m;
  const r = await fetch(req);
  if (r && r.ok) c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && url.href !== CDN) return;
  const p = url.pathname;
  const fresh = req.mode === 'navigate' || p.endsWith('/') || p.endsWith('/index.html') || p.endsWith('.json') || p.endsWith('/sw.js');
  e.respondWith(fresh ? networkFirst(req) : cacheFirst(req));
});
