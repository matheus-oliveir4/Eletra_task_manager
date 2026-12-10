# Tarefa 04 — Layout de produtividade (lista, quadro, tarefa em painel e Ctrl+K)

Documento de estado. Contrato: `docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`. Plano:
`docs/superpowers/plans/2026-12-01-layout-produtividade.md` (leia só o cabeçalho, o mapa de arquivos e a seção
da etapa atual). Regras L1 a L9 no `AGENTS.md` ("Front-end e design" → "Layout das telas de trabalho"); checklist
visual em `docs/design/layout.md`; referência visual em `docs/design/prototipos/` (leia o README, com as
diferenças intencionais).

## Objetivo

Deixar as tarefas no primeiro quadro da tela, abrir a tarefa num painel lateral com abas, adicionar o quadro
(Kanban) e a paleta Ctrl+K, sem mudar o schema do banco.

## Como executar (pedido da pessoa em 2026-12-01)

- Fluxo completo do `AGENTS.md` ("Execução com agentes"): a sessão principal orquestra; para cada etapa, um
  implementador novo (`docs/agentes/implementador.md`), depois o revisor de conformidade e, com ela aprovada, o
  revisor de qualidade. Toda etapa mexe em interface, então tem as duas revisões, com o modelo mais capaz.
- Uma etapa por sessão. TDD e `frontend-design`. Sem migration, sem schema, sem action nova de escrita (toda
  escrita com `version`); a única rota nova de servidor é `GET /api/busca` (Etapa 7).
- Consultar a documentação do Next.js 16 (em `node_modules/next/dist/docs/`) sobre parallel e intercepting
  routes antes da Etapa 5, e a do shadcn Tabs antes da Etapa 4.
- Fechamento de cada etapa pelo orquestrador: verificação completa (e `test:e2e` quando muda fluxo de tela),
  checklist de `docs/design/layout.md` com capturas comparadas ao protótipo (desktop e celular, claro e
  escuro), push em `homologacao`, Preview `Ready`, validação na URL da branch, este arquivo atualizado. Depois
  parar e perguntar se segue.
- Parar e perguntar se algo exigir mudar schema, autenticação, autorização ou uma regra L1 a L9; se o plano
  divergir do código; se o mesmo erro persistir após 3 tentativas; se `/tarefas/nova` for interceptada pelo
  painel na Etapa 5.

## Decisões

- 2026-12-02 (pessoa): **D-L1** fechar a 03b antes de começar esta tarefa (a pessoa trabalha em duas máquinas e
  as duas frentes mexem nos mesmos arquivos). **D-L2** busca do Ctrl+K por Route Handler `GET /api/busca`.
  **D-L3** arrastar e "Mover para…" só entre colunas de status; `moveTaskToListAction` fica para a Fase 2.
- 2026-12-03 (pessoa): exceção à D-L1. A Etapa 1, feita numa máquina que ainda não tinha a resposta de 2026-12-02,
  foi rebaseada sobre a 03b (Etapas 5 e 6) e fica na `homologacao`. As Etapas 2 em diante seguem a D-L1: esperam
  fechar a 03b, salvo nova decisão.
- 2026-12-04 (pessoa): sem JavaScript, os filtros do popover e o seletor "Agrupar por" deixam de ser
  alcançáveis (consequência do `Popover` da L3); a busca da barra e os chips continuam por GET. Aceito.
- 2026-12-04 (pessoa, regra permanente, registrada no `AGENTS.md` e em `docs/agentes/`): implementador e
  revisores testam só o que mudou; a suíte inteira, o build e o E2E inteiro rodam uma vez, no fechamento.
- 2026-12-09 (pessoa, regras para as próximas etapas): implementar e validar **sem subagentes** (economia de
  tokens); **não inventar**: o que plano, especificação, protótipo e código não definirem, perguntar antes.
- 2026-12-09 (pessoa, Etapa 7): arquivados (inclusive tarefas de projeto arquivado) fora da busca; paleta vazia
  mostra ações e a dica de 2 caracteres; "Nova tarefa" só para quem pode criar.

