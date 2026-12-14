import { useEffect, useState } from 'react'
import type { ConfirmPaymentInput, Payments } from '../types'
import { readLegacyPayments, readReceipt, readStoredPayments, storePayment, unconfirmPayment } from './paymentStore'

export function usePayments() {
  const [payments, setPayments] = useState<Payments>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    Promise.all([Promise.resolve().then(readLegacyPayments), readStoredPayments()]).then(([legacy, stored]) => {
      if (!active) return
      const merged = { ...legacy }
      for (const [month, records] of Object.entries(stored)) merged[month] = { ...legacy[month], ...records }
      setPayments(merged)
      setError('')
      setLoading(false)
    }).catch(err => {
      if (!active) return
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os pagamentos neste navegador.')
      setLoading(false)
    })
    return () => { active = false }
  }, [revision])
  function checkReady() {
    if (loading || error) throw new Error('Carregue os pagamentos salvos antes de fazer alterações.')
  }
  async function confirmPayment(input: ConfirmPaymentInput) {
    checkReady()
    const record = await storePayment(input)
    setPayments(prev => ({ ...prev, [input.month]: { ...prev[input.month], [input.memberId]: record } }))
  }
  async function undoPayment(memberId: number, month: string) {
    checkReady()
    const record = await unconfirmPayment(memberId, month)
    setPayments(prev => ({ ...prev, [month]: { ...prev[month], [memberId]: record } }))
  }
  function reloadPayments() { setLoading(true); setError(''); setRevision(v => v + 1) }
  return { payments, paymentsLoading: loading, paymentsError: error, confirmPayment, undoPayment, getPaymentReceipt: readReceipt, reloadPayments }
}
