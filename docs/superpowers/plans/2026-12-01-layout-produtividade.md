# Layout de produtividade — plano de implementação

> **Execução:** fluxo padrão do `AGENTS.md` ("Execução com agentes"): orquestrador + implementador +
> revisor de conformidade + revisor de qualidade, uma etapa por sessão, com `superpowers:test-driven-development`
> e `frontend-design`. Toda etapa mexe em interface, então tem as duas revisões, com o modelo mais capaz.
> Passos em checkbox (`- [ ]`).

**Objetivo:** tarefas no primeiro quadro da tela, tarefa em painel lateral com abas, quadro Kanban e paleta Ctrl+K,
sem mudar o schema.

**Especificação:** `docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`.
**Regras de layout:** `AGENTS.md`, seção "Front-end e design" → "Layout das telas de trabalho" (L1 a L9).
**Checklist visual:** `docs/design/layout.md`.
**Referência visual:** `docs/design/prototipos/sprint-lista-quadro.html` e `docs/design/prototipos/capturas/`
(leia o README da pasta, com as diferenças intencionais). O protótipo é referência de comportamento e densidade;
cores, fontes e componentes vêm do design system do projeto. Ao fechar cada etapa, compare a tela com a captura
correspondente.

**Stack:** Next.js 16.4 (App Router, rotas paralelas e interceptadas), React 19.3, `radix-ui` 1.8, shadcn
(`radix-nova`), `cmdk` 1.1.1, `sonner` 2, Vitest + Testing Library, Playwright + axe.

**Antes da Etapa 1:** confirmar com a pessoa as decisões D-L1 a D-L3 da especificação e criar o documento de
estado `docs/tarefas/04-layout-produtividade.md` (mesmo formato de `03-tarefas.md`). Consultar a documentação do
Next.js 16 sobre *parallel routes* e *intercepting routes* (as convenções mudaram entre versões; não confiar na
memória).

---

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `src/components/app-shell/page-container.tsx` | novo: variantes `trabalho` e `leitura` |
| `src/components/app-shell/app-shell.tsx` | sem `max-w-6xl` no `main`; barra recolhível; botão da paleta |
| `src/components/app-shell/sidebar-frame.tsx` | novo, cliente: largura da barra, botão recolher, cookie |
| `src/components/app-shell/sidebar-nav.tsx` | modo só ícones com `Tooltip` |
| `src/lib/ui-prefs.ts` | novo, puro: nomes, valores e leitura segura dos cookies `eletra-barra` e `eletra-densidade` |
| `src/server/ui-prefs.ts` | novo: lê os cookies com `cookies()` do Next para o primeiro render |
| `src/components/tasks/task-toolbar.tsx` | novo: abas Lista/Quadro, busca, Filtro, agrupamento, densidade |
| `src/components/tasks/task-filters.tsx` | campos atuais dentro de `Popover`; formulário GET igual |
| `src/components/tasks/filter-chips.tsx` | novo: chips a partir dos `searchParams` (links que removem o parâmetro) |
| `src/lib/task-filter-chips.ts` | novo, puro: calcula chips e URLs |
| `src/components/tasks/density-scope.tsx`, `density-toggle.tsx` | novos, cliente: contexto da densidade (cookie `eletra-densidade`, `data-densidade` no contêiner) e botão da barra |
| `src/components/tasks/task-group.tsx` | novo, cliente: grupo recolhível (quantidade, progresso, tabela, cartões, rodapé de criação) |
| `src/components/tasks/task-table.tsx`, `task-row.tsx` | linha única, densidade, grupos recolhíveis, coluna fixa, criação no rodapé |
| `src/components/tasks/quick-create.tsx` | variante de rodapé (sem seletor de lista; recebe o grupo) |
| `src/components/ui/tabs.tsx` | novo, pelo CLI do shadcn (`npx shadcn add tabs`, conferir com `--dry-run`) |
| `src/components/tasks/task-detail.tsx` | novo: conteúdo da tarefa em abas, usado pela página e pelo painel |
| `src/components/tasks/task-properties.tsx` | novo: lista rótulo/valor com os controles existentes e "campos vazios" |
| `src/app/(app)/projetos/[id]/tarefas/[numero]/page.tsx` | passa a renderizar `TaskDetail` |
| `src/app/(app)/projetos/[id]/tarefas/layout.tsx` | novo: recebe `children` e o slot `painel` |
| `src/app/(app)/projetos/[id]/tarefas/@painel/default.tsx` | novo: `null` |
| `src/app/(app)/projetos/[id]/tarefas/@painel/(.)[numero]/page.tsx` | novo: `Sheet` + `TaskDetail` |
| `src/components/tasks/task-sheet.tsx` | novo, cliente: `Sheet` controlado pela rota, Esc, foco, anterior/próxima |
| `src/components/tasks/task-board.tsx` | novo: colunas e cartões |
| `src/components/tasks/board-card.tsx` | novo, cliente: arrastar, menu "Mover para…", recusa com `sonner` |
| `src/app/api/busca/route.ts` | novo: busca do Ctrl+K (D-L2) |
| `src/server/search.ts` | novo: consulta com escopo de acesso |
| `src/lib/validation/search.ts` | novo: Zod da busca |
| `src/components/app-shell/command-palette.tsx` | novo, cliente: `CommandDialog`, atalho, resultados |
| `AGENTS.md` (L1 a L9) | regras; só muda com aprovação da pessoa |
| `docs/design/layout.md` | checklist visual e registro de exceções |

