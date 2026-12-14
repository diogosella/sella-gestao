import type { PaymentEntry, PaymentMethod, PaymentReceipt, PaymentRecord } from '../types'

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  pix: 'Pix', cash: 'Dinheiro', credit_card: 'Cartão de crédito', debit_card: 'Cartão de débito', bank_transfer: 'Transferência bancária', bank_slip: 'Boleto',
}
export const MAX_RECEIPT_SIZE = 10 * 1024 * 1024
export const RECEIPT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp'
export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && Object.hasOwn(paymentMethodLabels, value)
}
export function isPaid(entry: PaymentEntry | undefined): boolean { return typeof entry === 'boolean' ? entry : entry?.paid === true }
export function paymentDetails(entry: PaymentEntry | undefined): PaymentRecord | null { return entry && typeof entry === 'object' ? entry : null }
export function isPaymentReceipt(value: unknown): value is PaymentReceipt {
  if (!value || typeof value !== 'object') return false
  const r = value as Record<string, unknown>
  return typeof r.id === 'string' && r.id.length > 0 && typeof r.name === 'string' && r.name.length > 0 && ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(String(r.type)) && typeof r.size === 'number' && r.size > 0 && r.size <= MAX_RECEIPT_SIZE
}
export function isPaymentEntry(value: unknown): value is PaymentEntry {
  if (typeof value === 'boolean') return true
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.paid === 'boolean' && isPaymentMethod(record.method) && typeof record.confirmedAt === 'string' && Number.isFinite(Date.parse(record.confirmedAt)) && (record.receipt === undefined || (record.method === 'pix' && isPaymentReceipt(record.receipt)))
}
export function validatePaymentKey(memberId: number, month: string) {
  if (!Number.isSafeInteger(memberId) || memberId < 1 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Aluno ou mês de referência inválido.')
}
export async function validateReceiptFile(file: File): Promise<string> {
  if (file.size === 0) throw new Error('O arquivo está vazio. Selecione outro comprovante.')
  if (file.size > MAX_RECEIPT_SIZE) throw new Error('O comprovante deve ter no máximo 10 MB.')
  let header: Uint8Array
  try { header = new Uint8Array(await file.slice(0, 12).arrayBuffer()) }
  catch { throw new Error('Não foi possível ler o comprovante. Selecione o arquivo novamente.') }
  const starts = (bytes: number[]) => bytes.every((byte, i) => header[i] === byte)
  let type = ''
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) type = 'application/pdf'
  else if (starts([0xff, 0xd8, 0xff])) type = 'image/jpeg'
  else if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) type = 'image/png'
  else if (starts([0x52, 0x49, 0x46, 0x46]) && header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50) type = 'image/webp'
  const extension = file.name.split('.').pop()?.toLowerCase()
  const extensions: Record<string, string[]> = { 'application/pdf': ['pdf'], 'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/webp': ['webp'] }
  if (!type || !extension || !extensions[type].includes(extension) || (file.type && file.type !== type)) throw new Error('Selecione um comprovante em PDF, JPG, PNG ou WEBP válido.')
  return type
}
export function receiptMetadata(file: File, type: string): PaymentReceipt {
  const name = Array.from(file.name).map(character => character === '/' || character === '\\' || character.charCodeAt(0) < 32 ? '_' : character).join('').slice(0, 180)
  return { id: crypto.randomUUID(), name, type, size: file.size }
}
export function fileSize(size: number) { return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB` }
