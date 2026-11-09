# Briefing da Tarefa 17 — CI, documentação e entrega

Complemento da seção `### Tarefa 17` de `docs/superpowers/plans/2026-11-07-fundacao.md`. O plano foi escrito
antes das Tarefas 13 a 16; onde este briefing e o plano divergirem, **vale este briefing**. Leia também
`AGENTS.md` e `docs/tarefas/00-fundacao.md` antes de começar.

## Objetivo

Fechar a Fundação: CI no GitHub Actions rodando o loop de verificação completo (incluindo E2E), README para quem
chega ao projeto, documento de estado consolidado com F-01 a F-09, skills adotadas no `AGENTS.md` e a
especificação alinhada ao que foi implementado. **Nenhuma mudança de código de produção.**

## Execução e consumo de tokens

- **Nível de revisão: única.** O diff toca só CI, documentação e um teste E2E (critério em
  `docs/agentes/retomar.md`). Se acabar tocando `src/` ou `prisma/`, pare: vira revisão completa e a pessoa é avisada.
- **Modelos no Codex:** implementador no GPT-6.1 Sol com esforço Médio (ou GPT-6.1 Terra, já que é quase tudo
  documentação); suba para Alto só se o CI falhar e a primeira correção não resolver. Revisor: o mais capaz.
- **Saída dos comandos sempre em arquivo:** `(<comandos>) > /tmp/<nome>.log 2>&1; echo "EXIT=$?"`, depois
  `tail -40`. Em falha, leia só o trecho completo de cada erro. Para logs do CI, use
  `gh run view <id> --log-failed > /tmp/ci.log` e leia o trecho do erro, não o log inteiro.
- Leia só as linhas da seção `### Tarefa 17` do plano (localize com `grep -n "### Tarefa 1[67]"`).

## Estado conferido no repositório (antes de começar)

- Não existem `.github/` nem `README.md`: criar.
- `docs/tarefas/00-fundacao.md` **já existe**: atualizar, não recriar (o plano diz "Criar").
- `docs/superpowers/specs/2026-11-07-fundacao-design.md` existe; F-01 a F-09 estão na tabela por volta da linha 212.
- Commit base da Fundação para o Passo 7: `598b02b` (existe).
- Node local: 24.x; `package.json` declara `engines.node >=20.9`. O CI usa Node 24.
- `src/lib/env.ts`: `ORG_NAME` e `ORG_TIMEZONE` têm padrão; `BETTER_AUTH_SECRET` exige 32+ caracteres e não pode
  começar com `troque-`; `AUTH_RATE_LIMIT_DISABLED` é recusado com `NODE_ENV=production`.
- `prisma.config.ts` lê `DIRECT_URL` (necessária já no `npm ci`, pelo `postinstall`).
- Testes (`tests/support/test-env.mts`): `TEST_DATABASE_URL` é obrigatória, host `localhost`/`127.0.0.1`, nome
  terminado em `_test`, **sem parâmetros na URL** (`?sslmode=...` quebra). O E2E exige o nome **exato** `eletra_test`.
- Playwright: `retries` = 1 com `CI` definido, reporter `github`, sobe `next dev` na porta 3100 com env próprio.

## Ajustes obrigatórios em relação ao plano

### Passo 1 — `.github/workflows/ci.yml`

- Use o YAML do plano como base. As variáveis do job (`DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`,
  `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`) servem como estão: banco `eletra_test` em `localhost`, URL sem
  parâmetros, segredo fictício com 32+ caracteres.
- Acrescente `permissions: contents: read` no nível do workflow (menor privilégio).
- Acrescente `concurrency` por branch com `cancel-in-progress: true` (evita filas de execuções antigas).
- Versões das actions: confirme a maior versão estável de `actions/checkout` e `actions/setup-node` com
  `"/c/Program Files/GitHub CLI/gh.exe" release list -R actions/checkout --limit 3` (idem `setup-node`). Não
  invente versão.
- Opcional e barato: em falha, enviar `test-results/` como artefato (`actions/upload-artifact`, `if: failure()`,
  retenção curta). Os traces só contêm dados fictícios do `eletra_test`.
- Não adicione segredos do GitHub nem deploy no workflow. O deploy continua pela integração da Vercel.

### Passo 2 — `README.md`

- Pré-requisitos: Node 24 e **PostgreSQL local** com os bancos `eletra_dev` e `eletra_test` (forma principal,
  conforme `AGENTS.md`); Docker (`npm run db:up`) é alternativa opcional. O plano coloca Docker como obrigatório:
  corrija.
- Primeiros passos: `npm ci`; `cp .env.example .env.local` e preencher (só nomes das variáveis, nunca valores
  reais); `npx prisma migrate dev`; `npm run db:seed` (imprime o link de definição de senha do master); `npm run dev`.
