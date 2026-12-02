// The companion needs an authenticated server session. Do not cache game HTML,
// private data, scripts or media as a substitute for an offline game.
const OFFLINE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#111827">
<title>RockMundo — connection unavailable</title>
<style>
:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#09090b;color:#f4f4f5}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.25rem;box-sizing:border-box}
main{max-width:24rem;width:100%;box-sizing:border-box;border:1px solid #3f3f46;border-radius:1rem;padding:1.5rem;background:#18181b}
h1{font-size:1.5rem;margin:.5rem 0 1rem}p{line-height:1.5;color:#d4d4d8}
.brand{font-weight:700;color:#c4b5fd;letter-spacing:.08em}
a{display:block;text-align:center;padding:.85rem;background:#7c3aed;color:white;border-radius:.6rem;font-weight:600;text-decoration:none;margin-top:1.5rem}
a:focus-visible{outline:3px solid white;outline-offset:3px}
</style>
</head>
<body>
<main>
<p class="brand">ROCKMUNDO</p>
<h1>Connection unavailable</h1>
<p>The mobile companion needs an internet connection to load your character and current game information.</p>
<p>No game actions have been queued by this page. Reconnect, then open the companion to check your schedule and messages.</p>
<a href="/mobile">Try RockMundo again</a>
</main>
</body>
</html>`;

function offlinePage() {
  return new Response(OFFLINE_PAGE, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('install', (event) => {
  // No network-dependent precache: the fallback is part of this worker.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      // Only remove caches owned by the old RockMundo shell worker.
      await Promise.all(keys.filter((key) => /^rockmundo-shell-v\d+$/.test(key)).map((key) => caches.delete(key)));
    } catch {
      // Cache Storage may be unavailable. The embedded fallback still works.
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname !== '/mobile' && !url.pathname.startsWith('/mobile/')) return;

  // Online navigations always use the network, including updated builds.
  // Do not intercept static assets, API requests, auth callbacks or desktop.
  event.respondWith(fetch(request, { cache: "no-cache" }).catch(() => offlinePage()));
});

// Only companion routes are opened from an on-device alert. Never navigate to
// a foreign origin or to a full desktop-only gameplay screen from this handler.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const candidate = event.notification.data?.url;
  let target;
  try { target = new URL(typeof candidate === 'string' ? candidate : '/mobile', self.location.origin); }
  catch { target = new URL('/mobile', self.location.origin); }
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

// Genuine Web Push is delivered here even when no RockMundo page is open.
// The backend deliberately sends generic text, never private DM content.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload;
    try { payload = event.data?.json(); } catch { /* Invalid payload */ }
    const title = typeof payload?.title === 'string' ? payload.title.slice(0, 100) : 'RockMundo update';
    const body = typeof payload?.body === 'string' ? payload.body.slice(0, 180) : 'Open your companion for an update.';
    const path = typeof payload?.url === 'string' &&
      (payload.url === '/mobile' || payload.url.startsWith('/mobile/')) ? payload.url : '/mobile';
    const tag = typeof payload?.tag === 'string' ? payload.tag.slice(0, 160) : 'rockmundo-update';
    if (typeof payload?.expiresAt === 'number' && Date.now() >= payload.expiresAt) return;
    await self.registration.showNotification(title, {
      body, tag, icon: '/placeholder.svg', data: { url: path },
    });
  })());
});
