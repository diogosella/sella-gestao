import { STUDIO_ZONE } from '../lib/studioTime'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Icon from './Icon'

const titles: Record<string, string> = { '/': 'Visão geral', '/members': 'Alunos', '/create': 'Novo aluno', '/agenda': 'Agenda', '/payments': 'Pagamentos' }
export default function Topbar() {
  const { pathname } = useLocation()
  const [now, setNow] = useState(() => new Date())
  const title = titles[pathname] || 'Página não encontrada'
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => { document.title = `${title} · Tamiris Sella` }, [title])
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone: STUDIO_ZONE, weekday: 'long', day: '2-digit', month: 'long' }).format(now)
  const hour = new Intl.DateTimeFormat('pt-BR', { timeZone: STUDIO_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
  return <header className="topbar"><h1>{title}</h1><div className="topbar-status"><span className="topbar-date">{date}</span><time className="topbar-clock" dateTime={now.toISOString()} aria-label={`Horário de Brasília: ${hour}`}><Icon name="clock" size={18} /><strong>{hour}</strong></time></div></header>
}
