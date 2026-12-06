const CACHE_NAME = 'nutrilearn-next-v3.1.0';
const CORE_SHELL = [
  '/',
  '/login/',
  '/register/',
  '/reset-password/',
  '/change-password/',
  '/parent/',
  '/parent/meal-planner/',
  '/parent/try-at-home/',
  '/parent/weight-tracker/',
  '/parent/lesson/',
  '/bhw/',
  '/bhw/groups/',
  '/bhw/groups/detail/',
  '/bhw/records/',
  '/bhw/records/detail/',
  '/bhw/records/new/',
  '/bhw/announcements/',
  '/bhw/reports/',
  '/admin/',
  '/admin/records/',
  '/admin/announcements/',
  '/admin/announcements/edit/',
  '/admin/announcements/new/',
  '/admin/users/',
  '/admin/users/new/',
  '/admin/users/edit/',
  '/admin/barangays/',
  '/admin/content/',
  '/admin/content/new/',
  '/admin/content/edit/',
  '/admin/content/publish/',
  '/admin/reports/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(CORE_SHELL.map((url) => cache.add(url)));
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname === '/sw.js')) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const isNavigate = event.request.mode === 'navigate';
          const contentType = res.headers.get('content-type') || '';
          if (isNavigate) {
            if (contentType.includes('text/html')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy));
            }
          } else {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
        }
        return res;
      })
      .catch(async () => {
        const cached =
          (await caches.match(event.request)) ||
          (await caches.match(url.pathname)) ||
          (await caches.match(event.request, { ignoreSearch: true }));
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return (await caches.match('/')) || Response.error();
        }
        return Response.error();
      })
  );
});
