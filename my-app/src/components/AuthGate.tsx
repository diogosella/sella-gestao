import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AuthContext } from '../lib/AuthContext'
import type { AuthUser } from '../lib/AuthContext'
import { requestApi, setCsrf, writeApi } from '../lib/api'
import { clearLocalizedValidity, localizeInvalidField } from '../lib/formValidation'
import logo from '../assets/logo.png'
import PwaInstall from './PwaInstall'

interface Session { user: AuthUser | null; csrf: string | null }
export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ user: null, csrf: null })
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const revision = useRef(0)
  const applySession = useCallback((next: Session) => { ++revision.current; setCsrf(next.csrf); setSession(next) }, [])
  const restore = useCallback(async () => {
    const current = ++revision.current
    setChecking(true)
    try {
      const next = await requestApi<Session>('/auth/session')
      if (current === revision.current) { setCsrf(next.csrf); setSession(next); setError('') }
    }
    catch (err) { if (current === revision.current) setError(err instanceof Error ? err.message : 'Não foi possível verificar a sessão.') }
    finally { if (current === revision.current) setChecking(false) }
  }, [])
  useEffect(() => {
    void restore()
    const expired = () => { applySession({ user: null, csrf: null }); setChecking(false); setError('Sua sessão terminou. Entre novamente.') }
    window.addEventListener('sella:unauthorized', expired)
    return () => window.removeEventListener('sella:unauthorized', expired)
  }, [restore, applySession])
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setSaving(true); setError('')
    try { applySession(await writeApi<Session>('/auth/login', 'POST', { email: data.get('email'), password: data.get('password') })) }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível entrar.') }
    finally { setSaving(false) }
  }
  async function logout() {
    await writeApi('/auth/logout', 'POST', {})
    applySession({ user: null, csrf: null })
  }
  if (checking) return <div className="auth-screen"><div className="loading-state" role="status"><span className="spinner" />Verificando acesso…</div></div>
  if (session.user) return <AuthContext.Provider value={{ user: session.user, logout }}>{children}</AuthContext.Provider>
  return <main className="auth-screen" onInvalidCapture={localizeInvalidField} onInputCapture={clearLocalizedValidity}>
    <section className="auth-card"><div className="auth-brand"><img src={logo} alt="Tamiris Sella" /></div><h1>Entrar no sistema</h1>
      <form onSubmit={login} aria-busy={saving}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <fieldset disabled={saving} className="auth-fields"><legend className="sr-only">Dados de acesso</legend>
          <label className="field">E-mail<input name="email" type="email" autoComplete="username" required maxLength={255} autoFocus /></label>
          <label className="field">Senha<span className="auth-password"><input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={1024} /><button type="button" className="text-link" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button></span></label>
          <button className="button primary" type="submit">{saving ? 'Entrando…' : 'Entrar'}</button>
        </fieldset>
      </form>
      <button className="text-link muted" type="button" onClick={() => { void restore() }} disabled={saving}>Verificar conexão</button>
      <PwaInstall />
    </section>
  </main>
}
