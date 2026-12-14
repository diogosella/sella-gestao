import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { HTMLInputAutoCompleteAttribute } from 'react'
import Icon from './Icon'
import { Modal } from './ui'
import { localDate } from '../lib/studio'
import { dateError, formatDateBR, maskDateBR, maskTime, MONTH_NAMES, parseDateBR, timeError, WEEKDAY_NAMES } from '../lib/locale'

export function MonthPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(() => Number(value.slice(0, 4)))
  const current = new Date()
  const label = `${MONTH_NAMES[Number(value.slice(5)) - 1]} de ${value.slice(0, 4)}`
  function choose(month: number) { onChange(`${year}-${String(month + 1).padStart(2, '0')}`); setOpen(false) }
  return <><button className="month-picker" type="button" aria-label={`Mês de referência: ${label}`} aria-haspopup="dialog" onClick={() => { setYear(Number(value.slice(0, 4))); setOpen(true) }}><Icon name="calendar" size={18} /><span>{label}</span></button>{open && <Modal title="Mês de referência" onClose={() => setOpen(false)}><div className="date-control-body"><div className="date-control-heading"><button type="button" className="icon-button" aria-label="Ano anterior" disabled={year <= 2000} onClick={() => setYear(y => y - 1)}><Icon name="back" size={17} /></button><strong aria-live="polite">{year}</strong><button type="button" className="icon-button" aria-label="Próximo ano" disabled={year >= 2100} onClick={() => setYear(y => y + 1)}><Icon name="arrow" size={17} /></button></div><div className="month-options" role="group" aria-label={`Meses de ${year}`}>{MONTH_NAMES.map((name, month) => <button type="button" key={name} className={value === `${year}-${String(month + 1).padStart(2, '0')}` ? 'selected' : ''} aria-pressed={value === `${year}-${String(month + 1).padStart(2, '0')}`} onClick={() => choose(month)}>{name}</button>)}</div></div><div className="modal-footer"><button className="button secondary" type="button" onClick={() => { onChange(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`); setOpen(false) }}>Mês atual</button><button className="button quiet" type="button" onClick={() => setOpen(false)}>Fechar</button></div></Modal>}</>
}

function DayPicker({ selected, min, max, onChange, onClose }: { selected: string; min?: string; max?: string; onChange: (iso: string) => void; onClose: () => void }) {
  const [cursor, setCursor] = useState(() => new Date(`${selected || localDate()}T12:00:00`))
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const count = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const today = localDate()
  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max)
  function move(amount: number) { setCursor(new Date(year, month + amount, 1, 12)) }
  function choose(iso: string) { onChange(iso); onClose() }
  const previousMonthEnd = localDate(new Date(year, month, 0))
  const nextMonthStart = localDate(new Date(year, month + 1, 1))
  return <Modal title="Selecionar data" onClose={onClose}><div className="date-control-body"><div className="date-control-heading"><button className="icon-button" type="button" aria-label="Mês anterior" disabled={!!min && previousMonthEnd < min} onClick={() => move(-1)}><Icon name="back" size={17} /></button><div className="date-control-period"><label><span className="sr-only">Mês</span><select value={month} aria-label="Mês" onChange={e => setCursor(new Date(year, Number(e.target.value), 1, 12))}>{MONTH_NAMES.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label><label><span className="sr-only">Ano</span><select value={year} aria-label="Ano" onChange={e => setCursor(new Date(Number(e.target.value), month, 1, 12))}>{Array.from({ length: Math.max(2200, year) - Math.min(1900, year) + 1 }, (_, i) => Math.min(1900, year) + i).map(y => <option key={y} value={y}>{y}</option>)}</select></label></div><button className="icon-button" type="button" aria-label="Próximo mês" disabled={!!max && nextMonthStart > max} onClick={() => move(1)}><Icon name="arrow" size={17} /></button></div><div className="date-day-grid" role="group" aria-label={`${MONTH_NAMES[month]} de ${year}`}>{WEEKDAY_NAMES.map(day => <span className="date-weekday" key={day}>{day}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}{Array.from({ length: count }, (_, i) => {
    const iso = localDate(new Date(year, month, i + 1, 12))
    return <button key={iso} type="button" className={selected === iso ? 'selected' : iso === today ? 'today' : ''} aria-pressed={selected === iso} aria-label={`${i + 1} de ${MONTH_NAMES[month]} de ${year}`} disabled={!allowed(iso)} onClick={() => choose(iso)}>{i + 1}</button>
  })}</div></div><div className="modal-footer"><button className="button secondary" type="button" disabled={!allowed(today)} onClick={() => choose(today)}>Hoje</button><button className="button quiet" type="button" onClick={() => choose('')}>Limpar</button></div></Modal>
}

export function DateField({ name, defaultValue = '', required = false, min, max, autoComplete }: { name: string; defaultValue?: string; required?: boolean; min?: string; max?: string; autoComplete?: HTMLInputAutoCompleteAttribute }) {
  const [text, setText] = useState(() => formatDateBR(defaultValue))
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLInputElement | null>(null)
  const iso = parseDateBR(text)
  return <><span className="date-field"><input ref={node => { ref.current = node; node?.setCustomValidity(dateError(text, required, min, max)) }} type="text" inputMode="numeric" placeholder="dd/mm/aaaa" autoComplete={autoComplete} value={text} required={required} maxLength={10} lang="pt-BR" onChange={e => { const next = maskDateBR(e.target.value); setText(next); e.currentTarget.setCustomValidity(dateError(next, required, min, max)) }} onInvalid={e => e.currentTarget.setCustomValidity(dateError(text, required, min, max))} /><button className="icon-button" type="button" aria-label="Abrir calendário" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="calendar" size={18} /></button></span><input type="hidden" name={name} value={iso} />{open && createPortal(<DayPicker selected={iso} min={min} max={max} onChange={next => { setText(formatDateBR(next)); ref.current?.setCustomValidity(dateError(formatDateBR(next), required, min, max)) }} onClose={() => setOpen(false)} />, document.body)}</>
}

export function TimeField({ name, defaultValue = '', required = false }: { name: string; defaultValue?: string; required?: boolean }) {
  const [value, setValue] = useState(defaultValue)
  return <input ref={node => node?.setCustomValidity(timeError(value, required))} type="text" name={name} inputMode="numeric" placeholder="HH:mm" maxLength={5} value={value} required={required} lang="pt-BR" onChange={e => { const next = maskTime(e.target.value); setValue(next); e.currentTarget.setCustomValidity(timeError(next, required)) }} onInvalid={e => e.currentTarget.setCustomValidity(timeError(value, required))} />
}
