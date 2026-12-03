# Tarefa 03 — Subprojeto 2: tarefas, subtarefas, checklists, status, campos, dependências e histórico

Briefing e documento de estado. Leia antes o `AGENTS.md` inteiro, a tabela de subprojetos em
`docs/superpowers/specs/2026-11-07-fundacao-design.md`, as decisões e lições de
`docs/tarefas/02-projetos-e-acesso.md` e, em `prompt_implementacao_gestao_projetos.md`, só as seções 3.2, 5,
8, 14 e 16 (linhas 33–44, 73–119, 193–209, 306–315 e 332–363). Este arquivo define o escopo. A especificação
e o plano detalhados são escritos na primeira etapa e passam a ser o contrato depois de aprovados.

## Objetivo

Dentro de cada projeto, registrar e acompanhar o trabalho: **tarefas** com responsável, prazos, status,
prioridade, etiquetas e campos personalizados; **subtarefas** com acompanhamento próprio e progresso
consolidado na tarefa principal; **checklists**; **status** configuráveis com categoria funcional;
**bloqueios**; **dependências** sem ciclos; e **histórico** confiável das mudanças. Critérios do prompt:
**AC-03, AC-06, AC-11, AC-20 e AC-21**.

## Como executar (mesma regra da Tarefa 02: economia de subagentes)

- A sessão principal implementa direto, sem subagente implementador.
- **Revisão:** um único subagente revisor (o modelo mais capaz), que cobre conformidade e qualidade num só
  relatório (`docs/agentes/revisor-conformidade.md` mais o bloco "Foque em" de
  `docs/agentes/revisor-qualidade.md`). Uma revisão por etapa que toque `prisma/`, `src/server/authz/` ou
  ações com permissão; etapas só de tela podem ser agrupadas numa revisão. Confirme com a pessoa antes de
  abrir cada revisão (ela pediu economia; na Tarefa 02, várias etapas tiveram só revisão própria).
- Uma etapa por sessão quando o contexto pesar. Pare ao fim de cada etapa, registre aqui e pergunte se
  segue.

## Etapa 0 — Decisões da pessoa (uma única pergunta, antes da especificação)

Pergunte as quatro de uma vez, com a recomendação marcada:

1. **Quem mexe nas tarefas?** Recomendado: nível Editar cria, edita, atribui, duplica e arquiva qualquer
   tarefa do projeto; Administrar também configura status, listas, etiquetas e campos personalizados; quem
   tem Ver ou Comentar só consulta, **exceto** que o responsável ou colaborador de uma tarefa (inclusive
   convidado, limitado a Comentar) pode mudar status, bloqueio e itens de checklist dela. Responsáveis e
   colaboradores precisam ter acesso ao projeto. Alternativa: só Editar ou mais altera qualquer coisa.
2. **Onde os status são configurados?** Recomendado: por projeto. Cada projeto nasce com A fazer, Em
   andamento, Em revisão, Concluído e Cancelado, nas categorias não iniciado, em execução, concluído e
   cancelado; Administrar renomeia, recolore, reordena, cria e remove (remover status em uso exige escolher
   o destino das tarefas). Alternativa: um fluxo da organização com variações por equipe.
3. **Quantos níveis de subtarefa?** Recomendado: tarefa → subtarefa → sub-subtarefa (profundidade máxima 2
   abaixo da tarefa), sempre no mesmo projeto. Alternativas: só um nível; ou até 4.
4. **Campos personalizados (AC-21):** Recomendado: definidos por projeto, dos tipos texto, número, data,
   seleção única, seleção múltipla e caixa de seleção; podem ser copiados de outro projeto (cópia da
   definição, sem valores nem histórico); mudar opções ou desativar um campo não altera valores já gravados
   nem o histórico. Alternativa: biblioteca de campos da organização, ligada aos projetos.

Registre as respostas em "Decisões" no fim deste arquivo. Se alguma diferir da recomendação, ajuste os
requisitos abaixo na especificação.

## Base que já existe (confira no código antes de usar)

- Tudo da Tarefa 02: `Project`, `ProjectShare`, `Team`, `Space` (`prisma/schema.prisma`); política com
  `ProjectAction`, `PROJECT_RULES` (nível, `whenArchived`, `finance`), `can` e `authorize`
  (`src/server/authz/policy.ts`); `visibleProjectsWhere` e `getProjectAccess`
  (`src/server/authz/project-access.ts`); serviços e actions em `src/server/projects/`.
- A varredura `tests/unit/server/project-scope-scan.test.ts` (listas `ALLOWED` e `NESTED_ALLOWED`). Toda
  leitura de tarefa precisa passar pelo escopo do projeto; estenda a varredura para o modelo de tarefa.
- `requireUser()`, `recordAudit`, `DomainError`, `FORBIDDEN_MESSAGE`, `src/server/action-utils.ts`,
  `src/server/not-found.ts` (`routeIdOrNotFound`, `orNotFound`).
- Concorrência R5: campo `version`, `where: { id, version }` e conflito com quem alterou e quando.
- Datas sem horário em `src/lib/dates.ts`; rótulos e validação em `src/lib/projects.ts` e
  `src/lib/validation/`.
- Telas: `/projetos/[id]` (visão geral) e `/projetos/[id]/configuracoes` (seções Dados, Gestor,
  Compartilhamento, Arquivamento); `src/components/projects/`, `forms/`, `feedback/`, `ui/`.
- Testes: `tests/unit`, `tests/integration` (banco `eletra_test`), `e2e/` (helpers `signedInUser`,
  `createSpaceViaMaster`, `createTeamViaMaster`, `createProjectViaUi`).

## Requisitos (com as recomendações da Etapa 0)

- **R1. Tarefa.** Identificador estável e legível (a especificação decide o formato; sugestão: número
  sequencial por projeto, exibido com uma sigla do projeto), título, descrição, tipo (atividade, correção,
  entrega), criador, responsável principal, colaboradores, status, prioridade, etiquetas, campos
  personalizados, início e vencimento, estimativa de esforço, lista e critérios de aceite. Edição com
  `version` (R5). Toda tarefa pertence a um projeto e herda dele o acesso; não há compartilhamento por
  tarefa.
- **R2. Listas.** Cada projeto tem listas (nasce com uma, "Geral"); toda tarefa fica em exatamente uma.
  Administrar cria, renomeia, reordena e arquiva listas (arquivar lista com tarefas ativas exige mover ou
  arquivar as tarefas).
- **R3. Subtarefas (AC-03, AC-06).** Mesmos campos de acompanhamento da tarefa (responsável, prazo,
  prioridade, status, estimativa), no mesmo projeto, até o limite da decisão 3. A tarefa principal mostra o
  andamento consolidado (contagem por categoria e esforço) e abre ou edita cada subtarefa. A tarefa
  principal **não** é concluída automaticamente quando as subtarefas terminam. Mover tarefa entre projetos
  fica fora do escopo; relações entre projetos diferentes são recusadas.
- **R4. Checklists.** Itens simples (texto, feito/não feito, ordem) dentro de tarefa ou subtarefa. Um item
  pode ser convertido em subtarefa (o item sai da checklist e a subtarefa guarda a origem no histórico).
- **R5. Status e bloqueio.** Status conforme a decisão 2, com categoria funcional. Bloqueio é separado do
  status: motivo, responsável pela resolução, aberto em e por, resolvido em e por; não muda o status.
  Atraso é calculado (vencimento passado e categoria diferente de concluído e cancelado), nunca marcado à
  mão. Canceladas aparecem separadas das concluídas nas contagens.
- **R6. Dependências (AC-11).** Predecessora/sucessora e "relacionada", só no mesmo projeto. Cada dependência
  diz se a pendência gera alerta, impede o início ou impede a conclusão. Ciclos (diretos ou indiretos, e
  entre tarefa e seus ancestrais) são recusados no servidor com explicação compreensível que nomeia o
  caminho. A tarefa mostra o que a bloqueia. Ao mudar datas, a tela mostra as dependentes afetadas e pede
  confirmação; nada é reagendado sozinho.
- **R7. Campos personalizados e etiquetas (AC-21).** Conforme a decisão 4. Valores validados pelo tipo no
  servidor. Etiquetas por projeto (nome e cor do conjunto de tokens).
- **R8. Concorrência (AC-20).** Tarefa, subtarefa, item de checklist, dependência e configuração de status,
  listas e campos seguem R5: nenhuma alteração simultânea se perde em silêncio; o conflito informa quem
  alterou e quando.
