import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

let db
let member
const admin = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create schema storage;
    create table storage.buckets (
      id text primary key, name text not null, public boolean not null,
      file_size_limit bigint, allowed_mime_types text[]
    );
  `)
  await db.exec(await readFile(new URL('../migrations/20261213190016_initial_schema.sql', import.meta.url), 'utf8'))
  await db.query('insert into auth.users values ($1), ($2)', [admin, other])
})
beforeEach(async () => {
  await db.exec('begin')
  const result = await db.query(`insert into sella.members
    (name, phone, email, birth_date, cpf, postal_code, street, house_number, district, city, registered_on, subscription, payment_day)
    values ('Aluno teste', '11000000000', 'teste@teste.invalid', '1990-01-01', '00000000000', '00000000', 'Teste', 's/n', 'Teste', 'Teste', '2026-12-13', 'monthly', 10)
    returning id`)
  member = result.rows[0].id
})
afterEach(async () => { await db.exec('rollback') })
after(async () => { await db.close() })

async function payment(method = 'pix', month = '2026-12-01') {
  return (await db.query('insert into sella.payments (member_id, reference_month, method) values ($1, $2, $3) returning id', [member, month, method])).rows[0].id
}
async function receipt(paymentId, key = '00000000-0000-4000-8000-000000000010.pdf', size = 100) {
  return db.query(`insert into sella.receipts (payment_id, storage_key, original_name, mime_type, size_bytes, sha256)
    values ($1, $2, 'Comprovante.pdf', 'application/pdf', $3, $4) returning id`, [paymentId, key, size, 'a'.repeat(64)])
}

test('migração cria bucket privado com limite e formatos previstos', async () => {
  const bucket = (await db.query("select * from storage.buckets where id = 'sella-comprovantes'")).rows[0]
  assert.equal(bucket.public, false)
  assert.equal(Number(bucket.file_size_limit), 10485760)
  assert.deepEqual(bucket.allowed_mime_types.sort(), ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
})
test('somente uma conta pode ser administradora', async () => {
  await db.query('insert into sella.administrator (auth_user_id) values ($1)', [admin])
  await assert.rejects(db.query('insert into sella.administrator (auth_user_id) values ($1)', [other]), /duplicate key/)
})
test('vencimento fora de 1 a 31 é recusado', async () => {
  await assert.rejects(db.query('update sella.members set payment_day = 99 where id = $1', [member]), /check constraint/)
})
test('não duplica a confirmação do mesmo aluno e mês', async () => {
  await payment()
  await assert.rejects(payment(), /duplicate key/)
})
test('referências diferentes permanecem independentes', async () => {
  await payment('pix', '2026-12-01')
  await payment('cash', '2027-01-01')
  assert.equal((await db.query('select count(*)::int as count from sella.payments')).rows[0].count, 2)
})
test('referência exige o primeiro dia do mês', async () => {
  await assert.rejects(payment('pix', '2026-12-13'), /check constraint/)
})
test('Pix pode ser confirmado sem comprovante', async () => {
  await payment()
  await db.exec('set constraints all immediate')
  assert.equal((await db.query('select count(*)::int as count from sella.receipts')).rows[0].count, 0)
})
test('método diferente de Pix não aceita comprovante ativo', async () => {
  const id = await payment('cash')
  await receipt(id)
  await assert.rejects(db.exec('set constraints all immediate'), /somente para Pix/)
})
test('trocar método exige retirar o comprovante ativo na mesma transação', async () => {
  const id = await payment()
  await receipt(id)
  await db.query("update sella.payments set method = 'cash' where id = $1", [id])
  await db.query('update sella.receipts set retired_at = now() where payment_id = $1', [id])
  await db.exec('set constraints all immediate')
})
test('não aceita dois comprovantes atuais para o mesmo pagamento', async () => {
  const id = await payment()
  await receipt(id)
  await assert.rejects(receipt(id, '00000000-0000-4000-8000-000000000011.pdf'), /duplicate key/)
})
test('limite de 10 MB é aplicado também aos metadados', async () => {
  const id = await payment()
  await assert.rejects(receipt(id, undefined, 10485761), /check constraint/)
})
test('desfazer preserva registro, arquivo e histórico com identificação do ator', async () => {
  await db.query("select set_config('sella.actor_id', $1, true)", [admin])
  const id = await payment()
  await receipt(id)
  await db.query('update sella.payments set paid = false where id = $1', [id])
  await db.exec('set constraints all immediate')
  assert.equal((await db.query('select version from sella.payments where id = $1', [id])).rows[0].version, 2)
  assert.equal((await db.query('select count(*)::int as count from sella.receipts where payment_id = $1 and retired_at is null', [id])).rows[0].count, 1)
  const events = (await db.query('select event, actor_id from sella.audit_events where payment_id = $1 order by id', [id])).rows
  assert.deepEqual(events.map(row => row.event), ['payment_created', 'payment_unconfirmed'])
  assert.ok(events.every(row => row.actor_id === admin))
})
test('histórico não pode ser apagado por DML comum', async () => {
  await payment()
  await assert.rejects(db.exec('delete from sella.audit_events'), /não pode ser alterado/)
})
test('aluno com pagamento não pode ser apagado por acidente', async () => {
  await payment()
  await assert.rejects(db.query('delete from sella.members where id = $1', [member]), /foreign key/)
})
test('aula não pode atravessar a meia-noite de São Paulo', async () => {
  await assert.rejects(db.exec(`insert into sella.classes (title, starts_at, ends_at)
    values ('Teste', '2026-12-13T23:30:00-03:00', '2026-12-14T00:20:00-03:00')`), /check constraint/)
})
test('aula no mesmo dia local pode atravessar a meia-noite UTC', async () => {
  await db.exec(`insert into sella.classes (title, starts_at, ends_at)
    values ('Teste', '2026-12-13T23:30:00Z', '2026-12-14T00:20:00Z')`)
})
test('tarefa vazia é recusada', async () => {
  await assert.rejects(db.exec("insert into sella.tasks (text) values ('  ')"), /check constraint/)
})
test('tabelas negam acesso direto anônimo e autenticado', async () => {
  for (const role of ['anon', 'authenticated']) {
    const grants = (await db.query(`select has_schema_privilege($1, 'sella', 'USAGE') as usage,
      has_table_privilege($1, 'sella.members', 'SELECT') as read,
      has_table_privilege($1, 'sella.payments', 'INSERT') as write`, [role])).rows[0]
    assert.deepEqual(grants, { usage: false, read: false, write: false })
  }
  assert.equal((await db.query("select count(*)::int as count from pg_tables where schemaname = 'sella' and rowsecurity")).rows[0].count, 7)
})
test('RLS continua negando linhas mesmo se houver concessão acidental de SELECT', async () => {
  await db.exec('grant usage on schema sella to authenticated; grant select on sella.members to authenticated; set local role authenticated')
  assert.equal((await db.query('select * from sella.members')).rows.length, 0)
})
