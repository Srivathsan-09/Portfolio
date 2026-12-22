const CACHE_NAME = 'portfolio-cache-v12';

// Critical core assets & 3D collection covers to pre-cache immediately on service worker installation
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/dslr_camera.glb',
  '/favicon.svg',
  '/icons.svg',
  '/images/about.jpg',
  '/images/about-mobile.jpg',
  '/images/hero.webp',
  '/images/hero.png',
  '/images/hero-mobile.jpg',
  '/images/Celebrities/1.webp',
  '/images/Nature/1.webp',
  '/images/Architecture/IMG_20260831_005035.webp',
  '/images/Moments/IMG_20260929_200304.webp',
  '/images/Fauna/Curious%20Kitten%20in%20a%20Sunlit%20Garden.webp',
];

// Regex filters for resource categories
const GLB_REGEX = /\.(glb|gltf)$/i;
const IMAGE_REGEX = /\.(webp|jpg|jpeg|png|gif|svg|ico)$/i;
const FONT_REGEX = /\.(woff2|woff|ttf|otf)$/i;
const ASSETS_REGEX = /\/assets\//i;

// 1. Install Event: Pre-cache core shell, 3D camera model, and critical photography
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return Promise.allSettled(
          PRECACHE_ASSETS.map((url) =>
            cache.add(url).catch((err) => {
              console.warn(`[SW] Pre-caching skipped for ${url}:`, err);
            })
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

// 2. Activate Event: Purge older cache versions and take immediate control of clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cache) => {
            if (cache !== CACHE_NAME) {
              return caches.delete(cache);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// 3. Fetch Event: Multi-tiered caching strategy tailored for ultra-fast repeat visits
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Ignore non-GET requests
  if (request.method !== 'GET') return;

  // STRATEGY A: 3D Camera Models (.glb / .gltf) — Cache-First for instant 0ms load
  if (GLB_REGEX.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          return fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // STRATEGY B: Content-Hashed Vite JS/CSS Bundles & Web Fonts — Cache-First (never cache HTML fallback!)
  if (
    ASSETS_REGEX.test(url.pathname) ||
    FONT_REGEX.test(url.pathname) ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('fonts.googleapis.com')
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          const cachedType = cachedResponse?.headers.get('content-type') || '';
          if (cachedResponse && !cachedType.includes('text/html')) {
            return cachedResponse;
          }
          return fetch(request).then((networkResponse) => {
            const netType = networkResponse?.headers.get('content-type') || '';
            if (networkResponse && networkResponse.status === 200 && !netType.includes('text/html')) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // STRATEGY C: Photographs & Image Assets — Cache-First (never cache HTML fallback!)
  if (IMAGE_REGEX.test(url.pathname) || url.pathname.includes('/images/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          const cachedType = cachedResponse?.headers.get('content-type') || '';
          if (cachedResponse && !cachedType.includes('text/html')) {
            return cachedResponse;
          }
          return fetch(request)
            .then((networkResponse) => {
              const netType = networkResponse?.headers.get('content-type') || '';
              if (networkResponse && networkResponse.status === 200 && !netType.includes('text/html')) {
                cache.put(request, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);
        });
      })
    );
    return;
  }

  // STRATEGY D: HTML Navigation / Root Document — Always Network-First (no stale HTTP cache!)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(request).then((cached) => cached || caches.match('/index.html'));
        })
    );
    return;
  }
});