- **R9. Histórico.** Auditoria com antes e depois de criar, editar, atribuir, mudar status, bloquear,
  desbloquear, mudar datas e esforço, dependências, campos, duplicar, arquivar e restaurar. A tela da
  tarefa mostra a linha do tempo dela (autor, quando, o que mudou), respeitando o Financeiro se algum campo
  for financeiro.
- **R10. Duplicar, lote, arquivar.** Duplicar mostra o que será copiado (campos, checklist, subtarefas
  opcionais) e nunca copia histórico nem horas. Edição em lote de status, responsável, prioridade, lista,
  etiquetas e arquivamento, com permissão conferida por tarefa e resumo do que falhou. Arquivar e restaurar
  tarefa (sem exclusão definitiva). Projeto arquivado deixa todas as tarefas só leitura.
- **R11. Telas** (Server Components por padrão, `frontend-design`, mobile-first, temas claro e escuro, WCAG
  2.2 AA, `<h1>` e metadados por página, estados de carregamento, vazio e erro):
  - `/projetos/[id]/tarefas`: lista ou tabela com busca (título, identificador, descrição), filtros (lista,
    responsável, status, prioridade, etiqueta, período, bloqueio, atraso, campos), agrupamento por lista ou
    status, subtarefas expansíveis e seleção para lote;
  - criação rápida na lista e formulário completo;
  - `/projetos/[id]/tarefas/[taskId]`: detalhe com subtarefas, checklist, dependências, bloqueio, campos e
    linha do tempo;
  - seções novas em `/projetos/[id]/configuracoes`: Status, Listas, Etiquetas e Campos;
  - atalho "Tarefas" na visão geral do projeto, com contagens por categoria e atrasadas.

## Restrições

- Schema: só migrations novas e aditivas, criadas localmente com `prisma migrate dev`. Mudança de schema
  exige aprovação da especificação pela pessoa (`AGENTS.md`, seção 5). Toda entidade nova tem
  `organizationId` e o `projectId` vem do registro pai, nunca do formulário.
- **Projetos existentes:** a migration precisa criar os status e a lista padrão dos projetos que já existem
  (inclusive em `eletra_hml`), de forma idempotente, e a criação de projeto passa a criá-los na mesma
  transação.
- Toda Server Action valida com Zod, chama `requireUser` e autoriza pela política central, com a
  `permission` vinda de `getProjectAccess`. Nenhum código fora de `src/server/` importa o banco.
- Ciclos e limites de profundidade são conferidos no servidor dentro da transação que grava, não só na
  tela.
- Aplicar a migration em `eletra_hml` é uma etapa final separada: `pg_dump` antes, `migrate deploy` pelo
  túnel e aprovação explícita (ver `docs/infra.md` e as lições das Tarefas 01 e 02).
