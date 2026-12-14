# Testes funcionais — 13/12/2026

Ambiente: interface local em `http://localhost:5173`, API Flask em `127.0.0.1:5153`, PostgreSQL/Auth/Storage reais do projeto Supabase Sella. Execução sequencial na interface autenticada, complementada por consultas de conferência no banco, requisições HTTP sem sessão e suítes automatizadas.

Os resultados da tabela registram a rodada original pela interface, antes das correções. As correções posteriores de F24 e F59 e sua validação automatizada estão descritas ao final. Testes automatizados aprovados não substituem os casos manuais pendentes.

## Dados de teste

- Aluna criada: **Ana Validação (teste funcional)**, ID 2, email fictício `ana.validacao.20261213@teste.invalid`, telefone/documento/endereço fictícios, plano mensal, vencimento dia 5.
- Aula: `TESTE FUNCIONAL — Pilates`, criada, alterada e excluída ao concluir os casos.
- Tarefa: `TESTE FUNCIONAL — conferir cadastro`, criada, alterada e excluída ao concluir os casos.
- Referência financeira utilizada: dezembro/2026. Janeiro/2027 foi consultado sem confirmação.
- PDF e imagens com indicação expressa de teste, sem valor financeiro ou informação pessoal real.
- Nenhum cadastro anterior foi alterado. A aluna e o histórico financeiro de teste foram preservados para conferência; não existe exclusão de aluno pela interface e o histórico financeiro é protegido contra exclusão comum.

## Casos pela interface

