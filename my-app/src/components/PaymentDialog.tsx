import { useState } from 'react'
import { STUDIO_ZONE } from '../lib/studioTime'
import type { FormEvent } from 'react'
import Icon from './Icon'
import { MemberIdentity, Modal } from './ui'
import { useStudio } from '../lib/StudioContext'
import { isPaid, isPaymentMethod, paymentDetails, paymentMethodLabels } from '../lib/paymentRecords'
import type { Member, PaymentEntry, PaymentMethod } from '../types'

export default function PaymentDialog({ member, month, entry, onClose }: { member: Member; month: string; entry: PaymentEntry | undefined; onClose: () => void }) {
  const { confirmPayment, undoPayment, notify } = useStudio()
  const details = paymentDetails(entry)
  const paid = isPaid(entry)
  const [editing, setEditing] = useState(!paid)
  const [method, setMethod] = useState<PaymentMethod | ''>(details?.method ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmUndo, setConfirmUndo] = useState(false)
  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const close = () => { if (!saving) onClose() }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (!isPaymentMethod(method)) { setError('Selecione o método de pagamento.'); return }
    setSaving(true); setError('')
    try {
      await confirmPayment({ memberId: member.id, month, method })
      notify(paid ? 'Pagamento atualizado.' : `Pagamento de ${member.name} confirmado em ${monthLabel}.`)
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar o pagamento.') }
    finally { setSaving(false) }
  }
  async function undo() {
    if (saving) return
    if (!confirmUndo) { setConfirmUndo(true); return }
    setSaving(true); setError('')
    try { await undoPayment(member.id, month); notify('Confirmação desfeita.'); onClose() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível desfazer a confirmação.') }
    finally { setSaving(false) }
  }
  return <Modal title={editing ? paid ? 'Editar pagamento' : 'Confirmar pagamento' : 'Pagamento confirmado'} onClose={close} dismissible={!saving}>
    <div className="payment-dialog-summary"><MemberIdentity member={member} /><span className="payment-reference">{monthLabel}</span></div>
    {error && <div className="payment-dialog-error form-error" role="alert"><Icon name="info" size={17} />{error}</div>}
    {editing ? <form onSubmit={submit} aria-busy={saving}>
      <fieldset className="payment-fields" disabled={saving}><legend className="sr-only">Dados do pagamento</legend>
        <label className="field">Método de pagamento<select value={method} required onChange={e => { setMethod(e.target.value as PaymentMethod | ''); setError('') }}><option value="" disabled>Selecione o método</option>{Object.entries(paymentMethodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </fieldset>
      <p className="payment-storage-note"><Icon name="info" size={14} />O pagamento será registrado para o mês selecionado.</p>
      <div className="modal-footer"><button type="button" className="button secondary" onClick={close} disabled={saving}>Cancelar</button><button className="button primary" type="submit" disabled={saving}>{saving ? <><span className="spinner" />Salvando…</> : <><Icon name="check" size={16} />{paid ? 'Salvar alterações' : 'Confirmar pagamento'}</>}</button></div>
    </form> : <>
      <dl className="detail-list"><div><dt>Método</dt><dd>{details ? paymentMethodLabels[details.method] : 'Não informado'}</dd></div><div><dt>Confirmação</dt><dd>{details ? new Date(details.confirmedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: STUDIO_ZONE }) : 'Registro anterior'}</dd></div></dl>
      {confirmUndo && <p className="payment-undo-note" role="status">O pagamento deixará de estar confirmado. O histórico será mantido.</p>}
      <div className="modal-footer payment-detail-footer"><button className="button danger quiet" onClick={() => { void undo() }} disabled={saving}>{saving ? 'Desfazendo…' : confirmUndo ? 'Confirmar desfazer' : 'Desfazer confirmação'}</button><button className="button secondary" onClick={() => { setEditing(true); setConfirmUndo(false); setError('') }} disabled={saving}>Editar pagamento</button></div>
    </>}
  </Modal>
}
