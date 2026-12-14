import test from 'node:test'
import assert from 'node:assert/strict'
import { readLoginEmail, saveLoginEmail } from '../src/lib/loginPreferences.ts'

function storage(t, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true })
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage })
}

test('lembrar login guarda somente o e-mail e desmarcar remove a preferência', t => {
  const records = new Map()
  storage(t, {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  })
  assert.equal(readLoginEmail(), '')
  saveLoginEmail(' admin@teste.invalid ', true)
  assert.equal(readLoginEmail(), 'admin@teste.invalid')
  assert.deepEqual([...records], [['sella.login.email', 'admin@teste.invalid']])
  saveLoginEmail('admin@teste.invalid', false)
  assert.equal(readLoginEmail(), '')
  assert.equal(records.size, 0)
})

test('preferência inválida ou armazenamento indisponível não impede o login', t => {
  storage(t, {
    getItem: () => '{invalido}',
    setItem: () => { throw new Error('bloqueado') },
    removeItem: () => { throw new Error('bloqueado') },
  })
  assert.equal(readLoginEmail(), '')
  assert.doesNotThrow(() => saveLoginEmail('admin@teste.invalid', true))
  assert.doesNotThrow(() => saveLoginEmail('admin@teste.invalid', false))
})
