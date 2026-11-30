// Service worker: a small script the browser runs in the background, sitting
// between the page and the network. We use it to keep a copy of the app on
// the device, so it loads instantly and works with no internet at all.
//
// It must live in the project ROOT: a service worker only controls pages in
// its own folder and below.

// Bump the version if you ever need to throw away old caches completely.
// Cache names are prefixed because every project on your github.io domain shares one cache storage.
const CACHE = 'focus-timer-v1';

// The "app shell": every file needed to run offline. Paths are relative to this
// file, so they work at username.github.io/focus-timer/ as well as on localhost.
const APP_FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/styles.css',
  'js/app.js',
  'js/audio.js',
  'js/notifications.js',
  'js/settings.js',
  'js/stats.js',
  'js/storage.js',
  'js/timer.js',
  'js/ui.js',
  'icons/favicon.svg',
  'icons/icon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// 1. Install: download the app shell into the cache.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()), // take over without waiting for old tabs to close
  );
});

// 2. Activate: delete caches from older versions of this app (and only this app).
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('focus-timer-') && key !== CACHE).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

// 3. Fetch: "stale-while-revalidate".
//    Answer from the cache instantly (fast, and works offline), and at the same
//    time fetch a fresh copy for next time. So after you deploy an update,
//    visitors get it on their next visit.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isOwnFile = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!isOwnFile && !isFont) return; // anything else: let the browser handle it normally

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // ignoreSearch: "index.html?source=pwa" should still find "index.html".
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });

    const fresh = fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => undefined); // offline: no fresh copy this time

    if (cached) {
      event.waitUntil(fresh); // keep the worker alive until the background update finishes
      return cached;
    }
    const response = await fresh;
    if (response) return response;
    // Offline and never cached: for a page visit, fall back to the app itself.
    if (request.mode === 'navigate') return (await cache.match('index.html')) ?? Response.error();
    return Response.error();
  })());
});

// Clicking a "session complete" notification brings the app to the front.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length) return windows[0].focus();
    return self.clients.openWindow('./');
  })());
});
