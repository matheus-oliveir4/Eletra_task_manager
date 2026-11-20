# Tarefa: Subprojeto 1 — equipes, espaços, projetos, compartilhamento e arquivamento

Status: aprovada pela pessoa em 2026-11-20. Briefing e estado: `docs/tarefas/02-projetos-e-acesso.md`.
Critérios do prompt: AC-01, AC-02 e AC-19.

## Objetivo

Entregar o primeiro módulo de uso real. Master e adm organizam o trabalho em espaços e equipes. Integrantes
criam projetos e os compartilham com pessoas e equipes em níveis de acesso. Só quem tem acesso encontra e
abre o projeto. Projetos são arquivados e restaurados sem perder histórico.

## Decisões da Etapa 0 (2026-11-20, todas as recomendadas)

1. Master e adm criam espaços. Qualquer integrante (`MEMBER`, `ADMIN`, `MASTER`) cria projeto num espaço
   ativo e vira o gestor. Convidado (`GUEST`) nunca cria.
2. O acesso é concedido só no projeto, a pessoas e equipes, com nível Ver/Comentar/Editar/Administrar e o
   sinalizador Financeiro. Vale o maior nível recebido. O espaço só organiza. Master e adm têm Administrar
   (com Financeiro) em todos os projetos.
3. O acesso é imediato. O compartilhamento fica ativo ou revogado, com histórico.
4. Campos do projeto: nome, descrição, objetivo, escopo, gestor, início e término previstos, prioridade,
   situação e pasta opcional. Entregas, marcos e orçamento ficam para o subprojeto 5.

## Decisões de desenho (propostas nesta especificação, para aprovação)

| # | Tema | Decisão | Motivo |
|---|---|---|---|
| D1 | O que cada nível faz neste subprojeto | Ver: abrir e consultar. Comentar: igual a Ver por enquanto (os comentários chegam no subprojeto 4). Editar: alterar os dados do projeto (nome, descrição, objetivo, escopo, datas, prioridade, situação, pasta). Administrar: tudo isso e mais trocar o gestor, compartilhar, mudar nível, revogar, arquivar e restaurar. | AC-01 exige que o nível limite as ações. Separar dados de acesso é o padrão do mercado. |
| D2 | Acesso do gestor | O gestor tem Administrar com Financeiro de forma implícita, pelo campo `managerId`, sem linha de compartilhamento. | Evita uma linha que poderia ser revogada e deixar o projeto sem gestor. |
| D3 | Troca de gestor | O novo gestor precisa estar ativo e não pode ser convidado. O gestor anterior recebe automaticamente um compartilhamento individual Administrar com Financeiro (auditado), para não perder o acesso sem aviso; se já tiver um compartilhamento individual ativo menor, ele é elevado (nunca rebaixado). Convidado anterior recebe só Comentar sem Financeiro (D4); master ou adm anterior não recebe linha. Quem administra pode revogá-lo depois. (Refinado em 2026-11-20, após a revisão da Etapa 5.) | Perder o acesso em silêncio é pior que um acesso a mais, visível e revogável. |
| D4 | Teto do convidado | Na hora do cálculo, o convidado fica limitado a Comentar, sem Financeiro e sem acesso por equipe, mesmo que o banco tenha algo maior (por exemplo, alguém rebaixado a convidado depois). No compartilhamento, pedir mais para um convidado é erro de validação. | Defesa em profundidade: a regra vale mesmo com dados antigos. |
| D5 | Quem concede Financeiro | Só quem tem Financeiro no projeto pode conceder ou retirar esse sinalizador. | Ninguém concede o que não tem. |
| D6 | Projeto arquivado | Só leitura para todos: nada se altera, exceto restaurar e **revogar** compartilhamento. | Revogar só reduz acesso; bloquear isso num projeto arquivado seria um risco de segurança. |
| D7 | Espaço arquivado | Some da escolha de espaço ao criar projeto e não aceita projetos novos nem pastas novas. Os projetos dele continuam acessíveis e editáveis normalmente. | O espaço só organiza (decisão 2). |
| D8 | Equipe desativada | Os compartilhamentos com ela continuam ativos, mas deixam de dar acesso enquanto ela estiver desativada. Ao reativar, o acesso volta. A lista de compartilhamento do projeto mostra "equipe desativada". | Desativar é reversível e não deve apagar configuração. |
| D9 | Saída da equipe | Remover um integrante apaga a linha de vínculo e registra a remoção na auditoria. A autoria fica nos campos `createdById` e na auditoria. | "Sair da equipe não apaga autoria" (R1), sem guardar vínculos inativos. |
| D10 | Pastas | Master e adm criam e renomeiam pastas num espaço. Excluir pasta não entra (YAGNI). Ao trocar o espaço de um projeto, a pasta precisa ser do novo espaço. | Menor escopo que atende R2. |
| D11 | Quem aparece nos seletores | Na tela de compartilhamento (só quem administra o projeto), aparecem os usuários ativos e pendentes e as equipes ativas da organização. Os filtros de espaço da lista mostram só espaços que têm algum projeto visível para a pessoa. | Integrante precisa achar pessoas para compartilhar; convidado nunca administra (D4), então nunca vê o diretório. Filtro não revela espaços alheios. |
| D12 | Alvo do compartilhamento | Pessoa pendente ou ativa (ganha acesso quando ativar) ou equipe ativa. Não se compartilha com o próprio gestor. Já existindo compartilhamento ativo com o mesmo alvo, a ação devolve "já compartilhado; mude o nível". Compartilhar de novo depois de revogar cria uma linha nova. | Histórico simples e sem duplicidade de acesso ativo. |
| D13 | 404 ou 403 | Sem nenhum acesso: 404 (página `notFound()`, actions com `NOT_FOUND`). Com acesso, mas nível insuficiente: tela "sem permissão" e `FORBIDDEN` nas actions. | AC-02 proíbe revelar a existência. Quem já vê o projeto sabe que ele existe. |
| D14 | Histórico na tela | Fica na auditoria. A tela mostra os compartilhamentos revogados (quem, quando, por quem), mas não há linha do tempo do projeto neste subprojeto. | R7 pede auditoria. Linha do tempo fica para depois. |

