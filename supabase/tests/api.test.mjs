import { before, beforeEach, afterEach, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
const admin = '00000000-0000-4000-8000-000000000001'
const stranger = '00000000-0000-4000-8000-000000000002'
const provider = '00000000-0000-4000-8000-000000000003'
const key = '00000000-0000-4000-8000-000000000004'
let db
before(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, banned_until timestamptz);
    create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`)
  const migrations = new URL('../migrations/', import.meta.url)
  for (const file of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, migrations), 'utf8'))
  }
})
beforeEach(async () => {
  await db.exec('begin')
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'teste@teste.invalid',now()),($2,'outro@teste.invalid',now())", [admin, stranger])
  await db.query('insert into auth.sessions(id,user_id) values($1,$2)', [provider, admin])
  await db.query('insert into sella.administrator(auth_user_id) values($1)', [admin])
  await db.exec('set local role service_role')
})
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db.close() })
async function api(action, data = {}, request = null, fingerprint = '') {
  return (await db.query('select public.sella_api($1,$2,$3::jsonb,$4,$5) as result', [action,admin,JSON.stringify(data),request,fingerprint])).rows[0].result
}
async function session(action, data) {
  return (await db.query('select public.sella_session($1,$2::jsonb) as result', [action,JSON.stringify(data)])).rows[0].result
}
async function member() {
  return (await api('member_create', { name:'Teste',tel:'11000000000',email:'teste@teste.invalid',birth:'1990-01-01',cpf:'00000000000',cep:'00000000',street:'Teste',housenum:'s/n',district:'Teste',city:'Teste',registerDate:'2026-12-13',subscription:'monthly',paymentDate:10 })).id
}
test('papel de navegador não pode chamar RPCs de servidor', async () => {
  await db.exec('set local role authenticated')
  await assert.rejects(session('get',{hash:'a'.repeat(64)}), /permission denied/)
})
test('edição da ficha preserva pagamentos e cadastros e recusa uma versão antiga', async () => {
  const id = await member()
  const before = (await api('state')).members[0]
  const payment = await api('payment_confirm', { memberId: id, month: '2026-12', method: 'pix', version: 0 })
  const changes = { id, version: before.version, tel: '(11) 98888-7777', subscription: 'quarterly', paymentDate: 29 }
  const updated = await api('member_update', changes, key, 'edicao-teste')
  assert.deepEqual(updated, { ...before, tel: changes.tel, subscription: 'quarterly', paymentDay: '29', version: before.version + 1 })
  assert.deepEqual(await api('member_update', changes, key, 'edicao-teste'), updated)
  await db.exec('savepoint stale_member')
  await assert.rejects(api('member_update', { ...changes, tel: '11999999999' }), /ficha foi alterada/)
  await db.exec('rollback to savepoint stale_member')
  const state = await api('state')
  assert.deepEqual(state.members, [updated])
  assert.deepEqual(state.payments['2026-12'][id], payment)
})
test('papel de navegador não pode editar fichas pela RPC', async () => {
  await db.exec('set local role authenticated')
  await assert.rejects(api('member_update', { id: 1 }), /permission denied/)
})
test('chave de servidor não transforma usuário comum em administrador', async () => {
  await assert.rejects(db.query("select public.sella_api('state',$1)",[stranger]), /sem acesso administrativo/)
})
test('sessão só é criada para a administradora com sessão válida no Auth', async () => {
  const result = await session('create',{hash:'a'.repeat(64),user_id:admin,provider_session_id:provider,csrf:'csrf-teste'})
  assert.equal(result.id, admin)
  assert.equal((await session('get',{hash:'a'.repeat(64)})).csrf,'csrf-teste')
  await session('delete',{hash:'a'.repeat(64)})
  assert.equal(await session('get',{hash:'a'.repeat(64)}),null)
})
test('sessão inválida do provedor é recusada', async () => {
  await assert.rejects(session('create',{hash:'a'.repeat(64),user_id:admin,provider_session_id:key,csrf:'csrf'}), /sem acesso administrativo/)
})

test('lembrar acesso dura 30 dias; sessões comuns mantêm limite de 12 horas', async () => {
  for (const [remember, hours, hash] of [[undefined, 12, 'a'], [false, 12, 'b'], [true, 720, 'c']]) {
    await session('create', {hash: hash.repeat(64), user_id: admin, provider_session_id: provider, csrf: 'teste', ...(remember === undefined ? {} : {remember}), expires_at: '2999-01-01'})
    const row = (await db.query('select extract(epoch from (expires_at-created_at))/3600 as hours from sella.web_sessions where token_hash=$1', [hash.repeat(64)])).rows[0]
    assert.equal(Number(row.hours), hours)
  }
})

test('opção de lembrar exige booleano, sem aceitar strings ou durações arbitrárias', async () => {
  for (const remember of ['true', 1, null, {}, []]) {
    await db.exec('savepoint invalid_remember')
    await assert.rejects(session('create', {hash:'a'.repeat(64),user_id:admin,provider_session_id:provider,csrf:'teste',remember}), /Opção de sessão inválida/)
    await db.exec('rollback to savepoint invalid_remember')
  }
})

test('sessão lembrada respeita expiração e revogação, inclusive do provedor', async () => {
  const data = {hash:'a'.repeat(64),user_id:admin,provider_session_id:provider,csrf:'teste',remember:true}
  await session('create', data)
  await session('delete', {hash:data.hash})
  assert.equal(await session('get', {hash:data.hash}), null)
  await session('create', data)
  await db.query("update sella.web_sessions set expires_at=now()-interval '1 second' where token_hash=$1", [data.hash])
  assert.equal(await session('get', {hash:data.hash}), null)
  await session('create', data)
  await db.exec('reset role')
  await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1", [provider])
  await db.exec('set local role service_role')
  assert.equal(await session('get', {hash:data.hash}), null)
})
test('limitação de tentativas impede a sexta tentativa no período', async () => {
  for(let i=0;i<5;i++) assert.equal((await session('throttle',{key:'login'})).allowed,true)
  assert.equal((await session('throttle',{key:'login'})).allowed,false)
})
test('criação idempotente retorna o mesmo resultado sem duplicar', async () => {
  const first=await api('task_create',{text:'Teste'},key,'fingerprint')
  const second=await api('task_create',{text:'Teste'},key,'fingerprint')
  assert.equal(first.id,second.id)
  assert.equal((await api('state')).tasks.length,1)
})
test('reutilização da chave com outro conteúdo é recusada', async () => {
  await api('task_create',{text:'Teste'},key,'primeiro')
  await assert.rejects(api('task_create',{text:'Outro'},key,'segundo'), /já foi utilizada/)
})
test('versão antiga não sobrescreve tarefa alterada', async () => {
  const task=await api('task_create',{text:'Teste'})
  await api('task_update',{id:task.id,version:1,done:true})
  await assert.rejects(api('task_update',{id:task.id,version:1,done:false}), /outro acesso/)
})
test('aulas podem ser criadas, atualizadas e excluídas pela API restrita', async () => {
  const initial={id:key,title:'Teste',start:'2026-12-13T08:00:00-03:00',end:'2026-12-13T08:50:00-03:00',notes:'',version:0}
  const saved=await api('class_save',initial)
  assert.equal(saved.version,1)
  const changed=await api('class_save',{...initial,title:'Outro',version:1})
  assert.equal(changed.version,2)
  await api('class_delete',{id:key,version:2})
  assert.equal((await api('state')).classes.length,0)
})
test('confirmação e reversão preservam o comprovante e são consultáveis no estado', async () => {
  const id=await member()
  const receipt={id:key,key:key+'.pdf',name:'Teste.pdf',type:'application/pdf',size:100,sha256:'a'.repeat(64)}
  const confirmed=await api('payment_confirm',{memberId:id,month:'2026-12',method:'pix',version:0,receipt})
  await db.exec('set constraints all immediate')
  assert.equal(confirmed.receipt.id,key)
  const undone=await api('payment_undo',{memberId:id,month:'2026-12',version:confirmed.version})
  assert.equal(undone.paid,false)
  assert.equal(undone.receipt.id,key)
  assert.equal((await api('state')).payments['2026-12'][id].paid,false)
})
