import { createContext, useContext } from 'react'
import type { ConfirmPaymentInput, Member, Payments, StudioClass, Task } from '../types'

interface StudioState {
  members: Member[]; loading: boolean; error: string; reload: () => void
  tasks: Task[]; addTask: (text: string) => Promise<void>; toggleTask: (task: Task) => Promise<void>; removeTask: (task: Task) => Promise<void>
  payments: Payments; paymentsLoading: boolean; paymentsError: string
  confirmPayment: (input: ConfirmPaymentInput) => Promise<void>
  undoPayment: (memberId: number, month: string) => Promise<void>
  reloadPayments: () => void
  classes: StudioClass[]; saveClass: (item: StudioClass) => Promise<void>; removeClass: (item: StudioClass) => Promise<void>
  busy: boolean
  storageError: string; notice: string; notify: (message: string) => void
}
export const StudioContext = createContext<StudioState | null>(null)
export function useStudio() {
  const state = useContext(StudioContext)
  if (!state) throw new Error('StudioProvider ausente')
  return state
}
