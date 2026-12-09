# Tarefa: layout de produtividade (lista, quadro e tarefa em painel)

Pedido pela pessoa em 2026-12-01: trazer a praticidade do ClickUp para o Eletra e reduzir a rolagem nas telas de
trabalho. **Decisões D-L1 a D-L3 tomadas pela pessoa em 2026-12-02 (ver abaixo).** A Etapa 1 foi adiantada antes de
fechar a 03b, com exceção à D-L1 aprovada pela pessoa em 2026-12-03; estado em `docs/tarefas/04-layout-produtividade.md`.
As regras de layout (L1 a L9) estão no `AGENTS.md`, seção "Front-end e
design" → "Layout das telas de trabalho"; checklist visual em `docs/design/layout.md`. Plano em `docs/superpowers/plans/2026-12-01-layout-produtividade.md`.
Referência visual em `docs/design/prototipos/`.

## Objetivo

Hoje a pessoa rola muito: a lista de tarefas começa abaixo de cabeçalho, criação rápida e um painel de filtros sempre
aberto; cada tarefa ocupa até três linhas; abrir uma tarefa sai da lista para uma página longa com tudo empilhado.
Esta tarefa deixa as tarefas no primeiro quadro da tela, abre a tarefa num painel lateral com abas e adiciona o
quadro (Kanban), sem mudar o schema do banco.

## Requisitos

- **R1. Largura e barra lateral (AGENTS.md L1):** `PageContainer` com variantes `trabalho` (largura total) e `leitura`
  (`max-w-6xl`); `AppShell` sem `max-w` fixo no `main`. Barra lateral recolhível (256 px ↔ 56 px), estado em cookie
  `eletra-barra` lido no servidor; recolhida, cada item mostra só o ícone com `Tooltip` e nome acessível.
- **R2. Cabeçalho e barra de ferramentas (L2, L3):** na página de tarefas, trilha + título + "Nova tarefa" numa linha,
  sem a descrição; uma barra com abas Lista/Quadro, busca, botão Filtro (`Popover` com os campos atuais de
  `TaskFilters`), agrupamento e densidade. Filtros ativos como chips removíveis (links que tiram o parâmetro) e
  "Limpar filtros". O formulário continua GET, com os mesmos nomes de parâmetro.
- **R3. Criação rápida no grupo (L3):** `QuickCreate` sai do topo e vai para o rodapé de cada grupo (lista) e de cada
  coluna (quadro), já com a lista ou o status do grupo.
- **R4. Uma linha por tarefa e densidade (L4):** `TaskTableRows` com número, título, contadores e etiquetas numa linha;
  densidade confortável (40 px) ou compacta (32 px) em cookie `eletra-densidade`; grupos recolhíveis com quantidade
  e progresso; primeira coluna fixa na rolagem horizontal. No celular, `TaskCard` continua.
- **R5. `TaskDetail` em abas (L6):** o conteúdo de `tarefas/[numero]/page.tsx` vira um componente `TaskDetail`
  (servidor, com ilhas de cliente que já existem) com cabeçalho fixo e abas Detalhes, Subtarefas, Checklist e
  Atividade (`Tabs` do shadcn, base `radix-ui` já instalada). Aba no endereço (`?aba=detalhes|subtarefas|checklist|
  atividade`, padrão `detalhes`). Detalhes em lista rótulo/valor; campos vazios atrás de "Mostrar N campos vazios";
  o formulário completo de edição continua atrás de um botão "Editar dados", como hoje.
- **R6. Painel lateral (L5):** rota interceptada `projetos/[id]/tarefas/@painel/(.)[numero]` com `Sheet` à direita
  (`sm:max-w-xl`), renderizando `TaskDetail`. Fechar volta para a lista (`router.back()`, ou o endereço da lista se não
  houver histórico) e devolve o foco à linha. Anterior/próxima na ordem dos grupos atuais. Recarregar a URL abre a
  página inteira. `/tarefas/nova` **não** pode ser interceptada.
- **R7. Quadro (L7):** `?visao=quadro` na mesma página e na mesma consulta (`listTasks`); colunas pelo agrupamento
  atual (`status` por padrão quando a lista agrupa por lista). Cartão com número, título, prioridade, responsável,
  vencimento, contadores. Arrastar entre colunas de status chama `changeTaskStatusAction`; entre colunas de lista,
  a action de mover de lista que já existir (se não existir, o arrastar entre listas fica fora desta tarefa). Menu
  "Mover para…" em cada cartão como alternativa ao arrastar. Recusa do servidor: o cartão volta e o `sonner` mostra a
  mensagem. Criação rápida no rodapé da coluna.
- **R8. Paleta Ctrl+K (L8):** `CommandDialog` global no `AppShell`, aberto por `Ctrl+K`/`⌘K` e por um botão na barra
  superior. Busca no servidor (Route Handler `GET /api/busca?q=` ou Server Action, validado com Zod, mínimo 2 e máximo
  100 caracteres, até 8 tarefas e 5 projetos) com o escopo de acesso de `src/server/` (mesmas regras de
  `listTasks`/`listProjects`). Ações fixas: nova tarefa (no projeto atual), trocar para lista ou quadro.
  Decisões da pessoa (2026-12-09): tarefas e projetos arquivados, e as tarefas de projetos arquivados, ficam fora da
  busca; antes de 2 caracteres a paleta mostra só as ações e a dica "Digite ao menos 2 caracteres", sem buscar;
  "Nova tarefa" só aparece para quem pode criar no projeto atual (a rota informa, com `projeto=`).

