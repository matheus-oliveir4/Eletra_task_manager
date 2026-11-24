# Tarefa: Subprojeto 2, entrega 03a — tarefas, subtarefas, checklists, status, listas e linha do tempo

Status: aprovada pela pessoa em 2026-11-24. Briefing e estado: `docs/tarefas/03-tarefas.md`. Critérios do prompt desta
entrega: AC-03, AC-06 e AC-20. A entrega 03b (dependências, etiquetas, campos personalizados, duplicar e
edição em lote; AC-11 e AC-21) terá especificação própria depois da validação desta.

## Objetivo

Dentro de cada projeto, registrar e acompanhar o trabalho em tarefas e subtarefas com responsável, prazos,
status configuráveis, prioridade, estimativa, checklist e bloqueio, com o andamento das subtarefas
consolidado na tarefa principal e uma linha do tempo confiável. Edições simultâneas nunca se perdem em
silêncio.

## Decisões da pessoa (2026-11-24)

Etapa 0 (todas as recomendadas):

1. Editar cria e altera qualquer tarefa; Administrar também configura status e listas (e, na 03b,
   etiquetas e campos). Responsável ou colaborador com Ver ou Comentar, inclusive convidado, muda status,
   bloqueio e checklist da própria tarefa.
2. Status por projeto, com o fluxo padrão e categoria funcional.
3. Dois níveis abaixo da tarefa (tarefa → subtarefa → sub-subtarefa).
4. Campos personalizados por projeto, copiáveis (entrega 03b).

No brainstorming: o subprojeto foi dividido em 03a e 03b; o identificador é um número da organização,
exibido como `T-1042`; o modelo de dados e as regras abaixo foram aprovados em conversa.

