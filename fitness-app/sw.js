// Cache versioning: bump CACHE_NAME whenever a shipping change must invalidate
// old installs. fitness.html now uses network-first so users get fresh code
// when online; everything else (manifest, fonts) stays cache-first for speed.
const CACHE_NAME = 'fitness-v179-e809af6';
const ASSETS = [
  './fitness.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Space+Mono:wght@400;700&display=swap',
  // html2canvas, lazy-loaded by the summary Save / Share button. Precached so sharing works
  // with no signal (27 Sep 2026); until then it only ever came from the network. The page
  // loads it integrity-checked (CORS), and cache.add stores the CORS copy the check needs.
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  // The favicon, written out as a file by the deploy build (27 Sep 2026; it was the same PNG
  // inlined twice in fitness.html). Absent in a local preview, where the precache just skips it.
  './icon.png',
  // The Firebase SDK the page imports, so a new cache has it before the next online launch: the
  // sign-in gate only hides once these load. Same versions as the imports in fitness.html.
  'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js'
];
// Tailwind is compiled at deploy time and inlined into fitness.html (27 Sep 2026), so it now
// arrives with the app shell. The Play CDN script, and the no-cors precache it needed, are gone.
// Only these hosts are cached. Everything else cross-origin (Firestore, Firebase auth, the
// Sheets webhook) goes straight to the network: caching API responses risks serving stale
// data (26 Sep 2026). www.gstatic.com serves the version-pinned Firebase SDK, and cdnjs the
// version-pinned html2canvas, so both are safe to cache.
const CACHEABLE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      // The app itself is required: if it can't be fetched, the install fails and the old worker
      // and its cache stay. 'reload' skips the HTTP cache so an old copy can't be stored.
      // Everything else is optional.
      .then(cache => Promise.all(
        ASSETS.map(url => url === './fitness.html'
          ? cache.add(new Request(url, { cache: 'reload' }))
          : cache.add(url).catch(err => console.warn('SW cache skip:', url, err)))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch strategy:
//   - fitness.html  -> network-first (always fresh when online; cache fallback offline)
//   - whitelisted static hosts -> cache-first with background refresh
//   - anything else cross-origin -> not intercepted (straight to network)
// Network-first uses a short timeout so a flaky connection doesn't hang the app.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CACHEABLE_HOSTS.includes(url.hostname)) return;
  const isAppShell = sameOrigin && (url.pathname.endsWith('/fitness.html') || url.pathname.endsWith('/'));

  if (isAppShell) {
    // Network-first for the app shell. 3s timeout, then fall back to cache. If there is no
    // cached copy yet (first ever visit on a slow line), keep waiting on the network rather
    // than answering with nothing, which rendered a blank page.
    const net = fetch(e.request).then(response => {
      if (response && response.status === 200 && response.type !== 'opaque') {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
      }
      return response;
    });
    e.respondWith(
      Promise.race([
        net,
        new Promise((_, reject) => setTimeout(() => reject(new Error('net-timeout')), 3000))
      ])
        // A 404 or 5xx also falls back to the cached copy. Redirects pass through untouched.
        .then(response => response.ok || response.type === 'opaqueredirect'
          ? response
          : caches.match(e.request).then(cached => cached || response))
        .catch(() => caches.match(e.request).then(cached => cached || net))
    );
    return;
  }

  // Cache-first for everything else. Opaque responses are accepted for the whitelisted
  // hosts only (the Google Fonts stylesheet is requested no-cors, so it can arrive opaque),
  // never for same-origin files.
  e.respondWith(
    caches.match(e.request).then(cached => {
      const fetched = fetch(e.request).then(response => {
        const okOpaque = !sameOrigin && response && response.type === 'opaque';
        if (response && (response.status === 200 || okOpaque)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return response;
      }).catch(() => cached);
      return cached || fetched;
    })
  );
});

// GYM REST BUZZES (11 Oct 2026). fitness.html posts "10 seconds left" and "Rest over" through
// registration.showNotification (Android Chrome refuses page-level notifications); Garmin Connect
// forwards them, so the watch vibrates. Tapping one brings the app back to the front.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const win = list.find(c => c.url.includes('fitness.html'));
      return win ? win.focus() : self.clients.openWindow('./fitness.html');
    })
  );
});
