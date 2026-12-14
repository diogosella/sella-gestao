import { parseMembers } from './studio'
import type { PaymentRecord, StudioClass, Task } from '../types'

export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
let csrf = ''
const pending = new Map<string, string>()
export function setCsrf(value: string | null) { csrf = value || ''; if (!value) pending.clear() }
export async function requestApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  let operation = ''
  headers.set('X-Sella-Request', '1')
  if (options.method && options.method !== 'GET') {
    headers.set('X-CSRF-Token', csrf)
    if (!path.startsWith('/auth/')) {
      const body = options.body instanceof FormData
        ? JSON.stringify([...options.body.entries()].map(([key, value]) => [key, typeof value === 'string' ? value : [value.name, value.size, value.lastModified]]))
        : String(options.body || '')
      operation = JSON.stringify([path, options.method, body])
      if (!pending.has(operation)) pending.set(operation, crypto.randomUUID())
      headers.set('Idempotency-Key', pending.get(operation)!)
    }
    if (typeof options.body === 'string') headers.set('Content-Type', 'application/json')
  }
  const init = { ...options, headers, credentials: 'include' as const, signal: options.signal || AbortSignal.timeout(30000) }
  let response: Response
  try {
    try { response = await fetch(API_URL + path, init) }
    catch (error) {
      if (path.startsWith('/auth/') || init.signal.aborted || !(error instanceof TypeError)) throw error
      response = await fetch(API_URL + path, init)
    }
  } catch { throw new Error('Não foi possível conectar ao servidor. Seus dados foram preservados. Tente novamente.') }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('sella:unauthorized'))
    const data = await response.json().catch(() => ({}))
    throw new Error(typeof data.error === 'string' ? data.error : 'Não foi possível concluir a operação.')
  }
  const result = await response.json() as T
  if (operation && pending.get(operation) === headers.get('Idempotency-Key')) pending.delete(operation)
  return result
}
export async function getMembers(signal: AbortSignal) { return parseMembers(await requestApi('/members', { signal })) }
export async function createMember(data: FormData) { await requestApi('/create', { method: 'POST', body: data }) }
export function writeApi<T>(path: string, method: string, data: unknown) {
  return requestApi<T>(path, { method, body: JSON.stringify(data) })
}
export interface ServerState {
  members: ReturnType<typeof parseMembers>; tasks: Task[]; classes: StudioClass[]
  payments: Record<string, Record<string, PaymentRecord>>
}