## Decisões de desenho (propostas nesta especificação, para aprovação)

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | Subtarefas | Uma tabela `task` com `parentId` e `depth` (0, 1 ou 2). Subtarefa tem os mesmos campos, status, permissões, linha do tempo e regra de conflito da tarefa. Fica sempre no projeto da principal. Não há mover entre principais nesta entrega. | Evita duplicar campos e regras; profundidade 2 não justifica estrutura de árvore genérica. |
| D2 | Identificador | `organization.taskSeq` incrementado com `UPDATE ... RETURNING` na transação que cria a tarefa; `task.number` único por organização; exibido como `T-<número>`. A URL do detalhe usa o número: `/projetos/[id]/tarefas/[numero]`; número de outro projeto responde 404. | Estável, legível e nunca reaproveitado, sem campo novo no projeto. |
| D3 | Permissões | Ações novas na política com alvo `{ permission, archived, taskArchived, involved }`, em que `involved` = ator é responsável ou colaborador. Tabela em "Permissões". | Decisão 1, no mesmo `can` dos projetos. |
| D4 | Quem pode ser responsável ou colaborador | Usuário ativo com acesso ao projeto (qualquer nível, inclusive convidado), conferido no servidor no momento da atribuição. Quem perder o acesso depois continua na tarefa e aparece como "sem acesso"; não recebe nada (já não vê o projeto). | Atribuir a quem não vê a tarefa não faz sentido; apagar a atribuição em silêncio esconderia o histórico. |
| D5 | Lista das subtarefas | Só tarefas principais têm `listId`; subtarefas acompanham a principal (`listId` nulo). O filtro de lista vale para as principais, e as subtarefas aparecem sob elas. | Uma única fonte para a localização (seção 3.2 do prompt: localização principal). |
| D6 | Status | Tabela `task_status` por projeto, com nome, cor, categoria e posição. Padrão: A fazer (não iniciado), Em andamento (em execução), Em revisão (em execução), Concluído (concluído), Cancelado (cancelado). Toda tarefa nova nasce no primeiro status não iniciado. Sempre existe pelo menos um status não iniciado (remover o último ou mudar a categoria dele é recusado). Nome único por projeto, sem diferenciar maiúsculas. | Decisão 2; categoria fixa sustenta atraso e contagens. |
| D7 | Remover status em uso | A remoção pede o status de destino; as tarefas (inclusive arquivadas) são movidas na mesma transação, com uma entrada de auditoria por tarefa movida e uma da remoção. A linha do status é apagada; o nome antigo fica nos instantâneos da auditoria. | Seção 5.4 do prompt; o histórico continua legível sem guardar status mortos. |
| D8 | Cores | Paleta fixa `StatusColor` (`NEUTRAL`, `PRIMARY`, `INFO`, `SUCCESS`, `WARNING`, `DANGER`, `LIME`), mapeada para os tokens existentes (`muted`, `primary`, `info`, `success`, `warning`, `destructive`, `brand-lime`). O status sempre mostra o nome junto da cor. | Design system sem hexadecimal solto; cor nunca é a única informação (WCAG). |
| D9 | Listas | Tabela `task_list` por projeto, com nome, posição e arquivamento. Padrão: "Geral". Arquivar lista exige que ela não tenha tarefas principais ativas (a tela mostra quantas e pede para mover ou arquivar) e que reste outra lista ativa. Nome único por projeto. | Seção 3.2; não deixar tarefa em lista arquivada. |
| D10 | Ordem | Listas, status e itens de checklist têm `position`. Reordenar envia a ordem esperada e a nova; se a ordem atual for diferente da esperada, `CONFLICT`. Tarefas não têm ordem manual nesta entrega: dentro de cada grupo, vencimento (sem data por último) e depois número. | Conflito sem `version` por linha; ordem manual de tarefas fica para as visualizações (subprojeto 5). |
| D11 | Bloqueio | Campos na própria tarefa: `blockedReason`, `blockedOwnerId` (quem resolve, com acesso ao projeto como em D4), `blockedAt`, `blockedById`. Um bloqueio ativo por vez. Desbloquear limpa os campos; a resolução (quem, quando, observação opcional) fica na auditoria e na linha do tempo. O status não muda. | Seção 5.4: bloqueio não apaga o estágio de execução. |
| D12 | Atraso | Calculado: `dueDate` anterior a hoje no fuso da organização (`organization.timezone`) e categoria do status diferente de concluído e cancelado. Nunca gravado. | Seção 5.4. |
| D13 | Andamento consolidado | Na principal: quantidade de descendentes por categoria, atrasados, bloqueados e soma da estimativa (total e concluída), calculados na leitura. A principal nunca é concluída automaticamente. Canceladas contam à parte. | AC-03; seção 5.2. |
| D14 | Checklist | Itens com texto, feito, posição e `version`, em qualquer tarefa ou subtarefa. Converter item em subtarefa: só em tarefa com `depth` < 2; cria a subtarefa com o texto como título e remove o item, na mesma transação; a linha do tempo da principal registra a conversão com o número da nova subtarefa. | Seção 5.3; o limite da decisão 3 vale também aqui. |
| D15 | Arquivar tarefa | Exige Editar. Arquivar a principal arquiva junto os descendentes ainda ativos, com o mesmo `archivedAt`. Restaurar a principal restaura os descendentes com esse mesmo `archivedAt` (os arquivados antes continuam arquivados). Restaurar uma subtarefa cuja principal está arquivada é recusado com explicação. Tarefa arquivada é só leitura, exceto restaurar. Sem exclusão definitiva. | Reversível e previsível; não ressuscita o que foi arquivado de propósito. |
| D16 | Linha do tempo | Construída a partir de `audit_log`. Tudo o que muda uma tarefa (dados, atribuição, colaboradores, status, bloqueio, checklist, arquivamento, conversão) é auditado com `entityType = "task"` e `entityId` = id da tarefa, com antes e depois. A tela mostra as 100 entradas mais recentes com autor, quando e o que mudou (descrição e critérios aparecem como "alterado", sem diff). Instantâneos guardam id e nome de status e lista. | Seção 14 do prompt sem tabela nova; o índice `(entityType, entityId, createdAt)` já existe. |
| D17 | Conflito | `task`, `checklist_item`, `task_status` e `task_list` têm `version` e usam `updateMany` com `{ id, version }`. O conflito de item de checklist responde com a última mudança da tarefa (D16 registra a checklist na tarefa). Reordenação conforme D10. | AC-20 com o `conflictError` existente. |
| D18 | Projetos existentes e novos | A migration insere, para cada projeto sem status, os 5 status padrão e a lista "Geral" (`INSERT ... SELECT ... WHERE NOT EXISTS`). `createProject` passa a criá-los na mesma transação do projeto. | Restrição do briefing; `eletra_hml` já tem projetos. |
| D19 | Atualização para outros integrantes (AC-06) | Páginas de tarefa dinâmicas, sem cache; cada action chama `revalidatePath` do projeto. Quem já está com a página aberta vê a mudança ao recarregar ou navegar. | Tempo real está fora do escopo. |

