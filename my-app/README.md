# Tamiris Sella · Gestão de alunos

Interface para acompanhar alunos, pagamentos, agenda e tarefas de um estúdio de pilates. React 18, TypeScript e Vite.

## Executar

Use Node.js 22.18 ou superior (os testes usam o suporte nativo a TypeScript do Node).

```powershell
cd my-app
npm ci
npm run dev
```

Acesse o endereço indicado pelo Vite, normalmente `http://localhost:5173`.

Todos os módulos usam a API Flask protegida. O frontend chama `/api` no mesmo domínio; Vite encaminha para `127.0.0.1:5153`. O frontend informa quando ela está indisponível e não preenche a interface com dados fictícios. Manter `VITE_API_URL=/api` para preservar o fluxo de cookie e origem. Reinicie o Vite depois de alterar variáveis.

O backend usa Supabase Auth e PostgreSQL. O Storage privado anterior foi preservado, mas o envio e a consulta de comprovantes foram removidos. Iniciar com `python run_server.py` em `../backend`; configurações e dependências em [backend/README.md](../backend/README.md). Não é necessário configurar MySQL ou senha de conexão PostgreSQL no runtime. A API não aplica migrações nem cria dados de teste ao iniciar.

## Fluxos disponíveis

- **Visão geral:** aulas em um bloco vertical à esquerda; tarefas e mensalidades empilhadas à direita.
- **Alunos:** busca por nome, telefone e e-mail, filtro por periodicidade do plano e ficha com os dados fornecidos pela API.
- **Novo aluno:** formulário agrupado em informações pessoais, endereço e plano, com validação de formato, estado de envio e recuperação de erros sem apagar o que foi digitado.
- **Pagamentos:** seleção de mês, busca, filtros por situação e confirmação manual com método de pagamento. É possível consultar, editar e desfazer a confirmação. Não há envio ou consulta de comprovantes.
- **Agenda:** mês, semana, dia e lista em português; adicionar, editar, excluir, arrastar e redimensionar aulas.
- **Tarefas:** adicionar, concluir, reabrir e excluir, com persistência no servidor. Dados antigos do navegador podem ser exportados separadamente.

## Limites de armazenamento e pagamentos

Login obrigatório para a conta administrativa. O navegador recebe cookie HttpOnly e mantém somente o token CSRF em memória; não armazena JWT ou refresh token do Supabase. A Secret key é exclusiva do backend. Todos os módulos são persistidos no Supabase pela API e atualizados ao retornar à aba.

No login, **Lembrar de mim** mantém o acesso por até 30 dias e preenche o e-mail nas próximas entradas. Sem marcar, a sessão depende do cookie de sessão do navegador e expira em até 12 horas no servidor. Sair encerra o acesso em ambos os casos. O sistema guarda somente o e-mail como preferência local, nunca a senha. O preenchimento de senha usa o gerenciador do próprio navegador (`autocomplete="current-password"`).

Novos pagamentos são separados por aluno/mês no PostgreSQL. Confirmar dezembro não confirma janeiro. Gravações aguardam resposta do servidor e usam idempotência/versão para evitar duplicação e sobrescrita. Em conflitos, atualizar os dados antes de tentar novamente.

localStorage e IndexedDB anteriores foram preservados. O aviso de dados anteriores permite baixar cópia JSON com tarefas, agenda, confirmações e arquivos. Não são misturados automaticamente ao banco remoto, pois IDs de alunos de bases distintas não são equivalentes. A chave ainda mais antiga `confirmPaid` não é importada por não conter competência. A base SQLite de demonstração permanece separada.

Métodos: Pix, dinheiro, cartão de crédito/débito, transferência e boleto. As confirmações são enviadas em JSON, sem arquivos. A API recusa anexos e não disponibiliza a antiga rota de download.

Desfazer preserva método e histórico. Nenhum comprovante anterior foi excluído do Supabase. Edições de Pix preservam o vínculo anterior; a mudança para outro método segue a regra existente de aposentar o vínculo, sem apagar o arquivo. Os utilitários antigos de IndexedDB permanecem apenas para compatibilidade e exportação de dados locais.

O atraso automático vale para planos mensais. Dias 29–31 são limitados ao último dia do mês selecionado. Planos trimestrais e anuais aparecem como **Verificar plano** até confirmação manual: os dados atuais da API não permitem calcular suas competências com segurança. Os indicadores do painel consideram somente mensalidades.

A ficha usa os dados retornados por `GET /members`. Edição de dados pessoais, controle de frequência, instrutores e recorrência de aulas não foram adicionados. A confirmação de pagamento é um registro manual, sem transferência de valores.

## Verificações

```powershell
npm run test
npm run lint
npm run build
```

Os testes cobrem o cliente de API/idempotência, vencimentos, busca, renderização e leitura de dados legados/IndexedDB. Testes de autorização, cookies e validação ficam em `backend/tests`; testes PostgreSQL em `supabase/tests`. O login real foi confirmado pelo usuário. Aceite manual dos demais fluxos, backup/restauração e publicação externa ainda precisam ser concluídos antes da entrega operacional.

## Direção visual

