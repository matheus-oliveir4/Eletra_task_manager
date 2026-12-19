# Tarefa 06a: backlog e sprints (núcleo)

Pedido pela pessoa em 2026-12-19, depois de concluídas as Tarefas 04 e 05. É o núcleo da fase 3 do produto
(`prompt_implementacao_gestao_projetos.md`, seção 6 e seção 17). A seção 6 foi dividida em duas tarefas: esta (06a)
e a 06b (capacidade, retrospectiva e progresso por esforço; ver "Fora do escopo"). Decisões D1 a D5 respondidas pela
pessoa em 2026-12-19; as seções de dados, telas e servidor foram aprovadas uma a uma na mesma conversa. Estado em
`docs/tarefas/06-sprints-backlog.md` (a criar na Etapa 1).

## Objetivo

Dar ao projeto um backlog ordenável e sprints com ciclo de vida (Planejada, Em andamento, Encerrada, Cancelada):
planejar puxando tarefas do backlog, iniciar com uma linha de base, acompanhar na lista e no quadro que já existem e
encerrar conciliando cada pendência, sem perder o histórico de participação.

## Decisões da pessoa

- **D1** Sprint é uma entidade nova, separada da Lista (`TaskList`). A Lista segue como agrupamento do projeto; a
  sprint é o ciclo de tempo.
- **D2** A sprint pertence a um projeto, com as permissões do projeto. Pode haver sprints paralelas no projeto.
- **D3** Criar e planejar: nível Editar. Editar a configuração, iniciar, encerrar e cancelar: pessoa responsável pela
  sprint, gerente do projeto ou Admin do projeto.
- **D4** A tarefa principal entra na sprint e as subtarefas acompanham. Subtarefa em sprint diferente: 06b.
- **D5** Sprint nova, não "tipo de Lista", para preservar o histórico e transferir sem duplicar.

## Referências

- `prompt_implementacao_gestao_projetos.md`, seções 6.1 a 6.3 e 6.5 (a 6.4 é coberta pela lista e pelo quadro).
- `docs/design/prototipos/sprint-lista-quadro.html` (marcadores 1 e 2), `AGENTS.md` regras L1 a L9,
  `docs/design/layout.md`.
- Padrões a copiar: `src/server/tasks/` (`lockTask`, `version`, `recordAudit`, Server Actions com Zod),
  `src/server/authz/policy.ts`, varredura `task-scope-scan`, ações em lote da Tarefa 03b.

## Requisitos

### R1. Dados (muda o schema)

- **`Sprint`**: `organizationId`, `projectId`, `name` e `nameKey` (único no projeto), `goal?`, `description?`,
  `ownerId` (responsável), `startsAt` e `endsAt` (`DateTime` do Prisma, gravado em UTC como as demais colunas de data e hora; exibidos no fuso da organização), `status`
  (`PLANNED`, `ACTIVE`, `CLOSED`, `CANCELED`), `startedAt?`, `closedAt?`, `closedById?`, `canceledAt?`,
  `canceledById?`, `summary?`, `version`, `createdById`, datas. CHECK `ends_at > starts_at`.
- **`SprintTask`** (participação): `sprintId`, `taskId`, `addedAt`, `addedById`, `removedAt?`, `removedById?`,
  `outcome?` (`COMPLETED`, `RETURNED`, `TRANSFERRED`, `CANCELED`), `baselineEstimateMinutes?`, `baselineSet`.
  Índice único parcial `(taskId) WHERE removedAt IS NULL`: no máximo uma participação aberta por tarefa. CHECK:
  aberta sem `outcome`, fechada com `outcome`.
- **`Task.backlogPosition`** (`Int?`, só tarefa principal). A sprint atual da tarefa é a participação aberta.
- "Vencida" é calculada (Em andamento e `endsAt` no passado, no fuso da organização), nunca gravada.
- Integridade entre projetos (tarefa e sprint no mesmo projeto; transferência para sprint do mesmo projeto) é
  conferida no serviço, como a D35 da Tarefa 03b.

### R2. Backlog

- Tarefa principal do projeto, sem participação aberta, não arquivada e com status fora das categorias Concluído e
  Cancelado. Subtarefa nunca aparece.
- Marcadores: "sem responsável", "sem estimativa" (`estimateMinutes` nulo) e "sem descrição" (descrição vazia).
- Ordem manual por `backlogPosition`, com "Subir", "Descer" e "Mover para o topo" (sem depender de arrastar,
  WCAG 2.5.7). Tarefa nova sem posição vai ao fim.
- Filtros por responsável, prioridade e marcadores, em formulário GET com chips, como na lista.
- Uma tarefa que volta ao backlog mantém a posição que tinha.