---

### Etapa 1: largura, `PageContainer` e barra recolhível (R1)

Testes primeiro:
- `tests/unit/lib/ui-prefs.test.ts`: valores válidos, valor ausente ou inválido cai no padrão (`aberta`,
  `confortavel`); cookie serializado com `path=/`, `SameSite=Lax` e `max-age` de um ano.
- `tests/unit/server/ui-prefs.test.ts`: leitura com `next/headers` simulado.
- `tests/unit/components/app-shell/app-shell.test.tsx`: `main` sem `max-w-6xl`; com `barra=recolhida` os itens têm
  nome acessível, "Task Manager" some e o botão "Expandir barra lateral" tem `aria-expanded="false"` e
  `aria-controls` para a barra; clicar alterna o nome ("Recolher barra lateral" ↔ "Expandir barra lateral"), o
  `aria-expanded` e grava o cookie. Botão com nome que muda não usa `aria-pressed` (padrão WAI-ARIA; a acessibilidade
  vence o texto anterior deste plano).
- `tests/unit/components/page-container.test.tsx`: `leitura` aplica `max-w-6xl`, `trabalho` não.
- `tests/unit/page-width-scan.test.ts`: cada página de `(app)` usa a variante combinada.

- [x] `src/lib/ui-prefs.ts` (puro) e `src/server/ui-prefs.ts` (`server-only`, `await cookies()`); escrita no
  navegador por `document.cookie` (`path=/`, `SameSite=Lax`, 1 ano; sem dado pessoal), sem Server Action.
- [x] `PageContainer`; `variant="leitura"` em perfil, todas as páginas de `admin/` (e os `loading.tsx` delas),
  configurações do projeto, `projetos/novo`, `tarefas/nova`; `variant="trabalho"` em `projetos`, `projetos/[id]`,
  `tarefas`, `tarefas/[numero]`, `inicio`. O `main` usa `px-4 md:px-6`.
- [x] `SidebarFrame` (cliente) com botão recolher/expandir (`aria-expanded` + `aria-controls`); grava o cookie e
  alterna a largura (`w-64` ↔ `w-14`); `motion-safe:` na transição de largura.
- [x] `SidebarNav` com `collapsed`: só ícones, nome em `sr-only` no link e `Tooltip` à direita; `aria-current`
  mantido.
- [x] Verificação completa; E2E `responsive.spec.ts`: recolher, recarregar, continua recolhida; sem rolagem
  horizontal em 390 px.
- [x] Commit `feat: largura total nas telas de trabalho e barra lateral recolhível`.

### Etapa 2: cabeçalho de uma linha, barra de ferramentas e chips de filtro (R2)

Testes primeiro:
- `tests/unit/lib/task-filter-chips.test.ts`: cada filtro vira um chip com rótulo em português e a URL sem aquele
  parâmetro; "Limpar filtros" mantém `agrupar` e `visao`; etiquetas e campos múltiplos tiram só o valor clicado.
- `tests/unit/components/task-toolbar.test.tsx`: botão Filtro com `aria-expanded`; contador de filtros ativos; o
  `Popover` contém os mesmos `name` de hoje.
- Os testes atuais de `task-filters` continuam verificando o mesmo (só muda o jeito de abrir).

- [x] Página de tarefas: trilha, título e "Nova tarefa" numa linha; descrição só no estado vazio.
- [x] `TaskToolbar` com busca (campo `q` já existente), Filtro, agrupamento e, por enquanto, a aba Lista (Quadro
  entra na Etapa 6).
