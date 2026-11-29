// Ниша работает без интернета: всё нужное кладём в кэш при первом визите.
const V = 'nisha-v1';
const FILES = [
  './', 'index.html', 'app.html', 'css/style.css', 'css/app.css',
  'js/audio.js', 'js/scenes.js', 'js/rooms.js', 'js/player.js', 'js/landing.js', 'js/app.js',
  'icon.svg', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/literata-cyrillic-opsz-normal.woff2', 'fonts/literata-cyrillic-opsz-italic.woff2',
  'fonts/literata-latin-opsz-normal.woff2', 'fonts/literata-latin-opsz-italic.woff2',
  'fonts/onest-cyrillic-wght-normal.woff2', 'fonts/onest-latin-wght-normal.woff2',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// сначала сеть (чтобы обновления приходили сразу), без сети — кэш
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(V).then((c) => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('app.html')))
  );
});
