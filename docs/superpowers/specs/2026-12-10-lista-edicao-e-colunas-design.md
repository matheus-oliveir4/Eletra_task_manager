# Tarefa: edição na lista e colunas de campos

Pedido pela pessoa em 2026-12-10, depois de concluída a Tarefa 04. É a parte da "Fase 2" do plano
`docs/superpowers/plans/2026-12-01-layout-produtividade.md` que não muda o schema (itens 1 a 3), com a edição de
status e responsável que o README dos protótipos já previa. **Aprovada pela pessoa em 2026-12-10, com as recomendações de D1 a D3.** Estado
em `docs/tarefas/05-lista-edicao-e-colunas.md`.

## Objetivo

Mudar status, responsável, prioridade, vencimento, etiquetas e campos personalizados sem abrir a tarefa, ver os campos do
projeto como colunas da lista, com soma, e criar uma coluna sem sair da tela.

## Referências de design

- `docs/design/prototipos/sprint-lista-quadro.html` (marcadores 5 a 8 e 12) e capturas `01`, `07`, `09`.
- `AGENTS.md`, regras L4, L6 e L9; `docs/design/layout.md`; `docs/design/README.md` (tokens).
- Componentes existentes: `SelectField`, `PersonField`, `Popover`, `Checkbox`, `Dialog`, `DateImpactDialog`,
  `FIELD_TYPE_ICONS`, `StatusBadge`, `ProjectPriorityBadge`. Sem controle nativo de seleção.

## Requisitos

### R1. Edição na célula (tabela, a partir de `md`)

- A célula é um botão com nome acessível ("Status de T-101: A fazer"). Clique, Enter ou Espaço abrem o controle
  do tipo. Escolher (seleção) ou Enter e sair do campo (texto, número, data) gravam; Esc cancela. O foco volta à
  célula, mesmo que a linha mude de grupo.
- Quem não pode editar vê o valor como hoje, sem botão.
- Vale para tarefas e subtarefas. Densidades de 40 e 32 px continuam com uma linha por tarefa.
- Toda escrita envia a `version`. Sucesso e recusa avisam pelo `sonner`; em conflito a lista é recarregada
  (mesmo padrão do quadro).

| Célula | Controle | Quem edita (regra que já existe) | Action |
|---|---|---|---|
| Status | seleção | `task.progress` (editor ou envolvido) | `changeTaskStatusAction` |
| Responsável | pessoa, com busca | `task.update` | `assignTaskAction` |
| Prioridade | seleção | `task.update` | **nova** |
| Vencimento | data | `task.update` | **nova** |
| Etiquetas (ao lado do título) | busca, caixas de seleção e "Aplicar etiquetas" | `task.labels` | `setTaskLabelsAction` |
| Campo personalizado | pelo tipo | `task.fields` | `setTaskFieldValueAction` |

- Texto e seleção múltipla abrem num `Popover` (o protótipo edita dentro da célula; aqui o texto aceita várias
  linhas e a lista de opções quebraria a linha única da L4). Caixa de seleção marca direto na célula.
- Cabeçalhos com ícone e responsável com avatar de iniciais, como no protótipo.
- Etiquetas continuam na célula da tarefa, ao lado do título (L4), sem coluna própria. Clicar nelas abre a
  mesma escolha do painel; sem etiqueta, um botão discreto com ícone no mesmo lugar. Sem permissão, ou sem
  nenhuma etiqueta ativa no projeto e nenhuma na tarefa, nada muda.

### R2. Prioridade e vencimento

- Duas actions novas, cada uma mudando só o seu campo, com Zod, permissão `task.update`, `version` e auditoria
  `task.update`.
- Vencimento mantém as regras atuais: não pode ser anterior ao início e, se passar do início de tarefas que
  aguardam esta (D24), pede confirmação no `DateImpactDialog`.
- No painel e na página da tarefa, os dois passam a ser editados no lugar, em Detalhes.

### R3. Colunas de campos personalizados

- Uma coluna por campo **ativo** do projeto, na ordem de `position`, depois de Vencimento. Valores só das
  tarefas exibidas, incluídos na consulta da lista (`listTasks`).
- Exibição como no protótipo: número alinhado à direita (`tabular-nums`), seleção em chips, vazio "—".
- Soma por grupo em cada coluna de número ("Σ 26"), calculada no servidor com `Decimal`, contando as tarefas do
  grupo e todas as subtarefas delas, abertas ou recolhidas (como no protótipo).
- A tabela rola na horizontal dentro do próprio contêiner, com a coluna Tarefa fixa.

### R4. "+" no fim do cabeçalho

- Visível só para quem tem `project.configureTasks` (administrar o projeto).
- Abre o diálogo "Nova coluna" da captura `09`: nome, tipo (seis botões com ícone), opções uma por linha nos
  tipos de seleção, "Cancelar" e "Criar coluna". Usa `createFieldAction`, com os limites e erros atuais.
- Renomear, desativar e reordenar continuam em Configurações.

### R5. Conclusão com subtarefas (acrescentado em 2026-12-11, a pedido da pessoa)

- Uma tarefa não é concluída enquanto houver subtarefa, de qualquer nível, não iniciada ou em execução.
  Cancelada e arquivada não seguram (como a predecessora, D22). Cancelar a principal não exige nada.
- Com a principal concluída, recusa-se reabrir, criar, converter, duplicar ou restaurar trabalho em aberto sob
  ela: é preciso reabrir a principal antes.
