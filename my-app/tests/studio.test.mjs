import test from 'node:test'
import assert from 'node:assert/strict'
import { dueDate, paymentStatus, matchesMember, parseMembers, isClasses, isPayments, isTasks, localDate, startOfWeek, dateFromKey, monthKey } from '../src/lib/studio.ts'
import { parseStudioTime, studioDay, studioTime } from '../src/lib/studioTime.ts'

const member = { id: 7, name: 'João da Silva', tel: '11999990000', email: 'joao@example.test', paymentDay: '10', subscription: 'monthly' }

test('a seleção de semana e os links da agenda preservam datas locais válidas', () => {
  assert.equal(localDate(startOfWeek(new Date(2027, 0, 3))), '2026-12-28')
  assert.equal(localDate(startOfWeek(new Date(2026, 11, 14))), '2026-12-14')
  assert.equal(localDate(dateFromKey('2026-12-12')), '2026-12-12')
  assert.equal(dateFromKey('2026-02-31'), null)
  assert.equal(dateFromKey('not-a-date'), null)
  assert.equal(dateFromKey(null), null)
})

test('a confirmação de um mês não quita o mês seguinte', () => {
  const payments = { '2026-12': { 7: true } }
  assert.equal(paymentStatus(member, '2026-12', payments, new Date(2026, 11, 12)), 'Pago')
  assert.equal(paymentStatus(member, '2027-01', payments, new Date(2027, 0, 12)), 'Atrasado')
})
test('vencimentos se ajustam ao último dia do mês, inclusive ano bissexto', () => {
  assert.equal(localDate(dueDate({ paymentDay: '31' }, '2026-02')), '2026-02-28')
  assert.equal(localDate(dueDate({ paymentDay: '31' }, '2028-02')), '2028-02-29')
  assert.equal(localDate(dueDate({ paymentDay: '31' }, '2026-04')), '2026-04-30')
})
test('mensalidade só fica atrasada depois do dia de vencimento', () => {
  assert.equal(paymentStatus(member, '2026-12', {}, new Date('2026-12-11T02:59:00Z')), 'Pendente')
  assert.equal(paymentStatus(member, '2026-12', {}, new Date('2026-12-11T03:00:00Z')), 'Atrasado')
  assert.equal(paymentStatus(member, '2027-01', {}, new Date('2026-12-11T03:00:00Z')), 'Pendente')
})
test('a virada do mês e os horários da agenda seguem São Paulo', () => {
  const instant = new Date('2027-01-01T01:30:00Z')
  assert.equal(monthKey(instant), '2026-12')
  assert.equal(studioDay(instant), '2026-12-31')
  assert.equal(studioTime(instant).toFormat('HH:mm'), '22:30')
  assert.equal(parseStudioTime('2026-12-31', '22:30').toISOString(), instant.toISOString())
  assert.equal(parseStudioTime('2026-02-31', '10:30'), null)
  assert.equal(parseStudioTime('2026-12-31', '24:00'), null)
})
test('planos sem regras completas exigem conferência, sem atraso inventado', () => {
  for (const subscription of ['quarterly', 'yearly', 'unknown']) {
    assert.equal(paymentStatus({ ...member, subscription }, '2026-12', {}, new Date(2026, 11, 12)), 'Verificar plano')
  }
  assert.equal(paymentStatus({ ...member, paymentDay: '99' }, '2026-12', {}), 'Verificar plano')
  for (const value of ['0', '-1', '32', '', 'invalid', '1.5']) assert.equal(dueDate({ paymentDay: value }, '2026-12'), null)
})
test('busca ignora acentos e encontra telefone formatado e e-mail', () => {
  assert.equal(matchesMember(member, 'joao'), true)
  assert.equal(matchesMember(member, '(11) 99999-0000'), true)
  assert.equal(matchesMember(member, 'joao@example'), true)
  assert.equal(matchesMember(member, 'maria'), false)
})
test('resposta da API normaliza telefone e lida com plano ausente', () => {
  assert.equal(parseMembers([{ ...member, tel: 11999990000 }])[0].tel, '11999990000')
  assert.equal(parseMembers([{ ...member, subscription: null }])[0].subscription, 'unknown')
  assert.throws(() => parseMembers({ error: 'database unavailable' }))
  assert.throws(() => parseMembers([{ id: 1 }]))
})
test('dados locais malformados são rejeitados antes da renderização', () => {
  assert.equal(isTasks([{ id: 1, text: 'Ligar para aluno', done: false }]), true)
  assert.equal(isTasks([{ id: 1, text: 'Ligar para aluno', done: 'false' }]), false)
  assert.equal(isPayments({ '2026-12': { 7: true } }), true)
  assert.equal(isPayments({ '2026-13': { 7: true } }), false)
  assert.equal(isPayments({ '2026-12': { 7: 'true' } }), false)
  assert.equal(isClasses([{ id: 'a', title: 'Pilates', start: '2026-12-12T08:00:00-03:00', end: '2026-12-12T08:50:00-03:00', notes: '' }]), true)
  assert.equal(isClasses([{ id: 'a', title: 'Pilates', start: 'invalid', end: 'invalid', notes: '' }]), false)
  assert.equal(isClasses([{ id: 'a', title: 'Pilates', start: '2026-12-12T08:50:00-03:00', end: '2026-12-12T08:00:00-03:00', notes: '' }]), false)
})
