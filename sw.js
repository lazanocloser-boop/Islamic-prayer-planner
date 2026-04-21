const CACHE = 'prayer-v1';
const SHELL = ['/', '/index.html', '/manifest.json'];

/* ── Install: cache app shell ── */
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

/* ── Activate: clear old caches ── */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

/* ── Generate crescent moon icon using OffscreenCanvas ── */
async function makeIconBlob(sz) {
  try {
    const c = new OffscreenCanvas(sz, sz);
    const g = c.getContext('2d');
    g.fillStyle = '#0C1320'; g.fillRect(0, 0, sz, sz);
    // Gold circle
    g.fillStyle = '#C9A455';
    g.beginPath(); g.arc(sz * .5, sz * .48, sz * .32, 0, Math.PI * 2); g.fill();
    // Dark cutout → crescent
    g.fillStyle = '#0C1320';
    g.beginPath(); g.arc(sz * .61, sz * .43, sz * .25, 0, Math.PI * 2); g.fill();
    // Star dot
    g.fillStyle = '#C9A455';
    g.beginPath(); g.arc(sz * .73, sz * .29, sz * .04, 0, Math.PI * 2); g.fill();
    return await c.convertToBlob({ type: 'image/png' });
  } catch {
    return new Blob([], { type: 'image/png' });
  }
}

/* ── Fetch: serve generated icons + cache-first for everything else ── */
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Intercept icon requests and serve generated ones
  if (url.pathname === '/icon-512.png' || url.pathname === '/icon-192.png' || url.pathname === '/icon-96.png') {
    const sz = url.pathname.includes('512') ? 512 : url.pathname.includes('192') ? 192 : 96;
    e.respondWith(
      makeIconBlob(sz).then(blob =>
        new Response(blob, {
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' }
        })
      )
    );
    return;
  }

  // Cache-first for everything else
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        if (res.ok && e.request.method === 'GET') {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      });
    }).catch(() => caches.match('/index.html'))
  );
});

/* ── Show notification (called from main thread via postMessage) ── */
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'NOTIFY') return;
  const { title, body, tag, vibrate, ri } = e.data;
  const opts = {
    body: body || '',
    icon: '/icon-192.png',
    badge: '/icon-96.png',
    tag: tag || 'prayer',
    vibrate: vibrate || [200, 100, 200],
    silent: false,
  };
  if (ri) opts.requireInteraction = true;
  e.waitUntil(self.registration.showNotification(title, opts));
});

/* ── Notification tap → open/focus the app ── */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      if (list.length) return list[0].focus();
      return clients.openWindow('/');
    })
  );
});
