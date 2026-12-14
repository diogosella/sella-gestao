// Read-only diagnostic: never prints tokens, user identities, or response bodies.
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'

async function env(relative) {
  try { return parseEnv(await readFile(new URL(relative, import.meta.url), 'utf8')) }
  catch { return {} }
}

const front = await env('../../my-app/.env.local')
const back = await env('../../backend/.env')
const url = 'https://vvpsehaiqtfoucualwuk.supabase.co'
if (front.VITE_SUPABASE_URL !== url || back.SUPABASE_URL !== url) {
  console.error('As URLs locais devem corresponder ao projeto Sella configurado.')
  process.exit(1)
}
const publicKey = front.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = back.SUPABASE_SECRET_KEY
if (!publicKey?.startsWith('sb_publishable_') || !secretKey?.startsWith('sb_secret_')) {
  console.error('Preencha a Publishable key em my-app/.env.local e a Secret key em backend/.env.')
  process.exit(1)
}
try {
  const [settings, users] = await Promise.all([
    fetch(url + '/auth/v1/settings', { headers: { apikey: publicKey }, signal: AbortSignal.timeout(12000), redirect: 'error' }),
    fetch(url + '/auth/v1/admin/users?page=1&per_page=2', { headers: { apikey: secretKey }, signal: AbortSignal.timeout(12000), redirect: 'error' }),
  ])
  if (!settings.ok || !users.ok) {
    console.error(`Falha na conexão: Auth HTTP ${settings.status}; administração HTTP ${users.status}.`)
    process.exitCode = 1
  } else {
    const auth = await settings.json()
    const accounts = await users.json()
    console.log('Conexão com Auth: OK. Credenciais não exibidas.')
    console.log(auth.disable_signup ? 'Cadastro público: desabilitado.' : 'PENDENTE: desabilitar cadastro público nas configurações de Auth.')
    const count = accounts.users?.length ?? 0
    console.log(count === 0 ? 'PENDENTE: criar a conta administrativa em Authentication → Users.' : count === 1 ? 'Uma conta encontrada. O vínculo administrativo deve ser conferido no banco.' : 'Mais de uma conta encontrada. É necessário escolher a única administradora autorizada.')
    console.log('Este diagnóstico não verifica migrações, autorização da API nem upload de comprovantes.')
  }
} catch {
  console.error('Não foi possível concluir a conexão. Verifique rede, disponibilidade do projeto e configurações locais.')
  process.exitCode = 1
}
