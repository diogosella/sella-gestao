# Regras da primeira entrega

Escopo inicial definido em 13/12/2026 e atualizado com as decisões posteriores.

## Base do escopo

Diretriz do usuário: as regras da primeira entrega correspondem ao que a interface atual sugere. Este documento registra os campos, ações e limites presentes nas telas e orienta a próxima etapa de modelagem do banco.

As sugestões de ampliação em `auditoria-entrega.md` não são funcionalidades automaticamente aprovadas. Em caso de diferença de escopo, este documento prevalece. Persistência central, autenticação, validação no servidor, integridade e backup continuam necessários para tornar os fluxos existentes adequados à entrega.

O comportamento de salvar somente no navegador é uma limitação técnica a corrigir, não uma regra de produto a preservar.

O aplicativo está publicado na Vercel, com PostgreSQL e autenticação no Supabase. A preparação está em `supabase/README.md`. A base SQLite pertence à demonstração local.

## 1. Acesso e apresentação

- Um estúdio, uma conta administrativa e um conjunto central de dados.
- O PWA pode ser instalado no computador e no celular. Os fluxos de gestão exigem internet. A opção **Lembrar de mim** mantém o acesso por até 30 dias no dispositivo.
- A mesma pessoa pode acessar pelo computador e celular; os dados devem ser os mesmos.
- Interface, mensagens, datas e controles em português do Brasil.
- Datas e horários do estúdio interpretados em `America/Sao_Paulo`; apresentação em dia/mês/ano e horário de 24 horas.
- Preservar a estrutura atual: Visão geral, Alunos, Agenda e Pagamentos.
- Preservar a aparência atual, os nomes destacados e os controles circulares das tarefas, sem reintroduzir o overhaul de animações removido.

## 2. Alunos

### Cadastro

Todos os campos atualmente apresentados no formulário são obrigatórios:

| Grupo | Campos |
| --- | --- |
| Informações pessoais | Nome completo, nascimento, telefone, e-mail e CPF |
| Endereço | CEP, rua, número, bairro e cidade |
| Plano e pagamento | Data de cadastro, periodicidade e dia de pagamento |

- Nome de até 100 caracteres, sem aceitar somente espaços.
- Nascimento deve ser uma data válida e não futura.
- Telefone e e-mail devem respeitar os formatos apresentados no formulário.
- CPF aceita o formato com pontuação ou 11 dígitos; CEP aceita 8 dígitos com ou sem hífen. A validação de dígitos verificadores do CPF não está definida pela interface e não deve ser confundida com a validação de formato.
- Número do endereço pode ser texto, incluindo `s/n`.
- Periodicidades: mensal, trimestral e anual; padrão mensal.
- Dia de pagamento: inteiro de 1 a 31.
- Data de cadastro: preenchida inicialmente com a data atual, permitindo alteração para outra data válida.
- Não há foto ou avatar do aluno.
- Falha de gravação preserva os dados preenchidos; sucesso só é informado após persistência no servidor.

### Consulta

- Listar nome, contato, plano e dia de pagamento.
- Buscar por nome, telefone ou e-mail, ignorando diferenças de maiúsculas e acentos no nome.
- Filtrar por plano e limpar os filtros.
- Abrir a ficha do aluno, com as informações atualmente exibidas: nome, telefone, e-mail, periodicidade e dia de pagamento.
- Acessar a página de pagamentos pela ficha.
- Alunos com plano ausente/desconhecido podem ser exibidos como “Não informado” quando vindos de registros legados; o formulário de novos cadastros não oferece esse plano.

Edição/inativação de alunos e exposição dos demais dados na ficha são recomendações da auditoria, mas não ações existentes nas telas. Ficam fora deste escopo até uma ampliação explícita. Os dados coletados devem ser preservados integralmente no banco.

## 3. Pagamentos

- Controle manual por aluno e mês de referência, como na página atual.
- Selecionar o mês de referência e buscar alunos por nome, telefone ou e-mail.
- Filtrar por: Todos, Atrasado, Pendente, Pago e Verificar plano.
- Confirmar, consultar, editar e desfazer uma confirmação de pagamento.
- Selecionar obrigatoriamente o método: Pix, dinheiro, cartão de crédito, cartão de débito, transferência bancária ou boleto.
- Uma única confirmação ativa por aluno/mês. Repetir uma requisição não pode criar outra confirmação.
- Confirmar um mês não confirma outro mês.
- Registrar a data/hora da confirmação pelo servidor. A tela atual não coleta uma data efetiva de recebimento separada.
- Editar permite mudar o método da confirmação existente.
- Desfazer exige confirmação adicional, remove o estado de pago e mantém o histórico técnico da alteração.
- Registros legados sem método ou data são apresentados como não informados; não inventar valores durante uma importação.

### Situações

| Condição | Situação |
| --- | --- |
| Confirmação ativa no mês consultado | Pago |
| Plano mensal sem confirmação e vencimento anterior ao dia atual | Atrasado |
| Plano mensal sem confirmação e vencimento hoje ou depois | Pendente |
| Plano trimestral, anual ou desconhecido sem confirmação | Verificar plano |
| Registro legado com dia de vencimento inválido e sem confirmação | Verificar plano |

