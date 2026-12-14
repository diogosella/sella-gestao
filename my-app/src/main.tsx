import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../design-system-sella-light/design-system.css'
import 'react-big-calendar/lib/css/react-big-calendar.css'
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css'
import './index.css'
import './styles/glass.css'
import App from './App.tsx'
import {BrowserRouter} from 'react-router-dom'
import { startPwa } from './lib/pwa'
import PwaStatus from './components/PwaStatus'

if (import.meta.env.PROD) startPwa()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PwaStatus />
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
