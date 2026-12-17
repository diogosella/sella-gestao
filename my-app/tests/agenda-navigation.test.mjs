import test from 'node:test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

test('agenda abre links após carregar dados, preserva a edição e limpa a seleção ao fechar', async () => {
  const result = await build({
    stdin: {
      loader: 'tsx', resolveDir: process.cwd(), contents: `
        import React from 'react'
        import { create, act } from 'react-test-renderer'
        import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
        import assert from 'node:assert/strict'
        import Agenda from './src/pages/Agenda/index.tsx'
        import { StudioContext } from './src/lib/StudioContext.ts'

        const first = { id: 'aula-1', title: 'Pilates da manhã', start: '2026-12-12T11:00:00Z', end: '2026-12-12T11:50:00Z', notes: '', version: 1 }
        const second = { ...first, id: 'aula-2', title: 'Segunda turma' }
        let location, navigate
        function Screen() {
          location = useLocation()
          navigate = useNavigate()
          return <Agenda />
        }
        function App({ classes, loading = false }) {
          return <MemoryRouter initialEntries={['/agenda?date=2026-12-12&class=aula-1&extra=manter']}>
            <StudioContext.Provider value={{classes, loading, error: '', busy: false, notify() {}, saveClass() {}, removeClass() {}}}>
              <Screen />
            </StudioContext.Provider>
          </MemoryRouter>
        }
        let root
        act(() => { root = create(<App classes={[]} loading />) })
        const dialogs = () => root.root.findAllByType('dialog')
        const calendar = () => root.root.findByType('calendar').props
        const title = () => root.root.findByProps({name: 'title'}).props.defaultValue
        assert.equal(dialogs().length, 0)
        act(() => root.update(<App classes={[first, second]} />))
        assert.equal(dialogs().length, 1, 'o link deve abrir após a resposta assíncrona')
        assert.equal(title(), first.title)
        act(() => root.update(<App classes={[{...first, title: 'Atualizada no servidor', version: 2}, second]} />))
        assert.equal(title(), first.title, 'uma atualização em segundo plano não deve substituir a edição aberta')
        act(() => dialogs()[0].props.onClose())
        assert.equal(dialogs().length, 0)
        assert.equal(new URLSearchParams(location.search).get('class'), null)
        assert.equal(new URLSearchParams(location.search).get('extra'), 'manter')
        assert.equal(new URLSearchParams(location.search).get('date'), '2026-12-12')
        act(() => root.update(<App classes={[first, second]} />))
        assert.equal(dialogs().length, 0, 'atualizar dados após fechar não deve reabrir a aula')
        act(() => calendar().onSelectEvent(first))
        assert.equal(new URLSearchParams(location.search).get('class'), first.id)
        assert.equal(dialogs().length, 1)
        act(() => navigate('/agenda?date=2026-12-13&class=aula-2'))
        assert.equal(title(), second.title)
        assert.equal(calendar().date.toISOString(), '2026-12-13T15:00:00.000Z')
        const reloadUrl = location.pathname + location.search
        act(() => root.unmount())
        act(() => { root = create(<MemoryRouter initialEntries={[reloadUrl]}><StudioContext.Provider value={{classes: [first, second], loading: false, error: '', busy: false}}><Screen /></StudioContext.Provider></MemoryRouter>) })
        assert.equal(title(), second.title, 'a URL de uma aula selecionada também deve sobreviver à remontagem')
        act(() => navigate('/agenda?date=2026-12-12&class=inexistente'))
        assert.equal(dialogs().length, 0, 'link inexistente não pode virar formulário de nova aula')
        act(() => calendar().onNavigate(new Date('2027-01-15T03:00:00Z')))
        assert.equal(new URLSearchParams(location.search).get('date'), '2027-01-15')
        assert.equal(new URLSearchParams(location.search).get('class'), null)
        act(() => root.unmount())
      `,
    },
    jsx: 'automatic', bundle: true, platform: 'node', format: 'cjs', write: false,
    external: ['react', 'react/*', 'react-dom', 'react-dom/*', 'react-router-dom', 'react-test-renderer'],
    define: { 'import.meta.env': '{}' },
    plugins: [{
      name: 'isolate-calendar-layout',
      setup(builder) {
        // Exercise the real page, form and router without browser-only calendar layout.
        builder.onResolve({ filter: /^react-big-calendar$/ }, () => ({ path: 'calendar', namespace: 'test-layout' }))
        builder.onResolve({ filter: /^react-big-calendar\/lib\/addons\/dragAndDrop$/ }, () => ({ path: 'drag', namespace: 'test-layout' }))
        builder.onResolve({ filter: /components\/ui$/ }, () => ({ path: 'ui', namespace: 'test-layout' }))
        builder.onLoad({ filter: /.*/, namespace: 'test-layout' }, ({path}) => ({
          loader: 'js', contents: path === 'calendar'
            ? `import React from 'react'; export const Calendar = props => React.createElement('calendar', props); export const luxonLocalizer = () => ({})`
            : path === 'drag' ? 'export default Calendar => Calendar'
              : `import React from 'react'; export const PageHeader = ({action}) => action; export const Modal = ({children, onClose}) => React.createElement('dialog', {onClose}, children)`,
        }))
      },
    }],
  })
  const file = new URL('../node_modules/.tmp/agenda-navigation.cjs', import.meta.url)
  await mkdir(new URL('.', file), { recursive: true })
  await writeFile(file, result.outputFiles[0].contents)
  createRequire(import.meta.url)(fileURLToPath(file))
})
