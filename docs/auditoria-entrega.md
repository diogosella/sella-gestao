# Auditoria técnica para entrega — Sella Gestão

Data: 13/12/2026. Escopo: código atual, persistência, regras de negócio, segurança e operação para um estúdio com uma única pessoa administradora. Este documento é uma proposta; não altera os fluxos do sistema.

Atualização de escopo: o usuário definiu que a primeira entrega deve seguir a interface atual. As regras em [regras-primeira-entrega.md](regras-primeira-entrega.md) prevalecem para o escopo da implementação; ampliações sugeridas nesta auditoria não estão automaticamente incluídas.

## Parecer

A interface permite demonstrar os fluxos, mas a aplicação ainda não está pronta para armazenar a operação real do estúdio com segurança. O bloqueio principal é a fragmentação dos dados entre servidor e navegador, acompanhada da ausência de autenticação e de validação suficiente no backend.

Recomendo manter React, Flask e SQLAlchemy, centralizar os dados em uma API e usar inicialmente SQLite em disco persistente, com comprovantes em diretório privado persistente e backup externo. Essa escolha pressupõe uma única instância da aplicação. Se a hospedagem não oferecer esse modelo ou se houver múltiplas instâncias, a alternativa recomendada é PostgreSQL gerenciado e armazenamento privado de objetos.

Não é necessário reescrever a interface, introduzir microsserviços, Redis, filas ou uma plataforma de múltiplos estúdios.

## Evidências verificadas

| Área | Implementação atual | Consequência |
| --- | --- | --- |
| Backend | `backend/app.py`: somente GET `/members` e POST `/create` | Não há APIs para editar alunos, agenda, tarefas, cobranças e arquivos. |
| Banco | MySQL como configuração padrão; SQLite separado em `run_demo.py` | A demonstração não equivale a uma implantação de produção nem migra o MySQL. |
| Alunos | Cadastro e listagem via API; resposta contém apenas seis campos | Nascimento, CPF, endereço e cadastro são gravados, mas não aparecem na ficha. Não há edição nem inativação. |
| Agenda | `StudioProvider.tsx` e `useLocalState.ts`: `localStorage` | Agenda de um aparelho não acompanha o outro. Aulas têm título, horários e observações, sem participantes. |
| Tarefas | `localStorage`, chave `tasks` | Persistência por navegador, sem fonte central nem sincronização entre abas. |
| Pagamentos | `usePayments.ts` e `paymentStore.ts`: IndexedDB, com leitura legada de localStorage | Não são persistidos na API; vínculo é somente por ID do aluno e mês. |
| Comprovantes | Blobs no IndexedDB, validados pelo cliente | Não são arquivos de servidor, não têm controle de acesso no backend nem backup operacional. |
| Cobranças | Status calculado no frontend com base no cadastro atual | Não existe obrigação financeira histórica com valor e vencimento próprios. |
| Periodicidade | Mensal, trimestral e anual disponíveis no cadastro | Trimestral e anual resultam em “Verificar plano”, sem cálculo do ciclo. |
| Segurança | Sem login; CORS amplo; configuração padrão com credencial de banco no código; inicialização de desenvolvimento | Não apropriado para expor dados reais na internet. |
| Testes | 20 testes de lógica, renderização e IndexedDB passaram nesta auditoria | Não demonstram autenticação, persistência real da agenda, upload no servidor ou restauração de backup. |

Fiz também uma verificação descartável com o test client do Flask e SQLite **em memória**, sem acessar as bases existentes:

- GET `/members` sem autenticação: HTTP 200.
- POST `/create` incompleto: HTTP 500, em vez de erro de validação.
- POST `/create` sem autenticação e com dia de vencimento `99`: HTTP 200; o valor inválido foi gravado na base temporária.

Não foi feito teste de carga, auditoria de infraestrutura publicada ou teste de invasão. As recomendações de desempenho precisam ser medidas no ambiente de entrega.

