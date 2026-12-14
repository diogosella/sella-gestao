import type { FormEvent } from 'react'

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
function control(target: EventTarget): Control | null {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement ? target : null
}
export function localizeInvalidField(event: FormEvent<HTMLElement>) {
  const field = control(event.target)
  if (!field || field.validity.customError) return
  const v = field.validity
  let message = 'Confira o valor informado.'
  if (v.valueMissing) message = field instanceof HTMLSelectElement ? 'Selecione uma opção.' : 'Preencha este campo.'
  else if (v.typeMismatch) message = field instanceof HTMLInputElement && field.type === 'email' ? 'Informe um endereço de e-mail válido.' : 'Informe um valor válido.'
  else if (v.patternMismatch) message = field.title || 'Confira o formato informado.'
  else if (v.rangeUnderflow && field instanceof HTMLInputElement) message = `Informe um valor maior ou igual a ${field.min}.`
  else if (v.rangeOverflow && field instanceof HTMLInputElement) message = `Informe um valor menor ou igual a ${field.max}.`
  else if (v.stepMismatch) message = 'Informe um valor no intervalo permitido.'
  else if (v.badInput) message = 'Informe um número válido.'
  else if (v.tooLong) message = 'O texto ultrapassa o limite permitido.'
  else if (v.tooShort) message = 'Complete o campo com a quantidade mínima de caracteres.'
  field.setCustomValidity(message)
  field.dataset.localizedValidation = 'true'
}
export function clearLocalizedValidity(event: FormEvent<HTMLElement>) {
  const field = control(event.target)
  if (field?.dataset.localizedValidation === 'true') {
    field.setCustomValidity('')
    delete field.dataset.localizedValidation
  }
}
