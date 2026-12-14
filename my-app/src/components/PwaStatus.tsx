import { useState } from 'react'
import { usePwa } from '../lib/pwa'

export default function PwaStatus() {
  const { offline, updateAvailable } = usePwa()
  const [dismissed, setDismissed] = useState(false)
  if (!offline && (!updateAvailable || dismissed)) return null
  return <aside className="pwa-status" aria-label="Estado do aplicativo">
    {offline && <p role="status"><strong>Sem conexão.</strong> Conecte-se à internet para consultar e salvar alterações.</p>}
    {updateAvailable && !dismissed && <div className="pwa-update"><p role="status"><strong>Atualização disponível.</strong> Quando terminar, feche todas as janelas do Sella e abra novamente.</p><button type="button" className="text-link" onClick={() => setDismissed(true)}>Depois</button></div>}
  </aside>
}
