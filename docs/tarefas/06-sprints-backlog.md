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
| 4 | Telas Backlog e Sprints | concluída (validada no Preview; CI corrigido na Etapa 5) |
| 5 | Página da sprint, Encerrar, campo na tarefa, filtro e agrupamento | concluída (CI verde, validada no Preview) |
| 6 | Fechamento | feita; aguardando CI do commit final |

- Etapas 1 a 4 (2026-12-19 a 2026-12-25): entradas em `docs/tarefas/06-sprints-backlog-historico.md`. A migration
  `20261219134015_sprints_e_backlog` está em `eletra_hml` desde a Etapa 1 (backup `eletra_hml_20261219T135054Z.dump`).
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
- 2026-12-25: **CI da Etapa 5 verde** (`1a7cccb`, E2E 114+ testes) e **validação da pessoa no Preview: "tudo validado"**
  (Etapas 4 e 5).
- 2026-12-26: **Etapa 6, fechamento.** Conferência dos 16 critérios (tabela abaixo); um teste novo (critério 3,
  subtarefas acompanham a principal, em `task-list-sprints.test.ts`). Exceções L3 e L5 registradas em
  `docs/design/layout.md`. `AGENTS.md` não mudou (nenhuma regra recorrente nova; as lições estão abaixo). Migration:
  aplicada em `eletra_hml` na Etapa 1 (backup registrado) e comprovada pelo Preview, que roda as telas de sprint
  contra esse banco; **nenhum comando foi rodado no banco de homologação nem em produção nesta etapa**.

| # | Critério | Teste que cobre |
|---|---|---|
| 1 | Criar sprint; nome repetido, fim antes do início e VIEW/COMMENT recusados | `sprints-actions` (cria, nome repetido, período, leitora e convidado), `validation-sprints`, E2E `sprints` |
| 2 | Backlog: só principais abertas sem sprint; marcadores; ordem persiste | `backlog-actions` (lista, marcadores, filtros, reordenar), E2E `backlog` (recarrega) |
| 3 | Incluir tira do backlog; remover devolve na mesma posição; subtarefas acompanham | `backlog-actions` (inclui, RETURNED na mesma posição, recusa subtarefa), `task-list-sprints` (subtarefa acompanha) |
| 4 | Corrida: a mesma tarefa em duas sprints | `backlog-actions` ("corrida"), índice parcial em `schema-sprints` |
| 5 | Outro projeto, arquivada, concluída e cancelada não entram | `backlog-actions` (outro projeto, não planejável, subtarefa/concluída/cancelada/arquivada) |
| 6 | Iniciar grava a linha de base; vencimento tardio exige confirmação | `sprint-lifecycle-actions` (inicia, `confirmLate`), `sprint-actions-menu` (unit, "Iniciar assim mesmo") |
| 7 | Mudanças depois do início registradas; "adicionada depois" | `backlog-actions` (`whileActive`), `sprints-actions` (período), `sprint-page` e `sprint-lifecycle-actions` (sem linha de base) |
| 8 | "Vencida" só Em andamento depois do `endsAt`, no fuso | `tests/unit/lib/sprints.test.ts` (`isSprintOverdue`), `sprints-actions` (lista) |
| 9 | Encerrar só com tudo decidido; voltar e transferir sem duplicar | `sprint-lifecycle-actions` (RETURN, TRANSFER, sem decisão), `close-sprint-form` (unit), E2E `sprints` |
| 10 | Tarefa que mudou de status na conciliação refaz a decisão | `sprint-lifecycle-actions` (critério 10, dois testes) |
| 11 | Encerrada/Cancelada só leitura; cancelar concilia; máquina de estados | `sprint-lifecycle-actions` (critério 11, cancelar, só de Em andamento), `sprints-actions`, `sprint-rows` (unit) |
| 12 | Só responsável, gerente e Admin gerem; Editar planeja | `policy-sprints`, `sprint-lifecycle-actions` e `sprints-actions` (editor não responsável recusado) |
| 13 | Página da sprint com lista e quadro; campo e histórico na tarefa; filtro e agrupamento | `sprint-page`, `task-detail-sprint`, `task-list-sprints`, E2E `sprints` (página, campo Sprint) |
| 14 | "Sem dados" sem estimativa | `sprint-page` (indicadores), `sprint-page-parts` (unit) |
| 15 | Axe nos dois temas, celular sem rolagem horizontal, teclado | E2E `a11y` (claro e escuro) e `responsive` nas 4 telas; teclado: menus e diálogos Radix e as ações sem arrastar (Reordenar, Adicionar à sprint) cobertas pelos E2E, **sem teste dedicado de tabulação** |
| 16 | Migration em `eletra_hml` com backup; validação no Preview | Etapa 1 (backup `eletra_hml_20261219T135054Z.dump`), validação da pessoa em 2026-12-25 |