| ID | Caso executado | Resultado observado | Situação |
| --- | --- | --- | --- |
| F01 | Enviar cadastro vazio | Bloqueado com “Preencha este campo.” em português | Aprovado |
| F02 | Cadastrar aluna com todos os campos | Retorno à listagem e confirmação de sucesso | Aprovado |
| F03 | Recarregar listagem | Aluna continuou disponível | Aprovado |
| F04 | Buscar `validacao` sem acento | Encontrou “Validação” | Aprovado |
| F05 | Filtrar plano trimestral, sem aluno desse plano | Estado “Nenhum aluno encontrado” | Aprovado |
| F06 | Limpar filtros | Listagem restaurada | Aprovado |
| F07 | Abrir ficha | Nome, telefone, email, plano e vencimento corresponderam ao cadastro | Aprovado |
| F08 | Adicionar tarefa | Texto e contador atualizados após gravação | Aprovado |
| F09 | Concluir tarefa | Saiu das pendentes; contador passou a zero | Aprovado |
| F10 | Mostrar concluídas | Tarefa exibida marcada | Aprovado |
| F11 | Reabrir tarefa | Voltou a ficar pendente | Aprovado |
| F12 | Recarregar após reabrir | Tarefa permaneceu pendente | Aprovado |
| F13 | Excluir tarefa | Item removido; banco confirmou ausência | Aprovado |
| F14 | Aula com término anterior ao início | Bloqueada com mensagem em português, preservando campos | Aprovado |
| F15 | Criar aula válida | Aula apareceu na grade mensal | Aprovado |
| F16 | Editar horários e observação | Dados novos apareceram na consulta | Aprovado |
| F17 | Recarregar e reabrir aula | Horários 11:00–11:50 e observação editada preservados | Aprovado |
| F18 | Arrastar do dia 13 para o dia 12 | Data alterada; horário e duração preservados | Aprovado |
| F19 | Arrastar horário na visão semanal | Mudou de 11:00–11:50 para 11:30–12:20 | Aprovado |
| F20 | Redimensionar pela alça inferior | Término alterado para 12:30, mantendo início 11:30 | Aprovado |
| F21 | Alternar mês, semana, dia e lista | Aula e horários apareceram nas respectivas visões | Aprovado |
| F22 | Selecionar dia 12 no painel | Mostrou uma aula e horário 11:30–12:30 | Aprovado |
| F23 | Abrir aula pelo painel | Abriu a janela correta na agenda | Aprovado |
| F24 | Recarregar URL com `?date=...&class=...` | Aula persistiu, mas a janela de detalhes não reabriu | Falha — comportamento do link direto |
| F25 | Excluir aula | Primeiro clique pediu confirmação; segundo excluiu; banco confirmou ausência | Aprovado |
| F26 | Confirmar sem método | Bloqueado com “Selecione uma opção.” | Aprovado |
| F27 | Confirmar Pix sem anexo | Registrado como pago, com método Pix | Aprovado |
| F28 | Recarregar pagamento confirmado | Confirmação continuou disponível | Aprovado |
| F29 | Filtro Pago | Exibiu o registro confirmado | Aprovado |
| F30 | Alterar para dinheiro | Método salvo; campo de comprovante ausente | Aprovado |
| F31 | Alterar para cartão de crédito | Método salvo e exibido na tabela | Aprovado |
| F32 | Alterar para cartão de débito | Método salvo e exibido na tabela | Aprovado |
| F33 | Alterar para transferência bancária | Método salvo e exibido na tabela | Aprovado |
| F34 | Alterar para boleto | Método salvo e exibido na tabela | Aprovado |
| F35 | Consultar janeiro/2027 após pagar dezembro | Janeiro permaneceu pendente, sem método ou confirmação | Aprovado |
| F36 | Seletor de referência | Navegação de ano, meses em português e retorno por “Mês atual” funcionaram | Aprovado |
| F37 | Selecionar SVG | Recusado pelo cliente, sem upload | Aprovado |
| F38 | Selecionar arquivo acima de 10 MB | Recusado pelo cliente com mensagem do limite | Aprovado |
| F39 | PDF com cabeçalho válido mas conteúdo corrompido | Recusado pelo servidor como arquivo inválido e ilegível | Aprovado |
| F40 | Cancelar após falha no PDF | Método anterior Boleto permaneceu intacto | Aprovado |
| F41 | Enviar PDF válido | Método Pix e nome do arquivo apareceram nos detalhes | Aprovado |
| F42 | Consultar comprovante PDF | Arquivo autenticado carregou e os links foram apresentados | Aprovado |
| F43 | Baixar PDF | Download concluído; SHA-256 idêntico ao arquivo enviado | Aprovado |
| F44 | Abrir PDF em nova aba | A ferramenta de navegação bloqueou a navegação `blob:` | Inconclusivo — exige verificação manual, não é falha comprovada do produto |
| F45 | Desfazer confirmação | Pediu confirmação adicional e voltou a permitir confirmar pagamento | Aprovado |
| F46 | Consultar reconfirmação após desfazer | PDF anterior apareceu como “Já anexado” | Aprovado |
| F47 | Reconfirmar sem reenviar o arquivo | Confirmação restaurada mantendo o comprovante | Aprovado |
| F48 | Substituir PDF por PNG | Nova imagem foi gravada e apresentada nos detalhes | Aprovado |
| F49 | Visualizar PNG | Imagem de 700×240 carregada integralmente | Aprovado |
| F50 | Baixar PNG | Download concluído; SHA-256 idêntico ao arquivo enviado | Aprovado |
| F51 | Remover anexo pela edição | Detalhes passaram a indicar “Não anexado” | Aprovado |
| F52 | Enviar e visualizar JPG | Arquivo salvo e imagem carregada | Aprovado |
| F53 | Enviar e visualizar WEBP | Arquivo salvo e imagem carregada | Aprovado |
| F54 | Substituir novamente por PDF e recarregar | Nome do PDF e vínculo continuaram disponíveis | Aprovado |
| F55 | Conferir mensalidades no painel após confirmação | Zero pendentes e zero em atraso, coerentes com a tabela | Aprovado |
| F56 | Pagamentos em viewport 390×844 | Sem transbordamento horizontal da página; tabela/filtros usam rolagem interna | Aprovado em emulação, não em aparelho físico |
| F57 | Painel em viewport 390×844 | Conteúdo empilhado sem transbordamento horizontal; viewport restaurado ao final | Aprovado em emulação |
| F58 | Console da interface consultada | Nenhum erro/warning registrado na leitura realizada | Aprovado |
| F59 | Idioma do rótulo acessível da grade mensal | Biblioteca expõe `aria-label="Month View"` | Falha de localização/acessibilidade — baixa severidade |
| F60 | Retomar após reinício do servidor de desenvolvimento | Sessão, cadastro, confirmação e PDF preservados | Aprovado |
| F61 | Sair pelo menu | Voltou à tela de login e revogou a sessão da aplicação | Aprovado |
| F62 | Entrar novamente e reencontrar dados | Senha deve ser inserida pelo próprio usuário | Pendente |

O teste de checkbox foi conferido após a resposta assíncrona da API; a primeira expectativa síncrona da automação retornou antes da gravação, mas a conclusão efetiva foi observada e validada. A seleção de mês foi feita pelo controle localizado; diferenças entre capitalização visual e nome acessível não foram tratadas como falha do produto.

## Conferência no banco real

- Aluna ID 2 persistida com plano mensal e dia 5.
- Aula e tarefa de teste ausentes após exclusão.
- Dezembro/2026 possui uma única confirmação, atualizada em vez de duplicada, com histórico de criação, edições, reversão e reconfirmação.
- Quatro arquivos aposentados e um PDF atual, todos identificados como teste. Aproximadamente 18,1 KiB no total, sem upload do arquivo grande ou do PDF inválido.
- Última conferência antes dos testes de saída: pagamento Pix confirmado, versão 14; arquivo atual `comprovante-teste.pdf` de 729 bytes.

