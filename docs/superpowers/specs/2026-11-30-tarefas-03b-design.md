# Tarefa: Subprojeto 2, entrega 03b — dependências, etiquetas, campos personalizados, duplicar e lote

Status: aprovada pela pessoa em 2026-11-30 (desenho no brainstorming e o documento, com liberação para
implementar).
Briefing e estado: `docs/tarefas/03-tarefas.md` (requisitos R6, R7 e R10 do briefing). Critérios do prompt
desta entrega: **AC-11** e **AC-21**. Base: a entrega 03a (`docs/superpowers/specs/2026-11-24-tarefas-design.md`,
decisões D1 a D19), que continua valendo.

## Objetivo

Ligar tarefas por dependências sem ciclos, com efeito configurável sobre o andamento; classificar tarefas
com etiquetas e campos personalizados por projeto; e agilizar o trabalho com duplicação e edição em lote,
sempre com permissão, conflito e histórico como na 03a.

## Decisões da pessoa (2026-11-30)

1. Uma entrega só, em etapas, com uma migration e uma validação no Preview no fim.
2. A predecessora deixa de segurar a sucessora quando está concluída, cancelada ou arquivada.
3. Campos personalizados não têm marca "financeiro" nesta entrega (todos visíveis a quem vê a tarefa).
4. Valores de campo em tabela com coluna por tipo (não JSON).
5. Etapa 0 do briefing: Editar mexe em qualquer tarefa; Administrar também configura etiquetas e campos;
   campos por projeto, copiáveis de outro projeto sem valores nem histórico.

