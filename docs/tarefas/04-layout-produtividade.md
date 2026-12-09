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
  `task-number.ts` (`numberOrNotFound` compartilhado); `TaskSheet` (cliente: `Sheet` à direita, `w-full` até
  `md` e `md:max-w-xl`, anterior/próxima por `Link replace`, "Abrir em página inteira" por `<a>` comum com a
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
  - **Não feito:** as duas revisões formais; capturas comparadas lado a lado com `02` e `12` depois das duas
    correções (as capturas de desktop e celular, claro e escuro, foram tiradas antes delas); `Fechar` sem
    histórico cai em `router.back()` (o painel só existe depois de navegação suave, então há histórico; o
    plano previa `router.push` para a lista como reserva, não implementado).

## Lições e pendências

(as lições de `docs/tarefas/03-tarefas.md` continuam valendo: foco ao trocar de modo, `useFormReset` nos campos
com action, ids estáveis e pessoa pela matrícula nos E2E, `aria-label` só em elementos com papel, nome acessível
com separador em `sr-only`)

- 2026-12-03: a barra recolhível aumentou a casca e o `(app)/loading.tsx` genérico fez o Início sair no fallback
  sem JavaScript. Quando o HTML antes da página passa de ~12,8 KB (`progressiveChunkSize` do React), a página
  fora de um `loading.tsx` vai escondida e só aparece com JS, o que quebrava o E2E do convite sem JS. Correção
  aprovada pela pessoa: remover o `(app)/loading.tsx` (só o Início dependia dele). O Início não pode ficar dentro
  de nenhum `loading.tsx` (`tests/unit/home-loading-boundary.test.ts`). As próximas etapas aumentam a casca
  (Ctrl+K, painel): rodar o E2E sem JS a cada etapa.
- No Windows, `npm test` a partir de `c:\` (drive minúsculo) falha com "Vitest failed to find the runner";
  rodar de `C:\`.
- 2026-12-04 (Etapa 2):
  - Subagentes não gravam arquivos pelo PowerShell (`Set-Content`/`Out-File` põem BOM): usar Edit/Write ou o
    Git Bash. Conferir BOM no fechamento (`head -c3 <arquivo> | od -An -tx1`).
  - `PopoverContent` vai para portal: campo fora do `<form>` no DOM não é enviado. Cada formulário GET leva
    os demais parâmetros como ocultos (`searchFormFields`/`filtersFormFields`).
  - Grade dentro de popover ou painel usa container query (`@container` + `@md:`), não breakpoints da janela.
  - Texto com `truncate` dentro de flex ou grade precisa de `min-w-0` em cada ancestral flex/grid, senão a
    página rola na horizontal no celular.
  - Nome acessível com contador: `aria-label` diferente do texto visível gera `label-content-name-mismatch` no
    axe; usar texto visível + `sr-only`. O jsdom e o Chrome calculam espaços entre itens flex de forma
    diferente: nos testes unitários, regex ancorada com `\s*`.
  - Tempo: `vi.waitFor` tem limite padrão de 1 s e estoura na suíte completa (dar `{ timeout }` explícito);
    E2E com duas pessoas e vários passos passa dos 30 s no servidor de desenvolvimento (`test.slow()`).
- Pendências da Etapa 2:
  - `GroupBySelect` sem estado otimista: até a navegação terminar, o seletor mostra o valor anterior.
  - O caso "busca longa" de `e2e/responsive.spec.ts` não foi visto falhar sem a correção (inferido pela
    revisão de qualidade num modelo de CSS).
  - `tasks.spec.ts` (filtro pelo popover; link direto 404) falharam uma vez só na suíte inteira (helper do
    convite e `goto` abortado) e passaram isolados; observar no CI. Na primeira rodada da suíte unitária,
    com a máquina disputada, 5 testes pesados de formulário estouraram os 5 s; na rodada limpa, não.
- 2026-12-04 (Etapa 3):
  - Efeito que reage ao resultado de `useActionState` não pode depender de objeto criado no render do pai
    (`group={{...}}`): re-render repete o efeito com o mesmo `state`. Aviso de sucesso vai no wrapper da action
    (depois do `await`), porque o formulário pode desmontar no mesmo commit da revalidação.
  - Tabela dentro de grids: cada ancestral grid precisa de `grid-cols-[minmax(0,1fr)]`/`min-w-0`, senão a
    largura mínima da tabela empurra a página (o E2E só em 1366 e 390 px não pegava; agora mede 1024).
  - Coluna fixa: largura com `min-w-*` (o `w-*` encolhe na tabela que rola) e fundo opaco igual ao da linha
    (token `--row-highlight`); `overflow-hidden` na linha corta anel de foco: usar `ring-inset`.
  - No escuro, variantes `dark:` do `Button outline` vencem `aria-pressed:`: repetir com `dark:aria-pressed:`.
  - `page.screenshot` do Playwright põe `caret-color: transparent` nos campos e gera aviso de hidratação no
    servidor de desenvolvimento; não aparece no E2E sem capturas.
- Pendências da Etapa 3:
  - Título curto deixa espaço vazio (área do link) até as etiquetas por causa do `min-w-32`.
  - `title` na lista de etiquetas pode fazer o leitor de tela ler os nomes duas vezes; também vale no cartão.
  - Linha selecionada no lote sem fundo nas células fixas (não há `data-state=selected`; quando houver,
    `group-data-[state=selected]/row:` com cor opaca).
  - Depois da primeira tarefa no estado vazio o foco não vai para o rodapé do grupo criado.
  - E2E de título longo sem etiquetas (não há helper para criar etiqueta pela interface).
  - Nas capturas, "Agrupar por" aparece vazio logo após carregar (provável captura antes da hidratação do
    `GroupBySelect`, da Etapa 2); conferir no Preview.
- 2026-12-09 (Etapa 4):
  - Conteúdo que saiu da página para uma aba muda o caminho de todo E2E e helper: `openTab(page, nome)` abre a
    aba e espera `aria-selected`; `showEmptyFields(page)` expande os campos vazios (etiqueta, responsável sem
    valor ficam escondidos). Dependências, subtarefas e progresso estão em Subtarefas; checklist em Checklist;
    status, etiquetas, campos, "Editar dados", Bloquear, Duplicar e Arquivar em Detalhes.
  - Troca de aba que só muda a URL usa `window.history.replaceState` (sincroniza `useSearchParams`, não refaz a
    página no servidor); `router.replace` refaz a página `force-dynamic` inteira.
  - `createProjectViaUi` esperava `/\/projetos\/[^/]+$/`, que casa com `/projetos/novo` (corrida no servidor
    lento): agora `(?!novo$)`. Escape em script Python pode virar caractere de controle (`` virou retrocesso).
  - 2026-12-09 (pessoa): sem JavaScript, abas e "Mostrar N campos vazios" não funcionam (`?aba=` direto
    funciona). Aceito, mesma consequência já aceita para o popover de filtros em 2026-12-04.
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
  - Rodar as duas revisões formais (conformidade e qualidade) se a pessoa quiser.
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
