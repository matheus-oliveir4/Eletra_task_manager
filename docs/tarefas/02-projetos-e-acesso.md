# Tarefa 02 — Subprojeto 1: equipes, espaços, projetos, compartilhamento e arquivamento

Briefing e documento de estado. Leia antes o `AGENTS.md` inteiro, a tabela de subprojetos em
`docs/superpowers/specs/2026-11-07-fundacao-design.md` e, em `prompt_implementacao_gestao_projetos.md`, só
as seções 3, 4, 14 e 16 (linhas 27–72, 306–315 e 332–363). Este arquivo define o escopo. A especificação
e o plano detalhados são escritos na primeira etapa e passam a ser o contrato depois de aprovados.

## Objetivo

Entregar o primeiro módulo de uso real. Master e adm organizam o trabalho em **espaços** e **equipes**;
os projetos são criados, compartilhados com pessoas e equipes em níveis de acesso, consultados só por
quem tem acesso, arquivados e restaurados sem perder histórico. Critérios do prompt: **AC-01, AC-02 e
AC-19**.

## Como executar (decisão da pessoa em 2026-11-20: economia de subagentes)

- A sessão principal implementa direto, sem subagente implementador.
- **Revisão:** um único subagente revisor (o modelo mais capaz), que cobre conformidade e qualidade num só
  relatório (`docs/agentes/revisor-conformidade.md` mais o bloco "Foque em" de
  `docs/agentes/revisor-qualidade.md`). Uma revisão por etapa que toque `prisma/`, `src/server/authz/` ou
  ações com permissão; etapas só de tela podem ser agrupadas numa revisão. Nenhum outro subagente sem
  necessidade clara.
- Uma etapa por sessão quando o contexto pesar. Pare ao fim de cada etapa, registre aqui e pergunte se
  segue.
- Esta regra diverge do trecho "Execução com agentes" do `AGENTS.md`. Na primeira etapa, proponha à pessoa
  atualizar aquele trecho para registrá-la.

## Etapa 0 — Decisões da pessoa (uma única pergunta, antes da especificação)

Pergunte as quatro de uma vez, com a recomendação marcada:

1. **Quem cria projetos?** Recomendado: master e adm criam espaços; qualquer integrante (`MEMBER`) cria
   projeto num espaço e vira o gestor dele; convidado (`GUEST`) nunca cria. Alternativas: só master/adm; ou
   uma permissão "pode criar projetos" por usuário.
2. **Como o acesso é concedido?** Recomendado: no projeto, para pessoas e equipes, com nível
   Ver/Comentar/Editar/Administrar e o sinalizador Financeiro; o acesso efetivo é o maior nível recebido; o
   espaço só organiza e não dá acesso; master e adm têm Administrar em todos. Alternativa: também
   compartilhar o espaço inteiro, com herança para os projetos dele.
3. **Compartilhar exige aceite?** Recomendado: acesso imediato para usuários e equipes ativos; o
   compartilhamento tem estado ativo/revogado com histórico (os convites de conta com
   pendente/aceito/revogado já existem). Alternativa: convite com aceite.
4. **Quais campos do projeto entram agora (seção 3.3)?** Recomendado: nome, descrição, objetivo, escopo,
   gestor, início e término previstos, prioridade, situação e pasta opcional. Entregas, marcos e orçamento
   ficam para o subprojeto 5, que tem as regras de metas e custos. Alternativa: todos os campos agora.

Registre as respostas em "Decisões" no fim deste arquivo. Se alguma diferir da recomendação, ajuste os
requisitos abaixo na especificação.

## Base que já existe (confira no código antes de usar)

- Papéis `MASTER`, `ADMIN`, `MEMBER` e `GUEST`, e estados `PENDING`, `ACTIVE` e `DISABLED`
  (`prisma/schema.prisma`).
- `src/lib/permission-levels.ts`: `PERMISSION_LEVELS` (`VIEW < COMMENT < EDIT < ADMIN`), `ProjectPermission`
  `{ level, finance }` e `hasLevel`.
- `src/server/authz/policy.ts`: `Actor`, `can` e `authorize` (hoje só para ações sobre usuários). Estenda
  esse padrão; não crie um segundo sistema.
