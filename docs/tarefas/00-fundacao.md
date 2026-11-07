# Tarefa 00 — Fundação

- Especificação: `docs/superpowers/specs/2026-11-07-fundacao-design.md`
- Plano: `docs/superpowers/plans/2026-11-07-fundacao.md`
- Execução: subagentes por tarefa, com revisão de especificação e de qualidade antes do push.
- Branch: `homologacao` (remoto `matheus-oliveir4/Eletra_task_manager`).

## Estado em 2026-11-07

| Tarefa | Situação | Commits |
|---|---|---|
| 1. Scaffold, Prettier, scripts | Concluída, revisada e publicada | `b4be759`, `cb01a3c` |
| 2. Docker, Prisma, env, schema | Em andamento: arquivos criados, **sem commit** | — |
| 3 a 17 | Não iniciadas | — |

### Tarefa 2: o que falta

Arquivos já criados e verificados (lint, typecheck e build passando; `prisma validate` aceitou o índice parcial do master):
`docker-compose.yml`, `.env.example`, `.env.local` (não versionado), `prisma.config.ts`, `prisma/load-env.ts`,
`prisma/schema.prisma`, `src/lib/env.ts`, `src/instrumentation.ts`, `src/server/db.ts`, ajustes em `.gitignore`,
`package.json` (postinstall) e `eslint.config.mjs` (regra de import endurecida).

Pendente:
1. `npm run db:up` e `npx prisma migrate dev --name init`.
2. Conferir no `migration.sql` o índice único parcial `user_one_master_per_org`.
3. Loop de verificação e commit com a mensagem do plano.

### Bloqueio: Docker

O Docker Desktop não inicia: o recurso do Windows "Plataforma de Máquina Virtual" está desligado
(`HCS_E_HYPERV_NOT_INSTALLED`). Virtualização no BIOS e hipervisor estão ativos.
Correção escolhida: `wsl.exe --install --no-distribution` em PowerShell como administrador e reiniciar.

Observação: há um PostgreSQL 17 nativo rodando na porta 5432 desta máquina. Ele não é usado pelo projeto
(os containers usam 54320 e 54330).

## Decisões durante a execução

- `cacheComponents` e `partialPrefetching` desligados no `next.config.ts`: o projeto define cache por rota
  (`dynamic = "force-dynamic"` nas rotas com sessão).
- Tailwind 4 compilado pelo loader `@tailwindcss/turbopack` gerado pelo create-next-app (sem `postcss.config.mjs`).
- Versões efetivas: next 16.4.5, react 19.3.0, typescript 5.9.3, eslint 9.39.5, prisma 7.10.1, zod 4.6.7.

## Pendências fora da Fundação

- Apagar o repositório antigo `matheus-oliveir4/eletra-task-manager` (a autorização `delete_repo` expirou).
- Confirmar a razão social no `LICENSE` (hoje "Eletra Energy Solutions").
- Homologação (Vercel, VPS, PgBouncer, bancos) ainda não configurada.
