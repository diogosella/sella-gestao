import test from 'node:test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

test('as cinco telas renderizam dados, erros e estados vazios sem depender do MySQL', async () => {
  const result = await build({
    stdin: {
      loader: 'tsx', resolveDir: process.cwd(), contents: `
        import React from 'react'
        import { renderToStaticMarkup } from 'react-dom/server'
        import { StaticRouter } from 'react-router-dom'
        import assert from 'node:assert/strict'
        import Home from './src/pages/Home/index.tsx'
        import Members from './src/pages/Members/index.tsx'
        import Payments from './src/pages/Payments/index.tsx'
        import Create from './src/pages/Members/Create/index.tsx'
        import Agenda from './src/pages/Agenda/index.tsx'
        import Topbar from './src/components/Topbar.tsx'
        import PaymentDialog from './src/components/PaymentDialog.tsx'
        import { MonthPicker, DateField, TimeField } from './src/components/DateControls.tsx'
        import { StudioContext } from './src/lib/StudioContext.ts'
        import { monthKey } from './src/lib/studio.ts'
        const state = {
          members: [{ id: 1, name: 'João Teste', tel: '11999990000', email: 'joao@example.test', paymentDay: '10', subscription: 'monthly' }],
          tasks: [], classes: [], payments: {}, loading: false, error: '',
          reload() {}, notify() {}, setTasks() {}, setClasses() {}, setPayments() {},
        }
        function render(Page, overrides = {}) {
          return renderToStaticMarkup(<StaticRouter location="/"><StudioContext.Provider value={{...state, ...overrides}}><Page /></StudioContext.Provider></StaticRouter>)
        }
        for (const [Page, text] of [[Home, 'Aulas de hoje'], [Members, 'João Teste'], [Payments, 'Confirmar'], [Create, 'Cadastrar aluno'], [Agenda, 'Nova aula']]) assert.ok(render(Page).includes(text), text)
        assert.ok(render(Agenda).includes('seg'))
        assert.ok(render(Agenda).includes('Mês'))
        assert.ok(render(Agenda).includes('aria-label="Calendário mensal"'))
        assert.ok(!render(Agenda).includes('Month View'))
        assert.ok(render(Members, {members: []}).includes('Cadastrar primeiro aluno'))
        assert.ok(render(Members, {error: 'Servidor indisponível'}).includes('Tentar novamente'))
        assert.ok(!render(Members, {error: 'Servidor indisponível'}).includes('João Teste'))
        assert.ok(render(Members, {loading: true}).includes('Carregando alunos'))
        assert.ok(render(Payments, {payments: {[monthKey()]: {1: true}}}).includes('Ver pagamento'))
        for (const [path, title] of [['/', 'Visão geral'], ['/members', 'Alunos'], ['/create', 'Novo aluno'], ['/agenda', 'Agenda'], ['/payments', 'Pagamentos']]) {
          const header = renderToStaticMarkup(<StaticRouter location={path}><Topbar /></StaticRouter>)
          assert.ok(header.includes('<h1>' + title + '</h1>'))
          assert.ok(header.includes('Horário de Brasília'))
        }
        const dashboard = render(Home)
        assert.ok(dashboard.includes('Selecionar dia das aulas'))
        assert.ok(dashboard.includes('Nenhuma aula neste dia'))
        assert.ok(!dashboard.includes('Tarefas concluídas'))
        assert.ok(!dashboard.includes('Alunos cadastrados'))
        assert.ok(!dashboard.includes('Planos dos alunos'))
        const basePayment = { paid: false, method: 'pix', confirmedAt: '2026-12-12T10:00:00Z' }
        const pixDialog = render(() => <PaymentDialog member={state.members[0]} month="2026-12" entry={basePayment} onClose={() => {}} />)
        assert.ok(pixDialog.includes('Método de pagamento'))
        assert.ok(!pixDialog.includes('type="file"'))
        assert.ok(!pixDialog.includes('Comprovante'))
        assert.ok(!pixDialog.includes('Escolher arquivo'))
        for (const method of ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência bancária', 'Boleto']) assert.ok(pixDialog.includes(method))
        const historical = render(() => <PaymentDialog member={state.members[0]} month="2026-12" entry={{...basePayment, paid: true, receipt: {id: 'antigo', name: 'comprovante-antigo.pdf', type: 'application/pdf', size: 100}}} onClose={() => {}} />)
        assert.ok(historical.includes('Pix'))
        assert.ok(!historical.includes('comprovante-antigo.pdf'))
        assert.ok(!historical.includes('Ver comprovante'))
        const cashDialog = render(() => <PaymentDialog member={state.members[0]} month="2026-12" entry={{...basePayment, method: 'cash'}} onClose={() => {}} />)
        assert.ok(!cashDialog.includes('type="file"'))
        const legacyDialog = render(() => <PaymentDialog member={state.members[0]} month="2026-12" entry={true} onClose={() => {}} />)
        assert.ok(legacyDialog.includes('Não informado'))
        assert.ok(legacyDialog.includes('Desfazer confirmação'))
        const form = render(Create)
        assert.ok(!form.includes('type="date"'))
        assert.ok(form.includes('dd/mm/aaaa'))
        const monthControl = render(() => <MonthPicker value="2026-12" onChange={() => {}} />)
        assert.ok(monthControl.includes('dezembro de 2026'))
        assert.ok(!monthControl.includes('type="month"'))
        const dateControl = render(() => <DateField name="date" defaultValue="2026-12-12" required />)
        assert.ok(dateControl.includes('12/12/2026'))
        assert.ok(dateControl.includes('value="2026-12-12"'))
        const timeControl = render(() => <TimeField name="start" defaultValue="14:30" required />)
        assert.ok(timeControl.includes('value="14:30"'))
        assert.ok(!timeControl.includes('type="time"'))
        for (const name of ['name', 'tel', 'email', 'birth', 'cpf', 'cep', 'street', 'housenum', 'district', 'city', 'registerDate', 'paymentDate', 'subscription']) assert.ok(form.includes('name="' + name + '"'), name)
        for (const match of form.matchAll(/pattern="([^"]+)"/g)) assert.doesNotThrow(() => new RegExp(match[1], 'v'))
      `,
    },
    jsx: 'automatic', bundle: true, platform: 'node', format: 'cjs', write: false,
    external: ['react', 'react/*', 'react-dom', 'react-dom/*', 'react-router-dom'],
    define: { 'import.meta.env': '{}' },
  })
  const file = new URL('../node_modules/.tmp/render-check.cjs', import.meta.url)
  await mkdir(new URL('.', file), { recursive: true })
  await writeFile(file, result.outputFiles[0].contents)
  createRequire(import.meta.url)(fileURLToPath(file))
})