## Decisões de desenho

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D20 | Dependência | Tabela `task_dependency` com `predecessorId`, `successorId`, `kind` (`BLOCKS`: predecessora → sucessora; `RELATED`: sem direção nem efeito) e `effect` (`ALERT`, `BLOCK_START`, `BLOCK_FINISH`; nulo em `RELATED`), `version`, criador e data. Um par de tarefas tem no máximo uma dependência, em qualquer direção (o servidor confere os dois sentidos). As duas tarefas são do mesmo projeto e ativas na criação. Até 50 dependências por tarefa. | R6; um registro por relação mantém a regra simples. |
| D21 | Ciclos (AC-11) | Ao criar `BLOCKS`, o servidor trava o projeto (`lockProjectRow`, lição da 03a) e procura, por consulta recursiva, um caminho da sucessora até a predecessora pelas dependências `BLOCKS`, inclusive as que têm ponta arquivada (restaurar a tarefa nunca traz um ciclo de volta; ajuste da Etapa 5). Também recusa dependência entre uma tarefa e qualquer ancestral ou descendente dela (D1). A recusa traz o caminho com os números: "Criaria um ciclo: T-12 → T-15 → T-12". `RELATED` não forma ciclo. | AC-11 no servidor, dentro da transação que grava. |
| D22 | Pendência e efeito | Predecessora pendente = ativa e com status de categoria não iniciado ou em execução (decisão 2). `BLOCK_START`: a sucessora não muda para status fora de "não iniciado" enquanto houver predecessora pendente com esse efeito. `BLOCK_FINISH`: a sucessora não muda para "concluído". `ALERT` não impede. Recusa com os números pendentes ("Aguardando T-12 e T-15"). Vale para toda mudança de status da tarefa (detalhe, lote, convidado responsável). Cancelar e voltar a não iniciado nunca são impedidos, nem a troca entre status da mesma categoria (a tarefa não começa nem termina; ajuste da Etapa 5). Exceção de configuração (decisão de 2026-12-03): mudar a categoria de um status ou remover um status movendo as tarefas para outra categoria não confere dependências; é ação de administração e rara. | R6, seção 5.5 do prompt; cancelar é sempre uma saída. |
| D23 | Mostrar o que bloqueia | O detalhe mostra "Aguarda" (predecessoras) e "Libera" (sucessoras) e "Relacionadas", com efeito e status de cada uma; predecessora pendente com efeito impeditivo aparece no topo do detalhe como aviso. A lista de tarefas ganha o filtro "Aguardando dependência" e um ícone na linha. | "Indique o que está bloqueando cada entrega." |
| D24 | Impacto de datas | Ao mudar o vencimento de uma tarefa (formulário ou lote), o servidor calcula as sucessoras `BLOCKS` ativas cujo início é anterior ao novo vencimento. Se houver e a ação não vier com `confirmImpact`, responde `NEEDS_CONFIRMATION` com a lista (número, título, início); a tela mostra e pede confirmação. Nada é reagendado. | Seção 5.5: "não altere silenciosamente compromissos relacionados". |
| D25 | Etiquetas | Tabela `task_label` por projeto: nome (1 a 40, único por projeto sem diferenciar maiúsculas), cor (`StatusColor` da 03a, D8), posição, arquivada, `version`. Até 100 por projeto. Aplicação em `task_label_assignment` (tarefa × etiqueta, única). Etiqueta arquivada some da escolha e dos filtros, mas continua nas tarefas que a têm. Sem exclusão. | R7; mesma paleta e regras de ordem e conflito da 03a (D8, D10, D17). |
| D26 | Campos | Tabela `custom_field` por projeto: nome (1 a 60, único por projeto), tipo (`TEXT`, `NUMBER`, `DATE`, `SINGLE_SELECT`, `MULTI_SELECT`, `CHECKBOX`; não muda depois de criado), posição, ativo, `version`. Até 50 por projeto. Opções em `custom_field_option` (rótulo 1 a 60, posição, arquivada; até 100 por campo). Opção não é apagada: arquivar tira da escolha nova, e os valores que a usam continuam mostrando o rótulo com "(arquivada)". | Decisão 5; AC-21: mudar opções não altera valores gravados. |
| D27 | Valores | Tabela `task_field_value` (tarefa × campo, única) com uma coluna por tipo: `textValue` (até 1 000), `numberValue` (`Decimal(18,4)`), `dateValue` (só data), `booleanValue`, `optionIds` (lista de ids de opção; uma para seleção única). CHECK garante exatamente uma coluna preenchida; o tipo do campo é conferido no servidor (D35). Valor vazio = sem linha. O servidor valida tipo, limites e se a opção é do campo e não arquivada (valores antigos com opção arquivada são mantidos). Gravar valor sobe a `version` da tarefa. | Decisão 4; validação no banco e no servidor. |
| D28 | Campo inativo | Desativar um campo tira ele dos formulários e filtros; os valores ficam e aparecem só para leitura no detalhe ("campo inativo"). Reativar devolve o campo com os valores. | AC-21: desativar não altera valores. |
| D29 | Copiar campos (AC-21) | "Copiar de outro projeto" lista os campos ativos dos projetos em que a pessoa tem Administrar; copia nome, tipo e opções não arquivadas para o projeto atual, como campo novo (ids novos), sem valores e sem histórico. Nome repetido recebe sufixo " (2)". A auditoria registra a origem. | Decisão 5. |
| D30 | Duplicar | Diálogo mostra o que será copiado: título com " (cópia)", descrição, tipo, critérios, prioridade, lista, responsável, datas, estimativa, etiquetas, valores de campos ativos e checklist (itens desmarcados); opção "Incluir subtarefas" (desmarcada por padrão; copia a subárvore com as mesmas regras). Nunca copia histórico, dependências, colaboradores, bloqueio, arquivamento nem horas. Cópias nascem no primeiro status não iniciado, com número novo; subtarefa duplicada fica sob a mesma principal (limite de profundidade D1). Linha do tempo da cópia: "Duplicada de T-12". Exige Editar e principal ativa. | R10; seção 5 do prompt ("deixe explícito o que será copiado"). |
| D31 | Lote | Seleção de até 100 tarefas na lista; ações: status, responsável, prioridade, lista (só principais), incluir ou remover etiquetas, arquivar. Cada tarefa é processada na sua própria transação, com a `version` vista na tela, a permissão e as regras (D22, D4, D9, D15) conferidas por tarefa. Resposta: quantas mudaram e, para cada falha, número e motivo (sem permissão, conflito, aguardando dependência etc.). Lote não muda datas (evita D24 em massa). | R10: "permissão conferida por tarefa e resumo do que falhou". |
| D32 | Permissões | Ações novas na política: `task.dependencies` (criar e remover; Editar), `task.labels` (aplicar; Editar), `task.fields` (preencher valores; Editar), `task.duplicate` (Editar), `task.batch` (Editar; a permissão de cada ação continua conferida por tarefa) e `project.configureTasks` (já existe) para etiquetas e campos. Projeto arquivado e tarefa arquivada: só leitura (como na 03a). Responsável com Ver ou Comentar não mexe em dependências, etiquetas nem campos. | Decisão 5; mesma matriz da 03a (D3). |
| D33 | Conflito e histórico | `task_dependency`, `task_label`, `custom_field` e `custom_field_option` têm `version` (AC-20, D17). Aplicar etiqueta e gravar valor sobem a `version` da tarefa. Auditoria com antes e depois de: dependência criada e removida (nas duas tarefas), etiquetas aplicadas e removidas, valor de campo, duplicação, configurações de etiqueta e campo, cópia de campos. A linha do tempo mostra o nome do campo e o rótulo da opção do momento. | R8 e R9 do briefing. |
| D34 | Escopo | Toda leitura das tabelas novas passa pelo escopo do projeto (`visibleTasksWhere`/`getProjectAccess`); a varredura de escopo é estendida às tabelas novas. Sem acesso, as tarefas da outra ponta de uma dependência não existem para a pessoa (todas são do mesmo projeto, então isso só ocorre depois de revogação). | Critério 6 do briefing. |
| D35 | Integridade entre projetos | O banco não amarra que as duas tarefas de uma dependência, a etiqueta aplicada e o campo de um valor são do projeto da tarefa, nem que o tipo do valor bate com o do campo. O serviço confere isso na transação que grava e deriva o `projectId` da dependência das tarefas travadas, nunca da entrada. | Decisão da revisão das Etapas 2 e 3: tarefa, etiqueta e campo não trocam de projeto e o tipo do campo é fixo (sem corrida); mesmo padrão da 03a para status, lista e principal; a defesa no banco custaria colunas desnormalizadas e chaves compostas para pegar só erros do próprio serviço. |