- [x] `TaskFilters` dentro de `PopoverContent` (largura `w-[min(42rem,calc(100vw-2rem))]`), formulário GET igual.
- [x] `FilterChips` abaixo da barra, links com `aria-label="Remover filtro Status: Em andamento"`.
- [x] E2E `tasks.spec.ts`: filtrar por status pelo popover, ver o chip, remover; critério de aceite 1 (primeira linha
  sem rolar em 1366×768).
- [x] Commit `feat: barra de ferramentas compacta e chips de filtro na lista de tarefas`.

Desvios registrados na implementação (2026-12-04):
- Formulários GET: o `TaskFilters` segue completo (`role="search"`) dentro do `PopoverContent` (portal), com ocultos para `q`, `agrupar` e `visao`;
  a busca da barra é outro formulário GET com os filtros ativos como ocultos; o agrupamento (`GroupBySelect`, `SelectField` com
  rótulo "Agrupar por") navega por `router.push` para a URL calculada em `src/lib/task-filter-chips.ts` (`groupByHref`).
- Busca e agrupamento saíram do `TaskFilters` (os nomes enviados continuam os mesmos, como ocultos).
- Nome acessível do botão Filtro: "Filtro 2 ativos" (contador visível + `sr-only` "ativos"). A forma com `aria-label` ou
  vírgula em `sr-only` falhou no axe (`label-content-name-mismatch`) e no nome calculado pelo Chrome em item flex.
- Descrição "Tarefas e subtarefas do projeto…" foi para o estado vazio; o aviso de projeto arquivado virou `Badge` junto ao título.
- `visao` é repetido nos envios só se casar com `/^[a-z]{1,20}$/` (`page.tsx`).
- O `QuickCreate` ficou abaixo da barra e dos chips (antes ficava acima dos filtros); vai para o rodapé do grupo na Etapa 3.
- Testes de página de `tasks-list.test.tsx` que procuravam o grupo "Etiquetas" e a caixa "Aguardando dependência" passaram a
  procurar o chip removível correspondente (os filtros agora ficam no popover fechado).
- Sem JavaScript o popover não abre e o agrupamento também deixa de funcionar (decisão aceita pela pessoa junto com o popover); os chips e a busca da barra funcionam por link/GET.
- `visao` agora é lida por `parseTaskListFilters` (`filters.view`); o mapeamento `eu`/`nenhum` ficou em `assigneeToParam`; a aba Lista mantém filtros e agrupamento.

### Etapa 3: linha única, densidade, grupos recolhíveis e criação no rodapé (R3, R4)

Testes primeiro:
- `tests/unit/components/task-row.test.tsx`: número, título, contadores e etiquetas no mesmo contêiner de linha;
  título com `title` igual ao texto completo; subtarefas continuam expansíveis (dois níveis).
- `tests/unit/components/task-table.test.tsx`: grupo recolhível com `aria-expanded`; contagem e progresso; rodapé com
  criação rápida ligada ao grupo (`listId` do grupo quando agrupado por lista).
- `tests/unit/components/quick-create.test.tsx`: variante de rodapé envia o mesmo formulário de hoje.

- [x] `TaskTableRows` numa linha (`truncate` no título, contadores como em `TaskFlags`), altura por
  `data-densidade` no contêiner (`h-10` ou `h-8`). Número, título, contadores (`TaskFlags`, agora na própria linha
  e não mais na coluna Vencimento) e etiquetas ficam no mesmo contêiner flex.
- [x] Botão de densidade na barra (cookie `eletra-densidade`): `DensityToggle` (`aria-pressed`, rótulo "Compacta")
  dentro de `DensityProvider`; o servidor lê o cookie em `getUiPrefs()` na página.
- [x] Coluna "Tarefa" com `sticky left-0 bg-card` e sombra de borda; tabela num contêiner com `overflow-x-auto`.
  Decisão: com o lote ligado, a coluna de seleção (`w-10`) também fica fixa em `left-0` e a coluna "Tarefa" fixa em
  `left-10`; sem lote, "Tarefa" fica em `left-0`. A sombra é um `after:` de 1 px (`bg-border`).
- [x] Grupos com botão de recolher (estado só no cliente), em `task-group.tsx` (arquivo novo, fora do mapa). Recolher
  usa o atributo `hidden` (não desmonta): a seleção do lote e o formulário não se perdem. Progresso = tarefas
  principais com status de categoria `DONE` sobre o total do grupo (cancelada não conta).
