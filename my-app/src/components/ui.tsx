import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import Icon from './Icon'
import type { IconName } from './Icon'
import { useStudio } from '../lib/StudioContext'
import { phone } from '../lib/studio'
import type { Member, PaymentStatus } from '../types'

export function PageHeader({ title, action }: { title: string; description?: string; action?: ReactNode }) {
  return action ? <div className="page-header" aria-label={`Ações de ${title}`}><div className="header-action">{action}</div></div> : null
}
export function EmptyState({ icon, title, description, action, compact = false }: { icon: IconName; title: string; description: string; action?: ReactNode; compact?: boolean }) {
  return <div className={`empty-state${compact ? ' compact' : ''}`}><span className="empty-icon"><Icon name={icon} size={25} /></span><h3>{title}</h3><p>{description}</p>{action}</div>
}
export function DataState({ children, includePayments = false }: { children: ReactNode; includePayments?: boolean }) {
  const { loading, error, reload, paymentsLoading, paymentsError, reloadPayments } = useStudio()
  if (loading) return <div className="loading-state" role="status"><span className="spinner" />Carregando alunos…</div>
  if (error) return <EmptyState icon="info" title="Não conseguimos carregar os alunos" description={error} action={<button className="button secondary" onClick={reload}><Icon name="refresh" size={16} />Tentar novamente</button>} />
  if (includePayments && paymentsLoading) return <div className="loading-state" role="status"><span className="spinner" />Carregando pagamentos…</div>
  if (includePayments && paymentsError) return <EmptyState icon="info" title="Não conseguimos carregar os pagamentos" description={paymentsError} action={<button className="button secondary" onClick={reloadPayments}><Icon name="refresh" size={16} />Tentar novamente</button>} />
  return children
}
export function MemberIdentity({ member, subtitle = true }: { member: Member; subtitle?: boolean }) {
  return <div className="member-identity"><div><strong>{member.name}</strong>{subtitle && <small>{phone(member.tel)}</small>}</div></div>
}
export function Badge({ status }: { status: PaymentStatus }) {
  const tone = status === 'Pago' ? 'green' : status === 'Atrasado' ? 'red' : status === 'Pendente' ? 'amber' : 'neutral'
  return <span className={`badge ${tone}`}><span />{status}</span>
}
export function SearchInput({ value, onChange, placeholder = 'Buscar por nome, telefone ou e-mail' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <div className="search-field"><Icon name="search" size={18} /><input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />{value && <button className="icon-button" onClick={() => onChange('')} aria-label="Limpar busca"><Icon name="close" size={15} /></button>}</div>
}
export function Modal({ title, children, onClose, wide = false, dismissible = true }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; dismissible?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { dialog?.close(); document.body.style.overflow = previous }
  }, [])
  return <dialog ref={ref} className={`modal${wide ? ' modal-wide' : ''}`} aria-labelledby={titleId} onCancel={e => { e.stopPropagation(); if (!dismissible) e.preventDefault(); else onClose() }} onClick={e => { if (dismissible && e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose() } }}><div className="modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" onClick={onClose} disabled={!dismissible} aria-label="Fechar janela"><Icon name="close" /></button></div>{children}</dialog>
}
