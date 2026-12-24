// Offline cache + cross-origin isolation headers (the core's threads need SharedArrayBuffer).
const CACHE = 'handheld-v3';
const FILES = ['./', 'index.html', 'app.js', 'input.js', 'style.css', 'themes.css', 'manifest.webmanifest',
  'icon-180.png', 'icon-512.png', 'mgba/mgba.js', 'mgba/mgba.wasm', 'mgba/mgba.data', 'mgba/mgba.wrapper.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function isolate(res) {
  if (!res || res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// Network first so updates arrive; the cache keeps it working offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return isolate(res);
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(isolate)));
});
