import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AuthContext } from '../lib/AuthContext'
import type { AuthUser } from '../lib/AuthContext'
import { requestApi, setCsrf, writeApi } from '../lib/api'
import { clearLocalizedValidity, localizeInvalidField } from '../lib/formValidation'
import logo from '../assets/logo.png'
import PwaInstall from './PwaInstall'
import { readLoginEmail, saveLoginEmail } from '../lib/loginPreferences'

interface Session { user: AuthUser | null; csrf: string | null }
export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ user: null, csrf: null })
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [savedEmail, setSavedEmail] = useState(readLoginEmail)
  const [remember, setRemember] = useState(() => !!savedEmail)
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
    try {
      const email = String(data.get('email') ?? '')
      const next = await writeApi<Session>('/auth/login', 'POST', { email, password: data.get('password'), remember })
      saveLoginEmail(email, remember)
      setSavedEmail(remember ? email : '')
      applySession(next)
    }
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
      <form onSubmit={login} aria-busy={saving} autoComplete="on">
        {error && <p className="form-error" role="alert">{error}</p>}
        <fieldset disabled={saving} className="auth-fields"><legend className="sr-only">Dados de acesso</legend>
          <label className="field">E-mail<input id="login-email" name="email" type="email" defaultValue={savedEmail} autoComplete="username" required maxLength={255} autoFocus /></label>
          <label className="field">Senha<span className="auth-password"><input id="login-password" aria-label="Senha" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={1024} /><button type="button" className="text-link" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button></span></label>
          <div className="auth-remember-field"><label className="auth-remember"><input type="checkbox" name="remember" checked={remember} onChange={event => setRemember(event.target.checked)} aria-describedby="remember-help" /><span>Lembrar de mim</span></label><p id="remember-help">Manter acesso por até 30 dias neste dispositivo.</p></div>
          <button className="button primary" type="submit">{saving ? 'Entrando…' : 'Entrar'}</button>
        </fieldset>
      </form>
      <button className="text-link muted" type="button" onClick={() => { void restore() }} disabled={saving}>Verificar conexão</button>
      <PwaInstall />
    </section>
  </main>
}