- `requireUser()` (`src/server/auth/session.ts`), `recordAudit` (`src/server/audit/`), `DomainError` e
  `FORBIDDEN_MESSAGE` (`src/server/errors.ts`), utilitários de action em `src/server/action-utils.ts`.
- Convenção de concorrência R5 da Fundação: campo `version`, `where: { id, version }` e conflito com quem
  alterou e quando.
- Telas: `src/components/app-shell/nav-items.tsx` (menu), `feedback/` (vazio, erro, sem permissão),
  `forms/`, e a administração de usuários (`src/app/(app)/admin/usuarios`) como modelo de lista, filtros,
  formulário e ações.
- Testes: `tests/unit`, `tests/integration` (banco `eletra_test`, helpers em `tests/integration/helpers`) e
  `e2e/` (Playwright, com `permissions.spec.ts` e `helpers.ts`).

## Requisitos (com as recomendações da Etapa 0)

- **R1. Equipes.** Master e adm criam, renomeiam e desativam equipes e gerenciam os integrantes. Uma pessoa
  pode estar em várias equipes. Convidados não entram em equipes. Sair da equipe não apaga autoria.
- **R2. Espaços.** Master e adm criam, editam e arquivam espaços. Pastas opcionais dentro do espaço agrupam
  projetos. Criar um projeto não exige pasta.
- **R3. Projetos.** Os campos vêm da decisão 4. Situação: planejado, em andamento, pausado e concluído;
  arquivar é separado da situação. Prioridade: baixa, média, alta e crítica. O gestor é uma pessoa ativa
  com nível Administrar no projeto. Edição com `version` (R5).
- **R4. Compartilhamento.** Com pessoa ou equipe, com nível e sinalizador Financeiro. Mudar nível e revogar
  ficam no histórico. Convidado: no máximo Comentar, e só compartilhamento individual. O acesso é calculado
  a cada requisição, sem cache entre requisições: sair da equipe, ser revogado ou desativado corta o acesso
  na hora.
- **R5. Escopo de leitura (AC-02).** Toda consulta de projeto passa por uma função de escopo em
  `src/server/` (ex.: `visibleProjectsWhere(actor)` e `getProjectPermission(actor, projectId)`). Sem acesso,
  página, link direto, busca e listagem respondem como inexistente (404, sem revelar que o projeto existe).
  Nenhuma rota consulta projeto sem passar pelo escopo.
- **R6. Arquivamento (AC-19).** Arquivar e restaurar exigem Administrar no projeto. O projeto arquivado sai
  da lista padrão (filtro "Arquivados"), fica só leitura para todos e mantém compartilhamentos, gestor e
  histórico. Antes de arquivar, a tela explica o impacto e que a ação é reversível. Não há exclusão
  definitiva neste subprojeto.
- **R7. Auditoria.** Criar, editar, compartilhar, mudar nível, revogar, arquivar e restaurar, com antes e
  depois, inclusive para equipes, integrantes e espaços.
- **R8. Telas** (Server Components por padrão, `frontend-design`, mobile-first, temas claro e escuro, WCAG
  2.2 AA, `<h1>` e metadados por página, estados de carregamento, vazio e erro):
  - `/projetos`: lista com busca e filtros por espaço, situação e arquivados;
  - `/projetos/novo`;
  - `/projetos/[id]`: visão geral;
  - `/projetos/[id]/configuracoes`: dados, compartilhamento e arquivamento;
  - `/admin/equipes` e `/admin/espacos`;
  - itens novos no menu conforme o papel.

## Restrições

- Schema: só migrations novas e aditivas, criadas localmente com `prisma migrate dev`. Mudança de schema
  exige aprovação da especificação pela pessoa (`AGENTS.md`, seção 5). Toda entidade nova tem
  `organizationId`.
- Toda Server Action valida com Zod, chama `requireUser` e autoriza pela política central. Nenhum código fora
  de `src/server/` importa o banco.
- Aplicar a migration em `eletra_hml` é uma etapa final separada: `pg_dump` antes, `migrate deploy` pelo
  túnel e aprovação explícita (ver `docs/infra.md` e as lições de `docs/tarefas/01-homologacao.md`, inclusive
  o caminho `C:/...` do `sslrootcert`).
