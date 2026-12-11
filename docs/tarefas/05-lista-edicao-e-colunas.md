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

- 2026-12-11: **Validado pela pessoa no Preview ("tudo ok")**: Etapa 2, R5, R6 e R7 (data de conclusão).
  Etapas 1 e 2 e R5 a R7 concluídas; o detalhe delas está em `05-lista-edicao-e-colunas-historico.md`. O que a
  Etapa 3 reaproveita:
  - Lista: `cell-editors.tsx` (`StatusCell`, `AssigneeCell`, `PriorityCell`, `DueDateCell`, `LabelsCell`),
    `ListEditingProvider` (`list-editing.tsx`, devolve o foco mesmo quando a linha muda de grupo), `date-draft.ts`,
    `useToastAction`, `blockTypeahead`, `PersonCommand`.
  - Servidor: cada linha traz `can: { progress, update, labels }` (política central); `patchTask` grava um campo
    com `version`; R6 em `task-saving.ts` (os outros campos da tarefa esperam). R5 em `mutations.ts`.
  - Linha e detalhe têm `completedOn` e `completedLate`; as consultas usam `organizationCalendar` (hoje e fuso).
  - Migrations da tarefa: só `20261211155532_data_de_conclusao`, aplicada em `eletra_hml`.
  - Consulta de tarefa só nos arquivos da lista de `task-scope-scan`; cada E2E com matrícula e nomes próprios.
- **Próximo passo (próxima sessão):** Etapa 3 (colunas de campos personalizados com edição e soma, R3 e D3).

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