## Estado

- 2026-12-01: especificação aprovada pela pessoa com D-L1 a D-L3. D-L1 conferida: nenhuma etapa da 03b em
  andamento. Próximo passo: Etapa 1 (largura, `PageContainer` e barra recolhível).
- 2026-12-03: **Etapa 1 implementada e publicada** (`f621bd5` testes, `d8cefb5` feat, correções `2337492`,
  `3733d10`, `59842de`, `00c291a`, `5f4b812`; rebaseada sobre a 03b). Correção do Início sem JavaScript em
  `ab35ef2`/`bd8cce2` (ver lições). Verificação completa local verde (1647 testes, 70 E2E, build); push
  `ce32513..bd8cce2`, Vercel `success` e CI `verificar` verde (22 min, perto do limite de 30).
  - **Revisões de conformidade e de qualidade: não confirmadas.** Os commits de correção depois do feat indicam
    que houve revisão, mas não há registro da aprovação. Decidir com a pessoa se roda as duas revisões (ou uma
    única) antes de dar a etapa por fechada.
  - **Revisão visual (2026-12-03):** capturas locais de Início, Projetos, Tarefas e Perfil em 1366×768 (barra
    aberta e recolhida) e 390×844, claro e escuro. Medidas: barra 256 px aberta e 56 px recolhida; `main` com a
    largura restante; nenhuma rolagem horizontal; Perfil centralizado em `max-w-6xl`. Comparada com
    `capturas/07-lista-compacta-barra-recolhida.png`: largura e barra conferem; cabeçalho em uma linha, filtros
    recolhidos e linha única são das Etapas 2 e 3. No celular a lista ainda não aparece no primeiro quadro
    (filtros abertos), esperado até a Etapa 3.
  - **Pendente:** validação da pessoa no Preview (Deployment Protection). Etapas 2 em diante esperam fechar a 03b
    (D-L1).
- 2026-12-04: a 03b foi concluída e validada pela pessoa (`docs/tarefas/03-tarefas.md`); a D-L1 está
  cumprida e as Etapas 2 em diante podem começar. Ainda pendente da Etapa 1: decidir com a pessoa se rodam as
  revisões de conformidade e de qualidade (ou uma única) e a validação dela no Preview. Na revisão da Etapa 7
  da 03b, `block-panel.tsx`, `checklist.tsx`, `duplicate-dialog.tsx` e `dependency-section.tsx` passaram a
  devolver o foco ao botão ao fechar o diálogo (lição em `docs/tarefas/03-tarefas.md`); o painel lateral
  (Etapa 5) e o `TaskDetail` (Etapa 4) devem seguir o mesmo padrão. Próximo passo: Etapa 2, numa sessão nova.
- 2026-12-04: a pessoa deu por aprovadas as duas pendências da Etapa 1 ("etapa 1 ambas aprovadas"): as
  revisões e a validação no Preview. **Etapa 1 concluída.** Próximo passo: Etapa 2 (cabeçalho de uma linha,
  barra de ferramentas e chips de filtro), numa sessão nova, com `/retomar_produtividade`.
