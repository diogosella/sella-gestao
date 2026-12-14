import test from 'node:test'
import assert from 'node:assert/strict'
import { MONTH_NAMES, dateError, formatDateBR, maskDateBR, maskTime, parseDateBR, timeError } from '../src/lib/locale.ts'
import { clearLocalizedValidity, localizeInvalidField } from '../src/lib/formValidation.ts'

test('meses são sempre apresentados em português do Brasil', () => {
  assert.deepEqual(MONTH_NAMES, ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'])
})
test('datas brasileiras mantêm o valor ISO enviado ao cadastro e à agenda', () => {
  assert.equal(formatDateBR('2026-12-12'), '12/12/2026')
  assert.equal(maskDateBR('12122026'), '12/12/2026')
  assert.equal(maskDateBR('2026-12-12'), '12/12/2026')
  assert.equal(parseDateBR('12/12/2026'), '2026-12-12')
  assert.equal(parseDateBR('29/02/2028'), '2028-02-29')
  assert.equal(parseDateBR('29/02/2026'), '')
  assert.equal(parseDateBR('31/04/2026'), '')
  assert.equal(dateError('', true), 'Informe a data.')
  assert.equal(dateError('', false), '')
  assert.equal(dateError('13/12/2026', true, undefined, '2026-12-12'), 'Informe uma data até 12/12/2026.')
  assert.equal(dateError('01/01/2025', true, '2026-01-01'), 'Informe uma data a partir de 01/01/2026.')
})
test('horários usam 24 horas e mensagens locais', () => {
  assert.equal(maskTime('1430'), '14:30')
  assert.equal(timeError('14:30', true), '')
  assert.equal(timeError('00:00', true), '')
  assert.equal(timeError('23:59', true), '')
  assert.equal(timeError('', true), 'Informe o horário.')
  assert.match(timeError('24:00', true), /horário válido/)
  assert.match(timeError('12:99', true), /horário válido/)
})
test('mensagens de validação do navegador são traduzidas e liberadas ao editar', () => {
  class Input {
    validity = { valueMissing: false, typeMismatch: false, patternMismatch: false, customError: false }
    dataset = {}
    type = 'email'
    setCustomValidity(message) { this.message = message; this.validity.customError = !!message }
  }
  globalThis.HTMLInputElement = Input
  globalThis.HTMLSelectElement = class extends Input {}
  globalThis.HTMLTextAreaElement = class extends Input {}
  const field = new Input()
  field.validity.valueMissing = true
  localizeInvalidField({ target: field })
  assert.equal(field.message, 'Preencha este campo.')
  clearLocalizedValidity({ target: field })
  assert.equal(field.message, '')
  field.validity.valueMissing = false
  field.validity.typeMismatch = true
  localizeInvalidField({ target: field })
  assert.equal(field.message, 'Informe um endereço de e-mail válido.')
  const select = new HTMLSelectElement()
  select.validity.valueMissing = true
  localizeInvalidField({ target: select })
  assert.equal(select.message, 'Selecione uma opção.')
})