## Verificações HTTP de segurança

| Caso | Resposta real | Resultado |
| --- | --- | --- |
| GET `/api/state` sem sessão | 401 | Aprovado |
| GET `/api/members` sem sessão | 401 | Aprovado |
| GET de comprovante existente sem sessão | 401 | Aprovado |
| Cookie de sessão inventado | 401 | Aprovado |
| Gravação com origem não autorizada | 403 | Aprovado; nenhuma tarefa criada |
| RPC com chave pública | 401 | Aprovado |
| Tentativa de acessar comprovante privado por URL pública | 400 | Aprovado; arquivo não disponibilizado |

## Suítes automatizadas executadas nesta rodada

| Conjunto | Resultado |
| --- | --- |
| Frontend: cliente HTTP/idempotência, lógica, dados legados e renderização | 25/25 aprovados |
| PostgreSQL embarcado: esquema, autorização, sessão, versão e regras financeiras | 29/29 aprovados |
| API Flask com gateway simulado: autenticação, cookies, CSRF e validação/upload | 18/18 aprovados |
| Total automatizado | 72/72 aprovados |
| Build TypeScript/Vite | Aprovado |
| ESLint | Aprovado, sem avisos |

Casos de senha inválida, limite de tentativas, CSRF inválido, sessão inválida, idempotência e conflito de versão foram cobertos pelas suítes. Isso não equivale a refazer cada um desses ataques pela interface na conta real. Não foram feitos teste de carga, pentest completo, restauração de backup ou teste em aparelho físico.

## Problemas identificados

1. **Link direto de aula após recarga:** `Agenda` inicializa a seleção antes de os dados assíncronos estarem disponíveis e não a recompõe depois. Reprodução em F24. Nenhuma perda dos dados da aula foi observada. Origem: `my-app/src/pages/Agenda/index.tsx`, inicialização de `selected`.
2. **Rótulo acessível em inglês:** `Month View` é literal na biblioteca react-big-calendar e não foi substituído pela configuração atual. Reprodução em F59. Afeta localização para leitores de tela, não as ações testadas na grade.
3. **Abertura do PDF:** não há conclusão sobre o visualizador em nova aba, pois a ferramenta bloqueou a navegação. O download e a integridade do PDF foram validados separadamente. Não foi tentado contornar o bloqueio.

O caso de novo login e a abertura manual do PDF serão atualizados após a verificação correspondente. A página foi deixada na tela de login para o usuário inserir sua própria senha, sem compartilhá-la com a automação.

## Correções e regressão — 13/12/2026

As duas falhas identificadas foram corrigidas no frontend:

- **F24:** a seleção é derivada da URL e da lista atual de aulas, permitindo abrir os detalhes quando a resposta assíncrona chega. Selecionar uma aula atualiza o link; fechar remove apenas o parâmetro `class`. Datas e outros parâmetros são preservados. O formulário conserva os valores e a versão originais durante uma atualização em segundo plano.
- **F59:** a visualização mensal utiliza um adaptador da biblioteca com `aria-label="Calendário mensal"`, preservando a implementação de layout, referências e navegação. Não foi alterado o código em `node_modules`.

Validação desta correção:

| Verificação | Resultado |
| --- | --- |
| Regressão da página real com React e roteador: dados inicialmente vazios e carregados depois | Aprovado; detalhes abertos após o carregamento |
| Fechar detalhes e atualizar os dados novamente | Aprovado; parâmetro removido e janela permaneceu fechada |
| Atualização em segundo plano com edição aberta | Aprovado; dados originais da edição preservados |
| Selecionar aula, trocar a URL e remontar a página pelo link | Aprovado; seleção e data coerentes |
| Aula inexistente e navegação entre datas | Aprovado; sem formulário indevido |
| Renderização da biblioteca mensal real | Aprovado; rótulo em português e ausência de `Month View` |
| Suíte frontend completa | 26/26 aprovados |
| Build TypeScript/Vite e ESLint | Aprovados |
| Regeneração da prévia de design | Aprovada |

O teste de navegação isola o layout do calendário e o diálogo nativo para executar os ciclos de carregamento e roteamento sem navegador. O teste de renderização usa a biblioteca real para verificar o rótulo acessível. Esta rodada não repetiu os casos no navegador autenticado nem alterou dados no Supabase. F44 (PDF em nova aba) e F62 (novo login) continuam pendentes de verificação manual; as suítes de API e banco não foram repetidas, pois a correção está restrita ao frontend.
