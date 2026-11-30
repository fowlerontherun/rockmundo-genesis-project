const CACHE = 'rockmundo-shell-v3';
const SHELL = ['/', '/mobile', '/manifest.webmanifest', '/placeholder.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Only navigations may fall back to the cached app shell. Returning HTML for
  // failed JS/CSS/image requests makes browsers report chunk/module load errors,
  // which can trigger the app's chunk recovery path and force a full-page reload.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedRequest = await caches.match(request);
        if (cachedRequest) return cachedRequest;

        const shell = url.pathname.startsWith('/mobile') ? '/mobile' : '/';
        const cachedShell = await caches.match(shell);
        if (cachedShell) return cachedShell;

        return Response.error();
      })
    );
    return;
  }

  // Static assets must either return their exact cached response or fail as an
  // asset request. Never substitute the HTML shell for a script/module request.
  event.respondWith(
    fetch(request).catch(async () => {
      const cached = await caches.match(request);
      return cached || Response.error();
    })
  );
});

// Only companion routes are opened from an on-device alert. Never navigate to
// a foreign origin or to a full desktop-only gameplay screen from this handler.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const candidate = event.notification.data?.url;
  const target = new URL(typeof candidate === 'string' ? candidate : '/mobile', self.location.origin);
  const companionPath = target.pathname === '/mobile' || target.pathname.startsWith('/mobile/');
  const safeUrl = target.origin === self.location.origin && companionPath ? target.href : `${self.location.origin}/mobile`;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      await existing.focus();
      await existing.navigate(safeUrl);
    } else {
      await self.clients.openWindow(safeUrl);
    }
  })());
});