## Arquitetura recomendada

```mermaid
flowchart LR
    A[Computador ou celular da administradora] -->|HTTPS| B[Mesmo domínio: interface e /api]
    B --> C[Flask em servidor de produção]
    C --> D[(SQLite em volume persistente)]
    C --> E[Comprovantes em diretório privado]
    D --> F[Backup externo criptografado]
    E --> F
```

O navegador guarda somente preferências e estado temporário da interface. Alunos, contratos, cobranças, pagamentos, tarefas, aulas e comprovantes passam a ter o servidor como fonte de verdade.

Um único usuário pode acessar de vários aparelhos. Isso exige autenticação, dados centralizados e controle contra gravações simultâneas, mesmo sem um sistema de permissões complexo.

Servir a interface e a API no mesmo domínio simplifica cookies, implantação e CORS. Usar `/api` na configuração de produção; o endereço `localhost:5153` deve ficar restrito ao desenvolvimento. HTTPS, reinício automático e verificação de saúde fazem parte da implantação.

## Escolha do banco

| Opção | Adequação | Decisão proposta |
| --- | --- | --- |
| SQLite | Uma aplicação, baixa concorrência de escrita, disco persistente local ao servidor | Melhor equilíbrio inicial para este escopo. |
| PostgreSQL gerenciado | Hospedagem sem disco persistente, várias instâncias ou necessidade de operação de banco terceirizada | Preferir nesse cenário. Não vincular a escolha somente ao número de alunos. |
| MySQL | Também atende ao domínio; já existe configuração no projeto | Se houver banco real já operado e com backup, mantê-lo pode ser mais simples que migrar. A configuração atual isoladamente não prova isso. |

