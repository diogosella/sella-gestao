import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Route, Routes } from 'react-router-dom'
import Navbar from '../src/components/Navbar/index.tsx'
import Topbar from '../src/components/Topbar.tsx'
import Home from '../src/pages/Home/index.tsx'
import Members from '../src/pages/Members/index.tsx'
import Create from '../src/pages/Members/Create/index.tsx'
import Payments from '../src/pages/Payments/index.tsx'
import Agenda from '../src/pages/Agenda/index.tsx'
import { StudioContext } from '../src/lib/StudioContext.ts'
import { monthKey } from '../src/lib/studio.ts'
import { clearLocalizedValidity, localizeInvalidField } from '../src/lib/formValidation'
import { paymentDetails } from '../src/lib/paymentRecords.ts'

const sampleMembers = ['Ana Martins', 'Bruno Costa', 'Carla Lima', 'Diego Alves', 'Elisa Rocha', 'Felipe Santos'].map((name, index) => ({ id: 101 + index, name, tel: '1199999000' + index, email: 'aluno' + index + '@example.invalid', paymentDay: String(index < 2 ? 10 : 20), subscription: index < 3 ? 'monthly' : index < 5 ? 'quarterly' : 'yearly' }))
function sampleClasses() {
  const at = (hour, minute = 0) => { const date = new Date(); date.setHours(hour, minute, 0, 0); return date.toISOString() }
  return [{ id: 'demo-a', title: 'Pilates · Turma da manhã', start: at(8), end: at(8, 50), notes: '' }, { id: 'demo-b', title: 'Pilates · Aula individual', start: at(10), end: at(10, 50), notes: '' }, { id: 'demo-c', title: 'Pilates · Turma da tarde', start: at(14), end: at(14, 50), notes: '' }]
}
function Guide() {
  const style = getComputedStyle(document.documentElement)
  const value = name => style.getPropertyValue(name).trim()
  const tokens = {
    colors: Object.fromEntries([...style].filter(name => name.startsWith('--color-')).map(name => [name.slice(8), { value: value(name) }])),
    typography: { scale: Object.fromEntries(['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'].map(key => [key, { size: value('--text-' + key), lineHeight: value('--leading-' + key) }])) },
    spacing: { scale: Object.fromEntries(['1', '2', '3', '4', '5', '6', '8', '10'].map(key => [key, value('--space-' + key)])) },
  }
  return <section className="preview-guide"><h2>Sella Light · Sistema de design</h2><p>Catálogo da direção atual. Explore as cinco páginas pelo menu acima. Os dados são fictícios.</p><h3>Paleta</h3><div className="guide-swatches">{Object.entries(tokens.colors).map(([key, item]) => <div className="guide-swatch" key={key}><span style={{ background: item.value }} /><strong>{key}</strong><code>{item.value}</code></div>)}</div><h3>DM Sans · Tipografia</h3><div className="guide-types">{Object.entries(tokens.typography.scale).map(([key, type]) => <div key={key}><code>{type.size}</code><span style={{ fontSize: type.size, lineHeight: type.lineHeight, fontWeight: ['lg', 'xl', '2xl', '3xl', '4xl'].includes(key) ? 700 : 400 }}>Alunos e aulas</span></div>)}</div><h3>Escala de espaçamento</h3><div className="guide-spacing">{['1', '2', '3', '4', '5', '6', '8', '10'].map(key => <div key={key}><span style={{ width: tokens.spacing.scale[key] }} /><small>{tokens.spacing.scale[key]}</small></div>)}</div><h3>Componentes</h3><div className="guide-components"><div className="surface"><h2>Ações</h2><div className="guide-buttons"><button className="button primary" type="button">Principal</button><button className="button secondary" type="button">Secundário</button><button className="button primary" disabled>Indisponível</button></div></div><div className="surface"><label className="field">Nome do aluno<input placeholder="Exemplo de campo" autoComplete="off" /></label></div><div className="surface"><h2>Situações</h2><div className="guide-buttons"><span className="badge green">Pago</span><span className="badge amber">Pendente</span><span className="badge red">Atrasado</span><span className="badge neutral">Verificar plano</span></div></div></div><p className="guide-footnote">Prévia independente. Nenhuma API é acessada. Alterações ficam apenas na memória e são descartadas ao recarregar.</p></section>
}
function Preview() {
  const [members, setMembers] = useState(sampleMembers)
  const [tasks, setTasks] = useState([{ id: 1, text: 'Conferir pagamentos do mês', done: false }, { id: 2, text: 'Revisar horários da semana', done: false }, { id: 3, text: 'Atualizar dados de contato', done: true }])
  const [classes, setClasses] = useState(sampleClasses)
  const [payments, setPayments] = useState({ [monthKey()]: { 101: true } })
  const [notice, notify] = useState('')
  async function confirmPayment(input) {
    const previous = paymentDetails(payments[input.month]?.[input.memberId])
    const record = { paid: true, method: input.method, confirmedAt: previous?.paid ? previous.confirmedAt : new Date().toISOString() }
    setPayments(prev => ({ ...prev, [input.month]: { ...prev[input.month], [input.memberId]: record } }))
  }
  async function undoPayment(memberId, month) {
    setPayments(prev => { const old = prev[month]?.[memberId]; return { ...prev, [month]: { ...prev[month], [memberId]: typeof old === 'object' ? { ...old, paid: false } : false } } })
  }
  useEffect(() => {
    const handler = event => setMembers(prev => [...prev, { ...event.detail, id: Date.now(), paymentDay: String(event.detail.paymentDate) }])
    window.addEventListener('sella-preview:create', handler)
    return () => window.removeEventListener('sella-preview:create', handler)
  }, [])
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => notify(''), 4000); return () => clearTimeout(timer) }, [notice])
  return <StudioContext.Provider value={{ members, loading: false, error: '', reload() {}, tasks, classes, busy: false,
    async addTask(text) { setTasks(prev => [...prev, { id: Date.now(), text, done: false }]) },
    async toggleTask(task) { setTasks(prev => prev.map(item => item.id === task.id ? { ...item, done: !item.done } : item)) },
    async removeTask(task) { setTasks(prev => prev.filter(item => item.id !== task.id)) },
    async saveClass(item) { setClasses(prev => [...prev.filter(c => c.id !== item.id), item]) },
    async removeClass(item) { setClasses(prev => prev.filter(c => c.id !== item.id)) },
    payments, paymentsLoading: false, paymentsError: '', confirmPayment, undoPayment, reloadPayments() {}, storageError: '', notice, notify }}><p className="demo-disclaimer">Prévia interativa · Dados fictícios · Sem acesso à API ou gravação no navegador</p><div className="app-shell" onInvalidCapture={localizeInvalidField} onInputCapture={clearLocalizedValidity}><Navbar /><div className="workspace"><Topbar /><main className="main-content" id="main"><Routes><Route path="/" element={<Home />} /><Route path="/members" element={<Members />} /><Route path="/create" element={<Create />} /><Route path="/payments" element={<Payments />} /><Route path="/agenda" element={<Agenda />} /><Route path="*" element={<Home />} /></Routes></main></div></div><Guide /><div className="toast-region" role="status">{notice && <div className="toast"><span className="toast-check">✓</span>{notice}</div>}</div></StudioContext.Provider>
}
createRoot(document.getElementById('preview-root')).render(<HashRouter><Preview /></HashRouter>)