- Para o E2E: `npx playwright install chromium` antes do primeiro `npm run test:e2e`, e feche qualquer
  `npm run dev` aberto na mesma pasta. O Next recusa um segundo `next dev` no mesmo diretório ("Another next dev
  server is already running") e o E2E falha ao subir o servidor. Registre isso também nas lições do documento
  de estado.
- Comandos: copie a tabela da seção "Comandos" do `AGENTS.md` e inclua `npm run format:check`.
- Estrutura de pastas e onde ficam especificação (`docs/superpowers/specs/`), plano (`docs/superpowers/plans/`),
  estado (`docs/tarefas/`), design (`docs/design/`) e roteiros de agentes (`docs/agentes/`).
- Não cite URL de homologação, nomes de banco da VPS nem alias SSH: ainda não estão definidos.

### Passo 3 — `docs/tarefas/00-fundacao.md`

- Atualize a linha da Tarefa 17 e o "Próximo passo" (Fundação concluída; próximos passos dependem da pessoa:
  configurar homologação e promover para `main`).
- Acrescente F-01 a F-09 com o **resultado observado** e a evidência (teste ou comando). Para F-01, a evidência é
  o PostgreSQL local (não Docker) + teste de integração do seed.
- Mantenha as pendências existentes. Não apague lições das revisões.

### Passo 4 — `AGENTS.md`

Preencha **só** a linha "Skills e integrações adotadas neste projeto". Registre o que é verdade hoje:

- Claude Code: skills `superpowers` (brainstorming, writing-plans, executing-plans, subagent-driven-development,
  test-driven-development, verification-before-completion, requesting-code-review) e `frontend-design`; skill do
  projeto `retomar` em `.claude/skills/retomar/`.
- Codex e outras ferramentas: seguem `docs/agentes/retomar.md` (as skills acima não estão disponíveis lá).
- GitHub CLI (`gh`) autenticado na conta do projeto, em `/c/Program Files/GitHub CLI/gh.exe`; `git push`/`fetch`
  simples ficam esperando credencial, use o helper por comando registrado em `docs/tarefas/00-fundacao.md`.
- MCP da Vercel: configurado, **aguardando autorização** da pessoa (`/mcp`); ainda não usado.

Não preencha nenhum outro campo `< >` do `AGENTS.md` (URL de homologação, bancos, usuários, alias SSH): eles
continuam indefinidos e não podem ser deduzidos.

### Passo 5 — especificação

Além dos itens do plano, registre o que mudou nas Tarefas 13 a 16 e já consta em "Decisões" e "Lições" de
`docs/tarefas/00-fundacao.md`, por exemplo: `Referrer-Policy: strict-origin` nas páginas com token, PostgreSQL
local como padrão (Docker opcional), E2E restrito ao banco `eletra_test`. Não invente decisão nova.

### Ajuste herdado da auditoria da Tarefa 16 (pequeno, com TDD)

Em `e2e/a11y.spec.ts`, o teste grava o tema no `localStorage`, mas não confere que ele foi aplicado. Se a chave
do tema mudar, as duas rodadas testariam o mesmo tema sem ninguém perceber. Acrescente, antes do axe, a
asserção de que o `<html>` tem a classe `dark` no tema escuro e não a tem no claro. Commit `test:` separado.
F-08 depende dessa evidência.

### Passos 6 a 8 — verificação, revisão e commit

- Verificação: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build && npm run test:e2e`.
  Os novos `.yml` e `.md` passam pelo Prettier: rode `npm run format` antes.
- **Não use `git add -A`.** Adicione os arquivos pelo nome e confira `git status --short` antes do commit.
- Commits pequenos, separados: `ci:` (workflow), `docs:` (README, AGENTS, spec, estado), `test:` (ajuste do axe).
- Push só pelo orquestrador, com o comando do documento de estado.
- Depois do push, acompanhe o CI: `"/c/Program Files/GitHub CLI/gh.exe" run list --branch homologacao --limit 1`
  e `run watch <id>`. Se falhar: `run view <id> --log-failed`, corrija a causa e publique de novo. Não
  reexecute sem mudança. A tarefa só termina com o CI verde.

### Passo 9 — entrega

- Capturas sem login (login, convite, link inválido): podem ser feitas no ambiente do E2E.
- Capturas logadas (início, perfil, usuários): **não use a conta do master do `eletra_dev`**. Ou use o master
  E2E do `eletra_test`, sem versionar script ou capturas (pasta `output/`, ignorada), ou deixe como pendência
  para a pessoa responsável.
- Preview da Vercel continua bloqueado (homologação não configurada): registre como pendência, não como falha.

## Critérios de aceite

1. Primeiro run do workflow `CI` em `homologacao` verde, com lint, format, typecheck, Vitest, E2E e build.
2. `README.md` permite subir o projeto do zero com PostgreSQL local, sem exigir Docker.
3. `docs/tarefas/00-fundacao.md` traz F-01 a F-09 com resultado e evidência, e a Tarefa 17 concluída.
4. `AGENTS.md`: somente a linha de skills e integrações alterada.
5. Spec alinhada com as decisões já registradas no documento de estado.
6. Teste do axe confere a classe do tema aplicado.
7. Nenhum segredo, valor de `.env.local` ou URL real em arquivo versionado.

## Fora do escopo

- Configurar Vercel, VPS, PgBouncer ou os bancos de homologação e produção.
- PR de `homologacao` para `main` e qualquer push para `main`.
- Branch protection, regras do repositório ou segredos no GitHub.
- Mudança em código de `src/` ou no schema do Prisma.

## Regras que não mudam

Nunca leia nem exiba `.env.local` ou outro `.env` real. TDD no ajuste de teste. Commits novos, nunca `--amend`.
Pare e pergunte se algo tocar autenticação, autorização, schema ou dados de usuários.
