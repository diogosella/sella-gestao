import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { resolve, extname, join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

test('PWA no navegador: instalação, cache público, abertura offline e retorno online', { timeout: 60000 }, async () => {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  let workerRevision = 0
  let signedIn = false
  const logins = []
  const classFixture = { id: 'aula-teste', title: 'Pilates no fuso do estúdio', start: '2026-12-31T11:00:00.000Z', end: '2026-12-31T11:50:00.000Z', notes: '', version: 1 }
  let savedClass
  let member = { id: 1, name: 'Aluno fictício', tel: '11900001111', email: 'aluno@teste.invalid', paymentDay: '10', subscription: 'monthly', version: 1 }
  let memberEdit
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'lembrar@teste.invalid' }
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' }
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname
    if (path.startsWith('/api/')) {
      let status = 200, body
      if (path === '/api/auth/login') {
        let data = ''
        for await (const chunk of request) data += chunk
        logins.push(JSON.parse(data))
        signedIn = true
        body = { user, csrf: 'csrf-ficticio' }
      } else if (path === '/api/auth/logout') { signedIn = false; body = { ok: true } }
      else if (path === '/api/auth/session') body = { user: signedIn ? user : null, csrf: signedIn ? 'csrf-ficticio' : null }
      else if (path === '/api/state' && signedIn) body = { members: [member], tasks: [], classes: [classFixture], payments: {} }
      else if (path === '/api/members/1' && request.method === 'PATCH' && signedIn) {
        let data = ''
        for await (const chunk of request) data += chunk
        memberEdit = JSON.parse(data)
        if (memberEdit.version !== member.version) {
          status = 409
          body = { error: 'A ficha foi alterada em outro acesso.' }
        } else {
          member = { ...member, tel: memberEdit.tel, subscription: memberEdit.subscription, paymentDay: String(memberEdit.paymentDate), version: member.version + 1 }
          body = member
        }
      }
      else if (path === '/api/classes/aula-teste' && request.method === 'PUT' && signedIn) {
        let data = ''
        for await (const chunk of request) data += chunk
        savedClass = JSON.parse(data)
        body = savedClass
      }
      else { status = 401; body = { error: 'Entre na sua conta para continuar.' } }
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(body))
      return
    }
    const file = resolve(dist, '.' + path)
    if (file !== resolve(dist) && !file.startsWith(dist)) { response.writeHead(404); response.end(); return }
    try {
      let content, extension
      try { content = await readFile(file); extension = extname(file) }
      catch { content = await readFile(resolve(dist, 'index.html')); extension = '.html' }
      if (path === '/sw.js') content = Buffer.from(content.toString() + '\n// test revision: ' + workerRevision)
      response.writeHead(200, { 'Content-Type': mime[extension] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
      response.end(content)
    } catch { response.writeHead(500); response.end() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const profile = await mkdtemp(join(tmpdir(), 'sella-pwa-'))
  let context
  try {
    context = await chromium.launchPersistentContext(profile, { channel: process.env.PWA_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'), headless: true, timezoneId: 'Asia/Tokyo' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const url = 'http://127.0.0.1:' + server.address().port
    await page.goto(url)
    await page.getByRole('heading', { name: 'Entrar no sistema' }).waitFor()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Page.enable')
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(installabilityErrors, [], 'o navegador não pode apontar erros de instalação')
    const manifest = await cdp.send('Page.getAppManifest')
    assert.equal(manifest.errors.length, 0)
    assert.equal(JSON.parse(manifest.data).short_name, 'Sella')
    assert.ok(JSON.parse(manifest.data).name.includes('Gestão de alunos'))
    assert.ok((await page.title()).includes('Gestão de alunos'))
    const api = await page.evaluate(async () => (await fetch('/api/receipts/teste')).status)
    assert.equal(api, 401)
    const publicCache = await page.evaluate(async () => {
      const keys = await caches.keys()
      return (await Promise.all(keys.map(async key => (await (await caches.open(key)).keys()).map(request => new URL(request.url).pathname)))).flat().sort()
    })
    assert.deepEqual(publicCache, ['/fonts/dm-sans-latin.woff2', '/icons/icon-180.png', '/icons/icon-192.png', '/icons/icon-512.png', '/offline.html'])
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('heading', { name: 'Você está sem conexão' }).waitFor()
    assert.equal(await page.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true)
    assert.equal(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px "DM Sans"') }), true)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await context.setOffline(false)
    await page.getByRole('link', { name: 'Tentar novamente' }).click()
    await page.getByRole('heading', { name: 'Entrar no sistema' }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await page.getByRole('button', { name: 'Instalar aplicativo' }).waitFor()
    await page.getByLabel('E-mail').fill('teste-pwa@exemplo.invalid')
    workerRevision++
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update())
    await page.getByText('Atualização disponível.', { exact: true }).waitFor()
    assert.equal(await page.getByLabel('E-mail').inputValue(), 'teste-pwa@exemplo.invalid', 'uma atualização não pode recarregar a página durante o preenchimento')
    assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), true)
    await page.getByRole('button', { name: 'Depois', exact: true }).click()
    assert.equal(await page.getByText('Atualização disponível.', { exact: true }).count(), 0)
    const remember = page.getByRole('checkbox', { name: 'Lembrar de mim' })
    assert.equal(await remember.isChecked(), false)
    assert.equal(await page.getByLabel('Senha', { exact: true }).getAttribute('autocomplete'), 'current-password')
    await page.getByLabel('E-mail', { exact: true }).fill(user.email)
    await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-do-teste')
    await remember.check()
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.getByRole('heading', { name: 'Visão geral', exact: true }).waitFor()
    assert.equal(logins.at(-1).remember, true)
    const saved = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
    assert.deepEqual(saved, { 'sella.login.email': user.email })
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await page.getByRole('heading', { name: 'Entrar no sistema' }).waitFor()
    assert.equal(await page.getByLabel('E-mail', { exact: true }).inputValue(), user.email)
    assert.equal(await page.getByLabel('Senha', { exact: true }).inputValue(), '')
    assert.equal(await remember.isChecked(), true)
    await remember.uncheck()
    await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-do-teste')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await page.getByRole('heading', { name: 'Visão geral', exact: true }).waitFor()
    assert.equal(logins.at(-1).remember, false)
    assert.equal(await page.evaluate(() => localStorage.getItem('sella.login.email')), null)
    await page.goto(url + '/agenda?date=2026-12-31')
    await page.getByRole('button', { name: 'Dia', exact: true }).click()
    await page.getByText('08:00 – 08:50', { exact: true }).waitFor()
    await page.getByText(classFixture.title, { exact: true }).click()
    assert.equal(await page.locator('input[name="start"]').inputValue(), '08:00')
    const save = page.waitForResponse(response => response.url().endsWith('/api/classes/aula-teste') && response.request().method() === 'PUT')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    assert.equal((await save).status(), 200)
    assert.equal(savedClass.start, classFixture.start)
    assert.equal(savedClass.end, classFixture.end)
    await page.goto(url + '/members')
    await page.getByRole('button', { name: 'Ver detalhes de Aluno fictício' }).click()
    await page.getByRole('button', { name: 'Editar ficha' }).click()
    await page.getByRole('dialog', { name: 'Editar ficha do aluno' }).waitFor()
    assert.equal(await page.getByLabel('Telefone', { exact: true }).inputValue(), member.tel)
    await page.getByLabel('Telefone', { exact: true }).fill('(11) 98888-7777')
    await page.getByLabel('Periodicidade do pagamento').selectOption('quarterly')
    await page.getByLabel('Dia de pagamento').fill('29')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    const profileDialog = page.getByRole('dialog', { name: 'Ficha do aluno', exact: true })
    await profileDialog.getByText('Dia 29').waitFor()
    assert.deepEqual(memberEdit, { tel: '(11) 98888-7777', subscription: 'quarterly', paymentDate: 29, version: 1 })
    await profileDialog.getByRole('button', { name: 'Editar ficha' }).click()
    member = { ...member, version: 3, paymentDay: '27' }
    await page.getByLabel('Dia de pagamento').fill('30')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await page.getByText('A ficha foi alterada em outro acesso.').waitFor()
    assert.equal(await page.getByLabel('Dia de pagamento').inputValue(), '30')
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await page.getByText('Dia 27', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await page.getByRole('heading', { name: 'Entrar no sistema' }).waitFor()
    assert.equal(await page.getByLabel('E-mail', { exact: true }).inputValue(), '')
    assert.deepEqual(errors, [])
  } finally {
    if (context) await context.close()
    await new Promise(resolve => server.close(resolve))
    if (!resolve(profile).startsWith(resolve(tmpdir()) + sep + 'sella-pwa-')) throw new Error('Diretório de teste inesperado')
    await rm(profile, { recursive: true, force: true })
  }
})
