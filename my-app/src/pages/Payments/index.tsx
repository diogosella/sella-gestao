import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Icon from '../../components/Icon'
import { MonthPicker } from '../../components/DateControls'
import { Badge, DataState, EmptyState, MemberIdentity, PageHeader, SearchInput } from '../../components/ui'
import { useStudio } from '../../lib/StudioContext'
import { dueDate, matchesMember, monthKey, paymentStatus, planLabels } from '../../lib/studio'
import type { Member, PaymentStatus } from '../../types'
import PaymentDialog from '../../components/PaymentDialog'
import { paymentDetails, paymentMethodLabels } from '../../lib/paymentRecords'

const statuses: (PaymentStatus | 'Todos')[] = ['Todos', 'Atrasado', 'Pendente', 'Pago', 'Verificar plano']
export default function Payments() {
  const { members, payments } = useStudio()
  const [params, setParams] = useSearchParams()
  const status = statuses.includes(params.get('status') as PaymentStatus) ? params.get('status')! : 'Todos'
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<{member: Member; month: string} | null>(null)
  const [month, setMonth] = useState(monthKey())
  const filtered = members.filter(m => matchesMember(m, query) && (status === 'Todos' || paymentStatus(m, month, payments) === status))
  const counts = Object.fromEntries(statuses.map(s => [s, s === 'Todos' ? members.length : members.filter(m => paymentStatus(m, month, payments) === s).length]))
  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return <>
    <PageHeader title="Pagamentos" action={<MonthPicker value={month} onChange={setMonth} />} />
    <div className="payment-context"><Icon name="info" size={17} /><p>Confirmações e métodos de pagamento ficam salvos no sistema. Planos trimestrais e anuais precisam de conferência manual.</p></div>
    <section className="surface table-surface"><div className="payment-tabs" role="group" aria-label="Filtrar pagamentos por situação">{statuses.map(s => <button key={s} className={status === s ? 'filter-tab selected' : 'filter-tab'} aria-pressed={status === s} onClick={() => { const next = new URLSearchParams(params); if (s === 'Todos') next.delete('status'); else next.set('status', s); setParams(next, { replace: true }) }}>{s}<span>{counts[s]}</span></button>)}</div><div className="table-toolbar"><SearchInput value={query} onChange={setQuery} /><span className="reference-label">Referência: <strong>{monthLabel}</strong></span></div>
      <DataState includePayments>{!members.length ? <EmptyState icon="wallet" title="Nenhum aluno cadastrado" description="Cadastre o primeiro aluno e acompanhe as confirmações por mês." action={<Link className="button primary" to="/create"><Icon name="plus" size={17} />Cadastrar aluno</Link>} /> : !filtered.length ? <EmptyState icon="search" title="Nenhum pagamento nesta seleção" description="Experimente outro filtro ou termo de busca." action={<button className="button secondary" onClick={() => { setQuery(''); setParams({}, { replace: true }) }}>Limpar filtros</button>} /> : <><div className="table-scroll"><table><caption className="sr-only">Pagamentos de {monthLabel}</caption><thead><tr><th scope="col">Aluno</th><th scope="col">Plano</th><th scope="col">Método</th><th scope="col">Vencimento</th><th scope="col">Situação</th><th scope="col" className="row-action">Pagamento</th></tr></thead><tbody>{filtered.map(m => {
        const current = paymentStatus(m, month, payments)
        const date = m.subscription === 'monthly' ? dueDate(m, month) : null
        const details = paymentDetails(payments[month]?.[m.id])
        return <tr key={m.id}><td><MemberIdentity member={m} /></td><td><span className="plan-tag">{planLabels[m.subscription]}</span></td><td><div className="payment-method-cell"><span>{current === 'Pago' ? details ? paymentMethodLabels[details.method] : 'Não informado' : '—'}</span></div></td><td>{date ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : <span className="muted">Conferir plano</span>}</td><td><Badge status={current} /></td><td className="row-action"><button className={'button small ' + (current === 'Pago' ? 'quiet' : 'secondary')} aria-label={(current === 'Pago' ? 'Ver pagamento de ' : 'Confirmar pagamento de ') + m.name + ' em ' + monthLabel} onClick={() => setSelected({ member: m, month })}>{current === 'Pago' ? 'Ver pagamento' : <><Icon name="check" size={15} />Confirmar</>}</button></td></tr>
      })}</tbody></table></div><div className="table-footer"><span>{filtered.length} {filtered.length === 1 ? 'registro' : 'registros'}</span><span>Confirmação manual de recebimento</span></div></>}</DataState>
    </section>
    {selected && <PaymentDialog key={selected.month + selected.member.id} member={selected.member} month={selected.month} entry={payments[selected.month]?.[selected.member.id]} onClose={() => setSelected(null)} />}
  </>
}
