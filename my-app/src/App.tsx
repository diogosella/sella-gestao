import { lazy, Suspense, useEffect } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Topbar from './components/Topbar'
import { StudioProvider } from './lib/StudioProvider'
import Home from './pages/Home'
import Members from './pages/Members'
import Create from './pages/Members/Create'
import Payments from './pages/Payments'
import { EmptyState } from './components/ui'
import { clearLocalizedValidity, localizeInvalidField } from './lib/formValidation'
import AuthGate from './components/AuthGate'

const Agenda = lazy(() => import('./pages/Agenda'))

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return <AuthGate><StudioProvider>
    <a className="skip-link" href="#main">Pular para o conteúdo</a>
    <div className="app-shell" onInvalidCapture={localizeInvalidField} onInputCapture={clearLocalizedValidity}>
      <Navbar />
      <div className="workspace">
        <Topbar />
        <main id="main" className="main-content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/members" element={<Members />} />
            <Route path="/create" element={<Create />} />
            <Route path="/agenda" element={<Suspense fallback={<div className="loading-state" role="status"><span className="spinner" />Carregando agenda…</div>}><Agenda /></Suspense>} />
            <Route path="/payments" element={<Payments />} />
            <Route path="*" element={<EmptyState icon="search" title="Esta página não foi encontrada" description="Volte ao painel para continuar organizando o seu estúdio." action={<Link className="button primary" to="/">Ir para o painel</Link>} />} />
          </Routes>
        </main>
      </div>
    </div>
  </StudioProvider></AuthGate>
}