## Requisitos

- **R1. Dependências (AC-11).** D20 a D24.
- **R2. Etiquetas.** D25, com filtro "etiqueta" (qualquer das escolhidas) na lista e etiquetas visíveis nas
  linhas.
- **R3. Campos personalizados (AC-21).** D26 a D29, com filtros na lista para campos de seleção única,
  seleção múltipla (contém a opção) e caixa de seleção.
- **R4. Duplicar.** D30.
- **R5. Lote.** D31.
- **R6. Permissões, conflito, histórico e escopo.** D32 a D34.
- **R7. Telas** (componentes do design system, Server Components por padrão, `<h1>` e metadados, estados de
  carregamento, vazio e erro, celular e dois temas, WCAG 2.2 AA):
  - detalhe da tarefa: seções Dependências (com adicionar, escolhendo a tarefa com busca por número ou
    título, o tipo e o efeito; e remover), Etiquetas (seleção múltipla com busca) e Campos (controle por
    tipo; inativos só leitura); aviso de dependência pendente; diálogo de impacto de datas; botão Duplicar
    com o diálogo de D30;
  - configurações do projeto: seções Etiquetas e Campos (criar, editar, opções, reordenar, arquivar ou
    desativar, copiar de outro projeto);
  - lista de tarefas: etiquetas nas linhas, filtros novos, ícone de "aguardando", caixas de seleção nas
    linhas e barra de ações em lote com o resumo do resultado.

## Restrições

- Migration nova e aditiva, criada localmente; aplicar em `eletra_hml` só na última etapa, com backup e
  aprovação (como na 03a).
- Toda Server Action valida com Zod, chama `requireUser` e autoriza pela política central, com o
  `projectId` vindo do registro pai. Nenhum código fora de `src/server/` importa o banco.
- Ciclos, limites e regras de dependência conferidos no servidor, na transação que grava, com as travas da
  03a (projeto → tarefa → organização; `FOR NO KEY UPDATE`/`FOR SHARE`).
- Telas com `SelectField`, `PersonField`, `Checkbox` e `RadioGroup` do design system (lição da revisão dos
  seletores: nada de Radix cru em formulário com action).

## Critérios de aceite (cada um coberto por teste)

1. **AC-11:** dependência circular direta, indireta e com ancestral é recusada com o caminho em números.
   Unitário do algoritmo, integração e E2E.
2. `BLOCK_START` e `BLOCK_FINISH` impedem a mudança de status com a lista das pendentes; concluir, cancelar
   ou arquivar a predecessora libera; `ALERT` só avisa. Integração (inclusive convidado responsável e lote).
3. Mudar o vencimento com sucessoras afetadas pede confirmação e não muda as sucessoras. Integração e
   contrato com a tela.
4. **AC-21:** copiar campos de outro projeto cria a definição sem valores nem histórico; arquivar opção e
   desativar campo mantêm valores e linha do tempo anteriores. Integração e E2E.
5. Valores de campo validados por tipo no servidor (tipo errado, opção de outro campo, opção arquivada nova
   e limites recusados). Unitário e integração.
6. Duplicar copia exatamente o que D30 lista (com e sem subtarefas) e nada além. Integração e E2E.
7. Lote com permissão e regra conferidas por tarefa e resumo das falhas. Integração e E2E.
8. Conflito (AC-20) para cada entidade nova com `version`. Integração.
9. Sem acesso ao projeto, nada das tabelas novas aparece (inclusive depois de revogar); varredura de escopo
   estendida. Integração.
10. Matriz da política com as ações novas (papel × nível × ação, projeto e tarefa arquivados). Unitário.
11. Toda action nova com entrada válida, inválida, sem permissão e contrato com a tela.
12. Loop completo verde, `npm run test:e2e` verde (telas novas no axe e na checagem de celular) e CI verde.
13. Migration aplicada em `eletra_hml` com backup registrado e fluxos validados pela pessoa no Preview.

## Fora do escopo

Gantt, calendário e reagendamento automático; campos financeiros; campos ou etiquetas da organização;
modelos de tarefa e de checklist; dependências entre projetos; mover tarefa entre projetos; lote de datas;
tempo real; exclusão definitiva; produção e PR para `main`.

## Plano (etapas)

1. Especificação (este documento) e plano detalhado em `docs/superpowers/plans/2026-11-30-tarefas-03b.md`.
2. Schema e migration local (tabelas, enums, CHECKs, índices). Revisão.
3. Política (ações novas) e escopo (leituras, varredura). Revisão junto com a etapa 2.
4. Etiquetas e campos: configuração, valores, filtros, cópia (AC-21).
5. Dependências: ciclos, impedimentos, impacto de datas (AC-11). Revisão do servidor das etapas 4 e 5.
6. Duplicar e lote. Revisão.
7. E2E, axe, checagem de celular e verificação completa. Revisão das telas.
8. Homologação: backup, `migrate deploy` em `eletra_hml` com aprovação, Preview e validação pela pessoa.