## Requisitos

- **R1. Tarefa.** Campos: número, título (1 a 200 caracteres), descrição (até 10 000), tipo (`ACTIVITY`
  atividade, `FIX` correção, `DELIVERABLE` entrega), critérios de aceite (até 5 000), criador, responsável
  opcional, colaboradores, status, prioridade (Baixa, Média, Alta, Crítica; padrão Média), início e
  vencimento (só data; vencimento ≥ início), estimativa em minutos (0 a 99 999 horas, exibida em horas com
  até duas casas), lista (D5), bloqueio (D11), arquivamento (D15), `version`.
- **R2. Subtarefas (AC-03).** D1, D13, D14. Criar subtarefa exige principal ativa com `depth` < 2.
- **R3. Listas e status.** D6 a D10, configurados por quem tem Administrar.
- **R4. Atribuição.** D4. Colaboradores sem repetição e sem incluir o responsável.
- **R5. Escopo (AC-02 estendido).** Toda leitura de tarefa, status, lista ou item passa por
  `visibleTasksWhere(actor)` ou `getTaskAccess(actor, ...)`, que se apoiam em `visibleProjectsWhere` e
  `getProjectAccess`. Sem acesso: 404, fora da lista e da busca, actions com `NOT_FOUND`.
- **R6. Concorrência (AC-20).** D17 e D10.
- **R7. Auditoria e linha do tempo.** D16. Ações: `task.create`, `task.update`, `task.assign`,
  `task.collaborators`, `task.status`, `task.block`, `task.unblock`, `task.checklist.add`,
  `task.checklist.update`, `task.checklist.toggle`, `task.checklist.remove`, `task.checklist.reorder`,
  `task.checklist.convert`, `task.archive`, `task.restore`; `taskStatus.create`, `taskStatus.update`,
  `taskStatus.remove`, `taskStatus.reorder`; `taskList.create`, `taskList.update`, `taskList.archive`,
  `taskList.restore`, `taskList.reorder`.