- [x] `QuickCreate` no rodapé do grupo. **Desvio de R3 ("ou o status do grupo"):** `quickCreateSchema` só aceita
  `projectId`, `listId` e `title` e `quickCreateTask` não recebe status; sem action nova nem mudança de schema, o
  rodapé existe só no agrupamento por lista (`listId` = chave do grupo) e não aparece por status, sem `canCreate` nem
  nas arquivadas. O `QuickCreate` saiu do topo; no estado vazio "Nenhuma tarefa ainda" (sem filtro, com `canCreate`)
  aparece a variante completa, com seletor de lista. Listas sem tarefas não ganham grupo vazio.
- Mudanças intencionais de espaçamento: entre grupos `gap-8 → gap-6` e entre cabeçalho e tabela `gap-3 → gap-2`
  (densidade).
- `DensityProvider` fica em `src/app/(app)/layout.tsx` (que já lê `getUiPrefs()`), para servir também ao quadro.
  O botão de densidade só aparece a partir de `md` (os cartões do celular ignoram a densidade).
- Pendência: linha selecionada no lote sem fundo nas células fixas (a linha não tem `data-state=selected`); quando
  houver, usar `group-data-[state=selected]/row:` com cor opaca. Pendência: depois da primeira tarefa criada no estado
  vazio, o foco não vai ao campo do rodapé do grupo criado (o formulário do estado vazio desmonta).
- [x] E2E: altura da linha nas duas densidades (critério 3), densidade guardada ao recarregar (critério 4), criar
  pelo rodapé e sem rolagem horizontal em 1366×768 e 390×844 (`e2e/tasks.spec.ts`).
- [x] Commit `feat: linha única, densidade e criação rápida por grupo`.

### Etapa 4: `TaskDetail` em abas (R5)

Testes primeiro:
- `tests/unit/components/task-detail.test.tsx`: quatro abas; `?aba=checklist` abre a Checklist; aba inválida cai em
  Detalhes; teclado do Radix (setas, Home, End).
- `tests/unit/components/task-properties.test.tsx`: campos vazios recolhidos com "Mostrar N campos vazios" e
  `aria-expanded`; campos com valor sempre visíveis.
- E2E existentes da página da tarefa: só o caminho até o conteúdo muda (clicar na aba), nunca o que é verificado.

- [ ] `npx shadcn add tabs` (confirmar com `--dry-run` que só cria `ui/tabs.tsx`; imports de `cn` e `radix-ui`).
- [ ] Extrair `TaskDetail` da página atual, sem mudar consultas nem actions. Cabeçalho (trilha, número, título,
  selos, avisos de arquivada e bloqueio) fora das abas.
- [ ] Detalhes: `TaskProperties` (status, responsável, colaboradores, etiquetas, lista, datas, estimativa, criada
  por, campos personalizados) + descrição + critérios + botão "Editar dados" que abre o `TaskForm` atual.
- [ ] Subtarefas: `SubtaskSection`; Checklist: `Checklist`; Atividade: `TaskTimeline` (rótulo da aba "Atividade",
  título interno "Linha do tempo" mantido para os testes).
- [ ] Aba no endereço com `router.replace` (sem empilhar histórico).
- [ ] Commit `refactor: página da tarefa em abas com TaskDetail`.

### Etapa 5: painel lateral por rota interceptada (R6)

Testes primeiro:
- `tests/unit/components/task-sheet.test.tsx`: abre com `role="dialog"` e título da tarefa; Esc chama o fechamento;
  anterior/próxima desabilitados nas pontas.
- E2E `tasks.spec.ts`: clicar no título abre o painel com a URL da tarefa e a lista ainda no DOM; Esc fecha e o foco
  volta ao link; recarregar a URL mostra a página inteira; **"Nova tarefa" abre a página de criação** (garante que
  `(.)[numero]` não intercepta `nova`); voltar do navegador fecha o painel.

- [ ] `tarefas/layout.tsx` com `children` e `painel`; `@painel/default.tsx` retorna `null`.
- [ ] `@painel/(.)[numero]/page.tsx`: mesma validação de número da página (`numberOrNotFound`); número inválido
  (inclusive `nova`) chama `notFound()` no slot sem afetar `children`. Se o Next interceptar `nova` mesmo assim,
  registrar no documento de estado e usar link com recarga (`<a>` simples) para "Nova tarefa".
- [ ] `TaskSheet` (cliente): `Sheet` aberto enquanto montado; fechar com `router.back()` quando houve navegação
  suave, senão `router.push` para a lista com os mesmos `searchParams`; devolver o foco ao link
  `[data-tarefa="<numero>"]`.
- [ ] Anterior/próxima: a página da lista passa a ordem visível (números) por contexto de cliente; sem ordem, os
  botões não aparecem.
