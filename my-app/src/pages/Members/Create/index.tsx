import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../../components/Icon'
import { PageHeader } from '../../../components/ui'
import { DateField } from '../../../components/DateControls'
import { createMember } from '../../../lib/api'
import { useStudio } from '../../../lib/StudioContext'
import { studioDay } from '../../../lib/studioTime'

export default function Create() {
  const navigate = useNavigate()
  const { reload, notify } = useStudio()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLDivElement>(null)
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const data = new FormData(e.currentTarget)
    for (const [key, value] of data.entries()) if (typeof value === 'string') data.set(key, value.trim())
    if (!String(data.get('name')).trim()) { setError('Preencha o nome do aluno.'); return }
    setSaving(true)
    setError('')
    try {
      await createMember(data)
      reload()
      notify('Aluno cadastrado com sucesso.')
      navigate('/members')
    } catch (err) {
      setError(err instanceof Error && err.name !== 'TypeError' && err.name !== 'TimeoutError' ? err.message : 'Não conseguimos conectar ao servidor. Seus dados continuam no formulário. Tente novamente.')
      requestAnimationFrame(() => errorRef.current?.focus())
    } finally { setSaving(false) }
  }
  return <>
    <Link to="/members" className="back-link"><Icon name="back" size={16} />Voltar para alunos</Link>
    <PageHeader title="Novo aluno" description="Preencha os dados pessoais, o endereço e o plano do aluno." />
    <form className="member-form" onSubmit={handleSubmit} aria-busy={saving}>
      {error && <div ref={errorRef} className="form-error" role="alert" tabIndex={-1}><Icon name="info" size={18} />{error}</div>}
      <fieldset className="surface form-section" disabled={saving}><legend className="sr-only">Informações pessoais</legend><div className="form-section-intro"><span className="section-number">01</span><div><h2>Informações pessoais</h2><p>Nome, documento e informações de contato.</p></div></div><div className="form-grid">
        <label className="field span-2">Nome completo<input name="name" autoComplete="name" required maxLength={100} placeholder="Nome completo do aluno" /></label>
        <label className="field">Data de nascimento<DateField name="birth" autoComplete="bday" required max={studioDay()} /></label>
        <label className="field">Telefone<input name="tel" type="tel" autoComplete="tel-national" required inputMode="tel" pattern="[0-9\(\)+ .\-]{10,20}" maxLength={20} placeholder="(11) 99999-9999" title="Informe um telefone com DDD, entre 10 e 20 caracteres." /></label>
        <label className="field">E-mail<input name="email" type="email" autoComplete="email" required maxLength={255} placeholder="aluno@exemplo.com" /></label>
        <label className="field">CPF<input name="cpf" inputMode="numeric" required pattern="([0-9]{11}|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2})" maxLength={14} placeholder="000.000.000-00" title="Informe 11 dígitos ou use o formato 000.000.000-00." /></label>
      </div></fieldset>
      <fieldset className="surface form-section" disabled={saving}><legend className="sr-only">Endereço</legend><div className="form-section-intro"><span className="section-number">02</span><div><h2>Endereço</h2><p>Os dados de localização do aluno.</p></div></div><div className="form-grid">
        <label className="field">CEP<input name="cep" autoComplete="postal-code" inputMode="numeric" required pattern="[0-9]{5}-?[0-9]{3}" maxLength={9} placeholder="00000-000" title="Informe um CEP com 8 dígitos." /></label>
        <label className="field span-2">Rua<input name="street" autoComplete="address-line1" required maxLength={255} placeholder="Nome da rua ou avenida" /></label>
        <label className="field">Número<input name="housenum" required maxLength={10} placeholder="Número ou s/n" /></label>
        <label className="field">Bairro<input name="district" autoComplete="address-line2" required maxLength={255} placeholder="Bairro" /></label>
        <label className="field">Cidade<input name="city" autoComplete="address-level2" required maxLength={100} placeholder="Cidade" /></label>
      </div></fieldset>
      <fieldset className="surface form-section" disabled={saving}><legend className="sr-only">Plano e pagamento</legend><div className="form-section-intro"><span className="section-number">03</span><div><h2>Plano e pagamento</h2><p>Defina a periodicidade e o dia de pagamento.</p></div></div><div className="form-grid">
        <label className="field">Data de cadastro<DateField name="registerDate" defaultValue={studioDay()} required /></label>
        <label className="field">Periodicidade do pagamento<select name="subscription" defaultValue="monthly"><option value="monthly">Mensal</option><option value="quarterly">Trimestral</option><option value="yearly">Anual</option></select></label>
        <label className="field">Dia de pagamento<input type="number" name="paymentDate" required min={1} max={31} step={1} placeholder="Ex.: 10" /><small>Dia do mês, de 1 a 31.</small></label>
      </div></fieldset>
      <div className="form-actions"><p><Icon name="info" size={15} />Todos os campos são obrigatórios.</p><div><Link className="button secondary" to="/members" aria-disabled={saving} onClick={e => { if (saving) e.preventDefault() }}>Cancelar</Link><button className="button primary" type="submit" disabled={saving}>{saving ? <><span className="spinner" />Salvando…</> : <><Icon name="check" size={17} />Cadastrar aluno</>}</button></div></div>
    </form>
  </>
}
