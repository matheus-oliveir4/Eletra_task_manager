# Tarefa 05 — Histórico do Estado

Entradas de "Estado" de `docs/tarefas/05-lista-edicao-e-colunas.md` já validadas pela pessoa, movidas sem alterar o
texto. Não é lido ao retomar: consulte só para o detalhe de uma etapa antiga.

- 2026-12-10: **Etapa 1 implementada** (status e responsável editáveis na linha). Sem migration, sem schema, sem
  action nova.
  - `listTasks` e `getTaskDetail`: cada linha traz `can: { progress, update }`, calculado pela política central
    (`can`), com o envolvimento (responsável ou colaborador).
  - Lista: `StatusCell` e `AssigneeCell` (`cell-editors.tsx`), contexto `ListEditingProvider`
    (`list-editing.tsx`), avatar com iniciais (`person-avatar.tsx`) e ícones nos cabeçalhos. Sem permissão, a
    célula é só texto.
  - Painel e página: status e responsável gravam ao escolher (D2); o rótulo "Status" aparece uma vez só
    (resolve a pendência da Etapa 5 da Tarefa 04).
  - Reuso: `useToastAction` (também no quadro), `PersonCommand`, `blockTypeahead`, `initialsOf`.
  - E2E: novo teste de edição pela célula em `tasks.spec.ts`; esperas de preparo em `helpers.ts` (cadastro pelo
    convite, link de convite e criação de projeto) passaram a 20 s.
  - Capturas (1366×768 e 390×844, claro e escuro) comparadas com `01-lista`, `02-lista-painel-detalhes` e
    `10-celular-lista`: ícones, avatar e edição na célula conferem. Ficam fora do repositório. Os selos de status
    continuam sem o ponto colorido do protótipo (já era assim; fora desta etapa).
  - Verificação de fechamento: lint, typecheck, format e build verdes. 1809 testes (135 arquivos): 1802 na suíte
    inteira e 7 que estouraram a espera com a máquina carregada (31 min de suíte, 1,2 GB livres) passaram
    isolados (56/56 nos 5 arquivos). E2E 98/101 na suíte inteira; os 3 restantes falharam no preparo (link de
    convite do master, mais de 20 s) e passaram isolados.
  - 2026-12-10: push `71d3fbc..ab790c0`; CI `verificar` verde. **Deploy Preview falhou** na Vercel
    (`dpl_2aCtX4xqGFTpVpJvaRgG6mJPgAwW`) com "internal Vercel error" (tela do deploy, vista pela pessoa), sem
    duração nem log de build: falha da Vercel, não do código.
  - 2026-12-10: Redeploy do mesmo commit pela pessoa, sem cache: `Deployment completed` (log colado por ela). O
    status no GitHub continuou mostrando a falha antiga.
- 2026-12-10: **Etapa 1 validada pela pessoa no Preview. Concluída.** A pessoa aprovou também a inclusão das
  etiquetas na Etapa 2 (D4).
- 2026-12-11: **Etapa 2 implementada** (prioridade e vencimento na célula e no painel; etiquetas na linha). Sem
  migration, sem schema.
  - Actions `changeTaskPriorityAction` e `changeTaskDueDateAction`, uma mudando só o seu campo (`patchTask`), com
    a mesma validação, `version`, `task.update` e confirmação D24 do formulário da tarefa. `can` da linha passou a
    ter `labels`.
  - Lista: `PriorityCell`, `DueDateCell` e `LabelsCell` (`cell-editors.tsx`). A data grava com Enter ou ao sair do
    campo; Esc desfaz (`date-draft.ts`).
  - Painel e página: prioridade e vencimento editáveis em Detalhes (`task-planning.tsx`). Esc com data não gravada
    só desfaz; sem mudança, fecha o painel.
  - Verificação de fechamento: lint, typecheck, format e build verdes. 1839 testes (136 arquivos) verdes. E2E
    completo local: 101 de 102 na última rodada; o AC-03 estourou os 90 s com a máquina em espera e passou
    isolado (1,4 min). Nenhuma rodada local fechou 102 de 102.
  - Capturas (1366×768 e 390×844, claro e escuro) comparadas com `01-lista`, `02-lista-painel-detalhes` e
    `10-celular-lista`. Ficam fora do repositório.
  - 2026-12-11: push `0a94c94..408d284`; CI `verificar` verde (inclui o E2E completo) e deploy do Preview
    concluído na Vercel.
