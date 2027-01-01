// App shell and recordings are cached; forecasts are network-first inside the app itself.
const V = 'weather-hub-v10', SND = 'weather-hub-sounds-v1';
const SHELL = ['./', 'index.html', 'app.css', 'js/app.js', 'js/sky.js', 'js/data.js', 'js/sound.js', 'fonts/anek-latin.woff2', 'manifest.json', 'icons/icon-192x192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V && n !== SND).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/(sounds|photos)\//.test(u.pathname)) { e.respondWith(caches.open(SND).then(async c => (await c.match(u.pathname)) || fetch(u.pathname).then(r => { if (r.status === 200) c.put(u.pathname, r.clone()); return r; }))); return; }
  // network first so a new release shows up on the next visit, cache when offline
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