- Dias 29, 30 e 31 são ajustados ao último dia do mês quando necessário.
- O dia do vencimento ainda não é considerado atraso.
- Planos trimestrais e anuais continuam com conferência manual. O cadastro permite essas periodicidades, mas a interface não define âncora do ciclo, renovação ou cobertura de meses.
- Não adicionar valores, preços, descontos, juros, parcelamentos, pagamentos parciais, emissão de cobrança ou integração bancária nesta etapa: não existem campos ou ações correspondentes.
- A confirmação é um registro administrativo, não uma verificação automática de liquidação bancária.

**Limite a preservar na modelagem:** por ora o produto é um controle de confirmações por referência, não um sistema completo de contas a receber. Não interpretar silenciosamente uma confirmação trimestral como quitação automática de três meses, ou uma anual como quitação de doze meses.

**Lacuna registrada:** a interface atual não delimita os meses financeiros anteriores ao cadastro e permite navegar por referências livremente. Isso não autoriza criar dívidas históricas automaticamente. Qualquer futura geração de cobranças precisará definir a data de início financeiro e a política para esses períodos.

## 4. Comprovantes históricos

O envio, a consulta e o download de comprovantes foram retirados desta entrega. Os arquivos gravados anteriormente permanecem no Storage privado do Supabase e seguem a decisão de retenção do estúdio.

## 5. Agenda

- Visualizações de mês, semana, dia e lista, com navegação de período e retorno a hoje.
- Criar aula com nome, data, início e término obrigatórios; observações opcionais.
- Nome de até 100 caracteres; observações de até 500 caracteres.
- Início e término no mesmo dia; término posterior ao início.
- Aula criada pelo botão ou pela visão mensal sugere inicialmente 08:00–08:50; os horários são editáveis.
- Na grade de horários, a seleção define o intervalo sugerido quando válido.
- Consultar e editar a aula ao selecioná-la.
- Mover aulas entre horários/dias, preservando a regra de duração no mesmo dia.
- Redimensionar horários nas visões semanal e diária; sem alongamento entre dias na visão mensal.
- Excluir aula exige uma segunda confirmação.
- A grade exibe inicialmente o intervalo de 06:00 a 22:00. Isso é uma configuração visual, não uma proibição de outros horários, pois o formulário não impõe esse limite.

Não há seleção de alunos, capacidade, presença, recorrência, reposição, professor ou sala no formulário atual. Não adicionar essas regras nesta entrega. A tela também não define bloqueio de sobreposição; não inventar uma restrição de capacidade/conflito a partir do título da aula.

## 6. Tarefas

- Adicionar texto não vazio, de até 180 caracteres.
- Marcar como concluída e reabrir pelo controle circular.
- Exibir inicialmente somente as pendentes.
- Mostrar/ocultar as concluídas e apresentar a quantidade de pendentes.
- Excluir pela ação correspondente, sem adicionar uma confirmação que não existe no fluxo atual.
- Não há prazo, prioridade, responsável ou edição de texto nesta versão.

## 7. Visão geral

- Manter os três blocos: aulas de hoje/do dia, tarefas e mensalidades.
- Aulas ordenadas pelo início, com seleção de dia e navegação semanal.
- Abrir a aula na agenda a partir do item do painel.
- Tarefas seguem as mesmas regras e registros da seção anterior.
- Mensalidades mostra as pendências de planos mensais do mês atual, quantidade em atraso e até três alunos ordenados pelo dia de pagamento.
- Os pendentes incluem os atrasados: o indicador não deve ser interpretado como apenas pagamentos ainda no prazo.
- Planos trimestrais/anuais não entram automaticamente na contagem de mensalidades; ficam disponíveis para conferência em Pagamentos.
- Os filtros, contagens e situações do painel devem concordar com a página de pagamentos.

## 8. Requisitos de entrega que não ampliam o produto

- Persistir todos os módulos no servidor e manter dados após reinício e troca de aparelho.
- Proteger acesso, validar dados no backend e manter integridade por transações e restrições.
- Não exibir sucesso quando a gravação falhar.
- Não duplicar cadastros ou confirmações por repetição da mesma operação; política de duplicidade entre cadastros distintos deve ser definida sem bloquear contatos compartilhados automaticamente.
- Evitar sobrescrita silenciosa entre duas abas/aparelhos.
- Substituir avisos “salvo neste navegador” somente quando a persistência central estiver implementada.
- Manter ambientes e alunos fictícios separados da produção.
- Preparar backup do banco e comprovar a restauração em uma base separada. Incluir cópia dos arquivos históricos cuja retenção for acordada e reconciliar os dados locais que precisarem ser migrados.

## Resultado da etapa 1

O escopo cobre os fluxos acima com persistência central. Contratos com valores, geração de cobranças por ciclo, edição e inativação de alunos e participantes das aulas ficam como evoluções até aprovação explícita. No aceite, a responsável deve confirmar o fluxo para corrigir dados de cadastro caso haja erros na operação diária.