- Ambiente Windows: rode o Vitest com o diretório atual em `C:\` maiúsculo (`cd "C:/eletra/Task_maganer"`).
  Saída longa de comando vai para arquivo; leia só o resumo e os erros. E2E exige o `npm run dev` da pessoa
  fechado.

## Critérios de aceite (cada um coberto por teste)

1. **AC-03:** o responsável divide uma tarefa em subtarefas para pessoas diferentes; cada subtarefa mantém
   responsável, prazo e status próprios, e a tarefa principal mostra o andamento consolidado. Integração e
   E2E.
2. **AC-06:** uma pessoa atualiza uma subtarefa; outro integrante vê a mudança na lista, no detalhe e nas
   contagens da tarefa principal e da visão geral (na próxima carga; tempo real fica fora). Integração e
   E2E.
3. **AC-11:** criar dependência circular (direta, indireta ou com ancestral) é recusado com explicação que
   nomeia as tarefas do ciclo. Unitário do algoritmo, integração e E2E.
4. **AC-20:** duas edições simultâneas da mesma tarefa: a segunda recebe conflito com autor e horário, sem
   perda silenciosa. Integração para cada entidade com `version` e E2E de um caso.
5. **AC-21:** aplicar ou copiar um campo personalizado reutiliza a definição sem copiar valores nem
   histórico; mudar opções ou desativar não altera valores e histórico anteriores. Integração e E2E.
6. Sem acesso ao projeto, tarefas respondem como inexistentes (404 no link direto, fora da lista e da
   busca, actions recusadas), inclusive após revogação. Integração e varredura de escopo estendida.
7. Matriz da política em teste unitário: papel × nível × ação de tarefa, incluindo convidado responsável
   (decisão 1) e projeto arquivado.
8. Toda action nova tem teste de entrada válida, entrada inválida e usuário sem permissão, além do teste de
   contrato com a tela.
9. Loop completo verde (`lint`, `typecheck`, `test`, `build`, `format:check`), `npm run test:e2e` verde
   (com as telas novas no axe e na checagem de celular) e CI verde.
10. Migration aplicada em `eletra_hml` com backup anterior registrado, status e lista padrão criados nos
    projetos existentes, e fluxos validados pela pessoa no Preview.

## Fora do escopo

Sprints, backlog e planejamento (subprojeto 3); comentários, anexos, acompanhantes e notificações, revisão e
aprovação de entregas (subprojeto 4); Kanban, calendário, Gantt, carga de trabalho, "Meu trabalho",
registro de horas, tempo realizado e indicadores (subprojeto 5); modelos de tarefa e de checklist,
automações, recorrência, formulários e importação (subprojeto 6); atualização em tempo real; mover tarefa
entre projetos; exclusão definitiva e política de retenção; produção e PR para `main`.

## Plano (etapas; o plano detalhado sai da Etapa 1)

1. **Especificação e plano:** `superpowers:brainstorming` (sem o companheiro visual) e
   `superpowers:writing-plans`. Salve em `docs/superpowers/specs/<data>-tarefas-design.md` e
   `docs/superpowers/plans/<data>-tarefas.md`. A pessoa aprova antes de qualquer código.
2. **Schema e migration local**, com os padrões dos projetos existentes. Revisão.
3. **Política e escopo** das ações de tarefa, escopo de leitura e varredura estendida. Revisão.
4. **Configuração do projeto:** status (com remoção mapeada), listas, etiquetas e campos.
5. **Tarefas:** criar, editar, atribuir, lista com busca e filtros, detalhe e linha do tempo.
6. **Subtarefas e checklists:** limite de profundidade, consolidado, conversão de item. Revisão.
7. **Bloqueio, atraso e dependências:** detecção de ciclo, alerta ou impedimento, impacto de datas.
   Revisão.
8. **Duplicar, lote, arquivar e restaurar tarefa.** Revisão agrupada das telas das Etapas 4 a 8.
9. **E2E** de AC-03, AC-06, AC-11, AC-20 e AC-21, conferência visual (desktop e celular, dois temas) e
   verificação completa.
10. **Homologação:** push, backup e `migrate deploy` em `eletra_hml` com aprovação, conferência dos padrões
    nos projetos existentes, Preview e validação pela pessoa. Pare e pergunte sobre a próxima tarefa.

Faça commit a cada etapa, separando `test:` de `feat:`, e push em `homologacao` no fechamento de cada etapa.
Se a especificação mostrar que o subprojeto é grande demais para uma tarefa, proponha dividi-lo (por
exemplo, 03a: tarefas, subtarefas, checklists e status; 03b: dependências, campos, lote) antes do plano.

## Decisões

- 2026-11-24 (Etapa 0): a pessoa escolheu a recomendação nas quatro decisões. (1) Editar cria e altera
  qualquer tarefa; Administrar também configura status, listas, etiquetas e campos; responsável ou
  colaborador com Ver ou Comentar (inclusive convidado) muda status, bloqueio e checklist da própria tarefa.
  (2) Status por projeto, com o fluxo padrão e categorias. (3) Dois níveis abaixo da tarefa. (4) Campos por
  projeto, copiáveis de outro projeto sem valores nem histórico. Os requisitos acima valem sem ajuste.

## Estado

- 2026-11-24: briefing criado (Claude Code) após o fechamento da Tarefa 02. Próximo passo: Etapa 0.
- 2026-11-24: Etapa 0 concluída (decisões acima). Próximo passo: Etapa 1 (especificação e plano).
- 2026-11-24 (Etapa 1, brainstorming): a pessoa escolheu dividir o subprojeto em duas entregas, cada uma com
  migration e validação no Preview: **03a** (listas, status, tarefas, subtarefas, checklists, bloqueio e
  atraso, linha do tempo, conflito e arquivar tarefa; AC-03, 06 e 20) e **03b** (dependências, etiquetas,
  campos personalizados, duplicar e lote; AC-11 e 21). Identificador: número da organização, `T-1042`.
  Especificação da 03a em `docs/superpowers/specs/2026-11-24-tarefas-design.md` (D1 a D19), aprovada pela
  pessoa. Plano em `docs/superpowers/plans/2026-11-24-tarefas.md` (Etapas 2 a 9 da 03a; o "Plano" acima vale
  para o subprojeto inteiro e a 03b terá especificação e plano próprios), aprovado pela pessoa.
- 2026-11-24: Etapa 2 da 03a concluída. Migration `20261124233539_tarefas_nucleo` (aditiva: 3 enums, 5
  tabelas, `organization.taskSeq`, CHECKs `task_depth`, `task_due_after_start`, `task_list_root`,
  `task_parent_depth`, `task_block_fields` e `task_estimate`, e o `INSERT` idempotente dos padrões entre os
  marcadores `-- padrões: início/fim`) aplicada só em `eletra_dev` e `eletra_test`. `createProject` cria os
  padrões (`createWorkflowDefaults` em `src/server/tasks/workflow.ts`); fixtures `createProject` (com
  padrões) e `createTask`. Commits `ac14858` (test) e `bfa18b9` (feat). Suíte: 974 testes, verificação
  completa verde.
- 2026-11-24: Etapa 3 da 03a concluída. Utilitários puros em `src/lib/tasks.ts` (`formatTaskNumber`,
  `parseTaskNumber`, `todayInTimeZone`, `isOverdue`, `summarizeProgress`, `hoursToMinutes`,
  `minutesToHours`, rótulos); `TaskAction`, `TaskTarget`, `TASK_RULES` e `project.configureTasks` na
  política; `projectMembersWhere` em `project-access.ts`; `visibleTasksWhere`, `getTaskAccess` e
  `getTaskAccessById` em `src/server/authz/task-access.ts`; varredura `task-scope-scan.test.ts`. A matriz
  de `policy-projects.test.ts` ganhou `project.configureTasks` (ação nova, sem mudar as expectativas
  existentes). Commits `75a1b40` a `7c5a88c`. Suíte: 1066 testes, verificação completa verde. Revisão
  própria do diff, sem pendências. Atenção: a partir deste push, `createProject` grava status e listas, então
  criar projeto no Preview falha até a migration ser aplicada em `eletra_hml` (Etapa 9); não peça
  validação no Preview antes disso.
- 2026-11-24: revisão única das Etapas 2 e 3 (aprovada pela pessoa): código de produção aprovado; lacunas
  de teste corrigidas em `c225271` e `422aefb`; re-revisão aprovada. Suíte: 1068 testes.
- 2026-11-24: Etapa 4 da 03a concluída. Validação em `src/lib/validation/workflow.ts`; serviços em
  `src/server/tasks/workflow.ts` (`listWorkflow` com contagens, `createStatus`, `updateStatus`,
  `removeStatus` com destino, `reorderStatuses`, `createList`, `updateList`, `archiveList`, `restoreList`,
  `reorderLists`) e actions em `workflow-actions.ts`; mensagens comuns em `src/server/tasks/shared.ts`;
  telas `StatusSettings`, `ListSettings`, `ReorderButtons` e `StatusBadge` (`src/components/tasks/`) nas
  configurações; `useSafeAction` e `ConflictAlert` novos em `src/components/forms/` (a `FolderList` ainda
  tem a cópia antiga do hook; não foi mexida, fora do escopo). `getProjectOverview` ganhou
  `canConfigureTasks`. Commits `e720567` a `ee7a388`. Suíte: 1104 testes, verificação completa verde.
  Sem revisão própria por subagente (o plano agrupa a revisão do servidor das Etapas 4 a 6); revisão
  própria do diff, sem pendências. Conferência visual fica para a Etapa 8.
- 2026-11-24: Etapa 5 da 03a concluída. Validação em `src/lib/validation/tasks.ts` (schemas e
  `parseTaskListFilters`); serviços em `src/server/tasks/mutations.ts` (`createTask`, `quickCreateTask`,
  `updateTask`, `assignTask`, `addCollaborator`, `removeCollaborator`, `changeTaskStatus`, todos devolvendo
  `{ projectId, number }`), `queries.ts` (`listTasks`, `getTaskDetail`, `projectTaskSummary`,
  `listProjectMembers`, `getTaskFormContext`) e `timeline.ts`; `describeTaskChange` puro em
  `src/lib/task-timeline.ts`; actions em `src/server/tasks/actions.ts` (revalidam o layout de
  `/projetos/[id]`); telas `/projetos/[id]/tarefas` (lista, filtros GET, criação rápida, agrupamento,
  subtarefas expansíveis), `/tarefas/nova` (com `?pai=`), `/tarefas/[numero]` (detalhe, status,
  responsável, colaboradores, edição em `<details>`, subtarefas com consolidado, linha do tempo,
  `not-found`) e cartão Tarefas na visão geral. Commits `af0444d` a `cb4d035`. Suíte: 1217 testes,
  verificação completa verde. Sem revisão por subagente (a revisão do servidor das Etapas 4 a 6 é
  agrupada no fim da Etapa 6); revisão própria do diff. Conferência visual e E2E ficam para a Etapa 8.
  Próximo passo: Etapa 6 (subtarefas e checklists).
- 2026-11-25: Etapa 6 da 03a concluída. Validação da checklist em `src/lib/validation/tasks.ts`
  (`idListSchema` e `isSameOrderSet` agora exportados de `workflow.ts`); serviços em
  `src/server/tasks/checklist.ts` (`addChecklistItem`, `updateChecklistItem`, `toggleChecklistItem`,
  `removeChecklistItem`, `reorderChecklist`, `convertChecklistItem`); `insertTask` extraído de `createTask`
  e reutilizado na conversão; `writableTask` exportado; seis actions novas em `actions.ts`; frases da
  checklist em `describeTaskChange`; `getTaskDetail` traz `checklist` e `can.checklist`/`can.convertItem`;
  tela `Checklist` (`src/components/tasks/checklist.tsx`) no detalhe; barra de progresso das subtarefas
  com `role="progressbar"`; `ReorderButtons` recebe `scope` (projeto ou tarefa). AC-06 coberto no nível de
  serviço (`checklist-actions.test.ts`); AC-03 já estava em `tasks-actions.test.ts`. Commits `2247535` a
  `6af5fe1`. Suíte: 1255 testes, verificação completa verde. Revisão própria do diff. Próximo passo:
  revisão única do servidor das Etapas 4 a 6 (`src/server src/lib`), se a pessoa aprovar; depois Etapa 7.
- 2026-11-25: revisão única do servidor das Etapas 4 a 6 (um subagente revisor, aprovada pela pessoa):
  sem falha de autorização nem vazamento; quatro problemas importantes de concorrência e limites corrigidos
  em `96073b4` (test) e `8baf2bf` (fix): travas `lockProjectRow` (`project-access.ts`), `lockTask`
  (`task-access.ts`) e `lockActiveList` (`mutations.ts`), checagem de D9 depois da escrita, limite de 100
  status, listas e itens. Re-revisão aprovada. Suíte: 1266 testes. Próximo passo: Etapa 7.
- 2026-11-25: Etapa 7 da 03a concluída. Validação `blockSchema`, `unblockSchema`, `archiveTaskSchema`;
  serviços `blockTask`, `unblockTask`, `archiveTask` (cascata com o mesmo instante, auditoria em cada
  descendente) e `restoreTask` (só os do mesmo instante; recusa subtarefa com principal arquivada e
  principal em lista arquivada) em `mutations.ts`; todas as mutações de tarefa travam projeto e tarefa
  (`lockTask`, com `allowArchived` para restaurar) e `createTask` trava o projeto (`FOR SHARE`), o que
  fecha as pendências 1 e 2 da revisão anterior; `getTaskDetail` traz `block`; frases de bloqueio e
  arquivamento na linha do tempo; telas `BlockNotice` e `BlockButton` (`block-panel.tsx`) e
  `ArchiveTaskButton`/`RestoreTaskButton` (`archive-task-controls.tsx`, com o `ConfirmAction` de projetos,
  agora exportado). Testes em `task-archive-actions.test.ts` (bloqueio também, num só arquivo) e
  `tasks-block-archive.test.tsx`. Commits `861432a` a `f54b9a7`. Suíte: 1293 testes, verificação completa
  verde. Revisão própria do diff. Próximo passo: revisão do servidor da Etapa 7 (perguntar à pessoa) e
  Etapa 8 (E2E, conferência visual e revisão agrupada das telas das Etapas 4 a 7).
- 2026-11-25: revisão única do servidor da Etapa 7 (aprovada pela pessoa): aprovada com ressalvas; duas
  corridas que deixavam subtarefa ativa sob principal arquivada (criar e restaurar subtarefa durante o
  arquivamento), reproduzidas em teste e corrigidas com `lockParent` (FOR SHARE) e `lockDescendants`
  (ordenado por nível e id, FOR NO KEY UPDATE), que também evita deadlock entre dois arquivamentos da mesma
  árvore; lacunas de teste cobertas. Re-revisão aprovada. Pendência 5 decidida pela pessoa ("expor o
  mínimo"): `ProjectMember` sem matrícula; o detalhe e o formulário de criação só mandam a lista de pessoas
  a quem pode usá-la; a lista de tarefas mantém id e nome para o filtro. Commits `2896b32` a `HEAD`. Suíte:
  1299 testes. Próximo passo: Etapa 8 (E2E, conferência visual e revisão agrupada das telas das Etapas 4
  a 7), numa sessão nova.
- 2026-11-25: Etapa 8 da 03a (E2E e conferência visual) concluída, falta a revisão agrupada das telas.
  `e2e/tasks.spec.ts` cobre AC-03 e AC-06 (subtarefas com responsáveis e prazos próprios, conclusão por
  outro integrante vista no detalhe, na lista e no cartão da visão geral), AC-20 (duas páginas, conflito com
  autor e horário), o convidado responsável (muda o status e não edita os dados) e o 404 de tarefa sem acesso.
  Helpers novos em `e2e/helpers.ts`: `person`, `shareWithPerson` (com nível; saiu de `projects.spec.ts`),
  `createTaskViaUi`, `openTask` e `seedTaskDetailViaUi` (subtarefa, checklist e bloqueio). Lista, Nova
  tarefa e detalhe entraram no axe (dois temas) e na checagem de celular. Achados corrigidos com teste
  antes: (1) o aviso de conflito dizia "Esta tarefa foi alterado" (`ConflictAlert` recebe a frase inteira);
  (2) o axe acusou contraste dos selos de status `success` e `info` no tema claro (tokens `0.52 → 0.49`,
  registrado em `docs/design/README.md`); (3) no celular, status e pessoas ficavam no fim do detalhe, depois
  da linha do tempo (o `<aside>` veio antes do conteúdo no DOM; no desktop segue na coluna lateral).
  Capturas conferidas: lista (desktop claro, celular escuro), detalhe (desktop escuro, celular claro),
  configurações (desktop claro). Commits `90a53e7` a `27d9d2c`. Suíte: 1303 testes, 61 E2E, verificação
  completa verde. Próximo passo: revisão agrupada das telas das Etapas 4 a 7 (perguntar à pessoa) e, depois,
  Etapa 9 (homologação).
- 2026-11-26: revisão única das telas das Etapas 4 a 7 (um subagente revisor, aprovada pela pessoa) e
  decisão do contraste do selo Primária. Conformidade aprovada; desvios declarados aceitos. Corrigido, com
  teste antes: (1) diálogos de editar e remover status e de renomear lista guardavam uma cópia do item, e
  "Carregar a versão atual" não chegava ao diálogo (agora guardam só o id); (2) reordenar pelo teclado
  perdia o foco: o botão do item movido recebe o foco de volta (o oposto, na ponta), a posição é anunciada
  por toast e, durante o envio, os botões usam `aria-disabled` esmaecido em vez de `disabled`;
  (3) decisão da pessoa, "mostrar só o nome": o detalhe da tarefa não manda a matrícula de responsável,
  colaboradores e quem resolve o bloqueio (`TaskPerson` sem `matricula`, `block.owner` é `Ref`);
  (4) `<h2>` oculto no painel lateral do detalhe, carregamento com `role="status"`, região viva do
  bloqueio sem o formulário, `useSafeAction` com `unstable_rethrow` e linha do tempo em `orNotFound`;
  (5) decisão da pessoa: o selo de status Primária usa texto `foreground` (exceção registrada em
  `docs/design/README.md`), o que fecha a pendência do contraste do `primary`. O E2E de AC-03 ganhou
  `test.slow()` (~26 s sozinho no `next dev`, passava dos 30 s na suíte). Re-revisão aprovada. Commits
  `be2dca9` a `6a57871`. Suíte: 1315 testes, 61 E2E, verificação completa verde. Etapa 8 concluída.
  Próximo passo: Etapa 9 da 03a (homologação: backup, `migrate deploy` em `eletra_hml` com aprovação,
  Preview e validação pela pessoa), numa sessão nova.
- 2026-11-30 (Etapa 9 da 03a, com aprovação explícita da pessoa): túnel; leitura com `eletra_leitura_hml`
  (`current_database()` = `eletra_hml`; 3 migrations; 1 projeto; 2 usuários; nenhuma tabela de tarefa);
  backup `/opt/eletra-db/backups/eletra_hml_20261130T222803Z.dump` (55 403 bytes, 15 tabelas com dados,
  lido por `pg_restore --list`); `prisma migrate deploy` com `eletra_owner_hml` pela entrada
  `eletra_hml_migrate` aplicou `20261124233539_tarefas_nucleo`. Conferido depois com `eletra_leitura_hml`:
  4 migrations concluídas; as 5 tabelas novas; os 6 CHECKs `task_*`; o projeto existente com os 5 status
  padrão (categorias certas) e a lista "Geral"; `organization.taskSeq` = 0; `eletra_app_hml` com
  SELECT/INSERT/UPDATE/DELETE nas 5 tabelas novas (`has_table_privilege`); 1 projeto e 2 usuários
  preservados. Túnel fechado. O CI de `0501c88` tinha falhado no E2E: a primeira tentativa esgotou o tempo
  (rota compilando no `next dev` do CI) e a nova tentativa achou duas opções com o mesmo nome de pessoa.
  Corrigido em `437e974` (test) e `053803a` (fix): as helpers escolhem a pessoa pela matrícula da
  tentativa (`personOption` em `e2e/identity.ts`). Suíte: 1316 testes, verificação completa verde, E2E de
  `tasks` e `projects` verde.
- 2026-11-30 (pedido da pessoa, intercalado antes da validação da 03a): seletores e caixas de seleção
  custom. Especificação `docs/superpowers/specs/2026-11-30-seletores-custom-design.md` e plano
  `docs/superpowers/plans/2026-11-30-seletores-custom.md`, aprovados. Base shadcn em `src/components/ui/`
  (`select`, `checkbox`, `radio-group`, `popover`; `command` à mão) e pacote `cmdk` 1.1.1; `SelectField`
  reescrito (Radix Select, mesma API) e `PersonField` novo (busca por nome ou matrícula), com
  `use-field-value`, `use-form-reset`, `field-value` e `field-frame` em `src/components/forms/`; todas as
  telas migradas; varredura `tests/unit/native-controls-scan.test.ts` (nenhum `<select>`, checkbox ou radio
  nativo em `src/`). A pessoa testou no Preview e aprovou o visual. Revisão única (um subagente): um
  crítico (a checklist reenviava sozinha na limpeza do formulário) e um importante (falha do servidor
  desfazia status, responsável, colaborador e Financeiro escolhidos), mesma causa, corrigidos com
  `useFormReset`; menores corrigidos (setas abrem o `PersonField`, pessoa atual destacada, varredura com
  qualquer aspas, `defaultChecked` atual no input oculto do Checkbox). Re-revisão aprovada. E2E do CI
  ganharam `test.slow()` (convidado, AC-01) e 15 s na primeira abertura da tarefa criada. Commits
  `be69b26` a `0e02483`. Suíte: 1346 testes, verificação completa verde, E2E de `tasks`, `projects` e
  `permissions` verde localmente. Próximo passo: a pessoa validar a 03a no Preview e, depois, a 03b.
- 2026-11-30: a pessoa validou os fluxos da 03a no Preview ("tudo ok"). **Entrega 03a concluída**
  (AC-03, AC-06 e AC-20). Próximo passo: entrega 03b (dependências, etiquetas, campos personalizados,
  duplicar e edição em lote; AC-11 e AC-21), começando pela especificação e pelo plano próprios.
- 2026-11-30 (03b, Etapa 1): brainstorming com a pessoa; decisões: uma entrega só, em etapas; predecessora
  concluída, cancelada ou arquivada libera; sem campos financeiros; valores em tabela com coluna por tipo.
  Especificação `docs/superpowers/specs/2026-11-30-tarefas-03b-design.md` (D20 a D34) e plano
  `docs/superpowers/plans/2026-11-30-tarefas-03b.md`, aprovados pela pessoa, com liberação para implementar.
- 2026-11-30 (03b, Etapas 2 e 3): migration `20261201003008_tarefas_03b` (aditiva: 3 enums, 6 tabelas,
  CHECKs `task_dependency_effect`, `task_dependency_distinct`, `task_field_value_one`,
  `task_field_value_text` e o índice único `task_dependency_pair`) aplicada só em `eletra_dev` e
  `eletra_test`; ações `task.dependencies`, `task.labels`, `task.fields`, `task.duplicate` e `task.batch`
  (Editar) na política; varredura de escopo com os modelos, tabelas, relações e arquivos da 03b. Relações
  com nomes específicos (`fieldOptions`, `taskValues`, `taskAssignments`). Commits `95747a2` a `3f31be8`.
  Suíte: 1351 testes, verificação completa verde. Atenção: como na 03a, a partir deste push o cliente do
  Prisma conhece tabelas que `eletra_hml` ainda não tem; as telas atuais não as leem, mas não peça
  validação de telas da 03b no Preview antes da Etapa 8. Próximo passo: revisão única das Etapas 2 e 3
  (perguntar à pessoa) e Etapa 4 (etiquetas e campos), numa sessão nova.
- 2026-11-30 (03b): revisão única das Etapas 2 e 3 (um subagente, aprovada pela pessoa): aprovada, sem
  defeito no código nem na migration (só aditiva; aplica sem risco em `eletra_hml`). Aplicado: texto da D27
  corrigido; decisão D35 nova (integridade entre projetos e tipo do valor conferidos no serviço, não no
  banco); casos de teste do schema completados (cada tipo de valor sozinho, `optionIds` vazio, texto vazio,
  par repetido no mesmo sentido); notas no plano para as Etapas 4, 5 e 7. Suíte: 1352 testes. Próximo
  passo: Etapa 4 (etiquetas e campos), numa sessão nova.
- 2026-12-01 (03b, Etapa 4, parcial: 4.1, 4.2 e a parte de servidor da 4.3): `src/lib/custom-fields.ts`
  (`parseFieldValue`, `uniqueCopyName`, rótulos de tipo) e `src/lib/validation/task-extras.ts`; serviços
  `labels.ts` e `fields.ts` com as travas da 03a, conflito e auditoria; actions de configuração em
  `workflow-actions.ts` e `setTaskLabelsAction`/`setTaskFieldValueAction` em `actions.ts`;
  `adminProjectsOf` em `project-access.ts` (copiar campos); `listTasks` com etiquetas nas linhas e filtros
  `etiqueta` e `campo.<id>`; `getTaskDetail` com `labels`, `labelOptions`, `fields`, `can.labels` e
  `can.fields`; frases `task.labels` e `task.fieldValue` na linha do tempo. Desvios do plano: (1) actions
  de configuração em `workflow-actions.ts` (mesmo `run` por projeto), não em `actions.ts`; (2) acrescentados
  `restoreOption` (o rótulo é único por campo, inclusive arquivado, então sem restaurar não haveria como
  voltar a usar o rótulo) e `reorderFields` (R7 pede reordenar); (3) opções iniciais do campo vêm uma por
  linha (rótulo pode ter vírgula); (4) número normalizado sem zeros finais ("7,10" → "7.1", como o
  `Decimal` lê), para "sem mudança não grava"; (5) seleção múltipla gravada na ordem das opções; (6) na
  4.2 os testes de integração vieram logo depois do código (não antes); conferidos por mutação (tirar a
  regra de etiqueta arquivada e de opção arquivada derruba os testes certos). Commits `72d47b1` a
  `4c689e6`. Suíte: 1416 testes, lint e typecheck verdes. **Sem push**: a partir de `4c689e6` a lista e o
  detalhe de tarefas leem as tabelas da 03b, que `eletra_hml` ainda não tem; publicar quebraria essas
  telas no Preview. Próximo passo: decidir com a pessoa (aplicar a migration aditiva da 03b em
  `eletra_hml` agora, com backup, ou segurar o push até a Etapa 8) e fazer as telas da 4.3
  (`LabelSettings`, `FieldSettings` com copiar, `LabelPicker`, `FieldValues`, etiquetas e filtros na
  lista; testes de componente e de contrato), numa sessão nova, com a skill `frontend-design`.
- 2026-12-01 (03b, migration antecipada em homologação, com aprovação explícita da pessoa, opção 1): túnel;
  leitura com `eletra_leitura_hml` (`current_database()` = `eletra_hml`; 4 migrations; 1 projeto, 2
  usuários, 2 tarefas; nenhuma tabela da 03b); backup
  `/opt/eletra-db/backups/eletra_hml_20261201T230608Z.dump` (82 422 bytes, 20 tabelas com dados, lido por
  `pg_restore --list`); `prisma migrate deploy` com `eletra_owner_hml` pela entrada `eletra_hml_migrate`
  aplicou `20261201003008_tarefas_03b`. Conferido depois com `eletra_leitura_hml`: 5 migrations concluídas;
  as 6 tabelas novas; os CHECKs `task_dependency_effect`, `task_dependency_distinct`, `task_field_value_one`
  e `task_field_value_text`; o índice `task_dependency_pair`; `eletra_app_hml` com
  SELECT/INSERT/UPDATE/DELETE nas 6 tabelas (`has_table_privilege`); projeto, usuários e tarefas
  preservados. Túnel fechado (o `ssh` sobrou na porta 16544 e foi encerrado). Verificação completa verde
  (1416 testes, build, format). Push liberado. A Etapa 8 da 03b não precisa mais aplicar migration, só
  conferir o Preview e validar com a pessoa. Próximo passo: telas da 4.3, numa sessão nova.
- 2026-12-01 (03b, Etapa 4 concluída: telas da 4.3, com a skill `frontend-design`): configurações com as
  seções Etiquetas (`LabelSettings`: criar, editar nome e cor, reordenar, arquivar e restaurar) e Campos
  personalizados (`FieldSettings`: criar com opções uma por linha só nos tipos de seleção, renomear,
  diálogo de opções com adicionar, renomear, arquivar, restaurar e reordenar, desativar e reativar, e
  "Copiar de outro projeto" com origem e caixas de seleção; `listCopyableFields` só para quem configura);
  detalhe com `LabelPicker` no painel lateral e a seção Campos (`FieldValues`: valor formatado por tipo,
  edição de um campo por vez, inativo só leitura); lista com até três etiquetas por linha e "+N" (tabela e
  cartões), filtros de etiqueta (qualquer das marcadas) e de campo (seleção e caixa de seleção), e filtro
  por etiqueta ou campo contando como "filtrado". Peças novas: `LabelChip`/`LabelChips`, `IconActionForm`
  (também usado em `ListSettings`), `FIELD_TYPE_ICONS`, `ReorderButtons` com `extra` (o `fieldId` das
  opções), `formatFieldNumber` e `fieldNumberInput`. Desvios do plano: (1) o `LabelPicker` usa busca e
  caixas de seleção reais dentro do Popover, não itens do `Command` (o cmdk marca `aria-selected` no item
  em destaque, o que o leitor de tela leria como escolhido); (2) seleção múltipla do valor do campo
  inline, com caixas de seleção, sem Popover. Achados da conferência visual corrigidos: a linha do tempo
  mostrava o número sem separador de milhar ("1250,75"; agora "1.250,75", com teste) e, no celular, o
  botão Editar de cada campo ficava numa linha própria (sem teste: só CSS). Conferência visual com uma spec
  Playwright temporária (não versionada): configurações, detalhe (com a escolha de etiquetas aberta e a
  edição de campo) e lista, desktop e celular, nos dois temas, com axe sem violação séria e sem rolagem
  horizontal no celular. O erro de hidratação que apareceu ali (`caret-color: transparent` nos campos)
  vem do Playwright ao tirar a captura, não da aplicação. Commits `c115a9d` a `6211822`. Suíte: 1453
  testes, verificação completa verde. Próximo passo: revisão da Etapa 4 (servidor da 4.2 e telas da 4.3;
  perguntar à pessoa) e Etapa 5 (dependências), numa sessão nova.
- 2026-12-01: a pessoa conferiu as telas da 4.3 publicadas ("tudo ok").
- 2026-12-01: revisão única da Etapa 4 da 03b (um subagente, pedida pela pessoa), servidor da 4.2 e telas
  da 4.3: servidor correto (Zod, autorização, D35, travas, AC-20, auditoria); três problemas importantes
  corrigidos com teste antes: (1) foco perdido ao abrir a edição de campo e ao renomear opção (agora vai
  para o controle e volta ao botão ao sair); (2) erro de grupo de caixas (copiar campos, seleção
  múltipla) sem foco nem anúncio (`FieldsetError`) e erro da caixa de seleção sem `aria-describedby`;
  (3) lacuna de testes de integração (matriz das 12 actions de configuração com inválida, sem permissão,
  sem acesso e projeto arquivado; limites de opções e de cópia). Menores corrigidos: reenviar a mesma
  seleção múltipla depois de reordenar as opções gravava mudança falsa; `IconActionForm` com
  `aria-disabled`; `byPosition` único; avisos do `LabelPicker`. Menores 3 e 5 viraram pendências
  (abaixo). Re-revisão aprovada. Commits `48603c9` a `HEAD`. Suíte: 1468 testes, verificação completa
  verde. **Etapa 4 da 03b concluída.** Próximo passo: Etapa 5 (dependências), numa sessão nova.
- 2026-12-02 (03b, Etapa 5 concluída, falta a revisão do servidor das Etapas 4 e 5): 5.1 puros em
  `src/lib/task-dependencies.ts` (`findCyclePath`, `formatCyclePath`, `formatWaitingMessage`,
  `blockingEffects`, `blocksStatusChange`, `waitingNotice`); 5.2 `src/server/tasks/dependencies.ts`
  (`addDependency` com o projeto em FOR NO KEY UPDATE, família, par em qualquer direção, limite de 50 e
  ciclo por `WITH RECURSIVE` com o caminho; `removeDependency` por qualquer ponta; `assertDependenciesAllow`
  em `changeTaskStatus`; `dateImpact` em `updateTask`, que devolve `needs_confirmation`, e
  `DateImpactDialog` no formulário); 5.3 `DependencySection` e `WaitingNotice` no detalhe, selo
  "Aguardando" e filtro "Aguardando dependência" (`aguardando=1`) na lista, E2E `e2e/dependencies.spec.ts`.
  Conferência visual com o E2E (capturas só com `SHOT_DIR`), desktop e celular, nos dois temas; achados
  corrigidos: grupos em três colunas apertavam o título (agora empilhados, uma linha por dependência),
  "T-1" quebrava no hífen no celular, Direção e Efeito lado a lado no diálogo cortavam o texto, e o aviso de
  sucesso se perdia ao ligar a última opção (o diálogo era desmontado com o botão; agora fica montado, com
  teste). Fora da tarefa: `.prettierignore` passou a ignorar `docs/design/prototipos/*.html` (o protótipo
  veio sem formatar de `7c8d3c3` e quebrava o format:check); teste do campo caixa de seleção da Etapa 4
  deixou de depender da carga da máquina. Commits `66267c8` a `6d65ff3`. Suíte: 1107 unitários e 431 de
  integração verdes, build e format verdes; E2E 62 de 64 (AC-02 e AC-19 de projetos falham até isolados,
  ver pendência). Próximo passo: perguntar à pessoa sobre a revisão do servidor das Etapas 4 e 5 e seguir
  para a Etapa 6.
- 2026-12-02: revisão única da Etapa 5 da 03b (um subagente, pedida pela pessoa; a Etapa 4 já tinha
  revisão própria): conforme, aprovada com ressalvas, sem crítico nem importante; os nove desvios
  declarados foram julgados justificados. Corrigidos: `blocksStatusChange` passou a decidir a recusa em
  `assertDependenciesAllow` (era testada, mas não usada); `changeTaskStatus` lê a categoria de origem sob a
  trava (uma mudança de categoria nas configurações entre a leitura e a trava usaria a antiga); nome
  acessível do link da dependência ("T-12 · título", antes "T-12Projeto"); foco vai para o título da seção
  quando o item removido ou o botão de adicionar somem (testes conferidos por mutação); aviso do topo sem
  `role="alert"`, no padrão do `BlockNotice`; textos de D21 e D22 na especificação. **Etapa 5 da 03b
  concluída.**
- 2026-12-03: a pessoa decidiu manter a configuração de status como exceção de D22 (registrado na
  especificação). Próximo passo: Etapa 6 da 03b (duplicar e lote), numa sessão nova.
- 2026-12-03 (03b, Etapa 6 concluída, falta a revisão): duplicar (D30) em `src/server/tasks/duplicate.ts`
  (`duplicateTask`, `copyTitle`): trava projeto, principal (FOR SHARE), a subárvore ativa (FOR SHARE, por
  nível e número) e a lista; copia por `insertTask` com `origin: { duplicatedFrom }` ("Duplicada de T-n"
  na linha do tempo); etiquetas ativas, valores de campos ativos sem opções arquivadas, checklist
  desmarcada; responsável só se ainda tem acesso. `duplicateTaskAction` redireciona para a cópia;
  `DuplicateTaskButton` (`duplicate-dialog.tsx`) no painel lateral do detalhe, com `can.duplicate`. Lote
  (D31) em `src/server/tasks/batch.ts` (`batchUpdate`): `task.batch` no projeto, valor conferido uma vez
  (status do projeto, lista ativa, pessoa com acesso, etiquetas), depois cada tarefa pelo serviço de
  sempre (`writableTask` com a versão vista, `changeTaskStatus`, `assignTask`, `patchTask` novo para
  prioridade e lista, `setTaskLabels`, `archiveTask`), em ordem de nível e número; resposta com
  `updated`, `unchanged` e `failed` (número, motivo, conflito); resumo puro em `src/lib/task-batch.ts`.
  Validação `duplicateTaskSchema` e `batchSchema` (`items` "id:versão", até 100). Tela: `BatchSelection`
  (`batch-selection.tsx`) com caixas por linha, por cartão e por grupo (misto), barra fixa com ação e
  valor, confirmação ao arquivar e resumo numa região viva; `TaskRow.version` e `canBatch` na lista.
  `Checkbox` do design system ganhou o estado misto (traço, preenchido nos dois temas). Conferência
  visual com spec temporária (não versionada): diálogo e barra, desktop e celular, dois temas, axe sem
  violação séria, sem rolagem horizontal. Commits `cb9beec` a `29047bd`. Suíte: 1576 testes, verificação completa verde. Próximo passo: revisão única da
  Etapa 6 (perguntar à pessoa) e Etapa 7 (E2E `tasks-03b.spec.ts`, axe e verificação), numa sessão nova.

## Lições e pendências

(as lições gerais das Tarefas 01 e 02 continuam valendo; leia as de `docs/tarefas/02-projetos-e-acesso.md`)

- Revisão das Etapas 2 e 3 (2026-11-24, um subagente revisor): código de produção aprovado sem mudança; três
  lacunas importantes nos testes corrigidas em `c225271` (CHECKs conferidos pelo nome, varredura com as
  relações lidas do schema, equivalência de `projectMembersWhere` com os caminhos negativos).
- Lição: teste de CHECK confere o nome da restrição (`rejects.toThrow(/nome/)`); sem isso, um caso que viola
  duas restrições passa pelo motivo errado. Varredura de relações lê os nomes do `schema.prisma`, para uma
  relação nova não escapar.
- Rotas com número de tarefa passam por `parseTaskNumber` antes de `getTaskAccess` (número inválido →
  `notFound()`); `getTaskAccess` não valida o número.
- Decisão (Etapa 5, pelo agente, reversível): a estimativa aceita horas com até duas casas e é arredondada
  ao minuto; o formulário mostra o valor gravado ("1,01" h → 61 min → "1,02"), com dica no campo.
- Desvios do plano na Etapa 4: (1) o campo de criar status chama "Novo status" (não "Nome"), para não
  repetir o rótulo do formulário de dados do projeto na mesma página; (2) `listWorkflow` devolve
  `taskCount` (todas as tarefas do status) e `activeTaskCount` (principais ativas da lista), para os
  diálogos explicarem a remoção e o arquivamento; (3) arquivar e restaurar lista não pedem confirmação
  (reversível; a recusa do servidor vira aviso).
- Pendência conhecida (igual à varredura de projetos): SQL bruto sem aspas ou com esquema (`FROM task`,
  `"public"."task"`) e `db.task?.findMany` não são detectados pela varredura.
- Desvios do plano na Etapa 5: (1) `collaboratorSchema` sem `version` (adicionar e remover são
  idempotentes: repetido → `DUPLICATE`, ausente → `NOT_FOUND`), mas as duas ações sobem a `version` da
  tarefa; (2) as actions revalidam `revalidatePath("/projetos/[id]", "layout")`, que cobre visão geral,
  lista e todos os detalhes (inclusive o da principal); (3) `describeTaskChange` ficou em
  `src/lib/task-timeline.ts` (puro, testado em `tests/unit/lib/task-timeline.test.ts`); (4) consulta
  nova `getTaskFormContext` para a página Nova tarefa; (5) a URL do detalhe aceita só dígitos
  (`/tarefas/12`); `T-12` na URL é 404; (6) `updateTask` sem mudança não grava nem audita.
- Lição: a regra entre campos (`refine`) do Zod só roda quando os demais campos são válidos; teste a ordem
  das datas com o resto do formulário válido.
- Lição: o nome acessível junta os filhos sem espaço; título com número e texto em elementos separados
  precisa de separador em texto (`sr-only`) entre eles (`<h1>` do detalhe: "T-12 · título").
- Lição: no Windows, `open(..., "w")` do Python grava CRLF; use `newline=""` ou rode o Prettier depois.
- Decisões da Etapa 6 (pelo agente, reversíveis): (1) transformar em subtarefa um item com mais de 200
  caracteres (limite do título) é recusado com explicação, sem cortar o texto; (2) a subtarefa criada nasce
  no primeiro status não iniciado, sem responsável, mesmo se o item estava marcado; (3) reordenar a
  checklist não muda a `version` dos itens e trava a linha da tarefa (`FOR UPDATE`) para duas
  reordenações simultâneas não passarem ambas; (4) remover item pede confirmação; marcar, transformar e
  reordenar não pedem.
- Lição (revisão das Etapas 4 a 6): sob READ COMMITTED, conferir uma regra de conjunto ("resta um status não
  iniciado", "resta uma lista ativa", "a ordem é a esperada") dentro da transação não basta; é preciso
  travar a linha-mãe (`lockProjectRow`, `lockTask`) antes de ler. Ordem das travas: projeto → lista ou
  tarefa → organização. `FOR NO KEY UPDATE`/`FOR SHARE`, nunca `FOR UPDATE` (bloquearia as chaves
  estrangeiras). Regra que depende de linhas de outra tabela (tarefas ativas na lista) é conferida depois da
  escrita, e quem insere trava a linha-mãe com `FOR SHARE`.
- Lição: SQL bruto em `project` só em `project-access.ts`, e em tabelas de tarefa só nos arquivos da
  varredura de tarefas; as travas ficam nesses arquivos.
- Pendências da revisão das Etapas 4 a 6: (1) `changeTaskStatus` e `insertTask` leem o status fora da trava
  do projeto; uma remoção de status simultânea gera P2003 e mensagem genérica (Etapa 7: `lockTask` nas
  mutações de tarefa); (2) as mutações de tarefa conferem o projeto arquivado fora da transação (Etapa 7,
  idem); (3) conflito de reordenação sai sem autor quando a ordem mudou por criação ou remoção;
  (4) `assignTask` grava só `leftCollaborators: true`, e a linha do tempo não mostra a saída do
  colaborador; (5) a lista de pessoas com matrícula vai também para quem só vê (decidida: expor o
  mínimo, ver Estado de 2026-11-25); (6) `projectTaskSummary` carrega as tarefas para contar (`groupBy` quando houver
  volume); (7) `task-access.ts` importa mensagens de `tasks/shared` (mover para `server/errors`); (8) o
  teste de corrida lista × tarefa não garante o cruzamento das transações.
- Decisão da Etapa 7 (proposta pelo agente, confirmada pela pessoa em 2026-11-25): restaurar a tarefa
  principal cuja lista está arquivada é recusado ("Restaure a lista antes"), para manter D9 (nenhuma
  tarefa ativa em lista arquivada).
- Lição (revisão da Etapa 7): quem insere ou restaura sob uma linha-mãe trava a mãe com `FOR SHARE`; a
  cascata trava os descendentes num comando próprio, ordenado, antes do UPDATE (em READ COMMITTED, o
  UPDATE seguinte usa instantâneo novo e enxerga o que foi gravado enquanto a trava esperava).
- Pendência (Etapa 8), resolvida em 2026-11-26: a pessoa escolheu texto `foreground` no selo Primária; o
  token `primary` não mudou.
- Lição: no E2E, `getByRole("alert")` também encontra o anunciador de rota do Next
  (`#__next-route-announcer__`); filtre pelo texto ou restrinja ao formulário.
- Lição: o axe só acusa contraste das cores que aparecem na tela; as telas auditadas precisam mostrar as
  variantes (aqui, os status padrão aparecem nas configurações).
- Lição (revisão das telas): diálogo que edita um item guarda só o id e lê o item das props a cada render;
  uma cópia tirada no clique não recebe a versão recarregada depois do conflito (AC-20).
- Lição: mover um item da lista no DOM tira o foco dele; controles de reordenar devolvem o foco depois da
  mudança de posição e anunciam a nova posição. Não use `disabled` no botão focado durante o envio (o foco
  se perde); use `aria-disabled` com sinal visual e ignore o clique repetido.
- Lição: funções que devolvem handlers (`onClick={start("up")}`) disparam a regra `react-hooks/refs` quando
  mexem em ref; use handler inline.
- Lição: no Windows, `npx vitest run <arquivo>` isolado falha com "failed to find the current suite" se a
  pasta atual estiver com `c:` minúsculo; rode a partir de `cd "C:/eletra/Task_maganer"`.
- Lição (Etapa 9): no E2E, escolha a pessoa nos seletores pela matrícula (`personOption`), nunca pelo nome:
  a nova tentativa do CI recria a pessoa com o mesmo nome e outra matrícula. Para conferir privilégios de
  outro usuário com `eletra_leitura_hml`, use `has_table_privilege` (`role_table_grants` só mostra o que
  envolve quem consulta). No Windows, parar a tarefa do túnel em segundo plano não mata o `ssh`; confira
  a porta 16544 e encerre o processo.
- Lição (revisão das Etapas 2 e 3 da 03b): `optionIds` (`text[]`) sem valor é gravado como `NULL`, não
  `'{}'`, e o Prisma lê `[]`; CHECK com `cardinality` precisa tratar o `NULL`. O par único em qualquer
  direção gera P2002 por dois índices diferentes (o `@@unique` do Prisma no mesmo sentido e
  `task_dependency_pair` no inverso). Relações-lista com nome genérico (`values`, `options`) colidem na
  varredura de escopo; use nomes específicos.
- Pendências da revisão das telas (menores, aceitas): (1) as ações de um clique (marcar item, reordenar,
  arquivar e restaurar tarefa ou lista, transformar item) mostram o conflito só como toast, sem autor e
  horário; o AC-20 está coberto nos formulários; (2) em `ReorderButtons`, se o servidor responder sucesso
  sem mudar a posição, um movimento posterior de outra pessoa puxaria o foco e o anúncio (limpar no sucesso
  conflita com a ordem dos efeitos); (3) ao remover um status, o foco vai para o `body` (o botão que abriu
  o diálogo some); levar o foco ao título da seção ou ao vizinho.
- Lição (revisão dos seletores): o React 19 limpa o formulário (`form.reset()`) depois de cada action, no
  commit, antes dos efeitos. O Radix (Select e Checkbox) volta então ao valor de quando montou e avisa a
  mudança como se fosse da pessoa. Use os componentes do design system (`SelectField`, `PersonField`,
  `Checkbox`), que tratam isso com `useFormReset`; não use o Radix cru em formulários com action, e teste
  com `useActionState` sem `key` (valor devolvido pelo servidor mantido, nenhum `onChange` pela limpeza).
- Lição: com o `next dev` no CI, fluxos E2E longos passam dos 30 s e a primeira visita a uma rota passa
  dos 5 s padrão do `expect`. Antes de marcar `test.slow()`, confira no trace baixado do CI
  (`gh run download -n test-results`) se algum passo travou; se nenhum travou, é só a duração.
- Pendência (aberta em 2026-12-01, tratar antes das telas da 4.3): E2E do CI instável em projetos. Em
  `d321d8f` (só docs) e em `0c3c224` falharam `projects.spec.ts` AC-02 e AC-19 (e `a11y.spec.ts` login, que
  passou na nova tentativa em `0c3c224`); `0afc382` passou. Em `0c3c224`, AC-19 estourou os 30 s esperando
  o botão "Restaurar" do diálogo ficar estável (run 46767448689). Baixe o trace
  (`gh run download 46767448689 -n test-results`), veja se algum passo travou e corrija a causa; não basta
  rodar de novo. O deploy Preview de `0c3c224` ficou `Ready` (Vercel "Deployment has completed").
- Pendência: o E2E do CI roda no `next dev`, e a lentidão já pediu `test.slow()` em três testes. Avaliar
  rodar o E2E do CI sobre o build de produção (`next build` + `next start`).
- Pendência (seletores, aceita na especificação): os filtros por GET não trocam de valor sem JavaScript;
  `required` dos seletores não tem a checagem do navegador (o servidor valida); a checagem do axe com a
  lista do Select aberta desliga só `aria-hidden-focus` (o Radix deixa o resto da página com `aria-hidden` e
  prende o foco na lista).
- Lição (telas da 4.3): numa página com rótulos repetidos (o "Cor" de status e de etiqueta nas
  configurações), o E2E escolhe o campo pelo id (`#etiqueta-nova-cor`), não por `getByLabel(...).first()`,
  que pega o primeiro da página. `aria-label` em `span` sem papel é proibido no ARIA 1.2 (o axe acusa);
  para um "+N" visual, use o texto com `aria-hidden` e a frase completa em `sr-only`.
- Lição: as capturas do Playwright põem `caret-color: transparent` nos campos, e o Next acusa erro de
  hidratação no `next dev` ("1 Issue" no canto); não é defeito da aplicação.
- Lição (revisão da Etapa 4 da 03b): controle que troca de modo (Editar → formulário) foca o primeiro
  campo ao abrir e devolve o foco ao botão ao sair, como a checklist. Erro de um grupo de caixas de
  seleção não tem campo com `aria-invalid` para receber o foco; use `FieldsetError` (anunciado e focado
  por `useFocusFirstError`) e ligue-o ao `fieldset` por `aria-describedby`. Comparação "sem mudança não
  grava" normaliza os dois lados (o gravado também), senão uma reordenação posterior vira mudança falsa.
  Teste de integração de action cobre válida, inválida, sem permissão e projeto arquivado para **cada**
  action, não só a primeira de cada grupo (matriz com snapshot provando que nada foi gravado).
- Pendências da revisão da Etapa 4 da 03b (menores, aceitas): (1) a cópia de campos confere Administrar
  na origem pelo nível direto (`fields.ts`, `adminProjectsOf` em `project-access.ts`), fora da política
  central, para permitir copiar de projeto arquivado; o `archived` devolvido por `adminProjectsOf` não é
  usado; (2) os filtros aceitam até 30 etiquetas e 10 campos e ignoram o resto sem aviso (a tela oferece
  até 100 e 50), e uma etiqueta arquivada na URL conta como "filtrado" no estado vazio.
- Decisões da Etapa 5 da 03b (pelo agente, reversíveis): (1) troca de status dentro da mesma categoria
  nunca é impedida; cancelar e voltar a não iniciado também não; (2) a mudança de status não trava as
  predecessoras (evita impasse com a cascata do arquivamento; reabrir uma ao mesmo tempo equivale a
  reabri-la logo depois); (3) o ciclo conta arestas com ponta arquivada, para restaurar nunca trazer um
  ciclo de volta; (4) `FormState` ganhou a variante `needs_confirmation`; (5) "Aguardando" na lista e no
  filtro conta predecessora `BLOCKS` pendente de qualquer efeito, inclusive "Só avisa"; o aviso no topo do
  detalhe só mostra as que impedem; (6) a escolha de tarefa oferece até 1.000 tarefas ativas (as mais
  recentes), com aviso quando chega ao limite.
- Lição (Etapa 5 da 03b): teste de corrida precisa garantir que as transações se cruzam; `Promise.all`
  não garante. O teste da trava segura o projeto em FOR SHARE noutra transação e confere que a ligação
  espera (conferido por mutação: troca para "share" faz o teste falhar).
- Lição: formulário dentro de diálogo cujo botão some quando a action muda os dados (a última opção foi
  usada) perde o efeito de sucesso, porque a resposta e a página atualizada chegam juntas. Mantenha o
  diálogo montado e esconda só o botão.
- Lição: com a máquina carregada, os testes de contrato de formulário passam dos 5 s padrão do Vitest;
  confira isolado antes de suspeitar do código e, para a rodada completa, use `--maxWorkers=2` ou rode
  unidade e integração separados. `vi.waitFor` espera 1 s por padrão; busque o elemento de novo a cada
  tentativa (o campo pode remontar com os valores devolvidos).
- Lição (PowerShell 5.1): mensagem de commit com aspas duplas passada por here-string quebra os
  argumentos do `git`; escreva a mensagem num arquivo e use `git commit -F`.
- Pendência (agravada em 2026-12-02): AC-02 e AC-19 de `projects.spec.ts` falham localmente até isolados.
  No AC-19 o toast "Projeto restaurado." aparece, mas a página continua mostrando "Projeto arquivado" além
  dos 5 s. Investigar numa sessão própria (atualização da página depois da action de restaurar).
- Decisão (2026-12-03): mudar a categoria de um status (`updateStatus`) ou remover um status movendo as
  tarefas para outra categoria (`removeStatus`), em `src/server/tasks/workflow.ts`, fica como exceção de
  configuração de D22: não confere dependências (ação de administração e rara). Registrado na spec.
- Pendências da revisão da Etapa 5 da 03b: (2) a escolha de tarefa
  oferece só as 1.000 mais recentes e vai inteira na página de quem edita; com projetos maiores, trocar por
  busca no servidor; (3) a rede de segurança P2002 de `addDependency` não tem teste (com a trava, nunca
  roda); (4) o diálogo de impacto de datas aparece antes da conferência de versão: numa corrida, a pessoa
  confirma e só depois recebe o conflito.
- Lição (revisão da Etapa 5): o nome acessível descarta espaços nas pontas de um `span`; o separador entre
  número e título vai como nó de texto entre os elementos (`{" "}<span className="sr-only">·</span>{" "}`),
  e o teste confere o nome exato, não uma regex parcial. Controle que some depois da action (item
  removido, botão sem opções) deixa o foco no `body`: leve-o ao título da seção (`tabIndex={-1}`).
- Decisões da Etapa 6 da 03b (pelo agente, reversíveis): (1) só a raiz da cópia leva " (cópia)"; as
  subtarefas copiadas mantêm o título; título longo é encurtado para caber o sufixo; (2) responsável sem
  acesso atual não vai para a cópia (D4), sem erro; (3) valor de seleção copia só as opções não
  arquivadas e, sem nenhuma, não é copiado (como etiqueta arquivada); (4) o lote conta "sem mudança" à
  parte (`unchanged`) e só revalida se algo mudou; (5) valor inválido para o projeto (status de outro
  projeto, lista arquivada, pessoa sem acesso, etiqueta arquivada) recusa o lote inteiro, sem gravar;
  (6) ao arquivar em lote, subtarefa cuja principal também está no lote vai na cascata dela (mesmo
  instante, volta junto ao restaurar) e conta como alterada; (7) a barra aplica uma etiqueta por vez
  (o servidor aceita várias); (8) arquivar em lote pede confirmação, as demais ações não; (9) o lote não
  conhece a ordem das dependências: tarefas no mesmo lote são processadas por nível e número.
- Lição (Etapa 6 da 03b): dentro de `$transaction`, um `findMany` com vários `include` faz o Prisma rodar as
  consultas das relações em paralelo na mesma conexão, e o `pg` avisa (DeprecationWarning de
  `client.query()`); use consultas separadas e sequenciais. Teste de componente: não use promessa que nunca
  resolve como resposta de action (o React 19 junta as actions assíncronas pendentes numa transição e
  prende as dos testes seguintes); devolva `{ status: "idle" }`. Região viva (`role="status"`) fica sempre
  montada e vazia vira `sr-only`, não `display: none`. No `Checkbox`, classes de estado precisam da
  variante `dark:` própria, porque `dark:bg-input/30` vence no tema escuro.
