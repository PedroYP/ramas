const scope = self.registration.scope;
const prefix = 'ramas-shell:' + scope + ':';
const cacheName = prefix + '__REVISION__';
const urls = new Set((/* PRECACHE */ []).map(path => new URL(path, scope).href));
const shell = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })));
    // Allow an open installation to pick up the complete new shell on refresh.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const address = new URL(event.request.url);
  const isEntry = event.request.mode === 'navigate' &&
    (address.pathname === new URL(scope).pathname || address.pathname === new URL(shell).pathname);
  const key = isEntry ? shell : address.href;
  if (!urls.has(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    const cached = await cache.match(key);
    if (!cached) return fetch(event.request);
    // Static hosts such as Cloudflare Pages answer index.html with a redirect to the
    // folder. Chrome refuses a redirected response for a page load, so serve a copy.
    return cached.redirected
      ? new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers: cached.headers })
      : cached;
  }));
});
