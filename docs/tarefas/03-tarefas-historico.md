# Tarefa 03 — histórico do estado (entregas 03a e 03b e seletores custom)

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

## Estado da 03b (2026-11-30 a 2026-12-04)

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
- 2026-12-03: revisão única da Etapa 6 da 03b (um subagente, pedida pela pessoa): conforme D30 e D31, desvios
  declarados justificados; servidor, autorização e travas aprovados. Dois importantes corrigidos com teste
  antes: (1) o foco caía no `body` depois de aplicar, arquivar, fechar o resumo e limpar a seleção (agora vai
  para o resumo, para o título da barra ou para o título do primeiro grupo da lista, que ganhou
  `tabIndex={-1}`); (2) lote só com falhas não revalidava, e a tela ficava com versões velhas, repetindo o
  conflito (agora revalida se algo mudou ou falhou). Menores corrigidos: duplicar lê a lista da original sob
  a trava (teste de corrida) e explica a principal arquivada; limite do título único (`TASK_TITLE_MAX`);
  a cascata do lote conta só subtarefas ativas; o gatilho de arquivar mostra "Arquivando…" e ignora o
  clique durante o envio; acima de 100 tarefas a barra avisa e não envia; o diálogo de duplicar diz que o
  responsável só vai se ainda tiver acesso. Re-revisão aprovada. Commits `3a1f903` a `611480c`. Suíte: 1582
  testes, verificação completa verde, push feito. **Etapa 6 da 03b concluída.** Próximo passo: Etapa 7 da
  03b (E2E `tasks-03b.spec.ts`, telas novas no axe e no celular, limpeza da `ALLOWED` e verificação), numa
  sessão nova.

- 2026-12-04 (03b, Etapa 7 concluída, com revisão única pedida pela pessoa): `e2e/tasks-03b.spec.ts` com
  AC-11 (A→B, B→C; C→A recusado com "Criaria um ciclo: T-c → T-a → T-b → T-c", nada gravado, conferido
  depois de recarregar), AC-21 (campo de seleção copiado para outro projeto com "2 opções" e "0 tarefas com
  valor"; opção arquivada na origem mantém o valor, mostrado como "(arquivada)"), duplicar com subtarefas
  (redireciona para a cópia com "(cópia)" e a subtarefa; original intacta) e lote de status com uma falha
  por dependência ("1 tarefa alterada, 1 com falha." e "T-n: Aguardando T-m."; status conferido em
  `#tarefa-status`). Helpers novos em `e2e/helpers.ts`: `addDependencyViaUi`, `createSelectFieldViaUi`,
  `setSelectValueViaUi` e `seedTask03bViaUi` (etiqueta, campo com valor e dependência pendente na tarefa
  auditada, mais uma tarefa sobrando para o botão "Adicionar dependência" existir). Axe nos dois temas
  com os diálogos Duplicar, Adicionar dependência e Opções abertos, o popover de etiquetas, a barra de lote
  e o resumo com falhas, conferindo o fechamento e o foco de volta ao botão; barra de lote no celular sem
  rolagem horizontal. `ALLOWED` da varredura de tarefas: `timeline.ts` saiu (só lê auditoria e usuários) e
  um teste novo recusa arquivo autorizado ausente ou que não acessa mais os modelos. Revisão: um importante
  no teste (a conferência de status pelo texto do formulário passava com qualquer status) e um defeito real
  achado pela conferência de foco: Esc em Duplicar, Bloquear, Remover item da checklist e Adicionar
  dependência deixava o foco no `body` (corrigido com teste antes: `DialogTrigger`/`AlertDialogTrigger
  asChild` nos três primeiros; `onCloseAutoFocus` com `preventDefault` e foco no `triggerRef` no último).
  Menores corrigidos: helpers no lugar dos fluxos repetidos, motivo em cada `test.slow()`. Re-revisão
  aprovada. Commits `d0c3f8d` a `7f89c0e`. Suíte: 1652 testes (Vitest com `--maxWorkers=2`), lint,
  typecheck, build e format verdes; E2E 75 de 77, com AC-02 e AC-19 de `projects.spec.ts` falhando de novo
  localmente, também isolados (pendência de 2026-12-02; passaram na primeira rodada completa do dia com o
  mesmo código de projetos; nenhuma mudança desta etapa toca projetos). **Etapa 7 da 03b concluída.**
  Próximo passo: Etapa 8 da 03b (sem migration nova: `20261201003008_tarefas_03b` já está em `eletra_hml`
  desde 2026-12-01): conferir o Preview `Ready` e o CI, e a pessoa valida as telas da 03b na URL da branch.
- 2026-12-04: a pessoa validou os fluxos da 03b no Preview ("tudo ok"): etiquetas, campos personalizados
  (com cópia, opção arquivada e campo inativo), dependências (aviso, recusa de iniciar, ciclo, impacto de
  datas), duplicar com subtarefas, lote com falha por dependência, foco de volta ao fechar com Esc, celular e
  dois temas. **Entrega 03b concluída; Tarefa 03 concluída.**