- 2026-12-11: **R5 e R6 implementadas** (conclusão com subtarefas; um campo por vez na mesma tarefa), a pedido
  da pessoa na validação. A regra de R5 fica em `mutations.ts`; a espera, em `task-saving.ts`. No lote, ao
  concluir, as subtarefas vão antes da principal.
  - Testes só da implementação na máquina (regra nova); a plataforma toda no CI.
  - Push `f603331..2370318`: CI falhou em `task-scope-scan` (consulta de tarefa em arquivo fora da lista).
    Corrigido em `16e004d`: CI `verificar` verde, 103 E2E, deploy do Preview concluído.
- 2026-12-11: **Data de conclusão (R7) implementada**, decisões D8 a D11 da especificação.
  - Migration `20261211155532_data_de_conclusao` (coluna anulável `task.completedAt` e preenchimento das já
    concluídas pelo histórico). Aplicada em `eletra_hml` em 2026-12-11, com autorização da pessoa, antes do push
    (4 tarefas concluídas preenchidas). Backup anterior na VPS: `eletra_hml_20261211T164254Z.dump`.
  - Grava e apaga em `changeTaskStatus` (célula, painel, quadro e lote), `removeStatus` e, ao mudar a categoria,
    `updateStatus` (`workflow.ts`). Regras puras: `completionChange` e `isCompletedLate` (`lib/tasks.ts`).
  - Tela: coluna "Conclusão" na lista, linha em Detalhes e selo `CompletedLateBadge` (`TaskFlags`).
  - 2026-12-11: push `4fc33d1..92bf998`; CI `verificar` verde e deploy do Preview concluído.
- 2026-12-11: **Etapa 3 implementada** (R3, D3), sem subagentes e com revisão própria do diff; commits `cad4d6d`
  (servidor), `35788e3` (tela) e `6002a91` (E2E), publicados em `homologacao`. Falta validar no Preview. O que a
  Etapa 4 reaproveita:
  - Servidor: `listTasks` devolve `columns` (campos ativos, na ordem de `position`, com as opções, as arquivadas
    marcadas) e `sums` (por `group.key`); cada linha traz `values` (campos ativos) e `can.fields`. A soma está em
    `src/server/tasks/list-columns.ts` (`groupSums`, `Decimal` com precisão 60, conta as subtarefas de todos os
    níveis). Sem migration.
  - Tela: `field-cells.tsx` (`FieldCell`, um controle por tipo, sobre o `useCellSave` de `cell-editors.tsx`, agora
    exportado, junto com `InlineInput`); `fieldRawValue` em `custom-fields.ts`; o cabeçalho e o rodapé (soma e
    "Nova tarefa") ficam em `task-group.tsx`, e o "+" da Etapa 4 entra no fim do cabeçalho, depois das colunas.
  - `QuickCreate` tem `idSuffix`: a criação aparece na tabela (rodapé) e abaixo dos cartões (celular).
  - 2026-12-11: **validada pela pessoa no Preview** ("esta validada tb a etapa 3"); CI `verificar` verde (suíte
    inteira e E2E completo).
- 2026-12-11: **Etapa 4 implementada** (R4, "+" e diálogo "Nova coluna"), sem subagentes e com revisão própria do
  diff. Sem migration, sem action nova (usa `createFieldAction`).
  - Servidor: `listTasks` devolve `canConfigureFields` (`project.configureTasks` com o projeto ativo, a regra das
    Configurações). Teste de integração em `task-list-columns.test.ts` (administrador, EDIT, VIEW e arquivado).
  - Tela: `new-column-dialog.tsx` (`NewColumnButton`, só ícone com nome acessível, e o diálogo com nome, seis
    tipos em `RadioGroup`, opções uma por linha e "Cancelar" / "Criar coluna"). O "+" é o último `th` da tabela
    de cada grupo (`task-group.tsx`, prop `canConfigureFields` desde a página). Como o protótipo, cada grupo tem o
    seu cabeçalho e o seu "+".
  - Testes: `new-column-dialog.test.tsx` (contrato com `fieldSchema`, erro de campo e geral, Esc, foco, formulário
    limpo ao reabrir), `task-table.test.tsx` e E2E novo em `list-columns.spec.ts` (cria Número e Seleção única sem
    recarregar, nome repetido, axe claro e escuro com o diálogo aberto, 1366 e 390 sem rolagem, editor sem o "+").
  - Verificação de fechamento: lint, typecheck, format e build verdes; testes só do que mudou (os arquivos acima,
    `task-list-columns`, as quatro varreduras de `src/`, `field-cells` e `cell-editors`) e E2E de `list-columns`
    (2/2). A suíte inteira ficou com o CI.
- 2026-12-11: **Etapa 4 validada pela pessoa no Preview** ("tudo ok"). Tarefa 05 concluída.
