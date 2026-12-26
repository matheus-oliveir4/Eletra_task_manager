# Tarefa 06a — Backlog e sprints (núcleo)

Documento de estado, **compartilhado entre as máquinas pelo repositório**: leia-o ao retomar e atualize-o ao fim de
cada etapa, antes do push. Contrato: `docs/superpowers/specs/2026-12-19-sprints-backlog-design.md`. Plano, com o
código das Etapas 1 a 3: `docs/superpowers/plans/2026-12-19-sprints-backlog.md` (leia só o cabeçalho, o mapa de
arquivos e a seção da etapa atual). Regras de layout L1 a L9 no `AGENTS.md`; checklist visual em
`docs/design/layout.md`; referência em `docs/design/prototipos/`.

## Como executar

- Uma etapa por sessão e **sem subagentes** (pedido da pessoa em 2026-12-19): a própria sessão implementa e revisa o
  diff. Isso vale para esta tarefa e substitui, nela, a delegação a implementador e revisores da seção "Execução
  com agentes" do `AGENTS.md`.
- TDD; durante a implementação, testar só o que mudou; verificação do fechamento (lint, typecheck, format:check,
  build e os testes da implementação) antes do push; a suíte inteira fica com o CI.
- A pessoa valida cada etapa no Preview; depois, parar e perguntar se segue.
- Migration só local até a pessoa aprovar a aplicação em `eletra_hml` (backup antes; ver `docs/infra.md`).
- Push: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin homologacao`
  (no Windows, `gh` em `/c/Program Files/GitHub CLI/gh.exe`; ver `docs/tarefas/00-fundacao.md`). As duas máquinas
  divergem: sempre `git pull --ff-only origin homologacao` antes de começar.

## Decisões

- 2026-12-19 (pessoa): **D1** Sprint é entidade nova, separada da Lista. **D2** a sprint pertence a um projeto e
  pode haver sprints paralelas. **D3** criar e planejar com Editar; editar a configuração, iniciar, encerrar e
  cancelar com a pessoa responsável, o gerente ou Admin. **D4** a tarefa principal entra na sprint e as
  subtarefas acompanham. **D5** Sprint nova, não "tipo de Lista".
- 2026-12-19 (assumidas, a pessoa pode trocar): **A1** o backlog não inclui tarefa Concluída ou Cancelada.
  **A2** "sem descrição" é descrição vazia. **A3** "sem estimativa" é `estimateMinutes` nulo. **A4** tarefa em
  sprint Planejada já sai do backlog.
- 2026-12-19 (pessoa): a Tarefa 06 foi dividida em **06a** (esta) e **06b** (capacidade, dias úteis e feriados,
  sobreposição entre pessoas, retrospectiva, pontos, subtarefa em outro ciclo, progresso por esforço, reabrir
  sprint). Escopo e fora do escopo na especificação.

## Estado

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Schema, migration, política `sprint.*`, varredura, fixtures | concluída (CI verde, migration em `eletra_hml`) |
| 2 | Servidor: sprints, planejamento e backlog | concluída (CI verde) |
| 3 | Servidor: iniciar, encerrar e cancelar | concluída (CI verde) |
| 4 | Telas Backlog e Sprints | implementada; validada pela pessoa no Preview; CI vermelho por 2 testes E2E frágeis (corrigidos na Etapa 5) |
| 5 | Página da sprint, Encerrar, campo na tarefa, filtro e agrupamento | implementada; aguardando CI e validação da pessoa no Preview |
| 6 | Fechamento | a fazer |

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
- 2026-12-25: **CI da Etapa 4 vermelho** (`b8fd5f9`, E2E; lint, formato, typecheck e `npm test` passaram). Causas, as
  duas de teste e não de produto: (1) `backlog.spec.ts` buscava `Reordenar T-3`, `T-1` e `Selecionar T-2`, mas o
  número da tarefa é único **na organização** (`@@unique([organizationId, number])`), então só dava T-3 em banco
  vazio (passava local rodando o arquivo sozinho; no CI, depois de 30 testes, o botão nunca existia e o teste estourou
  os 240 s nas duas tentativas) → agora acha a linha pelo título (`rowOf`); (2) `responsive.spec.ts` comparava a
  largura do painel com `toBe(412)` e o navegador devolveu 411,99998 (passou na retentativa) → `toBeCloseTo(…, 0)`.
- 2026-12-25: **Etapa 5 implementada** (commits `63e0b81`, `011b9fe`, `166923a`, `2bcac44` e o do campo Sprint).
  Task 5.1: filtro `?sprint=` (`backlog` ou id) e `?agrupar=sprint` na lista (grupos: Em andamento, Planejadas por
  início, "Backlog" por último), `SprintBadge` e sinalizadores nas linhas e cartões, componente compartilhado
  `TaskListView`. Task 5.2: `getSprintPage`, rota `projetos/[id]/sprints/[sprintId]` (cabeçalho, indicadores, "Mais
  ações", editar, iniciar com confirmação de atraso, lista reaproveitada; só leitura em sprint Encerrada, Cancelada ou
  projeto arquivado). Task 5.3: `getCloseSprintPage` e `.../encerrar` (decisão por pendência: voltar ao backlog ou
  transferir; `?acao=cancelar`). Task 5.4: campo Sprint no detalhe da tarefa (`TaskSprintField`, histórico) e eventos
  `task.sprint` na atividade. Sem migration. Telas de a11y e celular (sem rolagem horizontal) já cobrem a página da
  sprint e o Encerrar. Verificação do fechamento: lint, typecheck, format:check e build verdes; testes unitários e de
  integração dos módulos tocados e E2E `sprints` (4), `backlog` (3), `tasks`, `list-columns`, a11y e responsive das
  rotas novas. Capturas de desktop conferidas; **as de celular só passaram pelo teste de rolagem, sem olhar a olho**.
  Desvios: o link de tarefa na página da sprint abre a página inteira (não o painel); sem `error.tsx` por rota; a
  sprint não é criada a partir da página dela; o campo Sprint na tarefa remove e depois inclui (duas actions, não
  atômico: se a inclusão falhar, a tarefa volta ao backlog e o aviso diz isso).
- **Próximo passo:** conferir o CI da Etapa 5 (UM `gh run view`, sem esperar), a pessoa valida no Preview (página da
  sprint, Encerrar e Cancelar, tarefas agrupadas por sprint, campo Sprint no detalhe e na atividade) e, depois,
  Etapa 6 (fechamento: tabela dos 16 critérios, axe e 1366×768/390×844 nas 4 telas, exceções em `layout.md`,
  conferir a migration em `eletra_hml`, verificação final; parar e perguntar sobre a 06b). CI lento (E2E ~20 min
  com `next dev`, 1 worker): ideias em conversa, ainda sem tarefa: reporter `list`, E2E com `next start`, jobs em
  paralelo.

## Pendências e lições

- `prisma format` não nomeia relações inversas quando um modelo (aqui `User`) tem várias relações com o mesmo
  modelo (`Sprint`): ele duplica o campo. Declarar as inversas à mão, com `@relation("Nome")` (feito).
- Índice único **parcial** e CHECKs: o índice parcial precisa estar no `schema.prisma`
  (`@@unique([taskId], map: ..., where: raw(...))`), senão o `prisma migrate dev` vê diferença e propõe apagá-lo
  numa migration nova; as CHECKs o Prisma não acompanha. Conferir com
  `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (esperado:
  "empty migration").
