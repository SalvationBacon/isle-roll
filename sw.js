// Bump this with VERSION in index.html on every change.
const CACHE = 'isleroll-v10';
const PREFIX = 'isleroll-';
const FILES = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&family=Inter:wght@400;600;700&display=swap';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

async function cacheFonts(cache) {
  const res = await fetch(FONT_CSS);
  if (!res.ok) return;
  const css = await res.clone().text();
  await cache.put(FONT_CSS, res);
  const urls = [...css.matchAll(/\/\* latin \*\/[^}]*?url\(([^)]+)\)/g)].map(m => m[1]);
  await Promise.all([...new Set(urls)].map(u => cache.add(u)));
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' skips the browser's HTTP cache, so an update never stores old files.
    await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await cacheFonts(cache).catch(() => {});  // the game still works with fallback fonts
  })());
  // No skipWaiting here: the page asks the player first.
});

self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // Other games share this origin, so only delete Isle Roll's own old caches.
    const old = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  const ours = url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
  if (!ours && !FONT_HOSTS.includes(url.hostname)) return;

  // "/" and "/index.html" are the same page. Other files here (such as a test copy) use the network.
  const path = ours ? './' + url.pathname.slice(scope.pathname.length) : null;
  const file = path === './' ? './index.html' : path;
  if (ours && !FILES.includes(file)) return;
  const key = ours ? new URL(file, scope).href : req.url;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) e.waitUntil(cache.put(key, res.clone()));
    return res;
  })());
});