SQLite não impõe um limite prático baixo de alunos para este projeto; o principal condicionante arquitetural é a concorrência de escrita e a topologia de implantação. A documentação o indica para aplicações e sites atendidos por uma aplicação, com ressalvas para muitas escritas concorrentes e múltiplos servidores. Não colocar o arquivo em compartilhamento de rede ou diretório sincronizado por OneDrive/Dropbox. [SQLite: usos adequados](https://sqlite.org/whentouse.html).

Configuração inicial: chaves estrangeiras habilitadas em cada conexão, transações curtas, WAL, tempo de espera para bloqueios e migrações versionadas com Alembic/Flask-Migrate. Uma instância da aplicação; não aumentar réplicas sem rever a escolha do banco.

Não usar `db.create_all()` como mecanismo de evolução do esquema. Não inicializar dados fictícios na base de produção. Remover a credencial padrão embutida, exigir configuração explícita de produção e usar usuário de banco com privilégios mínimos quando houver banco servidor.

## Modelo de dados mínimo

| Entidade | Dados e responsabilidade |
| --- | --- |
| `users` | Conta administrativa, hash de senha, estado da conta. Sem cadastro público. |
| `sessions` | Sessões revogáveis e com expiração, associadas à administradora. |
| `members` | Dados do aluno, ativo/inativo, datas de criação e atualização, versão para controle de concorrência. |
| `memberships` | Aluno, início/fim, periodicidade em meses, valor acordado em centavos, regra de vencimento. Preserva histórico das condições. |
| `charges` | Contrato, período de cobertura, vencimento concreto, valor em centavos, cancelamento quando aplicável. |
| `payments` | Cobrança, valor recebido, método, data real do pagamento, data de registro e reversão quando houver. |
| `receipts` | Pagamento, chave de armazenamento, nome original, tipo validado, tamanho, hash e data. |
| `classes` | Início, término, título, observações, capacidade e situação. |
| `class_members` | Vínculo entre aula e alunos; presença pode ser acrescentada se entrar no escopo da entrega. |
| `tasks` | Texto, conclusão e datas de criação/atualização. |
| `audit_events` | Eventos essenciais: confirmação/reversão de pagamento, troca de comprovante e alterações críticas. Sem copiar documentos e dados pessoais desnecessários para logs. |

Guardar dinheiro como inteiro em centavos. Documentos, CEP e telefone são texto normalizado. Campos obrigatórios devem refletir a operação: nome e contato podem bastar; avaliar se CPF, endereço e nascimento precisam ser obrigatórios em todos os cadastros.

Chaves estrangeiras e restrições devem impedir pagamentos sem cobrança e arquivos sem pagamento. Cobranças têm unicidade por contrato e período. Definir uma única confirmação ativa por cobrança na primeira versão, sem pagamentos parciais. CPF, se coletado, pode ter unicidade após normalização; não impedir automaticamente familiares com o mesmo telefone ou e-mail.

Índices iniciais: alunos por situação/nome normalizado; cobranças por vencimento e contrato; pagamentos por cobrança; aulas por início; vínculos por aula/aluno. Acrescentar índices conforme consultas reais.

## Regras que precisam existir antes da entrega

### Alunos

- Consultar ficha completa, editar e inativar; preservar histórico financeiro e aulas ao inativar.
- Validar dados no servidor, além do formulário. Datas impossíveis, plano desconhecido, dia fora de 1–31 e entradas vazias devem produzir erros de campo em português.
- Tratar duplicidade, falhas de banco e rollback. Não retornar sucesso antes do commit.
- Definir comportamento de contratos e cobranças na inativação, sem apagar débitos antigos automaticamente.

### Financeiro

O cálculo atual cria uma pendência a partir de qualquer combinação aluno/mês consultada. Isso permite pendências anteriores ao cadastro. Mudar o plano ou o dia de pagamento também pode reinterpretar meses passados. A correção é materializar cobranças com período, valor e vencimento próprios.

- Tratar mensalidade como cobrança, separada do recebimento.
- Uma assinatura trimestral gera uma cobrança pelo ciclo trimestral; uma anual, pelo ciclo anual. Registrar início da cobertura e data da próxima renovação.
- Não confundir periodicidade com parcelamento. Cobrar um plano anual em 12 parcelas exigiria uma regra adicional; deixar fora da primeira versão ou modelar explicitamente.
- Gerar cobranças por rotina idempotente, com restrição única no banco e recuperação dos períodos não processados após indisponibilidade. Uma tarefa agendada simples é suficiente.
- Não gerar períodos anteriores ao início do contrato. Alterações de plano afetam períodos futuros; cobranças antigas mantêm suas condições.
- Calcular atraso a partir do vencimento concreto e da data em `America/Sao_Paulo`; dias 29–31 ajustam ao último dia do mês quando necessário.
- Registrar valor, data efetiva e método de pagamento. Hoje existe somente o instante de confirmação no navegador.
- Confirmar com idempotência para que duplo clique ou repetição após timeout não duplique recebimentos.
- Reversão mantém o registro anterior e motivo/data; não apagar silenciosamente o histórico.
- O comprovante não comprova automaticamente a liquidação bancária. O fluxo continua sendo confirmação manual; não é necessário integrar um banco ou gerar Pix para entregar esse escopo.

### Agenda

- Persistir criação, edição, movimentação e cancelamento pela API.
- Associar alunos à aula; sem esse vínculo a agenda é somente um calendário de títulos.
- Validar início antes do término e mesma data no fuso do estúdio, também no backend.
- Definir capacidade e conflitos: duas turmas do estúdio podem coincidir? Um aluno pode estar em duas aulas no mesmo horário? Aplicar a regra escolhida de forma transacional.
- Carregar somente o intervalo visível. Guardar instantes em UTC e interpretar a data comercial em `America/Sao_Paulo`.
- Recorrência semanal, reposições e controle de presença são evoluções úteis, mas não precisam bloquear uma primeira entrega que permita agendamento individual de cada aula e tenha escopo explícito.

### Tarefas e painel

- Migrar tarefas para o servidor e confirmar persistência antes de exibir sucesso.
- Painel usa as mesmas regras de cobrança e aulas da API. Não duplicar a regra financeira no frontend.
- Falha ao gravar não deve parecer sucesso. Manter formulário, permitir repetição e exibir erro claro.
- Em outra aba/aparelho, atualizar ao voltar ao aplicativo. Não há necessidade inicial de WebSocket.

## Comprovantes

Recomendo manter o comportamento atual: anexo **opcional para Pix**, indisponível para outros métodos. Transformá-lo em obrigatório seria uma decisão de produto adicional.

Os arquivos ficam fora do diretório público, com nomes internos aleatórios e acesso por endpoint autenticado. No banco ficam metadados e vínculo, não base64. Para este volume, diretório privado em volume persistente é suficiente; bucket privado é alternativa se a hospedagem exigir ou o acervo crescer.

O servidor deve repetir a validação de extensão, conteúdo, tipo e tamanho; cabeçalho/MIME sozinho não basta. Começar com PDF, JPEG, PNG e WEBP e limite de 10 MB por arquivo, além de limite total de requisição e controle de espaço livre. Não aceitar SVG/HTML ou executar/renderizar documentos no servidor. Download deve usar cabeçalhos seguros e o nome original somente como nome de apresentação. Essas medidas seguem as orientações da [OWASP para upload de arquivos](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

Banco e sistema de arquivos não compartilham uma transação atômica. Fluxo proposto:

1. Receber, validar e gravar o arquivo com chave imutável no armazenamento privado.
2. Em uma transação do banco, confirmar pagamento, registrar metadados e evento.
3. Só responder sucesso depois do commit. Em falha, remover ou marcar para limpeza o arquivo novo; nunca apagar primeiro o comprovante anterior.
4. Na substituição, manter o arquivo anterior até a conclusão e conforme a política de histórico/backup. Uma rotina simples remove órfãos após um período de segurança.

O hash identifica corrupção e auxilia deduplicação; não comprova autenticidade do pagamento. A política de exclusão deve abranger também cópias de backup conforme o prazo de retenção definido.

## Segurança e operação

- Conta única criada por comando administrativo, sem cadastro público. Senha com hash por biblioteca mantida, recuperação administrativa documentada e limitação de tentativas. MFA é recomendável se o acesso ficar exposto à internet. [OWASP: autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).
- Sessão revogável em cookie `HttpOnly`, `Secure` e `SameSite`; expiração e logout. Não guardar token de autenticação em localStorage.
- Proteger todas as rotas de dados e arquivos no backend. HTTPS, validação de origem e proteção CSRF para mutações autenticadas por cookie. CORS não substitui autenticação. [OWASP: prevenção de CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Remover debug da produção. Usar servidor WSGI de produção, como Gunicorn em Linux ou Waitress quando adequado ao ambiente. [Flask: implantação](https://flask.palletsprojects.com/en/stable/tutorial/deploy/).
- Segredos fora do repositório, permissões mínimas de arquivos, banco sem exposição pública e dependências fixadas/testadas.
- Logs de erro com identificador de requisição, sem CPF, comprovante, senha ou cookie. Monitorar falha de backup, indisponibilidade e espaço livre.
- Não introduzir prontuário ou dados clínicos em observações livres sem uma necessidade e um desenho específicos.

## Desempenho e crescimento

As consultas atuais carregam todos os alunos e todos os pagamentos locais. Isso deve virar paginação de alunos (por exemplo 50 por página), busca no servidor com breve debounce e filtros por período no financeiro. O painel consulta agregados e os poucos itens necessários, não o histórico inteiro.

Não enviar comprovantes junto à listagem de pagamentos. Baixar sob demanda, sem converter todos para base64. Manter carregamento separado e tratamento de falhas por seção do painel.

Um campo `version`/`updated_at` e atualização condicional evitam que a edição antiga de uma aba sobrescreva a nova. Isso é relevante até para uma administradora com computador e celular.

Medir tempo de resposta, tamanho das respostas e consumo de armazenamento com volume sintético representativo. O número de arquivos tende a exigir atenção antes do número de cadastros. Como ilustração, 200 comprovantes mensais de 1 MB representam cerca de 2,4 GB por ano, antes de backups.

## Backups e migração dos dados existentes

Proposta inicial: backup externo criptografado diário e antes de alterações estruturais, com retenção diária/semanal definida e alerta de falha. Backup diário admite até aproximadamente 24 horas de perda; se isso for inaceitável, aumentar a frequência. Definir e medir o tempo de restauração, sem prometer um prazo que ainda não foi testado.

Para SQLite em uso, gerar snapshot com a API de backup ou mecanismo equivalente, não simplesmente copiar somente o arquivo principal enquanto WAL estiver ativo. [SQLite: Online Backup API](https://sqlite.org/backup.html).

Backup inclui banco, arquivos referenciados, versão do esquema e manifesto de integridade. Preservar objetos imutáveis e impedir limpeza durante o processo, para não produzir um backup de banco apontando para arquivos que desapareceram. Guardar cópia fora do servidor. Testar restauração em ambiente vazio e abrir os comprovantes restaurados.

Antes de retirar o armazenamento local, disponibilizar exportação/importação autenticada dos dados e arquivos de cada navegador que tiver sido usado. Preservar um identificador de origem e mapa de IDs de alunos, validar no servidor, importar com idempotência e comparar contagens/arquivos. IDs iguais vindos de bases diferentes não significam o mesmo aluno. Manter os dados locais até a reconciliação; nunca apagar automaticamente após a primeira tentativa.

As confirmações legadas podem não ter valor, método ou data real. Importar como informação legada pendente de conferência, sem inventar esses dados. Excluir os 12 alunos fictícios da carga de produção; não apagar registros reais por uma regra ampla baseada apenas no nome.

## Sequência de implementação e critérios de entrega

1. **Fundação:** configurar ambientes separados, banco persistente, migrações, transações, erros padronizados, autenticação, CSRF e configuração de produção.
2. **Cadastros e agenda:** ficha completa, edição/inativação, tarefas e aulas via API, vínculo de participantes e regras de conflito.
3. **Financeiro:** contratos, cobranças por ciclo, valores, confirmação/reversão idempotentes e comprovantes privados.
4. **Integração da interface:** substituir localStorage/IndexedDB por chamadas à API, paginação, atualização por foco e mensagens baseadas na confirmação do servidor.
5. **Operação:** importação reconciliada, backup/restauração, implantação, monitoramento e testes de aceitação.

Entrega somente quando os testes demonstrarem:

- Sem sessão: dados e arquivos inacessíveis; com sessão: os fluxos autorizados funcionam.
- Cadastro inválido retorna erro de campo, não 500; duplicidade e falha de banco não deixam gravação parcial.
- Criar/editar/inativar aluno e reencontrar os dados após reiniciar servidor e navegador.
- Agenda e tarefas iguais no computador e celular; conflito de edição é detectado.
- Aula permanece no mesmo dia e respeita participantes/capacidade/conflitos definidos.
- Cobranças mensais, trimestrais e anuais preservam histórico, não duplicam e não precedem o contrato.
- Pagamento repetido após timeout não duplica; reversão preserva histórico.
- Pix aceita anexo opcional válido; outros métodos rejeitam anexo no backend; arquivos inválidos, grandes e acessos anônimos são recusados.
- Falha na gravação do arquivo não confirma um pagamento com referência quebrada; substituição falha preserva o original.
- Backup restaurado em ambiente novo recupera cadastros, agenda, tarefas, financeiro e arquivos.
- Fluxos essenciais aprovados no celular e no computador, além de testes automatizados de API, integração e ponta a ponta.

O primeiro investimento deve ser consolidar a fonte de dados e suas regras; novos painéis e efeitos visuais podem esperar até essa base estar confiável.
