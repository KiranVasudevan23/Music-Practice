// Offline support. Uses the newest files when online, and the saved copy when not.
// If you add a new file to the app, add it to this list too.
const CACHE = 'music-practice';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'ear-trainer/index.html', 'ear-trainer/style.css',
  'ear-trainer/js/theory.js', 'ear-trainer/js/synth.js', 'ear-trainer/js/player.js', 'ear-trainer/js/app.js',
  'song-player/index.html', 'song-player/style.css',
  'song-player/js/music.js', 'song-player/js/shapes.js', 'song-player/js/library.js', 'song-player/js/capo.js', 'song-player/js/scroller.js', 'song-player/js/app.js',
  'song-quiz/index.html', 'song-quiz/style.css', 'song-quiz/js/progression.js', 'song-quiz/js/app.js',
  'manage-songs/index.html', 'manage-songs/style.css', 'manage-songs/js/app.js',
  'sing-along/index.html', 'sing-along/style.css', 'sing-along/js/voicing.js', 'sing-along/js/app.js',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request.url, { cache: 'no-cache' });
      if (fresh.ok) await cache.put(request.url, fresh.clone());
      return fresh;
    } catch {
      return (await cache.match(request.url, { ignoreSearch: true })) || Response.error();
    }
  })());
});
