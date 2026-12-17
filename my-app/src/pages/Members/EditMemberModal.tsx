import { useState } from 'react'
import type { FormEvent } from 'react'
import { Modal } from '../../components/ui'
import { writeApi } from '../../lib/api'
import type { Member } from '../../types'

export default function EditMemberModal({ member, onClose, onSave }: {
  member: Member
  onClose: (refresh: boolean) => void
  onSave: (member: Member) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setSaving(true)
    setError('')
    try {
      const updated = await writeApi<Member>(`/members/${member.id}`, 'PATCH', {
        tel: String(data.get('tel')).trim(),
        subscription: data.get('subscription'),
        paymentDate: Number(data.get('paymentDate')),
        version: member.version,
      })
      onSave(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a ficha.')
    } finally {
      setSaving(false)
    }
  }

  function close() {
    onClose(Boolean(error))
  }

  return <Modal title="Editar ficha do aluno" onClose={close} dismissible={!saving}>
    <form onSubmit={save} aria-busy={saving}>
      <div className="member-profile"><strong>{member.name}</strong></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <fieldset className="modal-fields" disabled={saving}>
        <label className="field">Telefone
          <input name="tel" type="tel" autoComplete="tel-national" minLength={10} maxLength={20}
            defaultValue={member.tel} required autoFocus />
        </label>
        <label className="field">Periodicidade do pagamento
          <select name="subscription" defaultValue={member.subscription === 'unknown' ? '' : member.subscription} required>
            <option value="" disabled>Selecione o plano</option>
            <option value="monthly">Mensal</option>
            <option value="quarterly">Trimestral</option>
            <option value="yearly">Anual</option>
          </select>
        </label>
        <label className="field">Dia de pagamento
          <input name="paymentDate" type="number" min={1} max={31} step={1} defaultValue={member.paymentDay} required />
        </label>
      </fieldset>
      <div className="modal-footer">
        <button className="button secondary" type="button" onClick={close} disabled={saving}>Cancelar</button>
        <button className="button primary" type="submit" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button>
      </div>
    </form>
  </Modal>
}
