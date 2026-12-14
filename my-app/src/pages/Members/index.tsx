import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import { DataState, EmptyState, MemberIdentity, Modal, PageHeader, SearchInput } from '../../components/ui'
import { useStudio } from '../../lib/StudioContext'
import { matchesMember, phone, planLabels } from '../../lib/studio'
import type { Member } from '../../types'

export default function Members() {
  const { members } = useStudio()
  const [query, setQuery] = useState('')
  const [plan, setPlan] = useState('all')
  const [selected, setSelected] = useState<Member | null>(null)
  const filtered = members.filter(m => matchesMember(m, query) && (plan === 'all' || m.subscription === plan))
  return <>
    <PageHeader title="Alunos" description="Consulte os dados de contato e os planos dos alunos." action={<Link className="button primary" to="/create"><Icon name="plus" size={18} />Novo aluno</Link>} />
    <section className="surface table-surface"><div className="table-toolbar"><SearchInput value={query} onChange={setQuery} /><label className="filter-select"><span>Plano</span><select value={plan} onChange={e => setPlan(e.target.value)} aria-label="Filtrar por plano"><option value="all">Todos os planos</option><option value="monthly">Mensal</option><option value="quarterly">Trimestral</option><option value="yearly">Anual</option><option value="unknown">Não informado</option></select></label></div>
      <DataState>{!members.length ? <EmptyState icon="users" title="Nenhum aluno cadastrado" description="Cadastre os dados de contato e o plano para começar." action={<Link className="button primary" to="/create"><Icon name="plus" size={17} />Cadastrar primeiro aluno</Link>} /> : !filtered.length ? <EmptyState icon="search" title="Nenhum aluno encontrado" description="Tente outro nome, telefone ou plano." action={<button className="button secondary" onClick={() => { setQuery(''); setPlan('all') }}>Limpar filtros</button>} /> : <><div className="table-scroll"><table><caption className="sr-only">Alunos cadastrados no estúdio</caption><thead><tr><th scope="col">Aluno</th><th scope="col">Contato</th><th scope="col">Plano</th><th scope="col">Dia de pagamento</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead><tbody>{filtered.map(m => <tr key={m.id}><td><MemberIdentity member={m} subtitle={false} /></td><td><div className="contact-cell"><span>{phone(m.tel)}</span><a href={`mailto:${m.email}`}>{m.email}</a></div></td><td><span className="plan-tag">{planLabels[m.subscription]}</span></td><td>Dia {m.paymentDay || '—'}</td><td className="row-action"><button className="text-link" onClick={() => setSelected(m)} aria-label={`Ver detalhes de ${m.name}`}>Ver aluno<Icon name="chevron" size={15} /></button></td></tr>)}</tbody></table></div><div className="table-footer"><span>{filtered.length} de {members.length} {members.length === 1 ? 'aluno' : 'alunos'}</span><span>Cadastro de alunos</span></div></>}</DataState>
    </section>
    {selected && <Modal title="Ficha do aluno" onClose={() => setSelected(null)}><div className="member-profile"><MemberIdentity member={selected} subtitle={false} /><span className="plan-tag">{planLabels[selected.subscription]}</span></div><dl className="detail-list"><div><dt>Telefone</dt><dd><a href={`tel:${selected.tel.replace(/[^+\d]/g, '')}`}>{phone(selected.tel)}</a></dd></div><div><dt>E-mail</dt><dd><a href={`mailto:${selected.email}`}>{selected.email || 'Não informado'}</a></dd></div><div><dt>Periodicidade do pagamento</dt><dd>{planLabels[selected.subscription]}</dd></div><div><dt>Dia de pagamento</dt><dd>Dia {selected.paymentDay || 'não informado'}</dd></div></dl><div className="modal-footer"><button className="button secondary" onClick={() => setSelected(null)}>Fechar</button><Link to="/payments" className="button primary">Ver pagamentos<Icon name="arrow" size={16} /></Link></div></Modal>}
  </>
}
