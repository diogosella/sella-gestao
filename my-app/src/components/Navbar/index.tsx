import { NavLink } from 'react-router-dom'
import Icon from '../Icon'
import type { IconName } from '../Icon'
import logo from '../../assets/logo.png'
import { useState } from 'react'
import { useAuth } from '../../lib/AuthContext'
import PwaInstall from '../PwaInstall'

const links: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Visão geral', icon: 'home' }, { to: '/members', label: 'Alunos', icon: 'users' },
  { to: '/agenda', label: 'Agenda', icon: 'calendar' }, { to: '/payments', label: 'Pagamentos', icon: 'wallet' },
]
export default function Navbar() {
  const auth = useAuth()
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')
  async function logout() {
    if (!auth || leaving) return
    setLeaving(true); setError('')
    try { await auth.logout() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível sair.') }
    finally { setLeaving(false) }
  }
  return <aside className="sidebar">
    <NavLink className="brand" to="/" aria-label="Tamiris Sella, página inicial"><img src={logo} alt="Tamiris Sella" /></NavLink>
    <nav className="navigation" aria-label="Navegação principal">{links.map(link => <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><Icon name={link.icon} /><span>{link.label}</span></NavLink>)}<PwaInstall />{auth && <div className="sidebar-account"><button className="nav-link logout-button" onClick={() => { void logout() }} disabled={leaving}><Icon name="back" /><span>{leaving ? 'Saindo…' : 'Sair'}</span></button>{error && <p role="alert">{error}</p>}</div>}</nav>
  </aside>
}
