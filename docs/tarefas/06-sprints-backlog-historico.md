# Tarefa 06a — Histórico do Estado

Entradas de "Estado" de `docs/tarefas/06-sprints-backlog.md` das Etapas 1 a 4, já validadas pela pessoa, movidas sem
alterar o texto. Não é lido ao retomar: consulte só para o detalhe de uma etapa antiga.

- 2026-12-19: especificação e plano aprovados e publicados. Etapa 1 iniciada.
- 2026-12-19: **Etapa 1 implementada** (commits `a82c6e4`, `148e7a9`, `599d241`). Migration
  `20261219134015_sprints_e_backlog` aplicada só no `eletra_dev` e no `eletra_test`; **não** está em `eletra_hml`
  (aplicar só com aprovação da pessoa, com backup, antes da Etapa 4). Verificação do fechamento: lint, typecheck,
  format:check e build verdes; 31 testes (schema da 06a e das tarefas, política `sprint.*`, varredura).
  Reaproveitar na Etapa 2: `createSprint` e `openSprintTask` em `tests/integration/helpers/fixtures.ts`;
  `SprintAction` e `SprintTarget` em `policy.ts` (`isOwner` só pesa em `sprint.manage`).
- 2026-12-19: **migration aplicada em `eletra_hml`** com aprovação da pessoa ("aprovo da migration"). Backup antes:
  `eletra_hml_20261219T135054Z.dump` (na VPS, em `/opt/eletra-db/backups/`; 265 itens listáveis). Alvo conferido com
  `SELECT current_database(), current_user` (`eletra_hml`), `migrate deploy` pelo túnel com o usuário dono e a
  entrada `_migrate`; depois, no banco real: `_prisma_migrations` com `20261219134015_sprints_e_backlog` concluída,
  as 3 CHECKs e o índice parcial `sprint_task_one_open` presentes, `eletra_app_hml` com `INSERT` em `sprint` e
  `UPDATE` em `sprint_task`, e 0 linhas de sprint (migration só aditiva: o código do Preview atual segue
  compatível). Produção intocada.
- 2026-12-19: **CI verde** no commit `2f946a5` (código completo da Etapa 1) e deploy do Preview na Vercel `Ready` em `a90b012`, `5ae66f8` e `2f946a5`. A Etapa 1 não tem tela: nada a validar no Preview.
- 2026-12-19: **Etapa 2 implementada** (commits `d3ea466`, `43c6b1b`, `82b3ddc`). `src/lib/sprints.ts`,
  `localDateTimeToUtc` em `dates.ts`, `src/lib/validation/sprint.ts` e `src/server/sprints/` (`shared`, `mutations`,
  `queries`, `actions`). Sem tela e sem migration nova. Verificação do fechamento: lint, typecheck, format:check e
  build verdes; 82 testes (unitários da etapa, política, varredura, schema e 2 arquivos de integração novos).
  Reaproveitar nas Etapas 3 a 5: `loadSprint` e `lockSprint` (`shared.ts`), o `run()` de `actions.ts`,
  `listSprints` e `listBacklog` (`queries.ts`; `backlogWhere` exportado), `period()` e `organizationZone()`
  (`mutations.ts`, hoje locais: exportar quando a Etapa 3 precisar).
- 2026-12-19: **CI verde** no commit `20eef03` (o E2E de a11y falhou antes por corrida do `<title>`; o helper `seriousViolations` agora espera `toHaveTitle`) e Preview `Ready`. Etapa 2 sem tela: nada a validar.
- 2026-12-19: **Etapa 3 implementada** (commit `897ab54`). `src/server/sprints/lifecycle.ts`
  (`startSprint`, `closeSprint`, `cancelSprint` sobre `settleSprint`) e as actions `startSprintAction`,
  `closeSprintAction`, `cancelSprintAction`. Sem tela e sem migration nova (a de sprints já está em `eletra_hml`).
  Verificação do fechamento: lint, typecheck, format:check e build verdes; 99 testes (as três etapas). Reaproveitar
  nas Etapas 4 e 5: a recusa de vencimento do início sai com `field: "confirmLate"` (a tela troca o botão por
  "Iniciar assim mesmo"); `listSprints` agora conta o ciclo fechado (conciliação) em sprint Encerrada ou Cancelada.
- 2026-12-25: **Etapa 4 implementada** (commit `feat: telas Backlog e Sprints`). Rotas `projetos/[id]/backlog` e
  `projetos/[id]/sprints`; `src/components/sprints/` (`backlog-table`, `backlog-row-actions`, `add-to-sprint-menu`,
  `backlog-filters`, `sprint-list`, `sprint-status-badge`, `sprint-form`, `new-sprint-dialog`, `date-time-field`);
  `src/components/projects/project-tabs.tsx` (Tarefas, Backlog, Sprints, no cabeçalho da lista também);
  `src/lib/backlog-filter-chips.ts` (filtros `resp`, `prioridade`, `marcador` e chips); `formatSprintPeriod` em
  `sprints.ts`. Sem migration. Verificação do fechamento: lint, typecheck, format:check e build verdes; testes
  unitários das telas, da lib e das varreduras (134 no conjunto relacionado) e E2E `backlog` (3), `sprints` (1) e as
  linhas novas de a11y (claro e escuro) e celular. Capturas conferidas (desktop e celular, claro e escuro).
  Reaproveitar na Etapa 5: `SprintForm` (genérico: `action`, `hidden`, `initial`; usar `updateSprintAction` com
  `sprintId` e `version`), `SprintStatusBadge`, `AddToSprintMenu`, `createSprintViaUi` em `e2e/helpers.ts`.
