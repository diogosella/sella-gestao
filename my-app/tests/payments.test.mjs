import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { fileSize, isPaid, isPaymentEntry, paymentDetails, validateReceiptFile, MAX_RECEIPT_SIZE } from '../src/lib/paymentRecords.ts'
import { readLegacyPayments, readReceipt, readStoredPayments, storePayment, unconfirmPayment } from '../src/lib/paymentStore.ts'
import { isPayments, paymentStatus } from '../src/lib/studio.ts'

const pdf = () => new File(['%PDF-1.4\ncomprovante de teste\n%%EOF'], 'pix.pdf', { type: 'application/pdf' })
const member = { id: 201, name: 'Aluno Teste', tel: '', email: '', paymentDay: '10', subscription: 'monthly' }

test('comprovantes aceitam PDF e imagens pelos bytes, extensão e tipo', async () => {
  assert.equal(await validateReceiptFile(pdf()), 'application/pdf')
  assert.equal(await validateReceiptFile(new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'pix.jpg', { type: 'image/jpeg' })), 'image/jpeg')
  assert.equal(await validateReceiptFile(new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'pix.png', { type: 'image/png' })), 'image/png')
  assert.equal(await validateReceiptFile(new File(['RIFF0000WEBP'], 'pix.webp', { type: 'image/webp' })), 'image/webp')
  await assert.rejects(validateReceiptFile(new File(['<svg/>'], 'pix.svg', { type: 'image/svg+xml' })), /PDF, JPG, PNG ou WEBP/)
  await assert.rejects(validateReceiptFile(new File(['not a pdf'], 'pix.pdf', { type: 'application/pdf' })), /válido/)
  await assert.rejects(validateReceiptFile(new File(['%PDF-1.4'], 'pix.png', { type: 'image/png' })), /válido/)
  await assert.rejects(validateReceiptFile(new File([], 'pix.pdf', { type: 'application/pdf' })), /vazio/)
  await assert.rejects(validateReceiptFile(new File([new Uint8Array(MAX_RECEIPT_SIZE + 1)], 'grande.pdf', { type: 'application/pdf' })), /10 MB/)
  assert.equal(fileSize(1024), '1 KB')
})

test('registros novos e antigos preservam o status por mês', () => {
  const record = { paid: true, method: 'pix', confirmedAt: '2026-12-12T10:00:00Z' }
  assert.equal(isPaymentEntry(true), true)
  assert.equal(isPaymentEntry(record), true)
  assert.equal(isPaymentEntry({ ...record, method: 'invalid' }), false)
  assert.equal(isPaymentEntry({ ...record, confirmedAt: 'invalid' }), false)
  assert.equal(isPaymentEntry({ ...record, method: 'cash', receipt: { id: 'a', name: 'pix.pdf', type: 'application/pdf', size: 100 } }), false)
  assert.equal(isPayments({ '2026-12': { 201: record } }), true)
  assert.equal(isPaid({ ...record, paid: false }), false)
  assert.equal(paymentDetails(true), null)
  assert.equal(paymentStatus(member, '2026-12', { '2026-12': { 201: record } }), 'Pago')
  assert.equal(paymentStatus(member, '2027-01', { '2026-12': { 201: record } }, new Date(2027, 0, 12)), 'Atrasado')
  assert.equal(paymentStatus(member, '2026-12', { '2026-12': { 201: { ...record, paid: false } } }, new Date(2026, 11, 12)), 'Atrasado')
})

test('pagamento e arquivo são persistidos juntos e podem ser consultados após nova leitura', async () => {
  const file = pdf()
  const record = await storePayment({ memberId: 201, month: '2026-12', method: 'pix', file })
  assert.equal(record.method, 'pix')
  assert.equal(record.paid, true)
  assert.equal(record.receipt.name, 'pix.pdf')
  const saved = await readStoredPayments()
  assert.deepEqual(saved['2026-12'][201], record)
  assert.equal(await (await readReceipt(record.receipt)).text(), await file.text())
  await unconfirmPayment(201, '2026-12')
  const undone = (await readStoredPayments())['2026-12'][201]
  assert.equal(isPaid(undone), false)
  assert.equal(await (await readReceipt(undone.receipt)).text(), await file.text())
  const restored = await storePayment({ memberId: 201, month: '2026-12', method: 'pix', keepReceipt: true })
  assert.equal(restored.receipt.id, record.receipt.id)
  const edited = await storePayment({ memberId: 201, month: '2026-12', method: 'cash' })
  assert.equal(edited.receipt, undefined)
  assert.equal(edited.confirmedAt, restored.confirmedAt)
  await assert.rejects(readReceipt(record.receipt), /não foi encontrado/)
})

test('Pix sem anexo e outros métodos são aceitos; arquivo em outro método é recusado', async () => {
  for (const [index, method] of ['pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'bank_slip'].entries()) {
    const record = await storePayment({ memberId: 220 + index, month: '2026-12', method })
    assert.equal(record.method, method)
    assert.equal(record.receipt, undefined)
  }
  await assert.rejects(storePayment({ memberId: 230, month: '2026-12', method: 'cash', file: pdf() }), /somente.*Pix/)
  await assert.rejects(storePayment({ memberId: 230, month: '2026-12', method: 'invalid' }), /método/)
  await assert.rejects(storePayment({ memberId: 230, month: '2026-13', method: 'pix' }), /referência/)
})

test('confirmações legadas continuam disponíveis e podem ser desfeitas sem apagar a chave antiga', async () => {
  const raw = JSON.stringify({ '2026-12': { 240: true } })
  globalThis.localStorage = { getItem: key => key === 'sella.payments.v2' ? raw : null }
  assert.equal(readLegacyPayments()['2026-12'][240], true)
  await unconfirmPayment(240, '2026-12')
  assert.equal((await readStoredPayments())['2026-12'][240], false)
  assert.equal(globalThis.localStorage.getItem('sella.payments.v2'), raw)
})

test('falha na transação não deixa confirmação ou arquivo parcialmente salvos', async () => {
  const original = IDBObjectStore.prototype.put
  try {
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'receipts') throw new DOMException('Quota atingida', 'QuotaExceededError')
      return original.apply(this, args)
    }
    await assert.rejects(storePayment({ memberId: 250, month: '2026-12', method: 'pix', file: pdf() }), /espaço/)
  } finally { IDBObjectStore.prototype.put = original }
  assert.equal((await readStoredPayments())['2026-12']?.[250], undefined)
})

test('falha ao substituir um comprovante mantém o pagamento e o arquivo anteriores', async () => {
  const previous = await storePayment({ memberId: 260, month: '2026-12', method: 'pix', file: pdf() })
  const original = IDBObjectStore.prototype.put
  try {
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'payments') throw new DOMException('Quota atingida', 'QuotaExceededError')
      return original.apply(this, args)
    }
    await assert.rejects(storePayment({ memberId: 260, month: '2026-12', method: 'pix', file: pdf() }), /espaço/)
  } finally { IDBObjectStore.prototype.put = original }
  assert.deepEqual((await readStoredPayments())['2026-12'][260], previous)
  assert.equal(await (await readReceipt(previous.receipt)).text(), await pdf().text())
})
