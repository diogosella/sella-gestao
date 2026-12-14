import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const compiled = await build({ entryPoints: ['src/lib/api.ts'], bundle: true, platform: 'node', format: 'cjs', write: false,
  define: { 'import.meta.env': '{}' } })
const file = new URL('../node_modules/.tmp/api-client.cjs', import.meta.url)
await mkdir(new URL('.', file), { recursive: true })
await writeFile(file, compiled.outputFiles[0].contents)
const { requestApi, writeApi, setCsrf } = createRequire(import.meta.url)(fileURLToPath(file))
const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })

test('repetir após falha usa a mesma chave; uma nova operação após sucesso recebe outra', async t => {
  const keys = []
  setCsrf('csrf-teste')
  t.after(() => setCsrf(null))
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    keys.push(init.headers.get('Idempotency-Key'))
    assert.equal(init.credentials, 'include')
    assert.equal(init.headers.get('X-CSRF-Token'), 'csrf-teste')
    return keys.length === 1 ? new Response(JSON.stringify({ error: 'Falha temporária.' }), { status: 503 }) : ok()
  })
  await assert.rejects(writeApi('/tasks', 'POST', { text: 'Teste' }), /Falha temporária/)
  await writeApi('/tasks', 'POST', { text: 'Teste' })
  await writeApi('/tasks', 'POST', { text: 'Teste' })
  assert.equal(keys[0], keys[1])
  assert.notEqual(keys[1], keys[2])
})
test('falha de transporte repete a requisição com a mesma identidade', async t => {
  const keys = []
  t.after(() => setCsrf(null))
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    keys.push(init.headers.get('Idempotency-Key'))
    if (keys.length === 1) throw new TypeError('Falha de rede')
    return ok()
  })
  await writeApi('/tasks', 'POST', { text: 'Teste' })
  assert.equal(keys.length, 2)
  assert.equal(keys[0], keys[1])
})
test('alterar dados ou trocar de sessão não reutiliza a operação anterior', async t => {
  const keys = []
  t.after(() => setCsrf(null))
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    keys.push(init.headers.get('Idempotency-Key'))
    return new Response(JSON.stringify({ error: 'Falha' }), { status: 503 })
  })
  await assert.rejects(writeApi('/tasks', 'POST', { text: 'Primeiro' }))
  await assert.rejects(writeApi('/tasks', 'POST', { text: 'Segundo' }))
  setCsrf(null)
  await assert.rejects(writeApi('/tasks', 'POST', { text: 'Primeiro' }))
  assert.equal(new Set(keys).size, 3)
})
test('login não é repetido automaticamente após falha de transporte', async t => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async () => { ++count; throw new TypeError('Falha') })
  await assert.rejects(writeApi('/auth/login', 'POST', { email: 'teste@teste.invalid', password: 'teste' }), /conectar/)
  assert.equal(count, 1)
})
test('checagem de sessão usa a API no mesmo domínio, sem token no navegador', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, '/api/auth/session')
    assert.equal(init.credentials, 'include')
    assert.equal(init.headers.has('Authorization'), false)
    return new Response(JSON.stringify({ user: null, csrf: null }), { status: 200 })
  })
  assert.deepEqual(await requestApi('/auth/session'), { user: null, csrf: null })
})