## Requisitos

- **R1. Equipes.** Master e adm criam, editam (nome e descrição), desativam e reativam equipes e adicionam
  ou removem integrantes. Uma pessoa pode estar em várias equipes. Convidado e pessoa desativada não entram
  (D9 para saída). Nome único por organização, sem diferenciar maiúsculas.
- **R2. Espaços e pastas.** Master e adm criam, editam (nome e descrição), arquivam e restauram espaços, e
  criam e renomeiam pastas (D7, D10). Nome de espaço único por organização. Nome de pasta único por espaço.
- **R3. Projetos.** Campos da decisão 4. Situação: Planejado, Em andamento, Pausado e Concluído (padrão
  Planejado). Prioridade: Baixa, Média, Alta e Crítica (padrão Média). O término previsto não pode ser
  anterior ao início. O arquivamento é separado da situação. Criação conforme a decisão 1. Edição com
  `version` (R5 da Fundação). Troca de gestor conforme D3.
- **R4. Compartilhamento.** Conforme as decisões 2 e 3 e D4, D5, D6, D8 e D12. Mudar nível e revogar ficam
  na auditoria. O acesso é calculado a cada requisição, sem cache entre requisições.
- **R5. Escopo de leitura (AC-02).** Toda leitura de projeto passa por `visibleProjectsWhere(actor)` ou
  `getProjectAccess(actor, projectId)`, em `src/server/authz/project-access.ts`. Sem acesso: 404 (D13).
  Nenhum outro arquivo consulta `db.project` sem passar por elas (verificado por teste de varredura).
- **R6. Arquivamento (AC-19).** Arquivar e restaurar exigem Administrar. O arquivado sai da lista padrão
  (filtro "Arquivados"), fica só leitura (D6) e mantém compartilhamentos, gestor, campos e auditoria. Antes
  de arquivar, um diálogo explica o impacto e que a ação é reversível. Sem exclusão definitiva.
