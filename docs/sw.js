const CACHE = 'cookiedle-v3';

const PRECACHE = [
  '/',
  '/unlimited',
  '/shared.css',
  '/game.css',
  '/unlimited.css',
  '/game.js',
  '/unlimited.js',
  '/shared.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// Requests that must always go to the network (game API).
// Production proxies the worker at same-origin /api/* (see shared.js WORKER_URL),
// so any same-origin request under /api/ is the game API, never static content.
function isApiRequest(url) {
  return url.pathname.startsWith('/api/');
}

function isShellRequest(request, url) {
  return request.mode === 'navigate' || /\.(?:js|css|json|html)$/.test(url.pathname);
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Always network-first for cross-origin and API requests
  if (url.origin !== self.location.origin || isApiRequest(url)) {
    return;
  }

  if (e.request.method !== 'GET') return;

  // Network-first for pages and code so deploys reach returning players right away;
  // the cached copy is only an offline fallback.
  if (isShellRequest(e.request, url)) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((cache) => cache.put(e.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((cached) => cached || Response.error()))
    );
    return;
  }

  // Cache-first for static media (cookie images, icons, fonts), which rarely change.
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((cache) => cache.put(e.request, clone));
        }
        return res;
      });
    })
  );
});
