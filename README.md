# Eletra Task Manager

Plataforma colaborativa da Eletra para gerenciar projetos, tarefas e sprints. A Fundação entrega
autenticação por matrícula e senha, convite de usuários, permissões, auditoria, perfil e design system
com temas claro e escuro. Os módulos de projetos, tarefas e sprints são os próximos subprojetos.

## Pré-requisitos

- Node.js 24 com npm (lockfile: `package-lock.json`).
- PostgreSQL local (versão 17 usada na validação), com os bancos `eletra_dev` e `eletra_test` e um usuário
  com permissão para aplicar migrations nesses bancos locais.
- Git. Docker é opcional: `npm run db:up` sobe os bancos alternativos do `docker-compose.yml`.

## Primeiros passos

1. Instale as dependências com `npm ci`. O `postinstall` gera o cliente Prisma e exige `DIRECT_URL` já
   definida, mesmo sem abrir conexão. Em uma cópia nova, use um valor fictício só para essa instalação:

   ```sh
   DIRECT_URL=postgresql://local:local@localhost:5432/eletra_dev npm ci
   ```

   No PowerShell:

   ```powershell
   $env:DIRECT_URL = 'postgresql://local:local@localhost:5432/eletra_dev'
   npm.cmd ci
   Remove-Item Env:DIRECT_URL
   ```

2. Copie `.env.example` para `.env.local` (`cp .env.example .env.local`; no PowerShell,
   `Copy-Item .env.example .env.local`) e preencha os valores **somente no arquivo local**.
   Configure `DATABASE_URL` e `DIRECT_URL` para `eletra_dev`, `TEST_DATABASE_URL` para `eletra_test`,
   `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ORG_NAME`, `ORG_TIMEZONE`, `SEED_MASTER_MATRICULA` e
   `SEED_MASTER_NAME`. `DATABASE_POOL_MAX` é opcional. O segredo deve ter pelo menos 32 caracteres e não
   pode começar com `troque-`. Não publique o arquivo nem compartilhe os valores.
3. Com o PostgreSQL rodando, aplique as migrations locais: `npx prisma migrate dev`.
4. Execute `npm run db:seed`. Na primeira execução, ele imprime um link de uso único para definir a senha
   do master. Abra-o em particular; não cole o link em logs, issues ou capturas. O seed é idempotente: um
   master ativo é preservado; para um master pendente, revoga o link anterior e gera outro.
5. Execute `npm run dev` e abra `http://localhost:3000`. Entre com matrícula e senha após ativar a conta.
   Não há autocadastro; master e administradores convidam os demais usuários.

Se optar pelo Docker, execute `npm run db:up` antes das migrations e ajuste as URLs locais conforme as
portas do Compose (`db-dev`: 54320; `db-test`: 54330).

## Verificação

`npm test` usa um banco local descartável cujo nome termina em `_test`. O E2E aceita **apenas**
`eletra_test`, confirma o banco conectado e limpa seus dados. As URLs de teste devem usar `localhost` ou
`127.0.0.1`, sem parâmetros de consulta. Nunca aponte testes para desenvolvimento, homologação ou produção.
Não execute Vitest e E2E simultaneamente contra o mesmo banco.

Antes do primeiro E2E, execute `npx playwright install chromium` (no Linux, se necessário,
`npx playwright install --with-deps chromium`). Feche qualquer `npm run dev` aberto nesta pasta antes de
`npm run test:e2e`: o Playwright sobe seu próprio servidor na porta 3100 e o Next recusa um segundo
`next dev` no mesmo diretório, mesmo em outra porta.

```sh
npm run lint
npm run format:check
npx next typegen
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Em um checkout limpo, execute `npx next typegen` antes do typecheck: ele gera `next-env.d.ts` e os
tipos do Next, incluindo as declarações dos imports de imagens. Esse arquivo é gerado e ignorado pelo
Git; `next dev` e `next build` também o recriam. O CI executa essa preparação explicitamente.

O workflow [CI](.github/workflows/ci.yml) roda em pushes e PRs para `homologacao` e `main`, com Node 24,
PostgreSQL 17 descartável, lint, formatação, tipos, Vitest, Chromium/E2E e build. Traces de falhas ficam
por três dias nos artefatos do run. Nenhum segredo externo é necessário. O deploy pertence à integração
da Vercel; o CI não publica nem aplica migrations em ambientes externos.

## Comandos

| Ação                                                                           | Comando                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------- |
| Instalar (com `DIRECT_URL` definida)                                           | `npm ci`                                    |
| Rodar localmente                                                               | `npm run dev`                               |
| Testes unitários e de integração (Vitest + Testing Library)                    | `npm test`                                  |
| Testes de ponta a ponta (Playwright)                                           | `npm run test:e2e`                          |
| Lint (ESLint)                                                                  | `npm run lint`                              |
| Formatar (Prettier)                                                            | `npm run format`                            |
| Conferir formatação                                                            | `npm run format:check`                      |
| Preparar tipos do Next em checkout limpo                                        | `npx next typegen`                          |
| Conferir tipos                                                                 | `npm run typecheck`                         |
| Build                                                                          | `npm run build`                             |
| Gerar cliente Prisma (também no `postinstall`)                                 | `npx prisma generate`                       |
| Criar migration (somente local)                                                | `npx prisma migrate dev --name <descricao>` |
| Aplicar migrations em homologação (explicitamente, com URL direta configurada) | `npx prisma migrate deploy`                 |
| Subir PostgreSQL via Docker (opcional)                                         | `npm run db:up`                             |
| Seed local do master                                                           | `npm run db:seed`                           |

O Prettier segue `.prettierignore`, que ignora Markdown; `format:check` não valida esses documentos.
Não aplique migrations automaticamente no build. Homologação e produção ainda dependem da configuração
de infraestrutura e dos dados definidos pela pessoa responsável.

## Estrutura e documentação

| Caminho                   | Conteúdo                                                    |
| ------------------------- | ----------------------------------------------------------- |
| `src/app/`                | Rotas, layouts e páginas do Next.js App Router              |
| `src/components/`         | Design system, formulários e componentes de interface       |
| `src/server/`             | Banco, autenticação, autorização, serviços e Server Actions |
| `src/lib/`                | Utilitários puros e validação de ambiente                   |
| `prisma/`                 | Schema, migrations e seed                                   |
| `public/brand/`           | Identidade visual                                           |
| `tests/` / `e2e/`         | Testes unitários, componentes, integração e ponta a ponta   |
| `docs/superpowers/specs/` | Especificações aprovadas                                    |
| `docs/superpowers/plans/` | Planos de implementação                                     |
| `docs/tarefas/`           | Estado, evidências, decisões e pendências                   |
| `docs/design/`            | Tokens e regras do design system                            |
| `docs/agentes/`           | Roteiros de execução e revisão                              |

Leia [AGENTS.md](AGENTS.md) antes de contribuir e [o estado da Fundação](docs/tarefas/00-fundacao.md)
antes de retomar. O trabalho cotidiano acontece em `homologacao`; a promoção para `main` depende da
homologação validada e da aprovação da pessoa responsável. Software proprietário; consulte [LICENSE](LICENSE).
