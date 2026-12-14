export type Subscription = 'monthly' | 'quarterly' | 'yearly' | 'unknown'
export interface Member {
  version?: number
  id: number
  name: string
  tel: string
  email: string
  paymentDay: string
  subscription: Subscription
}
export interface Task { id: number; text: string; done: boolean; version?: number }
export interface StudioClass { id: string; title: string; start: string; end: string; notes: string; version?: number }
export type PaymentMethod = 'pix' | 'cash' | 'credit_card' | 'debit_card' | 'bank_transfer' | 'bank_slip'
export interface PaymentReceipt { id: string; name: string; type: string; size: number }
export interface PaymentRecord { paid: boolean; method: PaymentMethod; confirmedAt: string; receipt?: PaymentReceipt; version?: number }
export type PaymentEntry = boolean | PaymentRecord
export type Payments = Record<string, Record<string, PaymentEntry>>
export interface ConfirmPaymentInput { memberId: number; month: string; method: PaymentMethod }
export type PaymentStatus = 'Pago' | 'Atrasado' | 'Pendente' | 'Verificar plano'
