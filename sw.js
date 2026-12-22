// Written by tools/publish.mjs. The app shell is stored on install; data files are stored the first time they are used.
const CACHE = 'orivo-52b945c511';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', ...["assets/index-BV4G7jHv.js","assets/index-CnO9zem1.css","assets/poster-B_X8h6Wf.js","assets/readex-pro-arabic-wght-normal-DiwT_uOQ.woff2","assets/readex-pro-latin-ext-wght-normal-CsYMu49W.woff2","assets/readex-pro-latin-wght-normal--ekFhJJC.woff2","assets/reem-kufi-arabic-wght-normal-DEc70LOo.woff2","assets/reem-kufi-latin-ext-wght-normal-1lppP-5y.woff2","assets/reem-kufi-latin-wght-normal-D4haMHFz.woff2","assets/tile.worker-CfrqHFY8.js"]];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('orivo-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// what the page had loaded before this worker took charge
self.addEventListener('message', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.filter((u) => u.startsWith(self.registration.scope)).map(async (u) => (await c.match(u)) || c.add(u).catch(() => {}))))));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (r.mode === 'navigate') {          // the page itself: network first, so a new release shows at once
      try { const n = await fetch(r.url, { cache: 'no-cache' }); if (n.ok) c.put('./', n.clone()); return n; } catch { return (await c.match('./')) ?? Response.error(); }
    }
    const hit = await c.match(r);          // the whole address counts: a data file carries the hash of its content in ?v=
    if (hit) return hit;
    const n = await fetch(r);
    if (n.ok) c.put(r, n.clone());
    return n;
  })());
});
