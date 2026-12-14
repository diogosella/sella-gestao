# Supabase — estado da integração

Projeto `vvpsehaiqtfoucualwuk`, “Sella Management”, API `https://vvpsehaiqtfoucualwuk.supabase.co`. Plano Free, sem contratação de extras, branches ou recursos pagos nesta implementação.

## Aplicado e verificado em 13/12/2026

- Migrações `20261213190016_initial_schema` e `20261213192414_protected_api`, nomes locais sincronizados com o histórico remoto. Não reaplicar manualmente.
- Esquema `sella`: administrator, members, classes, tasks, payments, receipts, audit_events, web_sessions, login_attempts e requests.
- Todas as tabelas têm RLS; anon/authenticated não têm acesso ao esquema nem às RPCs de servidor.
- Bucket `sella-comprovantes` privado, PDF/JPEG/PNG/WEBP, limite de 10 MB.
- Uma única conta administrativa confirmada e vinculada. Não foram alterados email ou senha.
- Login real pelo sistema confirmado pelo usuário; cookie opaco, sessão server-side, validação da sessão do Auth, CSRF, limitação de tentativas, idempotência e controle de versão.
- Alunos, tarefas, aulas e confirmações da interface agora usam a API protegida; comprovantes usam Storage privado por mediação do backend.

Os nomes das tabelas são internos. A interface e os erros ao usuário continuam em português do Brasil. Não foi acrescentado contrato, valor, cobrança automática, recorrência ou vínculo de participantes fora do escopo aprovado.

## Arquitetura

```text
React → /api no mesmo domínio → Flask
                                  ├── Supabase Auth
                                  ├── RPCs de servidor → esquema privado sella
                                  └── Storage privado
```

`public.sella_api` e `public.sella_session` são SECURITY INVOKER, sem SQL dinâmico, com search_path fixo. EXECUTE somente para service_role; não são endpoints para o navegador. A primeira exige o UUID administrativo fornecido pelo backend após validar a sessão. A segunda implementa sessões e limitação de tentativas. Não habilitar `sella` nos esquemas expostos pela Data API.

Flask usa apenas as chaves de servidor e pública do projeto, sem conexão direta PostgreSQL ou DATABASE_URL no runtime. A configuração SQLAlchemy/DATABASE_URL anterior fica restrita à demonstração legada. Nunca inserir Secret key, senha de banco ou cookie em variável VITE_, frontend ou Git.

Com **Lembrar de mim**, cookie e sessão da aplicação duram no máximo 30 dias. Sem essa opção, o cookie não é persistente e a sessão no banco mantém o limite de 12 horas. A migração `20261214032539_remember_login.sql` acrescenta a opção sem prolongar sessões já existentes. Somente o hash do token fica no banco. O vínculo com `auth.sessions` permite recusar uma sessão revogada pelo Auth, além da expiração/revogação da própria aplicação. Tokens JWT/refresh do provedor não são persistidos pelo aplicativo. Sessões expiradas são removidas na criação de novas sessões.

## Testes

```powershell
cd supabase
npm ci
npm test
npm run check:connection
```

Node.js 22+ para o diagnóstico. Ele somente lê Auth e não exibe chaves nem identidades de usuários. Não certifica autorização de dados, migrações, backup ou upload por si só.

Os testes locais usam PostgreSQL embarcado PGlite com estruturas mínimas de Auth/Storage. Verificam as duas migrações, privilégios, autorização, sessão, limitação de tentativas, controle de versão, idempotência e regras de comprovantes. Não substituem os testes HTTP do backend nem simulação visual de navegador.

Verificação remota realizada: funções sob o papel service_role, recusa de anon/authenticated, estado inicial vazio, operações transacionais com rollback e Storage real com upload, download autenticado, acesso público recusado e limpeza dos objetos temporários de teste. Não ficou cadastro fictício dessas verificações na nuvem. O banco SQLite e os dados anteriores do navegador foram preservados, sem importação silenciosa.

## Reproduzir em um projeto novo

1. Criar projeto Free dedicado, sem ativar recursos pagos.
2. Criar uma conta confirmada em Authentication → Users, com senha definida pelo próprio operador no painel.
3. Desabilitar “Allow new users to sign up” na configuração de Auth.
4. Aplicar as migrações versionadas pelo workflow de migrações do Supabase, uma única vez.
5. Provisionar `sella.administrator` com o UUID dessa conta. Nenhuma política permite autopromoção de usuários.
6. Conferir bucket privado e ausência de políticas amplas herdadas em storage.objects.
7. Configurar `backend/.env` conforme exemplo e iniciar a API. Instruções em [../backend/README.md](../backend/README.md).

## Pendências para entrega operacional

- Cadastro público desativado e confirmado pelo endpoint do Auth (`disable_signup=true`). Login das contas existentes permanece disponível; a aplicação continua autorizando somente a administradora vinculada.
- O único aviso de segurança na severidade warning/critical foi proteção contra senhas vazadas desabilitada. O recurso exige Pro ou superior e não foi ativado para respeitar o plano gratuito. [Remediação e limite de plano](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- RLS sem políticas em tabelas privadas e índices ainda não usados são avisos informativos esperados; não criar políticas permissivas para silenciar esses avisos.
- Configurar backup externo e restauração de banco **e bytes do Storage**; backup do banco não inclui os arquivos.
- Reconciliar/importar os dados antigos, se necessários, usando mapa de IDs. A exportação do navegador preserva os anexos e não faz a importação automaticamente.
- Definir conciliação de objetos órfãos/versões antigas, retenção e monitoramento de espaço antes de atingir as cotas. Sem descarte automático nesta versão.
- Publicar React/Flask com HTTPS, configurar origem/cookies de produção e fazer aceite dos fluxos no computador e celular. Essa hospedagem é independente do Supabase.

Referências: [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [sessões](https://supabase.com/docs/guides/auth/sessions), [Storage privado](https://supabase.com/docs/guides/storage/security/access-control), [migrações](https://supabase.com/docs/guides/local-development/database-migrations), [backups](https://supabase.com/docs/guides/platform/backups), [plano Free](https://supabase.com/pricing).
