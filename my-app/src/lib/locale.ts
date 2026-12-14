export const MONTH_NAMES = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2026, month, 1)))
export const WEEKDAY_NAMES = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
export function formatDateBR(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}
export function parseDateBR(text: string): string {
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return ''
  const [, day, month, year] = match
  const date = new Date(`${year}-${month}-${day}T12:00:00`)
  return Number.isFinite(date.getTime()) && date.getFullYear() === Number(year) && date.getMonth() + 1 === Number(month) && date.getDate() === Number(day) ? `${year}-${month}-${day}` : ''
}
export function maskDateBR(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDateBR(text)
  const digits = text.replace(/\D/g, '').slice(0, 8)
  return digits.slice(0, 2) + (digits.length > 2 ? '/' + digits.slice(2, 4) : '') + (digits.length > 4 ? '/' + digits.slice(4) : '')
}
export function dateError(text: string, required: boolean, min?: string, max?: string) {
  if (!text) return required ? 'Informe a data.' : ''
  const iso = parseDateBR(text)
  if (!iso) return 'Informe uma data válida no formato dia/mês/ano.'
  if (min && iso < min) return `Informe uma data a partir de ${formatDateBR(min)}.`
  if (max && iso > max) return `Informe uma data até ${formatDateBR(max)}.`
  return ''
}
export function maskTime(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 4)
  return digits.slice(0, 2) + (digits.length > 2 ? ':' + digits.slice(2) : '')
}
export function timeError(text: string, required: boolean) {
  if (!text) return required ? 'Informe o horário.' : ''
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? '' : 'Informe um horário válido no formato HH:mm, de 00:00 a 23:59.'
}
