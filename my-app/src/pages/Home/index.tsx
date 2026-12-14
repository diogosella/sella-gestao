import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import WeekStrip from '../../components/WeekStrip'
import { Badge, DataState, EmptyState, MemberIdentity } from '../../components/ui'
import { useStudio } from '../../lib/StudioContext'
import { dateFromKey, dueDate, localDate, monthKey, paymentStatus, startOfWeek } from '../../lib/studio'
import type { Task } from '../../types'

export default function Home() {
  const { members, tasks, addTask: createTask, toggleTask, removeTask, busy, loading, error, payments, classes, notify } = useStudio()
  const [taskError, setTaskError] = useState('')
  const [text, setText] = useState('')
  const [showCompleted, setShowCompleted] = useState(false)
  const [selectedDay, setSelectedDay] = useState(() => localDate())
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const month = monthKey()
  const unpaid = members.filter(m => m.subscription === 'monthly' && paymentStatus(m, month, payments) !== 'Pago').sort((a, b) => Number(a.paymentDay) - Number(b.paymentDay))
  const late = unpaid.filter(m => paymentStatus(m, month, payments) === 'Atrasado').length
  const dayClasses = classes.filter(c => localDate(new Date(c.start)) === selectedDay).sort((a, b) => a.start.localeCompare(b.start))
  const openTasks = tasks.filter(t => !t.done)
  const completed = tasks.length - openTasks.length
  const displayedDate = dateFromKey(selectedDay)!
  const period = new Date(month + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long' })
  function shiftWeek(amount: number) {
    const next = new Date(weekStart)
    next.setDate(next.getDate() + amount * 7)
    setWeekStart(next)
    setSelectedDay(localDate(next))
  }
  async function addTask(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setTaskError('')
    try { await createTask(text.trim()); setText(''); notify('Tarefa adicionada.') }
    catch (err) { setTaskError(err instanceof Error ? err.message : 'Não foi possível adicionar a tarefa.') }
  }
  async function updateTask(task: Task, remove = false) {
    setTaskError('')
    try { if (remove) { await removeTask(task); notify('Tarefa excluída.') } else await toggleTask(task) }
    catch (err) { setTaskError(err instanceof Error ? err.message : 'Não foi possível salvar a tarefa.') }
  }
  return <div className="dashboard-grid">
    <section className="surface today-surface">
      <div className="section-heading"><h2>{selectedDay === localDate() ? 'Aulas de hoje' : 'Aulas do dia'}</h2><div className="week-navigation"><button className="icon-button" aria-label="Semana anterior" onClick={() => shiftWeek(-1)}><Icon name="back" size={16} /></button><button className="icon-button" aria-label="Próxima semana" onClick={() => shiftWeek(1)}><Icon name="arrow" size={16} /></button></div></div>
      <WeekStrip start={weekStart} selected={selectedDay} onSelect={setSelectedDay} />
      <div className="day-caption"><span>{displayedDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</span><span>{dayClasses.length} {dayClasses.length === 1 ? 'aula' : 'aulas'}</span></div>
      {dayClasses.length ? <div className="today-classes">{dayClasses.map(c => <Link className="class-preview" to={'/agenda?date=' + selectedDay + '&class=' + encodeURIComponent(c.id)} key={c.id}><span className="class-symbol"><Icon name="calendar" size={19} /></span><div><strong>{c.title}</strong><small><Icon name="clock" size={12} />{new Date(c.start).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} – {new Date(c.end).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div><span className="class-open"><Icon name="chevron" size={17} /></span></Link>)}</div> : <EmptyState compact icon="calendar" title="Nenhuma aula neste dia" description="Adicione os horários na agenda do estúdio." action={<Link to={'/agenda?date=' + selectedDay} className="button secondary small"><Icon name="plus" size={15} />Agendar aula</Link>} />}
      <div className="card-footer"><Link className="text-link" to={'/agenda?date=' + selectedDay}>Abrir agenda<Icon name="arrow" size={15} /></Link><small>Salvo no sistema</small></div>
    </section>
    <section className="surface tasks-surface" id="tasks"><div className="section-heading"><h2>Tarefas</h2><span className="count-pill">{openTasks.length} pendentes</span></div><form className="task-form" onSubmit={addTask}><input aria-label="Nova tarefa" placeholder="Adicionar uma tarefa" maxLength={180} value={text} onChange={e => setText(e.target.value)} /><button type="submit" className="icon-button task-add" disabled={!text.trim() || busy || loading || !!error} aria-label="Adicionar tarefa"><Icon name="plus" size={18} /></button></form>{taskError && <p className="form-error" role="alert">{taskError}</p>}<div className="task-list">{(showCompleted ? tasks : openTasks).map(task => <div className={'task-row' + (task.done ? ' task-done' : '')} key={task.id}><label><input type="checkbox" checked={task.done} disabled={busy || loading || !!error} onChange={() => { void updateTask(task) }} /><span>{task.text}</span></label><button className="icon-button" aria-label={'Excluir tarefa: ' + task.text} disabled={busy || loading || !!error} onClick={() => { void updateTask(task, true) }}><Icon name="trash" size={16} /></button></div>)}{!openTasks.length && !showCompleted && <div className="tasks-empty"><Icon name="check" size={20} /><p>{tasks.length ? 'Nenhuma tarefa pendente.' : 'Nenhuma tarefa cadastrada.'}</p></div>}</div><div className="task-footer"><button className="text-link muted" onClick={() => setShowCompleted(v => !v)}>{showCompleted ? 'Ocultar concluídas' : 'Mostrar concluídas (' + completed + ')'}</button><small>Salvo no sistema</small></div></section>
    <section className="surface payments-surface"><div className="section-heading"><h2>Mensalidades</h2><span className="period-label">{period}</span></div><DataState includePayments>
      {members.length ? <><div className="payment-overview"><strong>{unpaid.length}<span>pendentes</span></strong><Link to="/payments?status=Atrasado" className="overdue-link">{late} em atraso<Icon name="arrow" size={14} /></Link></div>{unpaid.length ? <div className="compact-member-list">{unpaid.slice(0, 3).map(m => <Link to="/payments" className="compact-member-row" key={m.id}><MemberIdentity member={m} subtitle={false} /><div className="payment-preview"><small>{dueDate(m, month)?.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) || 'Conferir data'}</small><Badge status={paymentStatus(m, month, payments)} /></div></Link>)}</div> : <div className="small-success"><Icon name="check" size={18} />Nenhuma mensalidade pendente.</div>}<div className="card-footer"><Link className="text-link" to="/payments">Ver pagamentos<Icon name="arrow" size={15} /></Link></div></> : <EmptyState compact icon="wallet" title="Nenhum aluno cadastrado" description="Cadastre alunos para acompanhar as mensalidades." action={<Link className="text-link" to="/create">Cadastrar aluno<Icon name="arrow" size={15} /></Link>} />}
    </DataState></section>
  </div>
}