- O `prisma migrate dev` pergunta o nome de uma migration nova quando há diferença e fica esperando; rodar em
  segundo plano e ler o log, nunca esperar a resposta.
- `startsAt` e `endsAt` são `DateTime` do Prisma (`timestamp(3)` em UTC, como o resto do schema), não `timestamptz`
  como a especificação dizia; a especificação foi ajustada.
- A varredura `task-scope-scan` exige que cada arquivo de `ALLOWED` exista: incluir os de `src/server/sprints/`
  só quando forem criados.
- Projeto arquivado: a política recusa com `FORBIDDEN`, mas o padrão das tarefas é a mensagem "Este projeto está
  arquivado…". Os serviços de sprint conferem o arquivamento **antes** de `authorize` (como `createTask`).
- Incluir tarefa na sprint: `lockTask` com `allowArchived: true` e a recusa por `TASK_NOT_PLANNABLE` (senão a
  arquivada receberia a mensagem de tarefa arquivada); tarefa de projeto que a pessoa não vê dá "não encontrado"
  (contagem com `visibleTasksWhere` antes da transação), sem revelar que existe.
- Python no Windows grava com CRLF: arquivos editados por script precisam de `npx prettier --write` antes do
  `format:check` (o repositório normaliza para LF no commit).
- **Para a Etapa 3 a 5:** `getSprintPage` não foi escrita (o plano só dá o contrato de `listSprints` e
  `listBacklog`); defini-la na Etapa 5. `listSprints` conta só participações **abertas**: numa sprint Encerrada ou
  Cancelada o progresso sai 0/0; a Etapa 3 (que grava os desfechos) decide como mostrar o resumo do ciclo fechado.
