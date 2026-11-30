/*
  Lets Nudge open with no internet.
  It always tries the internet first, so a new index.html shows up the next
  time you open the app online. If there's no connection (or it's slow), it
  uses the copy saved on the phone.
*/
const CACHE = 'nudge-v5';
const FILES = [
  './',
  './index.html',
  './settings.js',
  './core.js',
  './pages/home.js',
  './pages/stuck.js',
  './pages/rest.js',
  './pages/fuel.js',
  './pages/health.js',
  './pages/balance.js',
  './pages/more.js',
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

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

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

  const fromNetwork = fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  });
  const fromCache = () => caches.match(req, { ignoreSearch: true })
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));

  // Wait up to 3 seconds for the internet, then fall back to the saved copy.
  const slow = new Promise(resolve => setTimeout(resolve, 3000)).then(fromCache);
  e.respondWith(
    Promise.race([fromNetwork.catch(fromCache), slow.then(hit => hit || fromNetwork)])
      .then(res => res || fromNetwork)
      .catch(() => fromCache().then(hit => hit || Response.error()))
  );
});
