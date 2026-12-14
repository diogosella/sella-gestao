import { useSyncExternalStore } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const initialState = { installed: false, canInstall: false, iphone: false, offline: false, updateAvailable: false, error: '' }
let state = initialState
let deferredPrompt: InstallPrompt | null = null
let started = false
const listeners = new Set<() => void>()
function update(next: Partial<typeof state>) {
  state = { ...state, ...next }
  listeners.forEach(listener => listener())
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function usePwa() { return useSyncExternalStore(subscribe, () => state, () => initialState) }

export async function installPwa() {
  const prompt = deferredPrompt
  if (!prompt) return
  deferredPrompt = null
  update({ canInstall: false, error: '' })
  try {
    await prompt.prompt()
    await prompt.userChoice
  } catch { update({ error: 'Não foi possível iniciar a instalação. Use o menu do navegador para instalar o aplicativo.' }) }
}

export function startPwa() {
  if (started || !window.isSecureContext) return
  started = true
  const display = window.matchMedia('(display-mode: standalone)')
  const isStandalone = () => display.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  const iphone = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  update({ installed: isStandalone(), iphone, offline: !navigator.onLine })
  window.addEventListener('online', () => update({ offline: false }))
  window.addEventListener('offline', () => update({ offline: true }))
  display.addEventListener('change', () => update({ installed: isStandalone() }))
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    deferredPrompt = event as InstallPrompt
    update({ canInstall: true, error: '' })
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    update({ installed: true, canInstall: false, error: '' })
  })
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(registration => {
    const showUpdate = () => { if (registration.waiting && navigator.serviceWorker.controller) update({ updateAvailable: true }) }
    showUpdate()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', showUpdate)
    })
    // Let the new worker activate after all windows close, never during an edit/upload.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void registration.update().catch(() => {})
    })
  }).catch(() => {
    // A failed offline setup must not prevent normal access to the online application.
    console.warn('A proteção de abertura offline não está disponível nesta sessão.')
  })
}
