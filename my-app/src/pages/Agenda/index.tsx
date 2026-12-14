import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FormEvent } from 'react'
import moment from '../../lib/calendarLocale'
import LocalizedMonth from '../../lib/LocalizedMonth'
import { Calendar, momentLocalizer } from 'react-big-calendar'
import type { SlotInfo, ToolbarProps, View } from 'react-big-calendar'
import dragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop'
import type { EventInteractionArgs } from 'react-big-calendar/lib/addons/dragAndDrop'
import Icon from '../../components/Icon'
import { DateField, TimeField } from '../../components/DateControls'
import { Modal, PageHeader } from '../../components/ui'
import { useStudio } from '../../lib/StudioContext'
import { dateFromKey, localDate } from '../../lib/studio'
import type { StudioClass } from '../../types'

interface ClassEvent { id: string; title: string; start: Date; end: Date; notes: string }
// The add-on exposes a CommonJS default; normalize both bundler interop shapes.
const withDragAndDrop = typeof dragAndDrop === 'function' ? dragAndDrop : (dragAndDrop as { default: typeof dragAndDrop }).default
const DragCalendar = withDragAndDrop<ClassEvent>(Calendar)
const localizer = momentLocalizer(moment)
const messages = { today: 'Hoje', previous: 'Anterior', next: 'Próximo', month: 'Mês', week: 'Semana', day: 'Dia', agenda: 'Lista', date: 'Data', time: 'Horário', event: 'Aula', noEventsInRange: 'Nenhuma aula neste período.', allDay: 'Dia inteiro', showMore: (count: number) => `+ ${count} aulas` }
function CalendarToolbar({ label, onNavigate, view, onView }: ToolbarProps<ClassEvent>) {
  return <div className="calendar-toolbar"><div className="calendar-navigation"><button className="button secondary small" onClick={() => onNavigate('TODAY')}>Hoje</button><button className="icon-button" aria-label="Período anterior" onClick={() => onNavigate('PREV')}><Icon name="back" size={17} /></button><button className="icon-button" aria-label="Próximo período" onClick={() => onNavigate('NEXT')}><Icon name="arrow" size={17} /></button><h2>{label}</h2></div><div className="segmented-control" role="group" aria-label="Visualização do calendário">{(['month', 'week', 'day', 'agenda'] as View[]).map(v => <button key={v} className={view === v ? 'selected' : ''} aria-pressed={view === v} onClick={() => onView(v)}>{messages[v as keyof typeof messages] as string}</button>)}</div></div>
}
function ClassForm({ initial: source, onClose }: { initial: StudioClass; onClose: () => void }) {
  // Preserve the version and values opened by the user during background refreshes.
  const [initial] = useState(source)
  const { classes, saveClass, removeClass, notify } = useStudio()
  const editing = classes.some(c => c.id === initial.id)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const data = new FormData(e.currentTarget)
    const date = String(data.get('date'))
    const start = new Date(`${date}T${data.get('start')}`)
    const end = new Date(`${date}T${data.get('end')}`)
    const title = String(data.get('title')).trim()
    if (!title) { setError('Informe o nome da aula.'); return }
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) { setError('O horário de término deve ser depois do início.'); return }
    const next = { id: initial.id, title, start: start.toISOString(), end: end.toISOString(), notes: String(data.get('notes')).trim(), version: initial.version }
    setSaving(true); setError('')
    try { await saveClass(next); notify(editing ? 'Aula atualizada.' : 'Aula adicionada à agenda.'); onClose() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar a aula.') }
    finally { setSaving(false) }
  }
  async function deleteClass() {
    if (saving) return
    if (!confirmDelete) { setConfirmDelete(true); return }
    setSaving(true); setError('')
    try { await removeClass(initial); notify('Aula excluída.'); onClose() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível excluir a aula.') }
    finally { setSaving(false) }
  }
  const time = (value: string) => new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false })
  return <Modal title={editing ? 'Detalhes da aula' : 'Nova aula'} onClose={onClose} dismissible={!saving}><form onSubmit={save} aria-busy={saving}>{error && <p role="alert" className="form-error">{error}</p>}<fieldset className="modal-fields" disabled={saving}><label className="field">Nome da aula<input name="title" placeholder="Ex.: Pilates · Turma da manhã" defaultValue={initial.title} required maxLength={100} autoFocus /></label><label className="field">Data<DateField name="date" defaultValue={localDate(new Date(initial.start))} required /></label><div className="form-grid two-columns"><label className="field">Início<TimeField name="start" defaultValue={time(initial.start)} required /></label><label className="field">Término<TimeField name="end" defaultValue={time(initial.end)} required /></label></div><label className="field">Observações <span className="optional">opcional</span><textarea name="notes" defaultValue={initial.notes} placeholder="Anote o que for importante para esse horário." maxLength={500} rows={3} /></label></fieldset><div className="modal-footer">{editing ? <button type="button" className="button danger quiet" disabled={saving} onClick={() => { void deleteClass() }}><Icon name="trash" size={16} />{confirmDelete ? 'Confirmar exclusão' : 'Excluir aula'}</button> : <button type="button" className="button secondary" onClick={onClose} disabled={saving}>Cancelar</button>}<button className="button primary" type="submit" disabled={saving}><Icon name="check" size={16} />{saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Adicionar aula'}</button></div></form></Modal>
}
export default function Agenda() {
  const { classes, saveClass, busy, loading, error, notify } = useStudio()
  const [calendarError, setCalendarError] = useState('')
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState<StudioClass | null>(null)
  const [today] = useState(() => new Date())
  const selected = draft ?? classes.find(c => c.id === params.get('class')) ?? null
  const date = dateFromKey(params.get('date')) ?? today
  const [view, setView] = useState<View>('month')
  const events: ClassEvent[] = classes.map(c => ({ ...c, start: new Date(c.start), end: new Date(c.end) }))
  function closeClass() {
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('class'); return next }, { replace: true })
  }
  function navigateCalendar(nextDate: Date) {
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.set('date', localDate(nextDate)); next.delete('class'); return next })
  }
  function openClass(id: string) {
    const item = classes.find(c => c.id === id)
    if (!item) return
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.set('class', id); next.set('date', localDate(new Date(item.start))); return next })
  }
  function newClass(start = new Date(), end?: Date) {
    const begins = new Date(start)
    if (view === 'month' || !end) begins.setHours(8, 0, 0, 0)
    const finishes = end && view !== 'month' && localDate(begins) === localDate(end) ? end : new Date(begins.getTime() + 50 * 60000)
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('class'); return next }, { replace: true })
    setDraft({ id: crypto.randomUUID(), title: '', start: begins.toISOString(), end: finishes.toISOString(), notes: '' })
  }
  async function move({ event, start, end, isAllDay }: EventInteractionArgs<ClassEvent>) {
    const begins = new Date(start)
    let finishes = new Date(end)
    if (isAllDay || (begins.getHours() === 0 && finishes.getTime() - begins.getTime() >= 86400000)) {
      const old = new Date(event.start)
      begins.setHours(old.getHours(), old.getMinutes(), 0, 0)
      finishes = new Date(begins.getTime() + new Date(event.end).getTime() - old.getTime())
    }
    if (localDate(begins) !== localDate(finishes) || finishes <= begins) {
      notify('A aula deve começar e terminar no mesmo dia.')
      return
    }
    const current = classes.find(c => c.id === event.id)
    if (!current) return
    setCalendarError('')
    try { await saveClass({ ...current, start: begins.toISOString(), end: finishes.toISOString() }); notify('Horário da aula atualizado.') }
    catch (err) { setCalendarError(err instanceof Error ? err.message : 'Não foi possível alterar a aula.') }
  }
  return <>
    <PageHeader title="Agenda" description="Consulte os horários e gerencie as aulas do estúdio." action={<button className="button primary" disabled={busy || loading || !!error} onClick={() => newClass(date)}><Icon name="plus" size={18} />Nova aula</button>} />
    {calendarError && <p className="form-error" role="alert">{calendarError}</p>}<section className="surface calendar-surface"><div className="calendar-scroll"><DragCalendar date={date} onNavigate={navigateCalendar} view={view} onView={setView} views={{ month: LocalizedMonth, week: true, day: true, agenda: true }} events={events} localizer={localizer} culture="pt-br" messages={messages} components={{ toolbar: CalendarToolbar }} selectable={!busy && !loading && !error} resizable={!busy && (view === 'week' || view === 'day')} onSelectSlot={(slot: SlotInfo) => newClass(slot.start, slot.end)} onSelectEvent={e => openClass(e.id)} onEventDrop={move} onEventResize={move} min={new Date(2000, 0, 1, 6)} max={new Date(2000, 0, 1, 22)} step={30} timeslots={2} popup formats={{ monthHeaderFormat: 'MMMM [de] YYYY', dayHeaderFormat: 'dddd, DD [de] MMMM', dayFormat: 'ddd, DD/MM', agendaDateFormat: 'ddd, DD/MM', timeGutterFormat: 'HH:mm', eventTimeRangeFormat: ({ start, end }) => `${moment(start).format('HH:mm')} – ${moment(end).format('HH:mm')}` }} /></div><div className="calendar-footer"><span><span className="legend-dot" />Aulas do estúdio</span><span>Selecione um horário para adicionar uma aula.</span></div></section>
    <p className="local-note"><Icon name="info" size={15} />Agenda salva no sistema.</p>
    {selected && <ClassForm key={selected.id} initial={selected} onClose={closeClass} />}
  </>
}
