// Only public branding and the offline notice belong in this cache.
const CACHE_PREFIX = 'sella-offline-'
const CACHE_NAME = `${CACHE_PREFIX}__SELLA_VERSION__`
const OFFLINE_URL = '/offline.html'
const PUBLIC_FILES = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-180.png', '/fonts/dm-sans-latin.woff2']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PUBLIC_FILES.map(url => new Request(url, { cache: 'reload', credentials: 'omit' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return

  // Never cache documents, API responses, receipts or arbitrary requested assets.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME)
      return await cache.match(OFFLINE_URL) ?? new Response('Sem conexão. Conecte-se à internet e tente novamente.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
    }))
  } else if (!url.search && PUBLIC_FILES.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => await cache.match(url.pathname) ?? fetch(request)))
  }
})