- 2026-12-04: **Etapa 2 implementada, revisada e publicada.** Commits `3e51a4b` (test), `2f5bffd` (feat),
  correções da conformidade `d54d9b9` e da qualidade `9b09398`, `e8c2477`/`e825512`/`d4451bd` (nome do botão
  Filtro nos testes); fechamento `9021736` e `e04d522` (tempo de espera em testes que não são da etapa).
  Entrega: cabeçalho em uma linha (trilha, `<h1>`, "Nova tarefa"; descrição só no estado vazio; aviso de
  arquivado como texto), `TaskToolbar` (aba Lista, busca GET com os filtros como ocultos, `FilterPopover` com
  contador, `GroupBySelect`), `FilterChips` e o cálculo puro em `src/lib/task-filter-chips.ts`
  (`filterChips`, `searchFormFields`, `filtersFormFields`, `groupByHref`, `listTabHref`); `visao` lida por
  `parseTaskListFilters` (`filters.view`); `assigneeToParam` exportado de `src/lib/validation/tasks.ts`;
  `SelectField`/`FieldFrame` com `frameClassName`.
  - Revisões: conformidade ✅ na segunda rodada (BOM em 10 arquivos); qualidade aprovada na segunda rodada
    (grade do popover com breakpoints da janela, chip longo estourando o celular e 10 menores).
  - Verificação de fechamento: lint, typecheck, format e build verdes; 1677 testes (o único que falhou na
    rodada limpa esperava só 1 s pelo aviso de conflito, corrigido em `9021736`); E2E 77/81 na suíte
    inteira, e os 4 restantes passaram isolados (AC-02 e AC-19 passavam dos 30 s e ganharam `test.slow()`).
    Push `a339e53..e04d522`.
  - Capturas (1366×768 e 390×844, claro e escuro) comparadas com `01-lista`, `04-filtro-e-chips` e
    `10-celular-lista`: barra, cabeçalho, chips e popover conferem. Diferenças esperadas até a Etapa 3:
    número acima do título (duas linhas por tarefa) e "Nova tarefa" no topo.
  - CI `verificar` verde e Vercel "Deployment has completed" em `e04d522` e `ebfe723`.
  - **Validada pela pessoa no Preview em 2026-12-04. Etapa 2 concluída.** Próximo passo: Etapa 3 (linha
    única, densidade, grupos recolhíveis e criação no rodapé), numa sessão nova, com `/retomar_produtividade`.
- 2026-12-04: **Etapa 3 implementada, revisada e publicada.** Commits `7e7aad2` (test), `27e7636` (feat),
  correções da conformidade `6bd3e3c` e da qualidade `79943de` e `3ed2a0f`. Entrega: `TaskTableRows` numa linha
  (número, título `truncate` com `min-w-32`, contadores e etiquetas limitadas a 1/3 com `title`), altura por
  `data-densidade` (`h-10`/`h-8`); `DensityProvider` em `src/app/(app)/layout.tsx` (cookie `eletra-densidade`
  lido uma vez) e `DensityToggle` na barra só a partir de `md`; seleção do lote (`w-10 min-w-10`) e coluna
  Tarefa fixas com `sticky`; token `--row-highlight` (`bg-row-highlight`) para a linha e as células fixas
  terem o mesmo tom; `task-group.tsx` com grupo recolhível (`hidden`, sem desmontar; nome fixo "Grupo {lista}"
  com `aria-expanded`), quantidade e "X de Y concluídas" (só `DONE`); `QuickCreate` no rodapé de cada grupo
  quando agrupado por lista (`listId` do grupo, placeholder "Nova tarefa em {lista}", aviso de sucesso no
  wrapper da action, foco só se não estiver em outro campo); estado vazio com a criação completa.
  - **Desvio de R3 (decisão do orquestrador):** `quickCreateSchema` não aceita status e a tarefa não cria
    action nova, então agrupado por status não há rodapé (a criação fica em "Nova tarefa").
  - Revisões: conformidade ✅ na segunda rodada (efeito do `QuickCreate` repetindo aviso e foco; página
    rolando na horizontal entre 768 e ~1100 px por falta de `min-w-0`); qualidade aprovada na terceira rodada
    (título sumindo com etiquetas, faixa vazia entre seleção e Tarefa, tom das colunas fixas no escuro,
    estado pressionado invisível no escuro, aviso perdido na primeira criação, foco do toggle cortado).
  - Primeira etapa com a regra "testes só do que mudou" (2026-12-04): implementador e revisores rodaram só os
    testes da etapa; a suíte inteira rodou uma vez, no fechamento.
  - Verificação de fechamento: lint, typecheck, format e build verdes; 1706 testes (125 arquivos); E2E 79/82
    na suíte inteira e os 3 restantes (AC-03/AC-06, filtro pelo popover e o E2E novo da etapa) passaram
    isolados — falharam no preparo (helper do convite do master e `ERR_NETWORK_IO_SUSPENDED`), não no
    comportamento da etapa.
  - Capturas (1366×768 confortável e compacta, 1024×768 e 390×844, claro e escuro) comparadas com
    `07-lista-compacta-barra-recolhida` e `10-celular-lista`: linha única, densidade, tabela rolando só no
    contêiner com a coluna fixa e cartões no celular conferem. Diferenças: rodapé como campo + botão (não
    linha "+ Nova tarefa" dentro da tabela), progresso em texto (sem barra), sem soma de pontos.
  - 2026-12-09: CI `verificar` verde e Vercel `Ready` no commit `34a46ef` (conferidos pela API pública do
    GitHub).
  - **Validada pela pessoa no Preview em 2026-12-09. Etapa 3 concluída.** Próximo passo: Etapa 4
    (`TaskDetail` em abas), numa sessão nova.
