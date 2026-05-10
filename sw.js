// Service Worker for offline support and aggressive caching
const CACHE_VERSION = 'v1.0.0';
const CACHE_NAME = `undangan-${CACHE_VERSION}`;

// Assets to cache on install
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './css/guest.css',
  './css/common.css',
  './css/animation.css',
  './js/guest.js',
  './manifest.json',
  './assets/images/placeholder.jpeg',
  './assets/images/bg.webp',
  './assets/images/banner.webp',
  './assets/images/icon.jpeg',
];

// Install event - cache essential assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS_TO_CACHE).catch(err => {
        console.log('Partial cache success (some assets failed):', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate event - clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch event - network first, fallback to cache
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Strategy 1: Network first for API calls
  if (url.origin !== location.origin || url.pathname.includes('/api')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const cache = caches.open(CACHE_NAME);
            cache.then(c => c.put(request, response.clone()));
          }
          return response;
        })
        .catch(() => {
          return caches.match(request).then(cachedResponse => {
            return cachedResponse || new Response('Offline - Not cached', { status: 503 });
          });
        })
    );
    return;
  }

  // Strategy 2: Cache first for static assets (images, CSS, JS)
  if (
    request.url.includes('/assets/') ||
    request.url.includes('/css/') ||
    request.url.includes('/js/') ||
    request.url.includes('.woff') ||
    request.url.includes('.woff2')
  ) {
    event.respondWith(
      caches.match(request).then(cachedResponse => {
        return cachedResponse || fetch(request).then(response => {
          if (response.ok && response.status === 200) {
            caches.open(CACHE_NAME).then(cache => {
              cache.put(request, response.clone());
            });
          }
          return response;
        });
      })
    );
    return;
  }

  // Strategy 3: Stale while revalidate for HTML/documents
  event.respondWith(
    caches.match(request).then(cachedResponse => {
      const fetchPromise = fetch(request).then(response => {
        if (response.ok && response.status === 200) {
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, response.clone());
          });
        }
        return response;
      });

      return cachedResponse || fetchPromise;
    })
  );
});

// Message handler for skip waiting
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
