import type { ConfirmPaymentInput, PaymentEntry, PaymentReceipt, PaymentRecord, Payments } from '../types'
import { isPaymentEntry, isPaymentMethod, receiptMetadata, validatePaymentKey, validateReceiptFile } from './paymentRecords.ts'
import { isPayments } from './studio.ts'

const DATABASE = 'sella-payments'
// Compatibility only: the live API no longer accepts files. Keep old local backups readable.
type LegacyPaymentInput = ConfirmPaymentInput & { file?: File; keepReceipt?: boolean }
interface StoredPayment { id: string; memberId: number; month: string; value: PaymentEntry }
let connection: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  if (connection) return connection
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('O armazenamento de pagamentos não está disponível neste navegador.')); return }
    const request = indexedDB.open(DATABASE, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      const db = request.result
      if (blocked) { db.close(); return }
      if (!db.objectStoreNames.contains('payments')) db.createObjectStore('payments', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('receipts')) db.createObjectStore('receipts', { keyPath: 'id' })
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); connection = undefined }
      resolve(db)
    }
    request.onerror = () => reject(new Error('Não foi possível abrir os pagamentos salvos neste navegador.'))
    request.onblocked = () => { blocked = true; reject(new Error('Feche outras abas do sistema e tente carregar os pagamentos novamente.')) }
  }).catch(error => { connection = undefined; throw error })
  return connection
}
function writeError(error: DOMException | null) {
  return new Error(error?.name === 'QuotaExceededError' ? 'Não há espaço no navegador para salvar o comprovante. Libere espaço ou selecione um arquivo menor.' : 'Não foi possível salvar o pagamento. Nenhuma confirmação foi concluída. Tente novamente.')
}
export function readLegacyPayments(): Payments {
  let raw: string | null
  try { raw = localStorage.getItem('sella.payments.v2') }
  catch { throw new Error('Não foi possível acessar as confirmações anteriores neste navegador.') }
  if (!raw) return {}
  let parsed: unknown
  try { parsed = JSON.parse(raw) }
  catch { throw new Error('As confirmações anteriores não puderam ser lidas. Os dados originais foram preservados.') }
  if (!isPayments(parsed)) throw new Error('As confirmações anteriores não puderam ser lidas. Os dados originais foram preservados.')
  return parsed
}
export async function readStoredPayments(): Promise<Payments> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('payments', 'readonly')
    const request = tx.objectStore('payments').getAll()
    request.onerror = () => reject(new Error('Não foi possível carregar os pagamentos salvos.'))
    request.onsuccess = () => {
      try {
        const result: Payments = {}
        for (const item of request.result as StoredPayment[]) {
          validatePaymentKey(item.memberId, item.month)
          if (item.id !== `${item.month}:${item.memberId}` || !isPaymentEntry(item.value)) throw new Error('Um pagamento salvo não pôde ser lido. Os dados originais foram preservados.')
          result[item.month] ??= {}
          result[item.month][item.memberId] = item.value
        }
        resolve(result)
      } catch (error) { reject(error) }
    }
  })
}
export async function storePayment(input: LegacyPaymentInput): Promise<PaymentRecord> {
  validatePaymentKey(input.memberId, input.month)
  if (!isPaymentMethod(input.method)) throw new Error('Selecione o método de pagamento.')
  if (input.file && input.method !== 'pix') throw new Error('O comprovante é permitido somente para pagamentos via Pix.')
  const fileType = input.file ? await validateReceiptFile(input.file) : ''
  const uploaded = input.file ? receiptMetadata(input.file, fileType) : undefined
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['payments', 'receipts'], 'readwrite')
    const entries = tx.objectStore('payments')
    const receipts = tx.objectStore('receipts')
    let result: PaymentRecord
    let failure: Error | undefined
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(failure ?? writeError(tx.error))
    tx.onabort = () => reject(failure ?? writeError(tx.error))
    const id = `${input.month}:${input.memberId}`
    const previous = entries.get(id)
    previous.onsuccess = () => {
      try {
      const old = previous.result as StoredPayment | undefined
      const oldReceipt = old && typeof old.value === 'object' ? old.value.receipt : undefined
      const apply = (receipt?: PaymentReceipt) => {
        result = { paid: true, method: input.method, confirmedAt: old && typeof old.value === 'object' && old.value.paid ? old.value.confirmedAt : new Date().toISOString(), ...(receipt ? { receipt } : {}) }
        if (uploaded && input.file) receipts.put({ id: uploaded.id, blob: input.file })
        if (oldReceipt && oldReceipt.id !== receipt?.id) receipts.delete(oldReceipt.id)
        entries.put({ id, memberId: input.memberId, month: input.month, value: result } satisfies StoredPayment)
      }
      if (!uploaded && input.method === 'pix' && input.keepReceipt && oldReceipt) {
        const saved = receipts.get(oldReceipt.id)
        saved.onsuccess = () => {
          if (!saved.result?.blob) { failure = new Error('O comprovante anterior não foi encontrado. Anexe o arquivo novamente.'); tx.abort(); return }
          apply(oldReceipt)
        }
      } else apply(uploaded)
      } catch (err) { failure = err instanceof DOMException ? writeError(err) : err instanceof Error ? err : writeError(null); tx.abort() }
    }
  })
}
export async function unconfirmPayment(memberId: number, month: string): Promise<PaymentEntry> {
  validatePaymentKey(memberId, month)
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('payments', 'readwrite')
    const store = tx.objectStore('payments')
    const id = `${month}:${memberId}`
    let result: PaymentEntry = false
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(writeError(tx.error))
    tx.onabort = () => reject(writeError(tx.error))
    const previous = store.get(id)
    previous.onsuccess = () => {
      const old = previous.result as StoredPayment | undefined
      result = old && typeof old.value === 'object' ? { ...old.value, paid: false } : false
      // Retain the receipt so undoing a confirmation does not destroy its file.
      store.put({ id, memberId, month, value: result } satisfies StoredPayment)
    }
  })
}
export async function readReceipt(receipt: PaymentReceipt): Promise<Blob> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('receipts', 'readonly')
    const request = tx.objectStore('receipts').get(receipt.id)
    request.onerror = () => reject(new Error('Não foi possível abrir o comprovante. Tente novamente.'))
    request.onsuccess = () => {
      const blob = request.result?.blob
      if (!(blob instanceof Blob) || blob.size !== receipt.size) { reject(new Error('O comprovante não foi encontrado neste navegador.')); return }
      resolve(blob.slice(0, blob.size, receipt.type))
    }
  })
}
