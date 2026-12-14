import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import sharp from 'sharp'

const source = await readFile(new URL('../pwa/sw.js', import.meta.url), 'utf8')
function worker({ network = async () => new Response('rede'), cached = new Response('offline') } = {}) {
  const handlers = {}, deleted = [], added = [], matches = []
  let claimed = false
  const cache = {
    async addAll(requests) { added.push(...requests) },
    async match(key) { matches.push(key); return cached },
  }
  runInNewContext(source.replace('__SELLA_VERSION__', 'nova'), {
    self: { location: { origin: 'https://sella.test' }, clients: { async claim() { claimed = true } }, addEventListener(type, callback) { handlers[type] = callback } },
    caches: { async open() { return cache }, async keys() { return ['sella-offline-antiga', 'sella-offline-nova', 'outro-aplicativo'] }, async delete(name) { deleted.push(name) } },
    fetch: network, URL, Response,
    Request: class extends Request { constructor(url, options) { super(new URL(url, 'https://sella.test'), options) } },
  })
  return { handlers, deleted, added, matches, claimed: () => claimed }
}
function fetchEvent(instance, path, overrides = {}) {
  let response
  instance.handlers.fetch({
    request: { url: new URL(path, 'https://sella.test').href, method: 'GET', mode: 'cors', ...overrides },
    respondWith(value) { response = value },
  })
  return response
}

test('PWA: pré-cache é restrito à orientação offline e à identidade visual pública', async () => {
  const instance = worker()
  let done
  instance.handlers.install({ waitUntil(promise) { done = promise } })
  await done
  assert.deepEqual(instance.added.map(request => new URL(request.url).pathname), [
    '/offline.html', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-180.png', '/fonts/dm-sans-latin.woff2',
  ])
  assert.ok(instance.added.every(request => request.credentials === 'omit' && request.cache === 'reload'))
})

test('PWA: sessão, API, comprovantes, outros domínios e gravações não são interceptados', () => {
  const instance = worker()
  for (const path of ['/api', '/api/auth/session', '/api/state', '/api/receipts/comprovante', '/icons/icon-192.png?privado=1', 'https://supabase.test/storage/v1/object/private/arquivo.pdf']) {
    assert.equal(fetchEvent(instance, path), undefined, path)
  }
  assert.equal(fetchEvent(instance, '/api/state', { mode: 'navigate' }), undefined)
  assert.equal(fetchEvent(instance, '/members', { method: 'POST' }), undefined)
  assert.equal(fetchEvent(instance, '/assets/aplicacao.js'), undefined)
})

test('PWA: navegação consulta a rede e só apresenta a tela offline em falha de conexão', async () => {
  const online = worker()
  assert.equal(await (await fetchEvent(online, '/members', { mode: 'navigate' })).text(), 'rede')
  assert.equal(online.matches.length, 0)
  const offline = worker({ network: async () => { throw new TypeError('offline') } })
  assert.equal(await (await fetchEvent(offline, '/agenda?class=privada', { mode: 'navigate' })).text(), 'offline')
  assert.deepEqual(offline.matches, ['/offline.html'])
  const serverError = worker({ network: async () => new Response('erro', { status: 503 }) })
  assert.equal((await fetchEvent(serverError, '/', { mode: 'navigate' })).status, 503)
  assert.equal(serverError.matches.length, 0, 'erro do servidor não deve ser disfarçado como falta de internet')
})

test('PWA: falha sem cache mantém uma resposta explícita e a marca pública funciona offline', async () => {
  const empty = worker({ network: async () => { throw new TypeError('offline') }, cached: undefined })
  // Passing null explicitly represents a cache with no matching response.
  const missing = worker({ network: async () => { throw new TypeError('offline') }, cached: null })
  assert.equal((await fetchEvent(missing, '/', { mode: 'navigate' })).status, 503)
  assert.ok(await fetchEvent(empty, '/icons/icon-192.png'))
})

test('PWA: ativação limpa apenas versões próprias e não força atualização de janelas abertas', async () => {
  const instance = worker()
  let done
  instance.handlers.activate({ waitUntil(promise) { done = promise } })
  await done
  assert.deepEqual(instance.deleted, ['sella-offline-antiga'])
  assert.equal(instance.claimed(), true)
  assert.ok(!source.includes('skipWaiting('))
})

test('PWA: manifesto, ícones e tela offline têm identidade e idioma corretos', async () => {
  const manifest = JSON.parse(await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
  assert.equal(manifest.lang, 'pt-BR')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.id, '/')
  assert.equal(manifest.theme_color, '#350956')
  for (const icon of manifest.icons) {
    const { width, height } = await sharp(await readFile(new URL('../public' + icon.src, import.meta.url))).metadata()
    assert.equal(icon.sizes, width + 'x' + height)
    assert.ok(width >= 192)
  }
  const apple = await sharp(await readFile(new URL('../public/icons/icon-180.png', import.meta.url))).metadata()
  assert.equal(apple.width, 180)
  const offline = await readFile(new URL('../public/offline.html', import.meta.url), 'utf8')
  assert.ok(offline.includes('lang="pt-BR"'))
  assert.ok(offline.includes('não registra alterações offline'))
  assert.ok(!offline.includes('<script'))
})