- **R7. Auditoria.** Na mesma transação, com antes e depois: equipes (`team.create`, `team.update`,
  `team.disable`, `team.enable`, `team.addMember`, `team.removeMember`), espaços (`space.create`,
  `space.update`, `space.archive`, `space.restore`), pastas (`folder.create`, `folder.rename`), projetos
  (`project.create`, `project.update`, `project.changeManager`, `project.archive`, `project.restore`) e
  compartilhamentos (`projectShare.create`, `projectShare.update`, `projectShare.revoke`).
- **R8. Telas.** Server Components por padrão, mobile-first, temas claro e escuro, WCAG 2.2 AA, `<h1>` e
  metadados por página, estados de carregamento, vazio e erro:
  - `/projetos`: lista (tabela no desktop, cartões no celular) com busca por nome e filtros de espaço,
    situação e arquivados;
  - `/projetos/novo`: formulário; a pasta depende do espaço escolhido;
  - `/projetos/[id]`: visão geral (dados, gestor, espaço e pasta, seu nível de acesso, faixa de arquivado);
  - `/projetos/[id]/configuracoes`: dados (Editar), gestor, compartilhamento e arquivamento (Administrar);
  - `/admin/equipes` e `/admin/equipes/[id]` (integrantes);
  - `/admin/espacos` e `/admin/espacos/[id]` (pastas);
  - menu: "Projetos" para todos; "Equipes" e "Espaços" para master e adm.

## Arquitetura

### Dados (migration aditiva `projetos_e_acesso`)

Enums novos: `ProjectStatus` (`PLANNED`, `IN_PROGRESS`, `PAUSED`, `DONE`), `ProjectPriority` (`LOW`,
`MEDIUM`, `HIGH`, `CRITICAL`), `PermissionLevel` (`VIEW`, `COMMENT`, `EDIT`, `ADMIN`) e `ShareStatus`
(`ACTIVE`, `REVOKED`).

| Modelo | Campos principais | Restrições |
|---|---|---|
| `Team` | `organizationId`, `name`, `nameKey`, `description?`, `disabledAt?`, `version`, `createdById`, datas | único `(organizationId, nameKey)`; `nameKey` = nome em minúsculas, gravado pelo servidor |
| `TeamMember` | `organizationId`, `teamId`, `userId`, `addedById`, `createdAt` | único `(teamId, userId)`; índice `userId` |
| `Space` | `organizationId`, `name`, `nameKey`, `description?`, `archivedAt?`, `archivedById?`, `version`, `createdById`, datas | único `(organizationId, nameKey)` |
| `ProjectFolder` | `organizationId`, `spaceId`, `name`, `nameKey`, `version`, `createdById`, datas | único `(spaceId, nameKey)` |
| `Project` | `organizationId`, `spaceId`, `folderId?`, `name`, `description?`, `objective?`, `scope?`, `managerId`, `plannedStart?` e `plannedEnd?` (`@db.Date`), `priority`, `status`, `archivedAt?`, `archivedById?`, `version`, `createdById`, datas | índices `(organizationId, archivedAt)`, `spaceId`, `managerId`; CHECK `plannedEnd >= plannedStart` |
| `ProjectShare` | `organizationId`, `projectId`, `userId?`, `teamId?`, `level`, `finance`, `status`, `version`, `createdById`, `revokedAt?`, `revokedById?`, datas | CHECK: exatamente um entre `userId` e `teamId`; únicos parciais `(projectId, userId)` e `(projectId, teamId)` onde `status = 'ACTIVE'`; índices `userId`, `teamId` |

Relações com `onDelete: Restrict` (o padrão da Fundação). Sem exclusão física de projeto, espaço, equipe ou
compartilhamento. `TeamMember` é a única linha removida (D9). Os CHECKs entram no SQL da migration gerada,
revisado antes do commit.

### Permissões

