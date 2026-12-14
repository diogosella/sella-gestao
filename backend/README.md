# API do Sella

O sistema usa Supabase Free para PostgreSQL e Auth. O Storage de comprovantes antigos foi preservado, sem envio ou consulta de arquivos na versão atual. Flask concentra autenticação e validação; o navegador usa somente a API no mesmo domínio. Não é necessária senha de conexão PostgreSQL no runtime: operações parametrizadas passam por RPCs com EXECUTE restrito ao papel de servidor. O esquema `sella` continua privado.

## Executar localmente

Python 3.11+ e Node.js compatível com o Vite do projeto:

```powershell
cd backend
python -m pip install -r requirements.txt
python run_server.py
```

Em outro terminal:

```powershell
cd my-app
npm ci
npm run dev
```

Acessar `http://localhost:5173`, entrar com a conta administrativa criada no Supabase. Vite encaminha `/api` para `127.0.0.1:5153`. Abrir por outro hostname ou porta exige ajustar `APP_ORIGIN`. O login foi confirmado pelo usuário no ambiente local.

O backend lê `backend/.env` sem sobrescrever variáveis do ambiente. Configurar conforme `.env.example`: URL, Secret key, Publishable key, bucket, `APP_SECRET`, ambiente e origem. Nenhum desses valores deve ser enviado no chat ou incluído no Git. A chave pública pode aparecer no frontend; a Secret key nunca pode usar prefixo `VITE_`.

`APP_SECRET` deve ser aleatório e persistente, com pelo menos 32 caracteres; é usado para proteger os identificadores da limitação de tentativas. Não usar o placeholder do exemplo. Não há senha de aluno, cadastro público na interface ou criação de contas pela API do Sella.

## Sessão e autorização

- Login por email/senha no Supabase Auth, validado no servidor. Somente o UUID em `sella.administrator` obtém sessão na aplicação.
- Tokens do provedor são usados somente durante o login e não são guardados no navegador nem no banco da aplicação.
- Cookie opaco `HttpOnly`, `SameSite=Lax`, com `Secure` em produção. Com **Lembrar de mim**, cookie e sessão duram até 30 dias; sem a opção, o cookie é de sessão do navegador e o banco limita o acesso a 12 horas. No banco fica somente seu hash, com CSRF e vínculo à sessão do Auth. Sair revoga a sessão nos dois casos.
- Toda operação protegida verifica se a sessão existe, não expirou, pertence à administradora e continua válida no Auth. Revogação da sessão do Auth invalida o acesso; logout revoga a sessão da aplicação.
- Escritas exigem origem exata, cabeçalho da aplicação e token CSRF. A autenticação também valida a origem e limita tentativas por IP e email, sem guardar esses identificadores em texto claro no limitador.
- Gravações usam Idempotency-Key e versões. Repetição após falha não duplica a mesma operação; edição concorrente retorna conflito para atualização dos dados.
- Erros não registram senha, cookie, corpo da requisição ou chave de servidor.

Rotas: `/api/health`, `/api/auth/session`, `/api/auth/login`, `/api/auth/logout`, `/api/state`, `/api/members`, `/api/create`, `/api/tasks`, `/api/classes/<id>`, `/api/payments/<aluno>/<mes>` e `/api/payments/<aluno>/<mes>/undo`.

## Pagamentos sem comprovantes

As confirmações usam JSON com método e versão; aluno e mês vêm da rota. Formulários antigos sem arquivos continuam aceitos para compatibilidade. Anexos em qualquer campo e metadados de arquivos enviados pelo cliente são recusados. O limite de corpo foi reduzido para 256 KB, suficiente para os cadastros atuais.

`GET /api/receipts/<id>` foi removido. Não houve exclusão de arquivos, tabelas ou histórico. A edição de Pix mantém o vínculo existente, independentemente de flags de clientes antigos. A troca de método segue a regra do banco de aposentar o vínculo sem excluir seus bytes.

O esquema e o bucket antigos continuam privados. Não há validação automática de liquidação do Pix: a confirmação continua manual.

## Dados anteriores

Alunos SQLite/MySQL e localStorage/IndexedDB não são importados automaticamente. Os arquivos e chaves anteriores foram preservados. Após login, o aviso de dados anteriores permite exportar JSON com agenda, tarefas, confirmações e comprovantes do navegador. O arquivo contém dados pessoais e deve ser guardado em local privado.

O arquivo SQLite `instance/sella-demo.sqlite3` continua separado. Para demonstração antiga, em porta diferente:

```powershell
python run_demo.py --port 5154
```

Esse modo não é a API protegida e não deve ser publicado. Dependências SQLAlchemy/MySQL no requirements são mantidas para compatibilidade com demonstração e futuras ferramentas de migração, não são usadas pelo runtime Supabase.

## Verificações

```powershell
python -m unittest discover -s backend/tests -v
```

Testes usam gateway simulado e não alteram o Supabase remoto. Testes do banco estão em `supabase/tests`. Foram feitos também teste transacional no PostgreSQL real com rollback, verificação de permissões, envio/leitura privada e exclusão dos arquivos temporários de teste pelo Storage, e verificação HTTP do proxy/API. O login real foi confirmado pelo usuário; demais fluxos visuais ainda precisam de aceite manual.

## Publicação

A hospedagem escolhida é a **Vercel**, com Flask em uma função e interface/PWA na CDN, no mesmo domínio. Use a raiz do repositório como Root Directory e siga [o guia da Vercel](../docs/publicacao-vercel.md). `app.py`, `vercel.json`, `.python-version` e `requirements.txt` na raiz definem a implantação. O requirements da raiz contém apenas as dependências necessárias à API; não inclui o banco de demonstração, bibliotecas de upload ou Waitress. Não iniciar `run_server.py` na Vercel.

As opções abaixo são para execução em um servidor tradicional:

- Executar `npm run build` em `my-app`; Flask pode servir `my-app/dist` junto à API ou ficar atrás de proxy no mesmo domínio.
- Usar `python run_server.py --host 0.0.0.0 --port PORTA` conforme a hospedagem, atrás de HTTPS. `APP_ENV=production` exige `APP_ORIGIN=https://seu-dominio` e ativa cookie Secure.
- Não usar servidor de desenvolvimento/debug na entrega. `run_server.py` usa Waitress e não cria tabelas, aplica migrações ou insere alunos ao iniciar.
- Credenciais em gerenciador de segredos da hospedagem; migrar esquema por workflow explícito, com histórico.
- Cadastro público do Auth já desativado e verificado. Antes da operação real: configurar backup externo de banco e arquivos, testar restauração, conciliar dados antigos e fazer aceite dos fluxos.
- `/api/state` mantém a carga conjunta compatível com a interface atual. Paginação e consultas por intervalo devem ser acrescentadas quando o volume justificar, antes de aumentar substancialmente o histórico de aulas/pagamentos.

Supabase Free não hospeda este processo Flask automaticamente. A implantação externa e suas condições/custos permanecem uma etapa separada.
