# Tarefa 05 — Edição na lista e colunas de campos personalizados

Documento de estado. Contrato e plano:
`docs/superpowers/specs/2026-12-10-lista-edicao-e-colunas-design.md`. Regras de layout L1 a L9 no `AGENTS.md`;
checklist visual em `docs/design/layout.md`; referência em `docs/design/prototipos/`.

## Como executar

- Uma etapa por sessão, **sem subagentes** (pedido da pessoa), com revisão própria do diff.
- TDD; durante a implementação, testar só o que mudou; verificação completa no fechamento da etapa.
- Não inventar: o que especificação, protótipo e código não definirem, perguntar.

## Decisões

- 2026-12-10 (pessoa): especificação aprovada com as recomendações. **D1** cartões do celular continuam só de
  leitura e sem campos personalizados (edição pelo painel). **D2** no painel, status e responsável gravam ao
  escolher, sem os botões "Mudar status" e "Atribuir". **D3** na Etapa 3, "+ Nova tarefa" vira linha da própria
  tabela, ao lado das somas.
- 2026-12-10 (pessoa): **D4** etiquetas editáveis na linha, ao lado do título, na Etapa 2.
- 2026-12-11 (pessoa, validando a Etapa 2): **D5** tarefa com subtarefa em aberto não é concluída; **D6** em
  tarefa concluída, reabrir ou criar subtarefa é recusado; **D7** corrigir junto a recusa entre campos. Regras
  R5 e R6 da especificação.

## Estado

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
- **Próximo passo (próxima sessão):** data de conclusão (seção abaixo), antes da Etapa 3. A validação da
  Etapa 2, R5 e R6 no Preview ainda não foi confirmada pela pessoa: perguntar no início.

## Próxima sessão: data de conclusão

Pedido da pessoa em 2026-12-11: mostrar "Concluída com atraso" quando a conclusão for depois do vencimento, e
ter a data de conclusão na linha da tarefa. Ela mandou registrar para fazer na próxima sessão.

Hoje a tarefa não guarda quando foi concluída (nenhum campo em `Task`). Proposta apresentada a ela, a
confirmar antes de implementar (e a passar para a especificação):

- `completedAt` na tarefa, gravado sozinho ao entrar num status de categoria concluído e apagado ao sair.
  Ninguém digita.
- Coluna "Conclusão" depois de Vencimento, na lista, e a data também no painel e na página.
- Selo "Concluída com atraso" ao lado do título, como o "Atrasada", quando o dia da conclusão (fuso da
  organização) for depois do vencimento. No próprio dia conta como no prazo.
- Tarefas já concluídas: preencher pela auditoria `task.status` (conferir antes se cobre todas, inclusive as
  movidas pela remoção de um status).
- A definir: celular (cartões), quadro, subtarefas no detalhe, e o que fazer quando a categoria de um status
  muda nas configurações.

Exige migration (coluna anulável nova). Criar só local; antes de aplicar em `eletra_hml` com
`prisma migrate deploy`, confirmar com a pessoa e conferir o banco (`AGENTS.md`, "Banco de dados").

## Pendências da Etapa 2

- (Resolvida por R6) A recusa ao mudar dois campos seguidos da mesma tarefa.
- R6 não cobre o quadro, colaboradores, bloqueio nem campos personalizados. No painel, escolher numa lista que
  já estava aberta quando a espera começou não grava: aparece o aviso para escolher de novo.
- R5 não é conferida ao remover um status ou mudar a categoria dele nas configurações, e não altera dados
  anteriores (a T-1 da pessoa, no Preview, está concluída com a T-2 aberta).
- No painel, a linha Vencimento continua depois de Lista; no protótipo, vem logo depois de Prioridade. A
  especificação não define a ordem.
- No painel, apagar o vencimento esconde a linha, agora vazia, e o foco se perde (mesmo padrão do Responsável).
- Se o painel fechar antes da resposta que pede a confirmação D24 (data gravada ao sair do campo), a data não é
  gravada e não há aviso.
- No conflito, o alerta do painel diz que o que foi digitado continua ali, mas o campo volta ao valor anterior
  (o status já se comportava assim).
- Retirar a última etiqueta arquivada, sem nenhuma ativa no projeto, faz o botão de etiquetas sumir.
- Em título curto sobra um espaço antes do ícone de etiquetas (largura mínima do título, que já existia).

## Lições da Etapa 2

- Arquivo novo em `src/`: rodar as varreduras (`tests/unit/**/*scan*.test.ts`). Consulta de tarefa só nos
  arquivos da lista de `task-scope-scan`.
- No E2E, antes da próxima edição da mesma tarefa, esperar a célula perder o `aria-busy`: o valor novo e o aviso
  aparecem antes de a gravação terminar na tela.
- O Radix move o foco entre opções num `setTimeout`: depois de Home ou das setas, esperar a opção focada antes do
  Enter.
- Cada E2E precisa de matrícula própria. Repetida, o cadastro é recusado e o teste só passa isolado ou na
  repetição do CI; foi a causa das falhas de "link de convite" do fechamento da Etapa 1.
- Teste de tela que estoura o tempo continua rodando dentro do seguinte; o limite dos testes `unit` agora é 20 s.
- O "1 Issue" da Etapa 1 era da própria captura: o Playwright injeta `caret-color` nos campos, e a foto tirada
  antes da hidratação acusa divergência. Esperar a página hidratar.
- Nesta máquina, a tela apagada leva à espera e derruba a rodada E2E; manter a tela ligada durante a rodada.

## Pendências da Etapa 1

- Enquanto uma célula grava, abrir a mesma célula é ignorado.
- Se a edição tira a linha da lista filtrada, o foco não volta para ela.
- Se uma tarefa principal muda de grupo, as subtarefas abertas nela se recolhem.
- (Conferido na Etapa 2) O foco acompanha a linha que muda de posição por causa do novo vencimento (E2E).
- E2E AC-03 passa perto do limite de 90 s nesta máquina (Etapa 1: 1,3 min; Etapa 2: 1,4 min).
- (Explicado na Etapa 2) O aviso "1 Issue" do `next dev` vinha da própria captura de tela.

## Lições da Etapa 1

- O `Select` e o `Popover` do Radix renderizam vazios antes da hidratação e abrem com animação: captura de tela
  precisa esperar a página hidratar e a animação terminar.
- O `Select` do Radix grava ao digitar uma letra com o gatilho focado (typeahead); onde escolher já grava, bloquear
  (`blockTypeahead`).
- Quando a linha muda de grupo, a célula é remontada: o foco a devolver precisa viver fora dela
  (`ListEditingProvider`).
- No E2E, depois de editar pela célula, esperar a linha chegar ao grupo novo antes da próxima tecla.