- `src/lib/permission-levels.ts` ganha `maxLevel`.
- `src/server/authz/policy.ts` (puro, testado em matriz):
  - `resolveProjectPermission({ role, isManager, grants })` → `ProjectPermission | null`, com master e adm
    = Administrar e Financeiro, gestor = Administrar e Financeiro, maior nível entre as concessões, e teto
    do convidado (D4);
  - `can(actor, action, target)` passa a aceitar, além das ações de usuário:
    - `team.manage` e `space.manage` (master e adm ativos);
    - `project.create`, com alvo `{ spaceArchived }` (não convidado e espaço ativo);
    - `project.view`, `project.update`, `project.changeManager`, `project.share`, `project.archive`,
      `project.restore` e `projectShare.revoke`, com alvo `{ permission, archived }` (D1 e D6);
    - `projectShare.grantFinance`, com alvo `{ permission }` (D5);
  - `authorize` continua igual, para todas as ações.
- `src/server/authz/project-access.ts` (`server-only`, com banco):
  - `visibleProjectsWhere(actor)`: `Prisma.ProjectWhereInput` da organização. Master e adm veem tudo. Os
    demais veem projetos em que são gestor, têm compartilhamento individual ativo ou (se não forem
    convidados) estão em equipe ativa com compartilhamento ativo;
  - `getProjectAccess(actor, projectId)` → `{ project, permission }` ou lança `NOT_FOUND`. Uma consulta
    traz o projeto com as concessões do ator e calcula a permissão com `resolveProjectPermission`.

### Camadas (padrão da Fundação)

`src/lib/validation/{teams,spaces,projects,shares}.ts` (Zod) → `src/server/{teams,spaces,projects}/`
(`queries.ts`, `mutations.ts`, `actions.ts`, `snapshot.ts`) → telas em `src/app/(app)/` e componentes em
`src/components/{teams,spaces,projects}/`. Cada action segue `requireUser` → Zod → serviço (`authorize`,
transação, `updateMany` com `version`, `recordAudit`) → `revalidatePath` → `FormState`.

## Tratamento de erros

`DomainError` com `NOT_FOUND` (sem acesso), `FORBIDDEN` (nível insuficiente), `CONFLICT` (versão, com
quem alterou e quando), `DUPLICATE` (nome repetido, compartilhamento já ativo) e `INVALID_STATE`
(arquivado, equipe desativada, convidado em equipe). As páginas usam `notFound()` e `NoPermission`. As
mensagens não expõem detalhes internos.

## Testes

- **Unitários:** matriz `resolveProjectPermission` (papel × gestor × concessões × teto do convidado) e
  `can` (papel × nível × ação × arquivado); validações Zod; `maxLevel`; componentes de formulário e diálogos.
- **Integração** (banco `eletra_test`): escopo (`visibleProjectsWhere` e `getProjectAccess`) em cada
  caminho de AC-02 (sem acesso, revogado, saiu da equipe, equipe desativada, usuário desativado e
  convidado limitado); cada action com entrada válida, inválida e sem permissão; conflito de versão;
  auditoria de cada mutação; arquivar e restaurar preservando compartilhamentos, gestor, campos e
  auditoria (AC-19); varredura de `src/` para garantir que só `project-access.ts` e os serviços de projeto
  tocam `db.project`.
- **Contrato tela-servidor:** os formulários enviam os nomes de campo que os schemas Zod esperam (mesmo
  estilo dos testes de usuários).
- **E2E:** AC-01 (adm cria equipe com integrante, gestor cria projeto e compartilha com a equipe em Ver, o
  integrante encontra e abre o projeto e não vê as ações de edição), AC-02 (link direto de quem não tem
  acesso dá 404, também depois de revogado) e AC-19 (arquivar e restaurar pela tela). Axe nas telas novas.

## Fora do escopo

Tarefas, listas e sprints; entregas, marcos, orçamento e custos; compartilhamento de espaço com herança;
convite com aceite; exclusão definitiva e política de retenção; linha do tempo do projeto; notificações;
comentários (o nível Comentar só existe como nível); excluir pasta; produção e PR para `main`.
