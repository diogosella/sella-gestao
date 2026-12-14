import { localDate } from '../lib/studio'

export default function WeekStrip({ start, selected, onSelect }: { start: Date; selected: string; onSelect: (value: string) => void }) {
  return <div className="week-strip" role="group" aria-label="Selecionar dia das aulas">{Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start)
    day.setDate(start.getDate() + i)
    const key = localDate(day)
    return <button className={`week-day${key === selected ? ' selected' : ''}`} key={key} aria-pressed={key === selected} aria-label={day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onSelect(key)}><strong>{day.getDate()}</strong><span>{day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span></button>
  })}</div>
}