### R3. Sprint: criar, editar, planejar

- Criar e planejar exigem EDIT no projeto. Editar a configuração exige `sprint.manage`. Projeto arquivado: só leitura.
- Incluir tarefas (uma ou em lote) vem do backlog; remover devolve ao backlog. As subtarefas acompanham e não são
  incluídas nem removidas à parte.
- Depois de iniciada, incluir, remover e mudar o período continuam permitidos e ficam registrados (quem, quando,
  o quê). Sprint Encerrada ou Cancelada é só leitura.
- Tarefa com vencimento depois do `endsAt` mostra aviso na linha. Isso é um aviso, não uma recusa.
- Tarefa já em outra sprint (aberta) é recusada com "Esta tarefa já está em outra sprint".

### R4. Iniciar

- Só de Planejada. Grava `startedAt` e, para cada participação aberta, a estimativa de referência
  (`baselineEstimateMinutes`, `baselineSet`). A quantidade e a soma de referência se leem dessas linhas.
- Se houver tarefa com vencimento depois do `endsAt`, a confirmação lista as tarefas e fica registrada no evento de
  início (a "exceção explícita" do §6.3).
- Tarefa incluída depois do início fica sem referência (`baselineSet` falso) e aparece como "adicionada depois".

### R5. Encerrar e cancelar

- Só de Em andamento (encerrar) ou de Planejada ou Em andamento (cancelar), por `sprint.manage`.
- A tela mostra concluídas, canceladas, bloqueadas e as que faltam. Cada pendência (status fora de Concluído e
  Cancelado) exige uma decisão: **voltar ao backlog** ou **transferir** para uma sprint Planejada do mesmo projeto.
- Concluídas fecham a participação com `COMPLETED`; canceladas, com `CANCELED`; devolvidas, `RETURNED`; transferidas,
  `TRANSFERRED` e abre-se a participação nova na sprint de destino, na mesma transação. A tarefa não é duplicada e a
  participação antiga e a estimativa original permanecem consultáveis.
- O encerramento não conclui tarefa sozinho. Resumo do ciclo em texto livre (obrigatório ao encerrar, opcional ao
  cancelar).
- Encerrar relê o estado dentro da transação: se uma tarefa mudou depois de a tela abrir, a decisão é refeita, sem
  perda silenciosa.
- Reabrir sprint encerrada não existe nesta tarefa.

### R6. Telas (regras L1 a L9)

- Barra do projeto: Tarefas, **Backlog**, **Sprints**, Configurações. Rotas `projetos/[id]/backlog`,
  `projetos/[id]/sprints`, `projetos/[id]/sprints/[sprintId]` e `.../sprints/[sprintId]/encerrar`.
- **Backlog** (tela de trabalho, largura total): tabela com ordem, número, título, prioridade, responsável,
  estimativa e marcadores; "Adicionar à sprint…" por linha e em lote; cartões no celular.
- **Sprints** (lista): nome, estado, período com fuso, responsável e progresso por quantidade; selo "Vencida";
  "Nova sprint" num `Dialog`.
- **Página da sprint**: cabeçalho de uma linha (trilha, nome, estado, ações); objetivo e período recolhíveis;
  indicadores (concluídas/total e soma da estimativa, ou "sem dados"); corpo é a lista e o quadro existentes
  filtrados por `?sprint=`, com painel lateral e edição na célula; somente leitura se Encerrada ou Cancelada.
- **Encerrar**: página própria com a conciliação por pendência; o botão só habilita com todas decididas.
- **Tarefa**: campo "Sprint" em Detalhes (atual e histórico, com link) e eventos na aba Atividade.
- **Lista de tarefas**: filtro "Sprint" e "Agrupar por sprint"; tarefa sem sprint fica no grupo "Backlog".
- Toda tela com dados tem carregamento, vazio e erro; metadados por página; dois temas; mobile-first.

### R7. Servidor e permissões

- `src/server/sprints/` (`queries.ts`, `mutations.ts`, `actions.ts`), com `server-only`; validação Zod em
  `src/lib/validation/sprint.ts`. Autenticação e autorização dentro de cada action.
- Política central: `sprint.view` (VIEW), `sprint.create` e `sprint.plan` (EDIT), `sprint.manage` (responsável,
  gerente ou ADMIN; recebe se a pessoa é a responsável).
- Cada mutação trava a sprint e as tarefas envolvidas na transação (`lockTask` e linha da sprint) e confere
  `version`. O índice único parcial é a rede de segurança nas corridas.
- Cada evento usa `recordAudit` e aparece na linha do tempo da tarefa (criar, editar, iniciar, encerrar, cancelar,
  incluir, remover, transferir).
