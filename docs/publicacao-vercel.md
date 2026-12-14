# Publicar o Sella na Vercel

Repositório: https://github.com/diogosella/sella-gestao

## O que está preparado

- `app.py`: entrada WSGI do Flask; na Vercel força o modo de produção e cookies Secure.
- `requirements.txt` e `.python-version`: dependências mínimas da API e Python 3.13.
- `vercel.json`: build, função Python, cabeçalhos de cache e rotas do React.
- `my-app/scripts/build-vercel.mjs`: copia o build do React/PWA para `public`, servido pela CDN.
- A função também inclui explicitamente `my-app/dist/**`. Isso permite ao Flask entregar a interface e os arquivos PWA quando a camada de arquivos estáticos não os encaminha à CDN, sem incluir fontes, dependências de desenvolvimento ou credenciais.
- `.vercelignore` e exclusões da função: mantêm credenciais, dados locais, testes e material de desenvolvimento fora da implantação. `my-app/public` precisa ser enviado: contém os arquivos de instalação.

A interface e `/api` compartilham a mesma origem. O login continua usando cookie HttpOnly e CSRF. Nenhum banco, arquivo de comprovante ou cadastro fictício é criado ao publicar. O banco Supabase atual e suas permissões permanecem como estão.

## 1. Importar o repositório

No painel https://vercel.com/new, conectar o GitHub e importar `diogosella/sella-gestao`.

| Campo | Configuração |
| --- | --- |
| Root Directory | Raiz do repositório (`./`); não selecionar `my-app` ou `backend` |
| Framework Preset | Flask |
| Production Branch | `main` |
| Node.js | 24.x |
| Python | 3.13, definido por `.python-version` |
| Build Command | Usar o definido em `vercel.json` |
| Output Directory | `public`, definido em `vercel.json` |

Não usar `python backend/run_server.py` ou Waitress como Start Command na Vercel. A plataforma carrega a instância `app` da entrada WSGI. Não é necessário criar outro serviço no Render.

## 2. Configurar variáveis

Em **Environment Variables**, adicionar as variáveis do servidor para **Production** antes do deploy:

| Nome | Valor |
| --- | --- |
| `SUPABASE_URL` | `https://vvpsehaiqtfoucualwuk.supabase.co` |
| `SUPABASE_SECRET_KEY` | Secret key existente, diretamente do painel do Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key do mesmo projeto |
| `APP_SECRET` | Segredo aleatório e persistente, com pelo menos 32 caracteres |
| `APP_ENV` | `production` |
| `APP_ORIGIN` | URL HTTPS exata do domínio principal de produção, sem caminho |
| `VITE_API_URL` | `/api` |

Não enviar valores secretos pelo chat, não adicioná-los ao Git e não usar prefixo `VITE_` nas variáveis do servidor. A interface não precisa de chaves do Supabase. `SUPABASE_STORAGE_BUCKET` não é necessário para a versão sem comprovantes.

É possível reutilizar o `APP_SECRET` local ou gerar outro no próprio terminal, sem compartilhá-lo:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Copiar o resultado somente para a variável do servidor. Manter o valor estável entre publicações.

`APP_ORIGIN` deve corresponder ao endereço que o usuário abrirá, por exemplo `https://nome-real-do-projeto.vercel.app`. Não usar localhost, wildcard ou o domínio do Supabase. Se o domínio definitivo só ficar conhecido após criar o projeto, ajustar a variável e fazer **Redeploy** antes de tentar o login. Mudanças nas variáveis exigem uma nova implantação.

Não liberar produção para toda URL de preview nem copiar automaticamente credenciais reais para Preview/Development. Para previews com login, usar ambiente de teste e origem específica. A configuração é deliberadamente restrita à origem cadastrada.

## 3. Publicar

Conferir o plano da conta e iniciar **Deploy**. O plano Hobby tem restrição de uso pessoal/não comercial; para a operação do estúdio, escolher um plano compatível, sem contratar nada automaticamente.

O build instala o frontend, gera `dist` e copia os arquivos públicos. A Vercel instala as dependências Python da raiz e cria a função Flask. O endereço HTTPS é fornecido pela plataforma.

Se houver falha, consultar **Build Logs**; se o build concluir mas o login falhar, consultar **Runtime Logs** sem divulgar credenciais, cookies ou corpos de requisição. Não desativar origem, CSRF ou autenticação para resolver uma configuração incorreta.

## 4. Conferir no endereço publicado

1. Abrir `/api/health`: deve responder HTTP 200 com `status: ok`.
2. Abrir `/api/state` sem login: deve responder HTTP 401, sem dados de alunos.
3. Recarregar `/members`, `/agenda` e `/payments`: devem abrir o React, mantendo a URL.
4. Entrar com a conta administrativa; conferir dados existentes e testar sair/entrar.
5. Testar um cadastro fictício identificado como teste, uma aula e uma tarefa.
6. Confirmar, editar e desfazer pagamento de teste com os métodos disponíveis. Não deve existir campo de anexo ou botão de comprovante.
7. Conferir `/manifest.webmanifest`, `/sw.js` e os ícones: devem retornar os arquivos corretos, sem redirecionar para login ou HTML indevido.
8. Instalar no computador/Android e, no iPhone, pelo Safari → Compartilhar → Adicionar à Tela de Início.
9. Após uma primeira visita online, testar abertura sem internet e reconexão.

Autenticação por senha deve ser feita pelo usuário, sem compartilhar a senha. A validação local já executada não substitui a conferência na hospedagem, nem o aceite em aparelho físico.

## Comprovantes antigos

Uploads, consulta e download foram removidos da interface e API. Os arquivos já gravados, o bucket e as tabelas não foram apagados. O histórico financeiro permanece. A edição de Pix mantém o vínculo antigo; mudar o método segue a regra existente de aposentar o vínculo sem apagar o arquivo. Os dados locais anteriores ainda podem ser exportados pela função de backup legado.

Não é preciso aplicar migrações novas para esta implantação. A recuperação de backups do banco e dos arquivos históricos continua sendo uma tarefa operacional separada.

## Conferências locais feitas nesta preparação

- 34 testes do frontend aprovados, incluindo preferências de login, renderização sem campo de comprovante e compatibilidade dos dados antigos.
- 26 testes da API/entrada Vercel aprovados, incluindo sessão persistente opcional, origem exata, cookie Secure, bloqueio de anexos e preservação do vínculo antigo de Pix.
- 32 testes PostgreSQL aprovados, incluindo os limites de 12 horas/30 dias e revogação de sessões lembradas.
- Teste de navegador do PWA aprovado, com cache público, abertura offline, reconexão e atualização sem perder preenchimento.
- Build TypeScript/Vite, ESLint e montagem da pasta pública aprovados.

A execução do build na infraestrutura da Vercel e o login no endereço de produção ainda dependem da importação e configuração da conta.

## Referências

- Flask na Vercel: https://vercel.com/docs/frameworks/backend/flask
- Configuração do projeto: https://vercel.com/docs/project-configuration/vercel-json
- Termos do plano Hobby: https://vercel.com/legal/terms
