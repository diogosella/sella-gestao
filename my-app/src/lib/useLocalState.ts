import { useRef, useState } from 'react'
import type { SetStateAction } from 'react'

export function useLocalState<T>(key: string, fallback: T, validate: (value: unknown) => value is T) {
  const [initial] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return { value: fallback, error: '' }
      const parsed: unknown = JSON.parse(raw)
      return validate(parsed) ? { value: parsed, error: '' } : { value: fallback, error: 'Alguns dados salvos neste navegador não puderam ser lidos.' }
    } catch { return { value: fallback, error: 'Não foi possível acessar os dados salvos neste navegador.' } }
  })
  const [value, setValue] = useState(initial.value)
  const current = useRef(initial.value)
  const [error, setError] = useState(initial.error)
  function update(next: SetStateAction<T>) {
    const resolved = typeof next === 'function' ? (next as (prev: T) => T)(current.current) : next
    try { localStorage.setItem(key, JSON.stringify(resolved)); setError('') }
    catch { setError('A alteração está disponível nesta sessão, mas não pôde ser salva. Verifique o armazenamento do navegador.') }
    current.current = resolved
    setValue(resolved)
  }
  return [value, update, error] as const
}
