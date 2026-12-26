// Önce ağ, olmazsa kayıtlı kopya: güncellemeler hemen gelir, oyun çevrimdışı da açılır.
const CACHE = 'tavla-2';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png',
  'js/app.js', 'js/engine.js', 'js/view.js', 'js/textures.js', 'js/sound.js', 'js/net.js',
  'js/vendor/three.module.min.js', 'js/vendor/peerjs.min.js',
  'fonts/yeseva-one-latin-400-normal.woff2', 'fonts/yeseva-one-latin-ext-400-normal.woff2',
];
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('tavla-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch (error) {
      const kept = await cache.match(request, { ignoreSearch: true });
      if (kept) return kept;
      throw error;
    }
  })());
});
