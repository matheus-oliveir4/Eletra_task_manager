# Tarefa 05 — Edição na lista e colunas de campos personalizados

Documento de estado (**tarefa concluída em 2026-12-11**). Contrato e plano:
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

- 2026-12-11: **Validado pela pessoa no Preview**: Etapa 2, R5, R6 e R7 ("tudo ok") e a Etapa 3 ("esta validada
  tb a etapa 3"). Etapas 1 a 3 e R5 a R7 concluídas, com CI verde; o detalhe delas está em
  `05-lista-edicao-e-colunas-historico.md`. O que a Etapa 4 reaproveita:
  - Lista: `cell-editors.tsx` (`StatusCell`, `AssigneeCell`, `PriorityCell`, `DueDateCell`, `LabelsCell`),
    `ListEditingProvider` (`list-editing.tsx`, devolve o foco mesmo quando a linha muda de grupo), `date-draft.ts`,
    `useToastAction`, `blockTypeahead`, `PersonCommand`.
  - Servidor: cada linha traz `can: { progress, update, labels }` (política central); `patchTask` grava um campo
    com `version`; R6 em `task-saving.ts` (os outros campos da tarefa esperam). R5 em `mutations.ts`.
  - Linha e detalhe têm `completedOn` e `completedLate`; as consultas usam `organizationCalendar` (hoje e fuso).
  - Migrations da tarefa: só `20261211155532_data_de_conclusao`, aplicada em `eletra_hml`.
  - Consulta de tarefa só nos arquivos da lista de `task-scope-scan`; cada E2E com matrícula e nomes próprios.
  - Servidor: `listTasks` devolve `columns` (campos ativos, na ordem de `position`, com as opções, as arquivadas
    marcadas) e `sums` (por `group.key`); cada linha traz `values` (campos ativos) e `can.fields`. A soma está em
    `src/server/tasks/list-columns.ts` (`groupSums`, `Decimal` com precisão 60, conta as subtarefas de todos os
    níveis). Sem migration.
  - Tela: `field-cells.tsx` (`FieldCell`, um controle por tipo, sobre o `useCellSave` de `cell-editors.tsx`, agora
    exportado, junto com `InlineInput`); `fieldRawValue` em `custom-fields.ts`; o cabeçalho e o rodapé (soma e
    "Nova tarefa") ficam em `task-group.tsx`, e o "+" da Etapa 4 entra no fim do cabeçalho, depois das colunas.
  - `QuickCreate` tem `idSuffix`: a criação aparece na tabela (rodapé) e abaixo dos cartões (celular).
- 2026-12-11: **Etapa 4 validada pela pessoa no Preview** ("tudo ok"): **Tarefa 05 concluída** (Etapas 1 a 4 e
  R5 a R7), com o detalhe em `05-lista-edicao-e-colunas-historico.md`. O que as próximas tarefas reaproveitam:
  `listTasks` devolve `canConfigureFields`; `new-column-dialog.tsx` (`NewColumnButton`) cria campo pela
  `createFieldAction` a partir do cabeçalho da lista; o `RadioGroup` dentro de `<form action>` precisa ficar sem
  formulário associado e levar o valor num `input hidden` (ver lições). Sem migration nesta etapa.
- **Próximo passo (próxima sessão):** nenhum aberto na Tarefa 05; escolher a próxima tarefa com a pessoa.

## Decisões assumidas na Etapa 4

- 2026-12-11: **D15** o "+" fica no fim do cabeçalho de cada grupo (como o protótipo); sem tarefas não há tabela e
  o "+" não aparece (criar campo continua nas Configurações). **D16** o nome do campo aceita até 60 caracteres (o
  limite da action; o protótipo tinha 40). **D17** os tipos usam o `RadioGroup` do design system, com a bolinha
  (a varredura de controles nativos proíbe rádio nativo); a captura 09 não tem a bolinha.

## Pendências da Etapa 4

- O hover do `Button` padrão (`bg-primary/80`) dá contraste 3,66:1 no tema claro (axe `color-contrast`); já
  existia no design system, fora desta etapa. O E2E tira o ponteiro do botão antes de medir.
- No celular não há tabela, então não há "+" (D1/D12).

## Lições da Etapa 4

- O `RadioGroup` do Radix, dentro de um `<form action>`, volta ao valor de quando montou quando o React reinicia o
  formulário depois da action (e o ouvinte de uma instância já desmontada ainda dispara). Num erro, o tipo voltava a
  Texto. Solução: o grupo sem formulário associado (`form` com um id inexistente) e o tipo num `input hidden`.
- Nome de usuário de E2E que contém o texto de um botão ("Nova Coluna") faz `getByRole` acusar duas
  correspondências: usar `exact: true`.
- Python com `
` ou `` dentro de texto gravado por script pode virar quebra de linha ou caractere de controle
  no arquivo; para trechos com barra invertida, usar a ferramenta de edição.

## Decisões assumidas na Etapa 3

- 2026-12-11 (pessoa: "pode iniciar", sobre as leituras apresentadas): **D12** as colunas de campos existem só a
  partir de `md` (D1: os cartões do celular não têm campos). **D13** o rodapé da tabela tem a criação e as somas por
  lista; por status, só as somas. **D14** a soma conta só as tarefas exibidas (filtros e arquivadas fora) e as
  subtarefas visíveis delas.

## Pendências da Etapa 3

- Com seis campos, 1366 px e a barra lateral aberta, as colunas novas ficam à direita e pedem rolagem da tabela (R3
  manda rolar dentro do contêiner; redimensionar e escolher colunas estão fora do escopo).
- Texto: sair do campo grava o rascunho; se a tarefa estiver esperando outra gravação (R6), o rascunho se perde sem
  aviso (mesmo padrão das outras células).
- Os campos continuam sem coluna no quadro e nos cartões do celular (D1); o painel segue com `FieldValues`.
- Neste computador, o E2E novo leva ~2 min (dois usuários, quatro campos e todas as edições); está com
  `test.setTimeout(240_000)`.
- No projeto `mobile`, "em 390 px nenhuma página rola" (loop de 12 páginas) passa dos 30 s em `next dev` frio, e o
  `beforeAll` do `responsive.spec` falhou uma vez numa etapa de checklist; as páginas, uma a uma, passam. Dois
  testes unitários (status "recusa do servidor" e `LabelPicker` "conflito") falharam uma vez na rodada paralela e
  passam isolados.

## Lições da Etapa 3

- A varredura `task-scope-scan` barra `subtasks:` (e outras relações) em arquivo novo de `src/server`: para tipar só
  o que a soma lê, usar `Pick<TaskRow, ...>` em vez de redeclarar a relação.
- O `Decimal` do Prisma (decimal.js) arredonda em 20 dígitos: somar `Decimal(18,4)` pede `Prisma.Decimal.clone({
  precision: 60 })` e `toFixed()` (sem notação científica).
- Scripts Python que reescrevem arquivos no Windows gravam CRLF e o `prettier --check` falha (o repositório é LF):
  abrir com `newline=""` ao ler e ao gravar.
- O `Checkbox` do projeto não aceita `ref`; a célula de caixa de seleção não devolve o foco (a linha não muda de
  grupo ao gravar um campo).
- Duas instâncias do mesmo formulário (tabela e celular): `id` único por `idSuffix`; nos E2E, localizar por papel
  (`getByRole`), nunca por `getByPlaceholder`, que acusa duas correspondências.
- O Vitest precisa do `cd` com a letra do drive maiúscula (`C:/...`), senão não acha o runner.

## Pendências da data de conclusão

- No preenchimento e na mudança de categoria, vale a entrada no status **atual**: quem passou de um concluído para
  outro (ou foi movido pela remoção de um status) antes desta entrega fica com a data dessa passagem.
- Os cartões do celular e do quadro mostram só o selo, sem a data (D9).

## Lições da data de conclusão

- Nome de espaço e de projeto no E2E é único no arquivo inteiro: repetido, o segundo teste falha no preparo ao
  rodar junto e passa isolado.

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
