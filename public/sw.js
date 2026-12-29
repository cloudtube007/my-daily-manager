const CACHE_NAME = 'my-daily-manager-v15';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/app.js',
  './js/pages/home.index.js',
  './js/pages/savings.index.js',
  './js/pages/todo.index.js',
  './js/pages/notes.index.js',
  './js/pages/wages.index.js',
  './js/pages/reminders.index.js',
  './js/pages/monthly-tables.index.js',
  './js/pages/custom-tables.index.js',
  './js/pages/reports.index.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Let Firebase, Firestore, and Google Auth handle their own network/offline persistence
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('gstatic.com') ||
    url.hostname.includes('google.com')
  ) {
    return;
  }

  // Same-origin app shell: network-first with cache fallback so updates apply immediately when online
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
  }
});
