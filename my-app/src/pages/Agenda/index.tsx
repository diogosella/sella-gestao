import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FormEvent } from 'react'
import { DateTime, Settings } from 'luxon'
import { parseStudioTime, STUDIO_ZONE, studioDay, studioTime } from '../../lib/studioTime'
import LocalizedMonth from '../../lib/LocalizedMonth'
import { Calendar, luxonLocalizer } from 'react-big-calendar'
import type { SlotInfo, ToolbarProps, View } from 'react-big-calendar'
import dragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop'
import type { EventInteractionArgs } from 'react-big-calendar/lib/addons/dragAndDrop'
import Icon from '../../components/Icon'
import { DateField, TimeField } from '../../components/DateControls'
import { Modal, PageHeader } from '../../components/ui'
import { useStudio } from '../../lib/StudioContext'
import type { StudioClass } from '../../types'

interface ClassEvent { id: string; title: string; start: Date; end: Date; notes: string }
// The add-on exposes a CommonJS default; normalize both bundler interop shapes.
const withDragAndDrop = typeof dragAndDrop === 'function' ? dragAndDrop : (dragAndDrop as { default: typeof dragAndDrop }).default
const DragCalendar = withDragAndDrop<ClassEvent>(Calendar)
// The calendar localizer interprets Date values in the studio zone.
Settings.defaultZone = STUDIO_ZONE
const localizer = luxonLocalizer(DateTime, { firstDayOfWeek: 1 })
const minimumHour = parseStudioTime('2000-01-01', '06:00')!
const maximumHour = parseStudioTime('2000-01-01', '22:00')!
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
    const start = parseStudioTime(date, String(data.get('start')))
    const end = parseStudioTime(date, String(data.get('end')))
    const title = String(data.get('title')).trim()
    if (!title) { setError('Informe o nome da aula.'); return }
    if (!start || !end || end <= start) { setError('O horário de término deve ser depois do início.'); return }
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
  const time = (value: string) => studioTime(value).toFormat('HH:mm')
  return <Modal title={editing ? 'Detalhes da aula' : 'Nova aula'} onClose={onClose} dismissible={!saving}><form onSubmit={save} aria-busy={saving}>{error && <p role="alert" className="form-error">{error}</p>}<fieldset className="modal-fields" disabled={saving}><label className="field">Nome da aula<input name="title" placeholder="Ex.: Pilates · Turma da manhã" defaultValue={initial.title} required maxLength={100} autoFocus /></label><label className="field">Data<DateField name="date" defaultValue={studioTime(initial.start).toFormat('yyyy-MM-dd')} required /></label><div className="form-grid two-columns"><label className="field">Início<TimeField name="start" defaultValue={time(initial.start)} required /></label><label className="field">Término<TimeField name="end" defaultValue={time(initial.end)} required /></label></div><label className="field">Observações <span className="optional">opcional</span><textarea name="notes" defaultValue={initial.notes} placeholder="Anote o que for importante para esse horário." maxLength={500} rows={3} /></label></fieldset><div className="modal-footer">{editing ? <button type="button" className="button danger quiet" disabled={saving} onClick={() => { void deleteClass() }}><Icon name="trash" size={16} />{confirmDelete ? 'Confirmar exclusão' : 'Excluir aula'}</button> : <button type="button" className="button secondary" onClick={onClose} disabled={saving}>Cancelar</button>}<button className="button primary" type="submit" disabled={saving}><Icon name="check" size={16} />{saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Adicionar aula'}</button></div></form></Modal>
}
export default function Agenda() {
  const { classes, saveClass, busy, loading, error, notify } = useStudio()
  const [calendarError, setCalendarError] = useState('')
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState<StudioClass | null>(null)
  const selected = draft ?? classes.find(c => c.id === params.get('class')) ?? null
  const date = parseStudioTime(params.get('date') ?? '', '12:00') ?? new Date()
  const [view, setView] = useState<View>('month')
  const events: ClassEvent[] = classes.map(c => ({ ...c, start: new Date(c.start), end: new Date(c.end) }))
  function closeClass() {
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('class'); return next }, { replace: true })
  }
  function navigateCalendar(nextDate: Date) {
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.set('date', studioDay(nextDate)); next.delete('class'); return next })
  }
  function openClass(id: string) {
    const item = classes.find(c => c.id === id)
    if (!item) return
    setDraft(null)
    setParams(previous => { const next = new URLSearchParams(previous); next.set('class', id); next.set('date', studioDay(new Date(item.start))); return next })
  }
  function newClass(start = new Date(), end?: Date) {
    const begins = view === 'month' || !end
      ? studioTime(start).set({ hour: 8, minute: 0, second: 0, millisecond: 0 }).toJSDate()
      : new Date(start)
    const finishes = end && view !== 'month' && studioDay(begins) === studioDay(end) ? end : new Date(begins.getTime() + 50 * 60000)
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('class'); return next }, { replace: true })
    setDraft({ id: crypto.randomUUID(), title: '', start: begins.toISOString(), end: finishes.toISOString(), notes: '' })
  }
  async function move({ event, start, end, isAllDay }: EventInteractionArgs<ClassEvent>) {
    let begins = new Date(start)
    let finishes = new Date(end)
    if (isAllDay || (studioTime(begins).hour === 0 && finishes.getTime() - begins.getTime() >= 86400000)) {
      const old = studioTime(event.start)
      begins = studioTime(begins).set({ hour: old.hour, minute: old.minute, second: 0, millisecond: 0 }).toJSDate()
      finishes = new Date(begins.getTime() + new Date(event.end).getTime() - old.toMillis())
    }
    if (studioDay(begins) !== studioDay(finishes) || finishes <= begins) {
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
    {calendarError && <p className="form-error" role="alert">{calendarError}</p>}<section className="surface calendar-surface"><div className="calendar-scroll"><DragCalendar date={date} onNavigate={navigateCalendar} view={view} onView={setView} views={{ month: LocalizedMonth, week: true, day: true, agenda: true }} events={events} localizer={localizer} culture="pt-br" messages={messages} components={{ toolbar: CalendarToolbar }} selectable={!busy && !loading && !error} resizable={!busy && (view === 'week' || view === 'day')} onSelectSlot={(slot: SlotInfo) => newClass(slot.start, slot.end)} onSelectEvent={e => openClass(e.id)} onEventDrop={move} onEventResize={move} min={minimumHour} max={maximumHour} step={30} timeslots={2} popup formats={{ monthHeaderFormat: "MMMM 'de' yyyy", dayHeaderFormat: "cccc, dd 'de' MMMM", dayFormat: 'ccc, dd/MM', agendaDateFormat: 'ccc, dd/MM', timeGutterFormat: 'HH:mm', eventTimeRangeFormat: ({ start, end }) => `${studioTime(start).toFormat('HH:mm')} – ${studioTime(end).toFormat('HH:mm')}` }} /></div><div className="calendar-footer"><span><span className="legend-dot" />Aulas do estúdio</span><span>Selecione um horário para adicionar uma aula.</span></div></section>
    <p className="local-note"><Icon name="info" size={15} />Agenda salva no sistema.</p>
    {selected && <ClassForm key={selected.id} initial={selected} onClose={closeClass} />}
  </>
}
