import { DateTime } from 'luxon'

export const STUDIO_ZONE = 'America/Sao_Paulo'

export function studioTime(value: Date | string = new Date()) {
  const options = { zone: STUDIO_ZONE, locale: 'pt-BR' }
  return typeof value === 'string' ? DateTime.fromISO(value, options) : DateTime.fromJSDate(value, options)
}

export function studioDay(now = new Date()) {
  return studioTime(now).toFormat('yyyy-MM-dd')
}

export function parseStudioTime(day: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null
  const value = studioTime(`${day}T${time}`)
  return value.isValid && value.toFormat("yyyy-MM-dd'T'HH:mm") === `${day}T${time}` ? value.toJSDate() : null
}