- 2026-12-09: **Etapa 4 implementada e publicada** (`a1deae0`), feita pelo orquestrador sozinho, **sem
  subagentes e sem as duas revisões formais**, a pedido da pessoa (economia de tokens; ela pediu "leitura mais
  profunda" feita por mim). Entrega: `TaskDetail` (`src/components/tasks/task-detail.tsx`, servidor) com
  cabeçalho e avisos fora das abas e as abas Detalhes, Subtarefas (com Dependências), Checklist e Atividade
  (`TaskTabs`, cliente, `ui/tabs.tsx` do shadcn); `src/lib/task-tabs.ts` (`parseTaskTab`: inválida cai em
  Detalhes); `TaskProperties` (rótulo à esquerda, valor à direita; campos vazios atrás de "Mostrar N campos
  vazios" com `aria-expanded`); `page.tsx` virou casca fina que lê `?aba=`. Ações (Bloquear, Duplicar, Arquivar)
  ficam no fim de Detalhes. Sem migration, sem action nova.
  - Revisão própria: `router.replace` refazia a página no servidor a cada aba e podia piscar; trocado por
    `history.replaceState` (documentado no Next 16). `key={task.id}` evita a aba vazar entre tarefas pela trilha.
  - Verificação de fechamento: lint, typecheck, format e build verdes; 1716 testes (um de `tasks-form` estourou
    os 5 s na suíte inteira e passou isolado); E2E 85/88 na suíte inteira e os 3 restantes (filtro pelo
    popover, link direto 404, E2E da Etapa 3) passaram isolados (helper do convite, já registrado).
  - **Não feito:** capturas de tela comparadas ao protótipo (desktop e celular, claro e escuro). a11y (axe, claro
    e escuro) e rolagem horizontal em 390 px cobrem as quatro abas, mas a comparação visual fica para a
    validação da pessoa no Preview.
  - 2026-12-09: CI `verificar` verde e Vercel `success` no commit `98a03d4` (API pública do GitHub).
  - **Validada pela pessoa em 2026-12-09, só com a revisão do orquestrador (sem as duas revisões formais).
    Etapa 4 concluída.** Próximo passo: Etapa 5 (painel lateral por rota interceptada), numa sessão nova.
- 2026-12-09: **Etapa 5 implementada** (painel lateral por rota interceptada), feita pelo orquestrador sozinho,
  **sem subagentes e sem as duas revisões formais**, a pedido da pessoa (economia de tokens). Entrega:
  `tarefas/layout.tsx` (`children` + slot `painel`, com `TaskOrderProvider`), `@painel/default.tsx` (`null`) e
  `@painel/(.)[numero]/page.tsx` (mesma consulta da página inteira, `TaskDetail` com `inPanel`);
  `load-task.ts` (autenticação, validação e consultas compartilhadas pela página e pelo painel); `TaskSheet` (cliente: `Sheet` à direita, `w-full` até
  `md` e `md:max-w-xl`, anterior/próxima por `Link replace` e pelas setas ↑ ↓, "Abrir em página inteira" por `<a>` comum com a
  aba do endereço, Esc/Fechar por `router.back()`, foco inicial no painel e devolvido ao link `data-tarefa` ao
  fechar); `task-order.tsx` (contexto: a lista registra a ordem das principais e o painel lê);
  `src/lib/task-neighbors.ts`; links das linhas e cartões com `scroll={false}` e `data-tarefa`. Sem migration,
  sem action nova.
  - **Desvio decidido pela pessoa (2026-12-09):** a navegação suave para `/tarefas/nova` **é interceptada** pelo
    `(.)[numero]` (o E2E mostrou "Página não encontrada"). Por decisão da pessoa ("links com recarga", plano B
    do plano), "Nova tarefa" (lista) e "Nova subtarefa" são `<a>` comuns (recarga completa). Qualquer link novo
    para `nova` precisa ser `<a>`.
  - **Revisão própria pelas referências** (README dos protótipos, capturas `02` e `12`, `layout.md`): o foco
    automático do Radix caía no primeiro campo do conteúdo (observação do bloqueio) e o link "Tarefas de…" era
    redundante no painel; os dois corrigidos (`onOpenAutoFocus` e `inPanel`) com teste unitário e E2E.
    `page-width-scan.test.ts` passou a ignorar slots `@…` (o painel é um `Sheet`, não uma página com largura).
  - Fechamento: lint, typecheck, format e build verdes (o build lista `/projetos/[id]/tarefas/(.)[numero]`);
    1727 testes (um de `tasks-form` estourou os 5 s e derrubou o seguinte; 10/10 isolado); E2E 87/91 na suíte
    inteira. Dos 4: o filtro pelo popover e a densidade (Etapa 3) passaram isolados (helper do convite); AC-20 e
    "link direto 404" estouram os 30 s também **no código sem as mudanças da etapa** (verificado com stash):
    pendência anterior, não regressão. Axe do painel (Detalhes e Subtarefas) verde no claro e no escuro.
  - **Revisões formais feitas pelo orquestrador, sem subagentes (pedido da pessoa, 2026-12-09), sobre
    `8c10087..ad6d431`.** Conformidade: ❌ numa lacuna, depois ✅. As setas ↑ ↓ com o foco no painel (contrato:
    "Fora do escopo: atalhos além de Ctrl+K, Esc e setas no painel"; protótipo, marcador 11) não estavam no
    plano nem no código: implementadas em `TaskSheet` (guardas: só alvos dentro do painel, nada em campos, abas,
    seletores e menus, sem modificadores), com unitário e E2E. Desvios aceitos como justificados: `md:max-w-xl`
    com tela cheia abaixo de `md` (L9) no lugar de `sm:max-w-xl`; `router.back()` sem a reserva `router.push`
    (o painel só existe depois de navegação suave); links para `nova` com recarga (decisão da pessoa).
    Qualidade: aprovada com menores, corrigidos: carga da tarefa duplicada entre a página e o painel (a política
    de acesso ficava em dois lugares) extraída para `tarefas/load-task.ts`; `showCloseButton` redundante
    removido; E2E de largura do painel a 390 px nas quatro abas em `responsive.spec.ts` (medido antes: sem
    rolagem). Suspeitas verificadas e **não confirmadas**: clicar num toast dentro do painel não o fecha;
    `Esc` com seletor aberto não fecha o painel por engano (camadas do Radix).
  - **Não feito:** capturas comparadas lado a lado com `02` e `12` depois das duas correções de foco e de link
    de volta (as capturas de desktop e celular, claro e escuro, foram tiradas antes delas).
  - 2026-12-09: Vercel `success` em `5f58277` (API pública do GitHub); CI `verificar` ainda em andamento na hora
    do registro (conferir antes de promover).
  - **Validada pela pessoa no Preview em 2026-12-09, com as revisões do orquestrador (sem subagentes). Etapa 5
    concluída.** Próximo passo: Etapa 6 (quadro Kanban, `?visao=quadro`, arrastar só entre status e "Mover
    para…", D-L3), numa sessão nova, com `/retomar_produtividade`.
- 2026-12-09: **Etapa 6 implementada** (quadro Kanban), feita pelo orquestrador sozinho, **sem subagentes e sem as
  duas revisões formais**, a pedido da pessoa (economia de tokens); revisão própria do diff. Commit `63f8190`.
  Entrega: aba **Quadro** na barra (`?visao=quadro`; a aba Lista volta agrupada por lista e a densidade some no
  quadro); `parseTaskListFilters` dá `groupBy` "status" ao quadro, salvo `agrupar=list` (que passa a ir explícito ao
  endereço no quadro); `boardTabHref` em `task-filter-chips.ts`; `src/lib/task-board.ts` (`boardColumns`: por
  status, uma coluna por status do fluxo, inclusive vazias); `TaskBoard` (cliente: colunas com rolagem horizontal
  só no contêiner, `snap` e uma coluna por tela no celular, `useOptimistic` + `changeTaskStatusAction` com a
  `version` do cartão, aviso do `sonner` em sucesso e recusa, `router.refresh()` no conflito) e `BoardCard`
  (arrasta por eventos nativos de HTML, sem dependência; menu `DropdownMenu` "Mover para…"; título abre o painel da
  Etapa 5). Sem migration, sem action nova.
  - **Desvios decididos pelo orquestrador (registrar):** (1) "pode mover" = `canBatch` (nível Editar, projeto ativo,
    tarefas não arquivadas); quem só está envolvido na tarefa (`task.progress` no nível Ver) muda o status pelo
    painel, não pelo quadro: a lista não traz `involved` por linha e a Etapa não cria consulta nova. (2) Sem
    rodapé de criação por coluna de status (mesmo desvio de R3: `quickCreateSchema` não recebe status); só por
    lista. (3) Quadro sem tarefas cai no estado vazio da lista (com a criação completa). (4) Só tarefas principais
    viram cartões; subtarefas aparecem como contador.
  - Verificação de fechamento: lint, typecheck, format e build verdes; 1744 testes (131 arquivos); E2E 92/96 na
    suíte inteira. Dos 4: filtro pelo popover e densidade (helper do convite, preparo) passaram isolados; AC-20 e
    "link direto 404" estouravam 30 s já antes das etapas e ganharam `test.slow()` (passam). E2E novos: arrastar
    com o mouse e menu pelo teclado mudam o status e persistem após recarregar, cartão abre o painel, agrupar por
    lista sem mover (`tasks.spec.ts`); axe do quadro no claro e no escuro (`a11y.spec.ts`); 390 px sem rolagem
    da página e uma coluna por tela (`responsive.spec.ts`).
  - **Não feito:** capturas comparadas ao protótipo (`03`, `10`; desktop e celular, claro e escuro): ficam para a
    validação da pessoa no Preview. Sem teste de toque (HTML5 drag não existe em tela de toque; no celular o
    caminho é o menu Mover para…).
  - **Próximo passo:** validação da pessoa no Preview; depois Etapa 7 (paleta Ctrl+K, `GET /api/busca`, D-L2),
    numa sessão nova, com `/retomar_produtividade`.
  - Depois da primeira entrega, a pessoa pediu mais respiro sob os cartões (`eb7b805`) e uma barra de rolagem
    própria, não a do navegador: `src/components/ui/scroll-area.tsx` (Radix `ScrollArea`) no quadro (`3b2b6ab`);
    o espaço de baixo fica no conteúdo porque a barra se sobrepõe ao fim dele.
  - **Validada pela pessoa no Preview em 2026-12-09, só com a revisão do orquestrador (sem subagentes). Etapa 6
    concluída.** Próximo passo: Etapa 7 (paleta Ctrl+K, `GET /api/busca`, D-L2), numa sessão nova, com
    `/retomar_produtividade`.
- 2026-12-09: **Etapa 7 implementada e publicada** (paleta Ctrl+K), feita sem subagentes, com revisão própria do
  diff, a pedido da pessoa. Commits `ccb59c6` (correção do painel) e `3ba416b` (feat).
  Entrega: `GET /api/busca?q=&projeto=` (401 sem sessão, 400 entrada inválida, `no-store`), `src/server/search.ts`
  compondo `searchTasks`/`canCreateTaskIn` (`tasks/queries.ts`) e `searchProjects` (`projects/queries.ts`), assim as
  varreduras de escopo não mudaram; `src/lib/search.ts` (contrato) e `validation/search.ts`; `CommandPalette` no
  cabeçalho do `AppShell` (botão "⌘ K", Ctrl+K/⌘K fora de campos de texto, espera de 200 ms com `AbortController`);
  `CommandDialog` em `ui/command.tsx`, do registro do shadcn. Sem migration, sem action nova.
  - Busca por título ou número (inclusive subtarefas), número exato primeiro, depois vencimento e número (D10);
    projetos por nome; 8 e 5.
  - **Achados e correções:** (1) abrir, a partir das telas de tarefas de um projeto, uma tarefa de **outro** projeto
    por navegação suave dava 404 (a rota interceptada só atende o projeto atual): nesse caso a paleta carrega a
    página inteira. (2) Com o painel aberto, "Ver em quadro" não o fechava: `TaskSheet` agora fica aberto só enquanto
    o endereço é o da tarefa. (3) A correção sugerida pela documentação do Next (`@painel/page.tsx` devolvendo
    `null`) **provoca um laço de recarga** da lista no `next dev` (6 a 9 carregamentos em 8 s, medido no celular):
    não recriar esse arquivo.
  - Verificação de fechamento: lint, typecheck, build e format verdes; 1795 testes, 4 estouraram os 5 s na suíte
    inteira (`project-form`, `tasks-form`, `user-row-actions`) e passaram isolados (29/29); E2E 98/100 e os 2
    (filtro pelo popover e densidade, preparo do convite) passaram isolados.
  - Capturas da paleta (1366×768 e 390×844, claro e escuro) comparadas com `08-ctrl-k`: conferem; diferenças no
    README dos protótipos.
  - **Próximo passo:** validação da pessoa no Preview; depois Etapa 8 (fechamento da tarefa), numa sessão nova, com
    `/retomar_produtividade`.
- 2026-12-10: **Etapa 7 validada pela pessoa no Preview.** **Etapa 8 (fechamento) feita** sem subagentes, a pedido
  da pessoa.
  - Critérios de aceite 1 a 10 conferidos contra os testes. Axe do painel passou a cobrir também Checklist e
    Atividade, nos dois temas (lista, quadro e paleta já eram auditados).
  - Capturas de lista, quadro e painel em 1366×768 e 390×844, claro e escuro (fecham o que faltava das Etapas 5 e
    6), comparadas com `01`, `02`, `05`, `10`, `11` e `12`: conferem. Ficam fora do repositório. Diferença não
    listada no README dos protótipos: o fundo atrás do painel fica desfocado (padrão do `Sheet` do projeto).
  - Exceções à L3 registradas em `docs/design/layout.md` (sem JavaScript; rodapé agrupado por status, aprovada em
    2026-12-10).
  - Verificação de fechamento: lint, typecheck, format e build verdes; 1795 testes (134 arquivos). E2E: na suíte
    inteira 48 passaram, 5 falharam e 47 não rodaram (o `beforeAll` do `a11y.spec` estourou 5 s; criação de
    projeto e convite do master também); `a11y.spec` inteiro e os outros 4, isolados, passaram (52/52).
  - Lição: o preparo dos E2E (seed do `a11y.spec`, convite do master) usa a espera padrão de 5 s e falha com a
    máquina lenta no `next dev`; vale aumentar a espera desses passos numa próxima tarefa.
  - **Próximo passo:** validação final da pessoa na URL da branch; depois, PR de `homologacao` para `main` (só com a
    aprovação dela). A Fase 2 do plano pede especificação própria.
- 2026-12-10: **Validada pela pessoa no Preview. Tarefa 04 concluída.** Próximo passo: promover `homologacao` para
  `main` por Pull Request, com CI verde.
- Pendências da Etapa 7:
  - A busca por título usa `ILIKE` sem índice (sem mudança de schema nesta tarefa).
  - Sem botão de fechar visível no celular: fecha tocando fora (como no protótipo).
  - `responsive.spec.ts` "painel da tarefa no celular" falha de forma intermitente por subpixel da animação
    (411,99998 ou 412,00001 contra 412), também sem as mudanças desta etapa.
- Lições da Etapa 6:
  - O E2E de arrastar precisa esperar o servidor responder (o menu do cartão some enquanto `pending` e volta) antes
    de recarregar ou de nova ação: o estado otimista mostra a coluna nova antes de gravar, e recarregar cedo
    aborta a action.
  - `useOptimistic` basta para "devolver o cartão": a coluna otimista volta sozinha quando a transição termina sem
    a prop ter mudado; o teste espera com `waitFor`.
  - O aviso sai dentro do wrapper de `useSafeAction` (o resultado é conhecido ali); efeito sobre o `state` perderia
    falhas repetidas (a constante de falha de rede é o mesmo objeto).
- Pendências da Etapa 6:
  - Sem arrastar por toque; sem reordenar cartões dentro da coluna (a ordem é a da consulta: vencimento e número).
  - Quem só está envolvido na tarefa não move pelo quadro (desvio 1).
  - O quadro agrupado por lista limita-se a 200 tarefas como a lista (aviso de truncamento já aparece acima).

- 2026-12-09 (Etapa 5):
  - Rota interceptada `(.)[numero]` captura também `nova` na navegação suave; `children` fica na lista e o
    `notFound()` do slot vira 404 da página toda. Link para `nova` = `<a>` comum.
  - `getClientRects()` é vazio no jsdom: testes que dependem de "link visível" simulam o método.
  - O foco automático do `Sheet` (Radix) cai no primeiro campo do conteúdo; usar `onOpenAutoFocus` para focar o
    painel. Sem gatilho, o foco ao fechar vai ao corpo: devolver à linha em `onCloseAutoFocus`.
  - Na lista há duas versões do link da tarefa (tabela e cartões), uma oculta por CSS: seletores de E2E usam
    `a[data-tarefa="N"]:visible`.
  - Primeira visita à rota do painel compila no `next dev`: `toHaveURL` com `timeout` maior no primeiro clique.
- Pendências da Etapa 5:
  - Setas ↑ ↓ trocam de tarefa com o foco no painel (contrato): quem rola o conteúdo com a seta, com o foco no
    painel e fora de campos, troca de tarefa; Tab até um campo ou aba restaura o comportamento normal.
  - Anterior/próxima voltam à aba Detalhes (a aba não segue o endereço entre tarefas).
  - `aria-label`/título duplicados: o `SheetTitle` oculto repete o `<h1>` do `TaskDetail` (leitor de tela lê duas
    vezes); considerar `aria-labelledby` no `<h1>`.
  - Posição de rolagem da lista ao fechar o painel não tem E2E (confiada ao `scroll={false}` e ao voltar).
  - Em Detalhes, o seletor de status mostra o rótulo "Status" duas vezes (linha e campo): vem da Etapa 4.
  - Sem esqueleto de carregamento no slot: o painel só aparece depois que o servidor responde.
  - Links internos do `TaskDetail` (trilha, dependências, subtarefas) abrem a outra tarefa no painel por cima
    da página inteira quando se está nela.
  - AC-20 e "link direto 404" (`tasks.spec.ts`) estouram 30 s já antes da etapa; precisam de `test.slow()`.
- Pendências da Etapa 4:
  - Trocar de aba descarta o que estiver digitado (Radix desmonta a aba inativa).
  - Atribuir o primeiro responsável ou etiqueta custa um clique a mais (campo vazio recolhido).
  - O painel lateral (Etapa 5) deve reutilizar `TaskDetail`; como `TaskTabs` usa `window.location`, conferir o
    comportamento dentro da rota interceptada.
