/* Nandys Aura — cache static shell only. Never cache API, auth, or payments. */
const CACHE_NAME = 'aura-shell-v1';
const SHELL_URLS = ['/', '/offline.html', '/favicon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

const isApiOrSensitive = (url) => {
  const path = url.pathname;
  return (
    path.startsWith('/api') ||
    path.includes('/payments') ||
    path.includes('/admin/login') ||
    path.includes('/checkout/payment')
  );
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isApiOrSensitive(url)) return;

  const isDocument =
    request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html');
  const isShellPath =
    url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/offline.html';

  if (!isDocument && !isShellPath) return;

  event.respondWith(
    fetch(request).catch(async () => {
      const cached = await caches.match('/offline.html');
      return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
    })
  );
});