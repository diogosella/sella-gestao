import { useEffect, useState } from 'react'
import { readLegacyPayments, readReceipt, readStoredPayments } from '../lib/paymentStore'
import type { PaymentReceipt } from '../types'

function hasLocalData() {
  try { return ['tasks', 'sella.classes.v1', 'sella.payments.v2'].some(key => { const value = localStorage.getItem(key); return value && value !== '[]' && value !== '{}' }) }
  catch { return true }
}
const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('Não foi possível ler um dos comprovantes antigos.'))
  reader.readAsDataURL(blob)
})
export default function LocalBackup() {
  const [visible, setVisible] = useState(hasLocalData)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (typeof indexedDB !== 'undefined' && indexedDB.databases) {
      void indexedDB.databases().then(databases => { if (databases.some(db => db.name === 'sella-payments')) setVisible(true) }).catch(() => {})
    }
  }, [])
  async function download() {
    setBusy(true); setError('')
    try {
      const stored = await readStoredPayments()
      const files: Record<string, { receipt: PaymentReceipt; data: string }> = {}
      for (const month of Object.values(stored)) for (const record of Object.values(month)) {
        if (typeof record === 'object' && record.receipt && !files[record.receipt.id]) files[record.receipt.id] = { receipt: record.receipt, data: await dataUrl(await readReceipt(record.receipt)) }
      }
      const result = { format: 'sella-local-backup-v1', exportedAt: new Date().toISOString(),
        tasks: JSON.parse(localStorage.getItem('tasks') || '[]'), classes: JSON.parse(localStorage.getItem('sella.classes.v1') || '[]'),
        legacyPayments: readLegacyPayments(), payments: stored, files }
      const url = URL.createObjectURL(new Blob([JSON.stringify(result)], { type: 'application/json' }))
      const link = document.createElement('a'); link.href = url; link.download = 'sella-dados-anteriores.json'; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível exportar os dados anteriores.') }
    finally { setBusy(false) }
  }
  if (!visible) return null
  return <aside className="local-backup" aria-label="Dados anteriores"><span>Há dados anteriores neste navegador. Eles foram preservados e não foram enviados automaticamente.</span><button className="text-link" onClick={() => { void download() }} disabled={busy}>{busy ? 'Preparando…' : 'Exportar cópia'}</button><button className="icon-button" aria-label="Ocultar aviso de dados anteriores" onClick={() => setVisible(false)}>×</button>{error && <p role="alert">{error}</p>}</aside>
}