- Conciliação (`settleSprint`): decisão para tarefa **fora** da sprint → "não encontrado"; decisão para tarefa que
  *agora* está Concluída ou Cancelada → ignorada (a tarefa fecha sozinha, critério 10); pendência sem decisão
  desfaz a transação inteira. Destino de `TRANSFER` é validado mesmo quando a decisão acaba ignorada.
- Evento `task.sprint` ganhou o valor `transferred` (com `toSprintId` e `toSprintName`), além de `added`, `removed`,
  `closed` e `canceled`: a Task 5.4 (atividade da tarefa) deve tratá-lo.
- O plano mandava pedir a migration em `eletra_hml` no fim desta etapa: já foi aplicada na Etapa 1.
- `lockTask` com `allowArchived: true` em iniciar e encerrar: tarefa arquivada dentro da sprint não pode travar o
  ciclo; ela cai como pendência (ou fecha, se concluída).
- Substituir texto em arquivo com Python depois de um `prettier --write` falha em silêncio se o trecho mudou de
  formatação: conferir com `assert old in s`.
- Etapa 4, desvios do plano (sem mudar o contrato): não havia barra de abas do projeto, então `ProjectTabs` nasceu
  no cabeçalho (ao lado do título, para manter L2) e **Configurações ficou fora das abas** (continua no resumo do
  projeto); o resumo ganhou botões Backlog e Sprints. Sem `error.tsx` por rota (o de `(app)` cobre, como na lista de
  tarefas). O diálogo de nova sprint não tem o campo Descrição (o schema o aceita; entra com a edição). Reordenar não
  é otimista e, com filtro ativo, o menu só avisa "Limpe os filtros para reordenar" (a ordem é a do backlog inteiro).
- E2E: ler a ordem das linhas logo depois de `reload` exige esperar o primeiro link da tabela (`order()` em
  `backlog.spec.ts`); `useEffect` com `setState` falha no lint (`react-hooks/set-state-in-effect`): chamar o callback
  dentro da action embrulhada em `useToastAction`.
- **E2E nunca fixa o número da tarefa** (`T-1`, `T-3`): é da organização e depende do que rodou antes no CI; achar a
  linha pelo título e usar `/^Reordenar T-\d+$/`. Medidas do navegador têm fração: comparar com `toBeCloseTo`.
- React 19 limpa o formulário depois de `<form action>`, mesmo com erro: nos formulários que precisam manter o que a
  pessoa digitou (Encerrar), usar `onSubmit` manual e `startTransition(() => formAction(data))`.
- axe `dlitem`: `<dl role="group">` com `<div>` filho é recusado; embrulhar a `dl` num `div role="group"`.
- `task-scope-scan` também recusa o texto de tipo indexado `X["sprint"]` fora dos arquivos permitidos: usar o alias
  `SprintDetails`. `page-width-scan` exige que o `loading.tsx` de cada rota nova use `PageContainer` com a mesma variante.
- Nos helpers de E2E, a tabela fica oculta no celular (`display:none`, ignorada por `getByRole`): usar
  `locator("tr, li")` quando o helper precisa funcionar nos dois projetos.
