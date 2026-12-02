# Layout das telas de trabalho — Eletra Task Manager

Pedido pela pessoa em 2026-12-01; vale a partir da aprovação da especificação
`docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`. Referência de experiência: ClickUp (lista de sprint, quadro e tarefa em painel
lateral). Protótipo navegável e capturas: `docs/design/prototipos/` (ver o README de lá, inclusive as diferenças
intencionais entre o protótipo e a implementação).

## Precedência

Este arquivo **prevalece sobre a seção "Front-end e design" do `AGENTS.md`** em tudo que for layout, densidade e
navegação das telas de trabalho. Nas demais regras (tokens, acessibilidade, estados de carregamento, vazio e erro,
segurança, testes, branches) o `AGENTS.md` continua valendo. Se uma regra daqui conflitar com acessibilidade
WCAG 2.2 AA, a acessibilidade vence e o conflito é registrado aqui.

**Telas de trabalho:** lista de tarefas, quadro, tarefa (página e painel), "Meu trabalho" e listas de projetos.
**Telas de leitura e formulário:** login, perfil, administração, configurações, criação de projeto ou tarefa. Estas
mantêm a largura limitada (`max-w-6xl`) e o espaçamento atual.

## Princípio

O conteúdo principal (as tarefas) aparece no primeiro quadro da tela, sem rolar. Controles que não são usados a todo
momento ficam recolhidos (popover, aba, painel), nunca empilhados acima do conteúdo.

## Regras

### L1. Largura
- Telas de trabalho usam a largura total disponível (sem `max-w-*` no conteúdo), com `px-4 md:px-6`.
- Telas de leitura e formulário usam `PageContainer` com `variant="leitura"` (`max-w-6xl mx-auto`).
- A barra lateral do `AppShell` é recolhível: aberta com 256 px (`w-64`), recolhida com 56 px (`w-14`, só ícones com
  `Tooltip` e `aria-label`). O estado fica num cookie (`eletra-barra`) lido no servidor, para não piscar no carregamento.

### L2. Cabeçalho da página
- No máximo **uma linha** de título nas telas de trabalho: trilha (`BackLink` ou breadcrumb) e título na mesma faixa,
  sem parágrafo de descrição. Descrição só no estado vazio.
- Ação principal ("Nova tarefa") no fim dessa linha.

### L3. Barra de ferramentas
- Uma linha só, que quebra no celular: abas de visualização (Lista, Quadro), busca, botão **Filtro**, agrupamento,
  densidade e colunas.
- Filtros abrem num `Popover`. Os ativos aparecem como chips removíveis logo abaixo da barra, com "Limpar filtros".
  O formulário continua GET e o endereço continua compartilhável.
- A criação rápida fica no rodapé de cada grupo (lista) ou de cada coluna (quadro), não acima da tabela.

### L4. Densidade das linhas
- Uma tarefa ocupa **uma linha**: número, título, contadores (subtarefas, checklist) e etiquetas na mesma linha, com
  reticências no título e o texto inteiro no `title` e no nome acessível.
- Duas densidades: confortável (linha de 40 px) e compacta (32 px). A escolha fica num cookie (`eletra-densidade`).
- Grupos recolhíveis; o cabeçalho do grupo mostra nome, quantidade e progresso numa linha.
- A primeira coluna (tarefa) é fixa (`sticky left-0`) quando a tabela rola na horizontal.

### L5. Tarefa em painel lateral
- Clicar numa tarefa a partir da lista ou do quadro abre um **painel lateral** (`Sheet` à direita, `sm:max-w-xl`),
  mantendo a lista visível. O endereço muda para `/projetos/[id]/tarefas/[numero]` (rota interceptada), então o link
  é compartilhável e recarregar abre a página inteira.
- O painel tem botões de anterior e próxima, "Abrir em página inteira" e fechar. Esc fecha e devolve o foco à linha.
- A página inteira e o painel usam o mesmo componente (`TaskDetail`), para não duplicar código.

### L6. Tarefa em abas
- Cabeçalho fixo com número, título, status e prioridade.
- Abas: **Detalhes** | **Subtarefas** | **Checklist** | **Atividade**. A aba ativa vai no endereço (`?aba=`), para que
  o link leve à aba certa.
- Detalhes em lista de "rótulo à esquerda, valor à direita", com edição no lugar dos campos que já têm action própria
  (status, responsável, colaboradores, etiquetas, campos personalizados). Campos vazios recolhidos atrás de
  "Mostrar N campos vazios".
- Descrição e critérios de aceite ficam na aba Detalhes, abaixo dos campos.

### L7. Quadro (Kanban)
- Mesma página da lista, com `?visao=quadro`. Mesma consulta, mesmos filtros, mesmos grupos.
- Colunas pelo agrupamento (status por padrão; lista/sprint como opção). Cartão com número, título, prioridade,
  responsável, vencimento e contadores; no máximo quatro linhas.
- Arrastar entre colunas chama a action existente. Toda ação de arrastar tem alternativa sem arrastar (WCAG 2.5.7):
  menu "Mover para…" no cartão.
- Se o servidor recusar a mudança (conflito de `version`, regra de fluxo), o cartão volta e aparece o aviso do
  `sonner` com a mensagem do servidor.

### L8. Navegação rápida
- `Ctrl+K` (ou `⌘K`) abre a paleta global (`CommandDialog` sobre `ui/command.tsx`) com tarefas e projetos que a
  pessoa pode ver, mais ações (nova tarefa, trocar visualização). Busca no servidor, com permissão aplicada.
- Atalhos não podem disparar dentro de campos de texto.

### L9. Celular
- Abaixo de `md`: lista vira cartões (`TaskCard`, como hoje), o painel ocupa a tela inteira e o quadro rola na
  horizontal com uma coluna por tela (`scroll-snap`).
- Sem rolagem horizontal da página; só a tabela e o quadro rolam dentro do próprio contêiner.

## Checklist de revisão visual (telas de trabalho)

- [ ] A primeira tarefa aparece sem rolar em 1366×768 e em 390×844.
- [ ] Cabeçalho em uma linha; filtros recolhidos; chips para os ativos.
- [ ] Uma linha por tarefa nas duas densidades.
- [ ] Painel abre e fecha sem perder a posição da lista; Esc devolve o foco.
- [ ] Quadro com alternativa ao arrastar.
- [ ] Claro e escuro; teclado completo; axe sem violações.