- **R8. Telas.** Server Components por padrão, `frontend-design`, mobile-first, temas claro e escuro, WCAG
  2.2 AA, `<h1>` e metadados por página, estados de carregamento, vazio e erro:
  - `/projetos/[id]/tarefas`: agrupamento por lista ou por status; subtarefas expansíveis; busca por
    título, número (`T-12`, `#12` ou `12`) e descrição; filtros por lista, responsável (inclusive "sem
    responsável" e "eu"), status, prioridade, vencimento (de/até), bloqueadas, atrasadas e arquivadas;
    criação rápida (título e lista); até 200 tarefas principais, com aviso para refinar os filtros; tabela
    no desktop e cartões no celular;
  - `/projetos/[id]/tarefas/nova`: formulário completo (também para subtarefa, com `?pai=<numero>`);
  - `/projetos/[id]/tarefas/[numero]`: cabeçalho (número, título, status, prioridade, responsável, faixa de
    arquivada ou de projeto arquivado), dados (editar), colaboradores, bloqueio, subtarefas com o
    consolidado, checklist e linha do tempo; trilha até a principal quando for subtarefa; `not-found`
    próprio;
  - `/projetos/[id]/configuracoes`: seções novas Status e Listas (Administrar);
  - visão geral do projeto: cartão Tarefas com contagens por categoria, atrasadas e bloqueadas, e link
    para a lista;
  - o menu não muda (tarefas ficam dentro do projeto).

## Permissões

`src/server/authz/policy.ts` ganha `TaskAction` e `TaskTarget = { permission, archived, taskArchived,
involved }` (`permission` sempre de `getProjectAccess`; `archived` = projeto arquivado).

| Ação | Regra | Projeto arquivado | Tarefa arquivada |
|---|---|---|---|
| `task.view` | Ver | sim | sim |
| `task.create` (inclui subtarefa e criação rápida) | Editar | não | não (na principal) |
| `task.update` (dados, lista, responsável, colaboradores) | Editar | não | não |
| `task.progress` (status, bloquear, desbloquear, marcar item) | Editar, ou Ver com `involved` | não | não |
| `task.checklist` (criar, editar, remover, reordenar itens) | Editar | não | não |
| `task.convertItem` | Editar | não | não |
| `task.archive` | Editar | não | não |
| `task.restore` | Editar | não | sim |
| `project.configureTasks` (status e listas) | Administrar | não | — |

O teto do convidado (Comentar) já vem de `resolveProjectPermission`; com a regra acima, convidado só
altera tarefas em que está envolvido, e só pelo `task.progress`.

## Arquitetura

### Dados (migration aditiva `tarefas_nucleo`)

Enums novos: `TaskType` (`ACTIVITY`, `FIX`, `DELIVERABLE`), `StatusCategory` (`NOT_STARTED`,
`IN_PROGRESS`, `DONE`, `CANCELED`), `StatusColor` (D8). A prioridade reutiliza o enum `ProjectPriority`.

| Modelo | Campos principais | Restrições |
|---|---|---|
| `Organization` | + `taskSeq Int @default(0)` | — |
| `TaskStatus` | `organizationId`, `projectId`, `name`, `nameKey`, `color`, `category`, `position`, `version`, datas | único `(projectId, nameKey)`; índice `(projectId, position)` |
| `TaskList` | `organizationId`, `projectId`, `name`, `nameKey`, `position`, `archivedAt?`, `archivedById?`, `version`, `createdById`, datas | único `(projectId, nameKey)` |
| `Task` | `organizationId`, `projectId`, `number`, `parentId?`, `depth`, `listId?`, `title`, `description?`, `type`, `acceptanceCriteria?`, `statusId`, `priority`, `assigneeId?`, `startDate?` e `dueDate?` (`@db.Date`), `estimateMinutes?`, `blockedReason?`, `blockedOwnerId?`, `blockedAt?`, `blockedById?`, `archivedAt?`, `archivedById?`, `version`, `createdById`, datas | único `(organizationId, number)`; índices `(projectId, archivedAt)`, `parentId`, `assigneeId`, `statusId`, `listId`; CHECKs `task_depth` (0 a 2), `task_due_after_start`, `task_list_root` (`listId` não nulo ⇔ `parentId` nulo), `task_block_fields` (motivo, aberto em e por juntos) |
| `TaskCollaborator` | `organizationId`, `taskId`, `userId`, `addedById`, `createdAt` | único `(taskId, userId)`; índice `userId` |
| `ChecklistItem` | `organizationId`, `taskId`, `text` (1 a 500), `done`, `position`, `version`, `createdById`, datas | índice `(taskId, position)` |

Relações com `onDelete: Restrict`, exceto `TaskCollaborator` e `ChecklistItem`, que são removidos
fisicamente pela aplicação (a remoção fica na auditoria). Integridade entre tabelas (status, lista, pai e
item do mesmo projeto da tarefa) é conferida na aplicação, como na Tarefa 02. A migration também traz o
`INSERT` dos padrões (D18), revisado antes do commit.

### Acesso e escopo

`src/server/authz/task-access.ts` (`server-only`):

- `visibleTasksWhere(actor)` → `{ organizationId, project: visibleProjectsWhere(actor) }`;
- `getTaskAccess(actor, projectId, number)` e `getTaskAccessById(actor, taskId)` → `{ task, project,
  permission, involved }` ou `NOT_FOUND`;
- `projectMembersWhere(projectId)` → `Prisma.UserWhereInput` dos usuários ativos com acesso ao projeto (a
  mesma regra de `visibleProjectsWhere`, vista do lado do usuário), usado em D4 e para marcar "sem
  acesso"; teste de integração garante que as duas regras concordam.

A varredura `project-scope-scan.test.ts` passa a recusar acesso direto a `task`, `taskStatus`, `taskList`,
`taskCollaborator` e `checklistItem` fora da lista revisada.

### Camadas (padrão da Fundação)

`src/lib/tasks.ts` (rótulos, `formatTaskNumber`, `parseTaskNumber`, `isOverdue`, `summarizeProgress`,
puros) e `src/lib/validation/tasks.ts` (Zod) → `src/server/tasks/` (`queries.ts`, `mutations.ts`,
`checklist.ts`, `workflow.ts` para status e listas, `timeline.ts`, `snapshot.ts`, `actions.ts`) → telas em
`src/app/(app)/projetos/[id]/tarefas/` e componentes em `src/components/tasks/`. Cada action segue
`requireUser` → Zod → serviço (`getTaskAccess`, `authorize`, transação, `updateMany` com `version`,
`recordAudit`) → `revalidatePath` → `FormState`.

## Tratamento de erros

`DomainError` com `NOT_FOUND` (sem acesso ou número de outro projeto), `FORBIDDEN` (nível insuficiente ou
não envolvido), `CONFLICT` (versão ou ordem, com quem alterou e quando), `DUPLICATE` (nome de status ou
lista) e `INVALID_STATE` (projeto ou tarefa arquivada, profundidade máxima, último status não iniciado,
última lista ativa, lista com tarefas ativas, pessoa sem acesso ao projeto, subtarefa com principal
arquivada). As mensagens são compreensíveis e não expõem detalhes internos.

## Testes

- **Unitários:** matriz de `can` para as ações de tarefa (papel × nível × `involved` × projeto arquivado ×
  tarefa arquivada); `isOverdue` (fuso, virada do dia, categorias); `summarizeProgress`;
  `parseTaskNumber`; validações Zod; componentes de formulário, checklist e diálogos.
- **Integração** (`eletra_test`): numeração concorrente sem repetição; escopo e 404 (sem acesso, revogado,
  número de outro projeto); `projectMembersWhere` igual a `visibleProjectsWhere`; cada action com entrada
  válida, inválida e sem permissão, inclusive convidado envolvido e não envolvido; profundidade e
  conversão de item; consolidado (AC-03); remoção de status com destino; arquivar lista; arquivar e
  restaurar em cascata (D15); conflito de versão em tarefa, item, status e lista e de ordem (AC-20);
  auditoria e linha do tempo; padrões na criação de projeto e o `INSERT` da migration em projetos
  existentes.
- **Contrato tela-servidor:** os formulários enviam os nomes de campo que os schemas Zod esperam.
- **E2E:** AC-03 (gestor divide uma tarefa em subtarefas para duas pessoas; consolidado na principal),
  AC-06 (o responsável muda o status da subtarefa; outro integrante vê na lista, no detalhe e no cartão da
  visão geral), AC-20 (duas abas editam a mesma tarefa; a segunda recebe o conflito com autor e horário).
  Axe nos dois temas e checagem de rolagem no celular para as telas novas.

## Fora do escopo

Entrega 03b: dependências, etiquetas, campos personalizados, duplicar e edição em lote. Também fora:
sprints e backlog; comentários, anexos, acompanhantes e notificações; Kanban, calendário, Gantt, "Meu
trabalho", horas e indicadores; modelos de tarefa e de checklist; ordem manual de tarefas; mover tarefa
entre projetos ou entre principais; tempo real; exclusão definitiva; produção e PR para `main`.
