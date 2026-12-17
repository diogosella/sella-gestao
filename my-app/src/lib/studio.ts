import type { Member, Payments, PaymentStatus, StudioClass, Task } from '../types'
import { isPaid, isPaymentEntry } from './paymentRecords.ts'
import { studioDay } from './studioTime.ts'

export const planLabels = { monthly: 'Mensal', quarterly: 'Trimestral', yearly: 'Anual', unknown: 'Não informado' }
export function monthKey(now = new Date()) { return studioDay(now).slice(0, 7) }
// Date picker cells and due dates represent calendar dates, independent of an instant.
export function localDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
export function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}
export function dateFromKey(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T12:00:00`)
  return Number.isFinite(date.getTime()) && localDate(date) === value ? date : null
}
export function dueDate(member: Pick<Member, 'paymentDay'>, month: string): Date | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null
  const [year, index] = month.split('-').map(Number)
  const day = Number(member.paymentDay)
  if (!year || index < 1 || index > 12 || !Number.isInteger(day) || day < 1 || day > 31) return null
  return new Date(year, index - 1, Math.min(day, new Date(year, index, 0).getDate()))
}
export function paymentStatus(member: Member, month: string, payments: Payments, now = new Date()): PaymentStatus {
  if (isPaid(payments[month]?.[member.id])) return 'Pago'
  const due = dueDate(member, month)
  if (member.subscription !== 'monthly' || !due) return 'Verificar plano'
  return localDate(due) < studioDay(now) ? 'Atrasado' : 'Pendente'
}
export function initials(name: string) { return name.trim().split(/\s+/).filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase() || 'AL' }
export function normalize(text: string) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim() }
export function matchesMember(member: Member, query: string) {
  const value = normalize(query)
  const digits = value.replace(/\D/g, '')
  return normalize(`${member.name} ${member.email} ${member.tel}`).includes(value) || (digits.length > 0 && !/[a-z]/.test(value) && member.tel.replace(/\D/g, '').includes(digits))
}
export function phone(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return value || 'Não informado'
}
export function parseMembers(value: unknown): Member[] {
  if (!Array.isArray(value)) throw new Error('Resposta inválida do servidor.')
  return value.map((row: unknown) => {
    if (!row || typeof row !== 'object' || !('id' in row) || !('name' in row) || typeof row.id !== 'number' || typeof row.name !== 'string') throw new Error('Resposta inválida do servidor.')
    const item = row as Record<string, unknown>
    const version = item.version
    return { id: row.id, name: row.name, tel: String(item.tel ?? ''), email: String(item.email ?? ''), paymentDay: String(item.paymentDay ?? ''), subscription: ['monthly', 'quarterly', 'yearly'].includes(String(item.subscription)) ? item.subscription as Member['subscription'] : 'unknown',
      ...(typeof version === 'number' && Number.isSafeInteger(version) && version > 0 ? { version } : {}),
    }
  })
}
export function isTasks(value: unknown): value is Task[] {
  return Array.isArray(value) && value.every(t => t && typeof t.id === 'number' && typeof t.text === 'string' && typeof t.done === 'boolean')
}
export function isClasses(value: unknown): value is StudioClass[] {
  return Array.isArray(value) && value.every(c => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.notes === 'string' && typeof c.start === 'string' && typeof c.end === 'string' && Number.isFinite(Date.parse(c.start)) && Date.parse(c.end) > Date.parse(c.start))
}
export function isPayments(value: unknown): value is Payments {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.entries(value).every(([key, entries]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(key) && entries && typeof entries === 'object' && !Array.isArray(entries) && Object.values(entries).every(isPaymentEntry))
}