- [ ] Links das linhas e dos cartões com `scroll={false}`.
- [ ] Commit `feat: tarefa em painel lateral com rota interceptada`.

### Etapa 6: quadro Kanban (R7)

Testes primeiro:
- `tests/unit/lib/tasks.test.ts` (ou novo): `boardColumns(groups, statuses)` monta as colunas na ordem dos status,
  inclusive vazias.
- `tests/unit/components/board-card.test.tsx`: "Mover para…" lista os outros status e chama a action com `taskId`,
  `version` e `statusId`; recusa (estado de erro da action) devolve o cartão à coluna e chama `toast.error` com a
  mensagem; sem permissão de progresso, cartão sem arrastar e sem menu.
- `tests/integration`: nada novo (usa `changeTaskStatusAction`, já coberta).

- [ ] `?visao=quadro` em `parseTaskListFilters` (`src/lib/validation/tasks.ts`), com teste de validação; padrão
  `lista`. No quadro, agrupamento padrão `status`.
- [ ] `TaskBoard`: colunas com `scroll-snap` no celular, cabeçalho com `StatusBadge` e contagem, criação rápida no
  rodapé (mesma regra da Etapa 3).
- [ ] `BoardCard`: arrastar com eventos nativos de HTML (sem dependência nova); atualização otimista com
  `useOptimistic`; menu `DropdownMenu` "Mover para…". Agrupado por lista: sem arrastar nem menu (D-L3).
- [ ] Abrir o cartão leva ao painel da Etapa 5.
- [ ] E2E: arrastar com o mouse muda o status; o menu faz o mesmo pelo teclado; axe no quadro.
- [ ] Commit `feat: visualização em quadro (Kanban) por status`.

### Etapa 7: paleta Ctrl+K (R8)

Testes primeiro:
- `tests/unit/lib/validation-search.test.ts`: `q` com 2 a 100 caracteres, aparado; número `T-12` reconhecido.
- `tests/integration/search.test.ts`: válida (acha por título e por número), inválida (400), sem sessão (401),
  pessoa sem acesso ao projeto não vê as tarefas dele, limites de 8 tarefas e 5 projetos, arquivadas fora.
- `tests/unit/components/command-palette.test.tsx`: abre com Ctrl+K e ⌘K, não abre com o foco num campo de texto
  (exceto o próprio botão), setas e Enter, estado "Nada encontrado", erro de rede com mensagem.

- [ ] `src/server/search.ts` com `server-only`, reaproveitando o escopo de acesso usado por `listTasks` e pela lista
  de projetos (não duplicar regra de permissão).
- [ ] `GET /api/busca` com Zod, sessão obrigatória, `Cache-Control: no-store`, sem dado além de id, número, título,
  projeto e status.
- [ ] `CommandPalette` no `AppShell` com `fetch` cancelável (`AbortController`) e espera de 200 ms entre teclas.
- [ ] Commit `feat: paleta de busca rápida com Ctrl+K`.

### Etapa 8: fechamento

- [ ] Axe em lista, quadro, painel e paleta, claro e escuro (critério 9).
- [ ] Capturas 1366×768 e 390×844, claro e escuro, de lista, quadro e painel, anexadas ao resumo.
- [ ] Registrar em `docs/design/layout.md` qualquer exceção aprovada (as regras do `AGENTS.md` só mudam com aprovação) e `docs/tarefas/04-layout-produtividade.md`
  com lições das revisões.
- [ ] Push em `homologacao`, Preview `Ready`, validação na URL da branch.

---

## Fase 2 (outra especificação, depois desta)

Mexe na consulta da lista e, em parte, no schema; precisa de aprovação própria.

1. **Colunas de campos personalizados na lista:** incluir `fieldValues` dos campos ativos em `listTasks` (só das
   tarefas da página), colunas geradas a partir de `CustomField` por `position`, soma dos campos `NUMBER` por grupo
   (no servidor, `Decimal`).
2. **Edição na célula:** status, responsável e campos com as actions existentes; prioridade e vencimento pedem uma
   action por campo (hoje só existem no `updateTaskAction` com o formulário inteiro).
3. **"+" no cabeçalho:** o formulário de criação de `field-settings.tsx` num `Dialog`, para quem administra o projeto.
4. **Preferências de colunas por usuário** (ordem, largura, ocultas): model novo, **mudança de schema**.
5. **Datas e meta da sprint** em `TaskList` (ou model `Sprint`): **mudança de schema**, alinhar com o subprojeto 3.
6. **`moveTaskToListAction`** para arrastar entre sprints no quadro (D-L3).

