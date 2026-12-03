# Tarefa 03 — histórico do estado (entrega 03a e seletores custom)

Registro das etapas já concluídas e validadas, movido de `docs/tarefas/03-tarefas.md` sem alteração no texto.
Não é lido ao retomar; consulte quando precisar dos detalhes de uma etapa antiga (commits, backups, desvios).
As decisões e as lições continuam em `docs/tarefas/03-tarefas.md`.

## Estado (2026-11-24 a 2026-11-30)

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