## Restrições

- Sem migration e sem mudança de schema. Preferências de interface ficam em cookie (servidor lê para o primeiro
  render); nada de preferências por usuário no banco nesta tarefa.
- Nenhuma action nova de escrita: lista, quadro e painel usam as actions existentes (`changeTaskStatusAction`,
  `assignTaskAction`, `setTaskLabelsAction`, `setTaskFieldValueAction`, `updateTaskAction`, checklist). A única rota
  nova de servidor é a busca do Ctrl+K (leitura).
- Concorrência: toda escrita envia a `version` da tarefa, como hoje; conflito mostra `ConflictAlert` (painel) ou o
  aviso do `sonner` (quadro).
- Componentes do design system (`SelectField`, `PersonField`, `Checkbox`, `Sheet`, `Popover`, `Tabs`, `Command`);
  só tokens; textos em português; Server Components por padrão.
- A página inteira da tarefa continua existindo e com o mesmo conteúdo (agora em abas); links e testes que apontam
  para ela continuam válidos.
- Lições já registradas valem aqui (ver `docs/tarefas/03-tarefas.md`): foco ao trocar de modo, `useFormReset` nos
  campos com action, ids estáveis nos E2E, `aria-label` só em elementos com papel.

## Critérios de aceite

1. Em 1366×768, com o seed de desenvolvimento, a primeira linha da tabela aparece sem rolar (E2E com
   `boundingBox().y < viewport.height`); idem em 390×844 para o primeiro cartão.
2. Filtro: abrir o popover, escolher status e enviar mantém a URL GET de hoje; o chip aparece e removê-lo tira o
   parâmetro. Unitário do cálculo dos chips a partir dos `searchParams` + E2E.
3. Uma linha por tarefa: unitário de `TaskTableRows` (sem quebra de bloco entre número e título) e E2E medindo a
   altura da linha nas duas densidades (≤ 41 px e ≤ 33 px).
4. Cookies de barra e densidade: unitário da leitura e escrita; E2E recarregando a página mantém a escolha.
5. `TaskDetail`: as quatro abas mostram o conteúdo que antes estava empilhado; `?aba=checklist` abre na aba certa;
   teclado nas abas (setas, Home, End). Unitários + E2E na página inteira.
6. Painel: clicar no título abre o `Sheet` com a URL da tarefa, a lista continua montada atrás; Esc fecha e o foco
   volta ao link da linha; recarregar abre a página inteira; "Nova tarefa" abre a página de criação, não o painel.
7. Quadro: colunas por status; arrastar muda o status (E2E com mouse) e "Mover para…" faz o mesmo pelo teclado;
   recusa do servidor devolve o cartão e mostra o aviso (unitário com a action simulada).
8. Ctrl+K: integração da busca (válida, inválida, sem permissão vê só o que tem acesso, limite de resultados);
   E2E abrindo pela tecla, buscando e abrindo a tarefa.
9. Axe sem violações na lista, no quadro, no painel aberto e na paleta, nos temas claro e escuro.
10. Loop de verificação completo (`lint`, `typecheck`, `test`, `build`, `test:e2e`) e validação no Preview com
    capturas de desktop e celular, claro e escuro.

## Fora do escopo

- Colunas de campos personalizados na tabela, edição na célula e "+" no cabeçalho (tarefa seguinte, mesmo plano
  como Fase 2, porque mexe na consulta da lista).
- Ordem, largura e visibilidade de colunas salvas por usuário; datas de sprint; ordem manual de cartões dentro da
  coluna (todas pedem schema).
- Quadro agrupado por responsável ou prioridade; calendário; Gantt; "Meu trabalho".
- Atalhos além de `Ctrl+K`, Esc e setas no painel.

## Decisões para a pessoa

- **D-L1.** Intercalar esta tarefa já (como foi feito com os seletores custom) ou começar depois de fechar a 03b.
  Recomendação: depois de fechar a Etapa em andamento da 03b, porque `task-row.tsx`, `task-filters.tsx` e a página da
  tarefa são tocados pelas duas.
- **D-L2.** Busca do Ctrl+K por Route Handler (`/api/busca`, funciona com `fetch` e cancelamento) ou Server Action.
  Recomendação: Route Handler.
- **D-L3.** Hoje não há action só para mover de lista: a lista muda pelo `updateTaskAction`, que exige o formulário
  inteiro. Recomendação: nesta tarefa o quadro arrasta só entre colunas de status; com o quadro agrupado por lista, os
  cartões não arrastam e o "Mover para…" não aparece. Uma action `moveTaskToListAction` entra na Fase 2 se a pessoa
  quiser.

**Respostas da pessoa (2026-12-02):** D-L1: fechar a 03b antes de começar esta tarefa (a pessoa trabalha no
repositório em duas máquinas; as duas frentes mexem nos mesmos arquivos). D-L2: Route Handler `/api/busca`.
D-L3: arrastar e "Mover para…" só entre colunas de status; `moveTaskToListAction` fica para a Fase 2.

## Plano

Ver `docs/superpowers/plans/2026-12-01-layout-produtividade.md` (Etapas 1 a 8; Fase 2 descrita no fim).