- Consultas de tarefa novas só nos arquivos liberados pela varredura `task-scope-scan`, que passa a cobrir as tabelas
  de sprint.

## Restrições

- Seguir `AGENTS.md`: TDD, uma etapa por sessão, **sem subagentes** (pedido da pessoa), testes só do que mudou,
  suíte inteira só no CI, commits pequenos em `homologacao`.
- Migration criada só local (`prisma migrate dev`). Em `eletra_hml` só com backup, `migrate deploy` e aprovação
  explícita da pessoa. Nada em produção.
- Usar tokens e componentes do design system; sem controle nativo de seleção.
- Estimativa continua em minutos (`estimateMinutes`), exibida em horas. Nada de pontos de esforço.
- Não mudar o comportamento de lista, quadro, painel e campos além do filtro e do agrupamento por sprint.

## Critérios de aceite

Cada item tem teste (unitário, integração ou E2E).

1. Criar sprint com nome, objetivo, período e responsável; nome repetido no projeto é recusado; fim antes do início é
   recusado; quem só tem VIEW ou COMMENT não cria.
2. O backlog mostra só tarefas principais abertas, sem sprint e não arquivadas, com os marcadores corretos, e a ordem
   manual sobrevive ao recarregar.
3. Incluir tarefa na sprint a tira do backlog; remover a devolve na mesma posição; subtarefas acompanham e não são
   incluídas à parte.
4. Duas pessoas puxando a mesma tarefa para sprints diferentes ao mesmo tempo: uma ganha e a outra recebe a mensagem
   de tarefa já em outra sprint, sem estado inconsistente.
5. Tarefa de outro projeto não entra na sprint; tarefa arquivada, concluída ou cancelada não entra.
6. Iniciar grava a linha de base de cada tarefa; vencimento depois do fim exige confirmação, que fica registrada.
7. Mudanças depois do início (incluir, remover, mudar período) são permitidas e registradas; tarefa incluída depois
   aparece como "adicionada depois".
8. "Vencida" aparece só em sprint Em andamento depois do `endsAt`, no fuso da organização.
9. Encerrar só habilita com toda pendência decidida; voltar ao backlog e transferir funcionam; transferir não duplica
   a tarefa, fecha a participação antiga com `TRANSFERRED` e abre a nova.
10. Encerrar com tarefa que mudou de status durante a conciliação refaz a decisão em vez de gravar o estado antigo.
11. Sprint Encerrada ou Cancelada é somente leitura; cancelar concilia como encerrar; transição fora da máquina de
    estados é recusada.
12. Só responsável, gerente e Admin iniciam, encerram, cancelam e editam a configuração; Editar planeja.
13. A página da sprint usa lista e quadro com painel e edição na célula; o campo e o histórico de sprint aparecem na
    tarefa; filtro e agrupamento por sprint funcionam na lista.
14. Sem dados suficientes de estimativa, o indicador mostra "sem dados", nunca um percentual.
15. Axe sem violação nos dois temas nas telas novas; celular sem rolagem horizontal da página; teclado completo.
16. A migration está aplicada em `eletra_hml` com backup registrado e os fluxos foram validados pela pessoa no Preview.

## Fora do escopo

Capacidade da equipe, dias úteis e feriados; aviso de sobreposição de capacidade entre pessoas; retrospectiva e ações
que viram tarefas; estimativa em pontos; subtarefa em sprint diferente da principal e esforço consolidado sem dupla
contagem (§6.6); reabrir sprint encerrada; registro de horas; comentários e anexos; encerramento automático e
automações; arrastar tarefa entre sprints; preferências de coluna por usuário; promoção para `main`.

## Plano

Uma etapa por sessão, sem subagentes, com validação da pessoa no Preview ao fim de cada uma.

1. Schema, migration local, política (`sprint.*`) e varredura `task-scope-scan`; documento de estado.
2. Servidor: criar e editar sprint, planejar (incluir e remover) e backlog com ordem.
3. Servidor: iniciar, encerrar e cancelar, com linha de base, conciliação e transferência.
4. Telas Backlog e Sprints (lista e diálogo de criação).
5. Página da sprint, tela Encerrar, campo Sprint na tarefa, filtro e agrupamento na lista.
6. Fechamento: critérios de aceite contra os testes, capturas, aplicação da migration em `eletra_hml` (com backup e
   aprovação) e documentação.

## Decisões assumidas (a pessoa pode trocar)

- **A1** O backlog não inclui tarefa Concluída ou Cancelada.
- **A2** "Sem descrição" é descrição vazia.
- **A3** "Sem estimativa" é `estimateMinutes` nulo.
- **A4** Uma tarefa que está numa sprint Planejada já está comprometida: sai do backlog (regra mais forte que a do
  requisito, que fala só de sprints ativas).