- No lote, ao concluir, as subtarefas marcadas são aplicadas antes da principal.
- Dados anteriores à regra não mudam. Remover um status ou mudar a categoria dele nas configurações não passa
  pela conferência.

### R6. Um campo por vez na mesma tarefa (idem)

- Enquanto um campo da tarefa grava, os outros campos editáveis dela, na linha e no painel, esperam: a versão
  nova só chega à tela quando a gravação termina.

### R7. Data de conclusão (acrescentado em 2026-12-11, a pedido da pessoa)

- A tarefa guarda quando foi concluída (`completedAt`): gravada ao entrar num status de categoria concluído,
  mantida ao passar de um concluído para outro e apagada ao sair. Ninguém digita.
- Vale para a mudança de status (célula, painel, quadro e lote) e para a remoção de um status. Quando a categoria de
  um status vira concluído nas configurações, cada tarefa dele recebe a data em que entrou nesse status, pelo
  histórico (sem histórico, a data de criação); quando deixa de ser, a data é apagada.
- Tarefas já concluídas são preenchidas pela migration com a mesma regra.
- "Concluída com atraso": o dia da conclusão, no fuso da organização, é depois do vencimento. No próprio dia é no
  prazo; sem vencimento não há atraso.
- Lista: coluna "Conclusão" depois de Vencimento. Painel e página: linha "Conclusão" depois de Vencimento, só quando
  há data. Selo onde hoje aparece "Atrasada": lista, subtarefas do detalhe, quadro, cartões do celular e tarefa.

## Restrições

- Só as duas actions de R2 são novas. Só R7 muda o schema (coluna anulável `task.completedAt`); o resto não tem
  migration.
- Autorização pela política central; a tela só esconde o que o servidor já recusaria.
- Tokens e componentes do projeto; textos em português; WCAG 2.2 AA.
- A busca, os filtros, o painel, o lote e o quadro continuam como estão.

## Critérios de aceite

1. Cada célula da tabela de R1 (e as etiquetas) grava e persiste após recarregar, pelo mouse e pelo teclado (E2E); Esc não grava
   (unitário).
2. Sem permissão não há botão de edição, e a action recusa (integração): editor, envolvido sem edição,
   visualizador, projeto e tarefa arquivados.
3. Actions de prioridade e vencimento: integração com entrada válida, inválida, sem permissão, conflito de
   `version`, data anterior ao início e confirmação de impacto.
4. Colunas e somas conferem para os seis tipos, com subtarefas e filtros (unitário e integração).
5. "+" cria a coluna e ela aparece sem recarregar a página; não aparece para quem não administra (E2E).
6. 1366×768 e 390×844 sem rolagem horizontal da página, nas duas densidades; axe nos temas claro e escuro.
7. Capturas comparadas com `01`, `07` e `09`, desktop e celular, claro e escuro.
8. R5: integração para cada caminho (status, criação, conversão, duplicação, restauração, lote e disputa entre
   concluir e reabrir) e E2E pela lista.
9. R6: unitário na linha e no painel, e E2E com duas edições seguidas da mesma tarefa.
10. R7: integração para cada caminho que grava ou apaga a data (status, lote, remoção de status, mudança de
    categoria) e para o preenchimento da migration; unitário da regra de atraso, da coluna e do selo; E2E de uma
    tarefa vencida concluída pela lista.

## Fora do escopo

Arrastar entre sprints, sprints na barra lateral, agrupar por responsável ou prioridade, barra de progresso,
ordenar pelo cabeçalho, escolher/ordenar/redimensionar colunas por usuário, datas e meta da sprint, e os
acabamentos anotados na Tarefa 04.

## Plano

Uma etapa por sessão, sem subagentes, TDD, com verificação completa e validação no Preview ao fim de cada uma.

1. Status e responsável na célula, ícones e avatar (R1).
2. Prioridade e vencimento (actions novas, célula e painel, R2) e etiquetas na linha (R1).
3. Colunas de campos com edição e soma (R3).
4. Diálogo "Nova coluna" (R4) e fechamento.

A data de conclusão (R7) entra antes da Etapa 3.

## Decisões da pessoa (2026-12-10)

- **D1. Celular.** Os cartões (L9) seguem só para leitura, sem os campos; edita-se pelo painel, que ocupa a
  tela inteira.
- **D2. Painel.** Status e responsável gravam ao escolher, como no protótipo, sem "Mudar status" e "Atribuir"
  (Etapa 1).
- **D3. Rodapé do grupo.** "+ Nova tarefa" vira uma linha da própria tabela, ao lado das somas (Etapa 3).
- **D4. Etiquetas.** Editáveis na linha, ao lado do título, na Etapa 2 junto com prioridade e vencimento.
- **D5. Conclusão (2026-12-11).** Tarefa com subtarefa em aberto não é concluída (R5).
- **D6. Caminho inverso (2026-12-11).** Em tarefa concluída, reabrir ou criar subtarefa é recusado, em vez de
  reabrir a principal sozinha ou deixar passar (R5).
- **D7. Gravações seguidas (2026-12-11).** Corrigidas junto: os outros campos da tarefa esperam (R6).
- **D8. Data de conclusão (2026-12-11).** Campo na tarefa, em vez de calcular pelo histórico (R7).
- **D9. Onde aparece (2026-12-11).** Selo em todos os lugares de "Atrasada"; coluna na lista e data na tarefa.
- **D10. Categoria do status (2026-12-11).** Virar concluído usa a data em que a tarefa entrou no status.
- **D11. Já concluídas (2026-12-11).** Preenchidas pelo histórico.
