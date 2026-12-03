/*
  Lets Nudge open with no internet.

  It always asks GitHub for fresh copies first (skipping the browser's own
  10-minute cache), so after an update every file is the new one. If there's
  no connection, or it's very slow, it uses the copies saved on the phone.

  When you change files, bump CACHE below and the ?v= numbers in index.html.
*/
const CACHE = 'nudge-v5.18.1';
const V = '?v=5.18.1';
const FILES = [
  './',
  './index.html',
  './settings.js' + V,
  './core.js' + V,
  './pages/home.js' + V,
  './pages/stuck.js' + V,
  './pages/rest.js' + V,
  './pages/fuel.js' + V,
  './pages/meds.js' + V,
  './pages/health.js' + V,
  './pages/balance.js' + V,
  './pages/card.js' + V,
  './pages/more.js' + V,
  './pages/notes.js' + V,
  './pages/claude.js' + V,
  './pages/auto.js' + V,
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './fonts/ibm-plex-sans-latin-400-normal.woff2',
  './fonts/ibm-plex-sans-latin-500-normal.woff2',
  './fonts/ibm-plex-sans-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-500-normal.woff2',
];

// Save the whole new set at once, straight from GitHub (never from the browser cache).
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// Drop the copies from older versions.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Fresh from GitHub, checked against the server every time.
  const fromNetwork = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  });
  const fromCache = () => caches.open(CACHE)
    .then(c => c.match(req).then(hit => hit || c.match(req, { ignoreSearch: true })))
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));

  // Wait up to 4 seconds for the internet, then use the saved copy.
  const slow = new Promise(resolve => setTimeout(resolve, 4000)).then(fromCache);
  e.respondWith(
    Promise.race([fromNetwork.catch(fromCache), slow.then(hit => hit || fromNetwork)])
      .then(res => res || fromNetwork)
      .catch(() => fromCache().then(hit => hit || Response.error()))
  );
});