- **Ficou para a 06b:** capacidade, dias úteis e feriados; sobreposição entre pessoas; retrospectiva; pontos;
  subtarefa em outro ciclo; progresso por esforço; reabrir sprint.
- 2026-12-25: **pendências menores da 06a resolvidas** (commits `3944754`, `b3a30ba` e o de "Nova sprint"; sem
  migration, sem mudança de schema):
  1. troca de sprint na tarefa é **atômica**: `moveTaskToSprintAction` (`moveTaskToSprint` em
     `src/server/sprints/mutations.ts`, schema `moveTaskSprintSchema`), uma transação que trava as duas sprints em ordem
     de id, fecha a participação na origem (RETURNED) e abre no destino; se o destino recusar, a tarefa fica onde
     estava. O núcleo de incluir e remover virou `includeTasks`/`excludeTasks`, compartilhado com as actions antigas.
     `TaskSprintField` usa a troca só quando há sprint atual e destino; backlog↔sprint continua com as actions simples;
  2. a tarefa abre em **painel lateral** a partir da página da sprint: slot `@painel` em `sprints/[sprintId]` com a rota
     `(..)(..)tarefas/[numero]` e `layout.tsx` com `TaskOrderProvider` (anterior/próxima na ordem da sprint); o corpo do
     painel é o componente `TaskPanel` (`tarefas/task-panel.tsx`), usado também pelo painel da lista. A exceção L5
     da página da sprint saiu de `docs/design/layout.md` (a tela Encerrar não tem links de tarefa);
  3. `error.tsx` em `backlog/` e `sprints/` (cobre a lista, a página da sprint e o Encerrar), com `ErrorFallback`
     ganhando o link opcional "Voltar ao projeto" (prop `back`);
  4. **Nova sprint** também na página da sprint (botão `outline` no cabeçalho, `getSprintPage().can.create`);
  5. capturas de celular (Backlog, Sprints, página da sprint, Encerrar e painel da tarefa) conferidas a olho em 390 px:
     sem rolagem horizontal, botões quebram de linha, cartões e painel legíveis; nada a corrigir.
  Verificação: lint, typecheck, format:check e build verdes; 86 arquivos de teste (818 testes) de unit, componentes,
  varreduras e integração de sprints; E2E `sprints` (4), `backlog` (3), `responsive` (mobile, 25), `a11y` das telas
  de backlog e painel, e os de painel, edição na lista, quadro e Ctrl+K em `tasks`. Resta da 06a só o que está no
  fechamento já feito (nenhuma pendência menor aberta).
- **Próximo passo:** conferir o CI do push (UM `gh run view`) e **perguntar à pessoa se segue para a 06b**.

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
- Painel lateral a partir de outra rota: a rota interceptada só funciona com o slot `@painel` no layout da rota de
  origem; `(..)(..)tarefas/[numero]` dentro de `sprints/[sprintId]/@painel` conta segmentos de rota (não slots). Em E2E,
  com o painel aberto a página de trás sai da árvore de acessibilidade: conferir com `includeHidden` e `toBeAttached`.
- Playwright `-g` com acento ou `|` quebra no `cmd //c` do Git Bash: usar `-g gina.da.sprint` ou rodar o arquivo inteiro.