Usa a direção **Sella Light**, extraída da referência clara: moldura cinza, cartões brancos arredondados, roxo da marca e detalhes dourados. O espaço da marca exibe somente o logo ampliado sobre roxo. As quatro áreas principais continuam na navegação lateral; todas as páginas têm título, data e relógio na barra superior. O painel prioriza as aulas em uma coluna alta à esquerda, com tarefas e mensalidades na direita. Inclui adaptação para telas pequenas, foco visível, navegação por teclado, diálogos nativos e respeito à preferência por movimento reduzido. A agenda é carregada separadamente das demais páginas.

Para regenerar a prévia independente após alterar os componentes ou tokens, execute `npm run preview:design`.

## Aplicativo instalável (PWA)

O build inclui `manifest.webmanifest`, ícones baseados no logo, ícone para a tela inicial do iPhone e um service worker pequeno, sem dependência de serviços adicionais. A aplicação instalada abre em janela própria e usa a mesma API e o mesmo Supabase da versão web.

- **Computador e Android:** o botão **Instalar aplicativo** aparece no login e na navegação quando o navegador oferece a instalação. Também é possível usar a opção de instalação do menu do navegador.
- **iPhone/iPad:** o botão mostra instruções para abrir no Safari, tocar em **Compartilhar → Adicionar à Tela de Início** e confirmar.
- **Internet:** alunos, agenda, tarefas, pagamentos e comprovantes continuam exigindo conexão. Não existe fila de alterações nem sincronização offline.
- **Sem conexão:** uma página já aberta mostra o aviso de conexão; ao reabrir/recarregar, o service worker apresenta uma tela offline em português. Isso exige uma primeira visita online com a preparação offline concluída.
- **Privacidade:** o Cache Storage recebe somente a tela offline, três ícones e a fonte. HTML da aplicação, bundles, API, cookies de sessão, alunos e comprovantes não são adicionados ao cache pelo service worker. Dados legados de localStorage/IndexedDB anteriores não são apagados por esta implementação.
- **Atualização:** um aviso pede para fechar todas as abas/janelas do Sella e reabrir quando for conveniente. Não há recarga automática que possa interromper preenchimentos ou uploads.

O service worker é registrado somente no build de produção, em contexto seguro. `npm run dev` continua sem registrar o worker, para evitar interferência no desenvolvimento. HTTPS é obrigatório no endereço publicado; localhost/127.0.0.1 permitem testes locais. A instalação não publica nem hospeda a API: ambos precisam estar disponíveis no mesmo domínio, com `/api` encaminhado ao Flask.

### Conferir localmente

```powershell
npm run build
npm run preview -- --host localhost --port 4173
```

Essa prévia permite conferir instalação e abertura offline; o Vite Preview não substitui a hospedagem/API de produção. Para usar os módulos reais, sirva `dist` pela API Flask ou configure um proxy `/api` no mesmo domínio. A origem do backend deve corresponder ao endereço usado no teste, inclusive porta; não enfraqueça as validações de origem para contornar isso.

Teste automatizado em um navegador separado, sem acesso à conta real:

```powershell
npm run build
npm run test:pwa
```

O teste usa o Edge instalado no Windows. Em outros ambientes, instale o Chromium do Playwright com `npx playwright install chromium`; para testar outro canal disponível, defina `PWA_BROWSER_CHANNEL`. Ele serve o build por uma porta temporária, simula a API sem dados pessoais e verifica manifesto, critérios de instalação, cache público, tela offline, reconexão, largura de 390 px e atualização sem perder o preenchimento. Não instala um aplicativo no sistema operacional nem substitui o aceite em Android/iPhone físicos.

Para regenerar os ícones após uma mudança no logo: `npm run icons:pwa`. O script apenas redimensiona a marca existente sobre o roxo do estúdio; não muda o logo original. A fonte e sua licença usadas pela tela offline estão em `public/fonts`.

### Publicação

Servir o conteúdo de `dist` com HTTPS e rotas da interface retornando `index.html`. `/sw.js` deve retornar JavaScript, `/manifest.webmanifest` deve retornar `application/manifest+json`, e ambos precisam ser públicos e revalidados (`Cache-Control: no-cache`). A entrada HTML também deve ser revalidada. Não redirecione esses arquivos ao login e não aplique a regra de fallback HTML a arquivos PWA ausentes. O Flask já implementa essas regras; se houver CDN/proxy, ele deve preservá-las. `/api/*` mantém `Cache-Control: no-store`.

Antes da entrega, validar a instalação no domínio definitivo e em aparelhos físicos, incluindo seleção/envio de arquivos, abertura de PDF, teclado e retomada da sessão. O build local não equivale a uma publicação externa.

O material **vidro sutil** aprovado é aplicado aos estados selecionados, relógio e controles de ação. Cartões e campos permanecem sólidos. As regras estão em `src/styles/glass.css`, com fallback sem transparência.

Os controles da aplicação usam português do Brasil independentemente do idioma do navegador: seleção de mês e calendário próprios, datas em `dd/mm/aaaa`, horários em 24 horas, validações em português e botão de anexo localizado. Os valores enviados à API continuam em ISO (`aaaa-mm-dd`). Janelas externas do sistema operacional, como a escolha de arquivos, seguem o idioma do próprio sistema.

Os tokens e as fontes usados pela aplicação estão em [src/styles/design-system.css](src/styles/design-system.css), dentro do próprio projeto. `npm run preview:design` gera `preview/design-system-preview.html` para explorar as cinco páginas com dados fictícios, sem API ou armazenamento persistente. A prévia é um artefato local e não é enviada à hospedagem. A aplicação não depende das antigas pastas externas de referência visual.
