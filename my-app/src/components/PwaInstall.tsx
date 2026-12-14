import { useState } from 'react'
import { installPwa, usePwa } from '../lib/pwa'
import Icon from './Icon'
import { Modal } from './ui'

export default function PwaInstall() {
  const { installed, canInstall, iphone, error } = usePwa()
  const [instructions, setInstructions] = useState(false)
  if (installed || (!canInstall && !iphone && !error)) return null
  return <div className="pwa-install">
    {(canInstall || iphone) && <button type="button" className="nav-link pwa-install-button" onClick={() => { if (canInstall) void installPwa(); else setInstructions(true) }}><Icon name="download" /><span>Instalar aplicativo</span></button>}
    {error && <p role="alert">{error}</p>}
    {instructions && <Modal title="Instalar no iPhone ou iPad" onClose={() => setInstructions(false)}>
      <div className="pwa-instructions"><p>Abra este sistema no Safari e siga os passos:</p><ol><li>Toque no botão <strong>Compartilhar</strong>.</li><li>Escolha <strong>Adicionar à Tela de Início</strong>.</li><li>Confirme em <strong>Adicionar</strong>.</li></ol><p>O Sella ficará disponível na tela inicial. O acesso aos dados exige internet.</p></div>
    </Modal>}
  </div>
}