- Ambiente Windows: rode o Vitest com o diretório atual em `C:\` maiúsculo (`cd "C:/eletra/Task_maganer"`).
  Saída longa de comando vai para arquivo; leia só o resumo e os erros.

## Critérios de aceite (cada um coberto por teste)

1. **AC-01:** o gestor cria um projeto e o compartilha com uma equipe. Um integrante da equipe o encontra na
   lista e o abre; o nível recebido limita o que ele pode fazer. Teste de integração e E2E.
2. **AC-02:** um usuário sem acesso recebe 404 no link direto, não vê o projeto na lista nem na busca e não
   consegue executar nenhuma action do projeto. O mesmo vale depois de ser revogado, de sair da equipe ou de
   ser desativado. Teste de integração para cada caminho e E2E do link direto.
3. **AC-19:** arquivar e restaurar preservam compartilhamentos, gestor, auditoria e campos. O projeto
   arquivado é só leitura. Teste de integração e E2E.
4. Matriz da política em teste unitário: papel × nível × ação, incluindo convidado limitado a Comentar e
   master/adm.
5. Toda action nova tem teste de entrada válida, entrada inválida e usuário sem permissão, além do teste de
   contrato com a tela.
6. Loop completo verde (`lint`, `typecheck`, `test`, `build`, `format:check`), `npm run test:e2e` verde e CI
   verde.
7. Migration aplicada em `eletra_hml` com backup anterior registrado, e fluxos validados pela pessoa no
   Preview.

## Fora do escopo

Tarefas, listas e sprints (subprojetos 2 e 3); entregas, marcos, orçamento e custos (subprojeto 5, salvo
outra resposta na decisão 4); compartilhamento de espaço com herança (salvo outra resposta na decisão 2);
exclusão definitiva e política de retenção; notificações; produção e PR para `main`.

## Plano (etapas; o plano detalhado sai da Etapa 1)

1. **Especificação e plano:** use as skills `superpowers:brainstorming` (sem o companheiro visual) e
   `superpowers:writing-plans`. Salve em `docs/superpowers/specs/<data>-projetos-design.md` e
   `docs/superpowers/plans/<data>-projetos.md`. A pessoa aprova antes de qualquer código.
2. **Schema e migration local:** `Team`, `TeamMember`, `Space`, `ProjectFolder`, `Project`, `ProjectShare` e
   os enums. Revisão.
3. **Política e escopo:** extensão de `policy.ts`, `getProjectPermission` e `visibleProjectsWhere`, com
   testes unitários e de integração. Revisão.
4. **Equipes e espaços:** server, actions e telas de administração.
5. **Projetos:** criar, editar, listar com busca e filtros, visão geral.
6. **Compartilhamento:** pessoas e equipes, níveis, revogação e auditoria. Revisão.
7. **Arquivamento e restauração.** Revisão, que pode ser agrupada com a das telas 4 e 5.
8. **E2E** de AC-01, AC-02 e AC-19, conferência visual (desktop e celular, dois temas) e verificação
   completa.
9. **Homologação:** push, backup e `migrate deploy` em `eletra_hml` com aprovação, Preview e validação pela
   pessoa. Pare e pergunte sobre a próxima tarefa.

Faça commit a cada etapa, separando `test:` de `feat:`, e push em `homologacao` no fechamento de cada etapa.

## Decisões

- 2026-11-20: execução com o mínimo de subagentes, conforme "Como executar" acima.
- 2026-11-20 (Etapa 0): a pessoa escolheu a recomendação nas quatro decisões. (1) Master e adm criam
  espaços; qualquer integrante cria projeto e vira o gestor; convidado nunca cria. (2) Acesso só no projeto,
  a pessoas e equipes, com nível e Financeiro; vale o maior nível; master e adm têm Administrar em todos.
  (3) Acesso imediato, compartilhamento ativo ou revogado com histórico. (4) Campos essenciais; entregas,
  marcos e orçamento ficam para o subprojeto 5. Os requisitos acima valem sem ajuste.
- 2026-11-20 (Etapa 1): especificação (com as decisões de desenho D1 a D14) e plano aprovados pela pessoa.

## Estado

- 2026-11-20: briefing criado (Claude Code) após o fechamento da Tarefa 01.
- 2026-11-20: Etapa 0 concluída (decisões acima). Etapa 1: especificação em
  `docs/superpowers/specs/2026-11-20-projetos-design.md` e plano em
  `docs/superpowers/plans/2026-11-20-projetos.md`, aprovados.
- 2026-11-20: Etapa 2 concluída. Migration `20261120213438_projetos_e_acesso` (aditiva: 4 enums, 6 tabelas,
  únicos parciais de compartilhamento ativo, CHECKs `project_share_one_target` e `project_planned_dates`)
  aplicada só em `eletra_dev` e `eletra_test`. Commits `153ee52` (test), `ecac847` (feat) e o ajuste dos
  testes após a revisão. Revisão única aprovada sem críticos nem importantes. Suíte: 429 testes. CI verde.
- 2026-11-20: Etapa 3 concluída. `maxLevel` e rótulos; `resolveProjectPermission` e `can`/`authorize` com
  ações de organização e de projeto (`src/server/authz/policy.ts`); `visibleProjectsWhere` e
  `getProjectAccess` (`src/server/authz/project-access.ts`). Commits `e356b9c` a `26c3b72` e, após a
  revisão, `967cd0c` (varredura endurecida e testes de concessões inativas) e `2de22a6` (equipe restrita à
  organização do ator). Revisão única aprovada; o item importante (varredura) foi corrigido. Suíte: 704
  testes. Próximo passo: Etapa 4 (equipes e espaços).
- 2026-11-20: Etapa 4 concluída. Validação (`src/lib/validation/{common,teams,spaces}.ts`, `nameKey` em
  `src/lib/projects.ts`); serviços e actions em `src/server/teams/` e `src/server/spaces/`; ação
  `org.directory` na política (ler equipes e espaços ativos: ator ativo, exceto convidado); telas
  `/admin/equipes`, `/admin/equipes/[id]`, `/admin/espacos` e `/admin/espacos/[id]`; menu com Equipes e
  Espaços para master e adm. Commits `bcbf721` a `eea1389`. Sem revisão própria: as telas entram na
  revisão agrupada da Etapa 7, conforme o plano. Próximo passo: Etapa 5 (projetos).
- 2026-11-20: Etapa 5 concluída. Rótulos e validação (`src/lib/projects.ts`, `src/lib/validation/projects.ts`),
  datas sem horário em `src/lib/dates.ts`; serviços e actions em `src/server/projects/` (`listProjects`,
  `getProjectOverview`, `createProject`, `updateProject`, `changeProjectManager`); telas `/projetos`,
  `/projetos/novo`, `/projetos/[id]` (com `not-found`) e `/projetos/[id]/configuracoes` (só a seção Dados);
  item "Projetos" no menu para todos. Commits `e415b0b` a `8c9f402`. Revisão única do servidor das Etapas 4
  e 5 (`3283f2d..8c9f402 -- src/server src/lib`): aprovada, sem críticos; o importante (D3) e dois menores
  foram corrigidos em `521481a` e `faa8fce` (com os commits `test:` antes de cada um); re-revisão aprovada.
  Testes de formulário com corrida (`folder-list`, `org-entity-form`, `project-form`) corrigidos em `a6e6e52`
  e `02dd07d`. Suíte: 883 testes, verificação completa verde duas vezes seguidas. Próximo passo: Etapa 6
  (compartilhamento).
- 2026-11-23: Etapa 6 concluída. Validação em `src/lib/validation/shares.ts`; serviços em
  `src/server/projects/shares.ts` (`listProjectShares`, `shareProject`, `updateShare`, `revokeShare`) e
  actions em `src/server/projects/share-actions.ts`; `listManagerCandidates` e `canRevoke` em
  `src/server/projects/queries.ts`; telas: seções Gestor (`ManagerForm`, com confirmação explicando D3) e
  Compartilhamento (`SharePanel`: formulário pessoa/equipe, nível, Financeiro, lista com troca de nível e
  revogação, revogados recolhíveis) em `/projetos/[id]/configuracoes`. Commits `8474ebb` a `2477d66`.
  Sem subagente revisor (pedido da pessoa em 2026-11-23: economizar agentes); revisão própria do diff, sem
  pendências. Suíte: 943 testes, verificação completa verde.
- 2026-11-23: verificação da Etapa 6 pedida pela pessoa, feita na sessão principal (sem subagente): achou
  que o formulário de compartilhar era remontado quando os candidatos mudavam, perdendo o aviso de sucesso
  (a página revalidada chega junto com o resultado da action); corrigido em `3f3aab2` (test) e `5560d5f`.
  O E2E não rodou: o `npm run dev` da pessoa estava aberto (o Next recusa um segundo `next dev` na pasta).
- 2026-11-23: Etapa 7 concluída. `archiveProject`/`restoreProject` em `src/server/projects/mutations.ts`
  (mudam só `archivedAt`, `archivedById` e a versão; auditoria com antes e depois), actions
  `archiveProjectAction`/`restoreProjectAction`; `ArchiveProjectButton` e `RestoreProjectButton`
  (`src/components/projects/archive-controls.tsx`) na seção Arquivamento das configurações e na faixa de
  arquivado da visão geral. Commits `d942513` a `d31efc3`. Revisão agrupada do plano (telas das Etapas 4, 5 e
  7) não feita por subagente, por economia; revisão própria. Suíte: 961 testes, verificação completa verde.
  Próximo passo: Etapa 8 (E2E de AC-01, AC-02 e AC-19, conferência visual e verificação completa), com o
  `npm run dev` da pessoa fechado.
- 2026-11-23: Etapa 8 concluída. `e2e/projects.spec.ts` (AC-01, AC-02 e AC-19) com os helpers
  `signedInUser`, `createSpaceViaMaster`, `createTeamViaMaster` e `createProjectViaUi` em `e2e/helpers.ts`;
  `a11y.spec.ts` (axe, dois temas) e `responsive.spec.ts` (celular, sem rolagem horizontal) cobrem
  `/admin/equipes`, `/admin/espacos`, `/projetos`, `/projetos/novo`, a visão geral e as configurações.
  Atalho Projetos no Início (aprovado pela pessoa). Conferência visual por capturas (configurações em
  desktop claro e escuro e celular escuro; Início no celular claro): achou o seletor de nível da lista de
  compartilhamento em largura total, corrigido em `26b0f01`. Commits `9719a54` a `26b0f01` (e `e7ac368` do
  atalho). Suíte: 965 testes unitários e de integração, 47 E2E, verificação completa verde e CI verde. Próximo passo:
  Etapa 9 (homologação: backup novo, `migrate deploy` em `eletra_hml` com aprovação, Preview e validação
  pela pessoa).
- 2026-11-24 (Etapa 9, com aprovação explícita da pessoa): túnel; leitura com `eletra_leitura_hml`
  (`current_database()` = `eletra_hml`; 2 migrations; nenhuma tabela nova; 2 usuários); backup
  `/opt/eletra-db/backups/eletra_hml_20261124T025902Z.dump` (27 472 bytes, 9 tabelas com dados, lido por
  `pg_restore --list`); `prisma migrate deploy` com `eletra_owner_hml` pela entrada `eletra_hml_migrate`
  aplicou `20261120213438_projetos_e_acesso`. Conferido depois com `eletra_leitura_hml`: 3 migrations
  concluídas, as 6 tabelas, os CHECKs `project_share_one_target` e `project_planned_dates`, os índices
  parciais `project_share_active_user`/`_team`, `eletra_app_hml` com SELECT e INSERT em `project`, os 2
  usuários preservados. Túnel fechado. Preview de `7cea385` com status Vercel `success` e CI verde.
- 2026-11-24: a pessoa validou os fluxos no Preview (equipes e espaços, criar e compartilhar projeto, 404 sem
  acesso e após revogar, arquivar e restaurar, celular e desktop nos dois temas): tudo ok. **Tarefa 02
  concluída**; todos os critérios de aceite atendidos. Próximo passo: perguntar à pessoa sobre a próxima
  tarefa (subprojeto 2: tarefas, subtarefas, checklists, status, campos, dependências e histórico; AC-03,
  06, 11, 20 e 21), que começa por um briefing em `docs/tarefas/03-...`. A promoção de `homologacao` para
  `main` por PR também depende de decisão da pessoa.

## Lições e pendências

- Prisma 7: `prisma migrate dev` não roda `prisma generate`. Depois de mudar o schema, rode
  `npx prisma generate` antes dos testes (o `postinstall` cobre CI e Vercel).
- Erros do Prisma 7 com o adapter `pg`: unicidade = `P2002`, FK com `Restrict` = `P2003`. Nos testes,
  verifique o código (`rejects.toMatchObject({ code })`) em vez de `rejects.toThrow()` genérico.
- Integridade entre tabelas fica na aplicação (revisão da Etapa 2): a pasta do projeto deve ser do mesmo
  espaço (teste na Etapa 5), e os serviços derivam o `organizationId` do ator ou do registro pai, nunca da
  entrada do formulário.
- Escopo de projetos (revisão da Etapa 3): a varredura `tests/unit/server/project-scope-scan.test.ts` recusa
  acesso direto ao modelo `project` fora de `ALLOWED` e leitura por relação (`projects:`,
  `managedProjects:` etc.) em `src/server` fora de `NESTED_ALLOWED`. Toda entrada nova nessas listas é
  revisada: o filtro aninhado precisa usar `visibleProjectsWhere(actor)`. A `permission` passada a `can`
  vem sempre de `getProjectAccess`, nunca montada à mão.
- Perguntas abertas sem resposta explícita (2026-11-20), seguindo o padrão recomendado até a pessoa dizer
  outra coisa: os CHECKs de coerência opcionais abaixo não entram no banco (ficam como regra da
  aplicação), e o `AGENTS.md` não foi alterado (a regra de economia de subagentes vale para esta tarefa).
- Desvios do plano na Etapa 4: (1) `team-form`/`space-form` e `team-row-actions`/`space-row-actions`
  viraram componentes compartilhados em `src/components/org/` (`EntityForm`, `EntityRowActions`,
  `EntityTable`, `EntityHeader`), configurados por `ORG_KINDS`; (2) o item "Projetos" do menu entra na
  Etapa 5, junto com a rota `/projetos` (antes disso seria um link para 404); (3) novos `ui/textarea` e
  `forms/textarea-field` para descrições; (4) `src/server/not-found.ts` (`routeIdOrNotFound`, `orNotFound`)
  converte id inválido e `NOT_FOUND` em 404 nas páginas de detalhe; reutilize na Etapa 5.
- Formulários que podem coexistir na mesma tela precisam de `id` próprio no `Field` (o padrão é
  `campo-<name>`, que colide). Use ids com prefixo, como em `EntityForm` e `FolderList`.
- 2026-11-20 (após o push da Etapa 5): a pessoa abriu `/projetos` no Preview e recebeu "Algo deu errado".
  Causa conferida em `eletra_hml` com `eletra_leitura_hml` pelo túnel: só as migrations `20261107185012_init`
  e `20261107185408_restringe_exclusao_e_indice_links`; `20261120213438_projetos_e_acesso` pendente
  (`prisma migrate status`), sem as tabelas `team`, `space`, `project` etc. Backup tirado
  (`/opt/eletra-db/backups/eletra_hml_20261121T000722Z.dump`, 27 463 bytes), mas a pessoa decidiu seguir o
  plano: a migration só é aplicada na Etapa 9. Até lá, `/projetos`, `/admin/equipes` e `/admin/espacos`
  falham no Preview; não peça validação dessas telas antes da Etapa 9. Na Etapa 9, faça um backup novo (este
  fica como registro).
- Lição: ao fechar uma etapa cujas telas dependem de migration ainda não aplicada em homologação, diga isso na
  entrega e não peça conferência no Preview (`AGENTS.md`: confirme o schema antes de validar a tela).
- Conferência visual da Etapa 8: só a tela de configurações (a mais densa) e o Início foram capturados;
  as demais telas novas passaram pelo axe nos dois temas e pela checagem de rolagem no celular. A pessoa
  confere o resto no Preview, na Etapa 9.
- Desvios do plano na Etapa 5: (1) `/projetos/[id]/configuracoes` foi criada já aqui, só com a seção Dados
  (`ProjectForm` em modo edição), para o link "Configurações" da visão geral não levar a 404; a Etapa 6
  acrescenta Gestor e Compartilhamento, a 7 o Arquivamento. Em projeto arquivado a página mostra só a faixa de
  somente leitura; sem nível para editar, "sem permissão" (D13). O espaço atual arquivado continua como opção
  no seletor (D7). (2) `parseProjectListFilters` devolve nomes de domínio (`q`, `spaceId`, `status`,
  `archived`). (3) O título das páginas do projeto sai de `src/app/(app)/projetos/[id]/project-title.ts`,
  porque `page.tsx` não aceita exports extras.
- Decisão da pessoa após a revisão da Etapa 5 (D3 refinado): na troca de gestor, master ou adm anterior não
  recebe compartilhamento; convidado anterior recebe Comentar sem Financeiro; os demais, Administrar com
  Financeiro. Um compartilhamento individual ativo menor é elevado (`projectShare.update`, `reason:
  "previousManager"`), nunca rebaixado.
- React 19 chama `form.reset()` depois de uma action: select controlado (`value`) fica dessincronizado do DOM.
  Nos formulários com action, use `defaultValue` e remonte por `key`; o estado só filtra opções.
- No cliente, o `redirect()` de uma Server Action chega como exceção à função do `useActionState`. Se ela
  tiver `try/catch`, chame `unstable_rethrow(error)` antes de transformar o erro em mensagem.
- Nos testes de formulário com action, espere o estado final com `vi.waitFor` (valor, `aria-invalid`, foco,
  toast): `findByLabelText` devolve o campo antigo antes do reset ou da remontagem, e o foco e o toast vêm em
  efeitos depois do commit. Sob carga, a asserção única falhava às vezes.
- Pendências menores da revisão da Etapa 5 (sem bloqueio): corridas checagem→escrita fora da transação em
  `createProject` (espaço arquivado no meio), `createFolder` e `addTeamMember` (efeitos tolerados por D4 e
  D7); a lista busca todos os projetos visíveis para montar o filtro de espaços (sem limite; trocar por
  `space.findMany` com `NESTED_ALLOWED` revisado se o volume crescer); a busca remove `%`, `_` e `\` como em
  `listUsers`; `findSpaceInOrg` duplicado entre `projects/` e `spaces/`; testes que faltam: troca de espaço
  com pasta do novo espaço, conflito de versão na troca de gestor e o corte de 200 linhas. Da re-revisão:
  conflito de versão ao elevar o compartilhamento do gestor anterior responde com a mensagem genérica e o
  autor da última mudança do compartilhamento; trocar por um `CONFLICT` com texto próprio ("O acesso do
  gestor anterior mudou; tente de novo.") se aparecer na prática.
- Desvios do plano na Etapa 6: (1) `listManagerCandidates` (para a seção Gestor) não estava no plano;
  (2) os candidatos ao compartilhamento incluem master e adm (D11 não os exclui; compartilhar com eles não
  muda o acesso); (3) mudar nível sem mudança real devolve sucesso sem auditoria nem versão nova; (4) a lista
  de revogados mostra os 50 mais recentes (o histórico completo fica na auditoria).
- Formulário com `useActionState` não leva `key` derivada de dados que a própria action revalida: no Next,
  o resultado e a página nova chegam juntos e a remontagem descarta o estado de sucesso. Remonte só os
  campos internos (contador de respostas).
- Classes que sobrescrevem as de um controle (`w-auto` sobre o `w-full` de `controlClassName`) passam por
  `cn(...)` (tailwind-merge); concatenar a string deixa a ordem do CSS decidir.
- E2E instável antigo (desde a Tarefa 01): `auth-flow.spec.ts` "senha incorreta" falhava na 1ª tentativa
  em metade das execuções do CI (o retry escondia). Era o primeiro login da suíte, e a compilação da rota
  no `next dev` frio passava dos 5 s da asserção. Agora o teste espera a resposta de
  `/api/auth/sign-in/username` antes de conferir a mensagem. Em testes que dependem de uma rota ainda não
  chamada na suíte, espere a resposta (`waitForResponse`), não um tempo maior.
- E2E: o Playwright sobe o próprio `next dev` na porta 3100, e o Next recusa um segundo `next dev` na mesma
  pasta. Peça à pessoa para fechar o `npm run dev` antes; não encerre o processo dela.
- Testes de componente com dois controles de mesmo rótulo visível (ex.: "Financeiro" no formulário e na
  lista): consulte por papel e nome acessível (`getByRole("checkbox", { name })`), não por
  `getByLabelText`, que também casa o texto de um `<label>` que envolve um controle com `aria-label`.
- Pendência opcional (revisão da Etapa 2): CHECKs de coerência `status = REVOKED ⇔ revokedAt` em
  `project_share` e `archivedAt`/`archivedById` juntos em `space` e `project`. Se a pessoa quiser no banco,
  o momento barato é uma migration aditiva antes da Etapa 9; senão, ficam como regra da aplicação.
