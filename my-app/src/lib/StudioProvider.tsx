import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { StudioContext } from './StudioContext'
import { requestApi, writeApi } from './api'
import type { ServerState } from './api'
import { parseMembers } from './studio'
import { paymentDetails } from './paymentRecords'
import type { ConfirmPaymentInput, PaymentRecord, StudioClass, Task } from '../types'
import LocalBackup from '../components/LocalBackup'

const empty: ServerState = { members: [], tasks: [], classes: [], payments: {} }
export function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ServerState>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, notify] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const sequence = useRef(0)
  const invalidate = useCallback(() => { ++sequence.current }, [])
  const load = useCallback(async () => {
    if (active.current) return
    const version = ++sequence.current
    try {
      const data = await requestApi<ServerState>('/state')
      if (version === sequence.current) { setState({ ...data, members: parseMembers(data.members) }); setError('') }
    } catch (err) { if (version === sequence.current) setError(err instanceof Error ? err.message : 'Não foi possível carregar os dados.') }
    finally { if (version === sequence.current) setLoading(false) }
  }, [])
  useEffect(() => {
    void load()
    const onFocus = () => { if (document.visibilityState === 'visible') void load() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => { invalidate(); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus) }
  }, [load, invalidate])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 4500)
    return () => clearTimeout(timer)
  }, [notice])
  async function run<T>(operation: () => Promise<T>, apply: (result: T) => void) {
    if (active.current) throw new Error('Aguarde a gravação em andamento.')
    if (loading || error) throw new Error('Atualize os dados antes de fazer alterações.')
    active.current = true; setBusy(true); ++sequence.current
    try { const result = await operation(); apply(result) }
    finally { active.current = false; setBusy(false) }
  }
  async function addTask(text: string) {
    await run(() => writeApi<Task>('/tasks', 'POST', { text }), item => setState(prev => ({ ...prev, tasks: [...prev.tasks, item] })))
  }
  async function toggleTask(task: Task) {
    await run(() => writeApi<Task>('/tasks/' + task.id, 'PATCH', { done: !task.done, version: task.version }),
      item => setState(prev => ({ ...prev, tasks: prev.tasks.map(t => t.id === item.id ? item : t) })))
  }
  async function removeTask(task: Task) {
    await run(() => writeApi('/tasks/' + task.id, 'DELETE', { version: task.version }),
      () => setState(prev => ({ ...prev, tasks: prev.tasks.filter(t => t.id !== task.id) })))
  }
  async function saveClass(item: StudioClass) {
    await run(() => writeApi<StudioClass>('/classes/' + item.id, 'PUT', { ...item, version: item.version ?? 0 }),
      saved => setState(prev => ({ ...prev, classes: [...prev.classes.filter(c => c.id !== saved.id), saved] })))
  }
  async function removeClass(item: StudioClass) {
    await run(() => writeApi('/classes/' + item.id, 'DELETE', { version: item.version }),
      () => setState(prev => ({ ...prev, classes: prev.classes.filter(c => c.id !== item.id) })))
  }
  async function confirmPayment(input: ConfirmPaymentInput) {
    const data = { method: input.method, version: paymentDetails(state.payments[input.month]?.[input.memberId])?.version ?? 0 }
    await run(() => writeApi<PaymentRecord>(`/payments/${input.memberId}/${input.month}`, 'POST', data),
      record => setState(prev => ({ ...prev, payments: { ...prev.payments, [input.month]: { ...prev.payments[input.month], [input.memberId]: record } } })))
  }
  async function undoPayment(memberId: number, month: string) {
    await run(() => writeApi<PaymentRecord>(`/payments/${memberId}/${month}/undo`, 'POST', { version: paymentDetails(state.payments[month]?.[memberId])?.version ?? 0 }),
      record => setState(prev => ({ ...prev, payments: { ...prev.payments, [month]: { ...prev.payments[month], [memberId]: record } } })))
  }
  function reload() { setLoading(true); void load() }
  return <StudioContext.Provider value={{ ...state, loading, error, reload, addTask, toggleTask, removeTask,
    saveClass, removeClass, busy, paymentsLoading: loading, paymentsError: error, confirmPayment, undoPayment,
    reloadPayments: reload, storageError: '', notice, notify }}>
    <LocalBackup />{error && <div className="storage-alert" role="alert">{error} <button className="text-link" onClick={reload}>Atualizar dados</button></div>}{children}
    <div className="toast-region" role="status" aria-live="polite">{notice && <div className="toast"><span className="toast-check">✓</span>{notice}<button className="icon-button" aria-label="Fechar aviso" onClick={() => notify('')}>×</button></div>}</div>
  </StudioContext.Provider>
}
