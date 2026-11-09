# Tarefa: Fundação do Eletra Task Manager (subprojeto 0)

Status: especificação aprovada em conversa em 2026-11-07; alinhada às decisões da implementação da Fundação.

## Contexto

O Eletra Task Manager é a plataforma colaborativa de projetos, tarefas e sprints descrita em
`prompt_implementacao_gestao_projetos.md`. O produto foi dividido em 7 subprojetos, cada um com
especificação, plano, implementação e validação próprios. A divisão define a ordem, não reduz o escopo.

| # | Subprojeto | Critérios do prompt |
|---|---|---|
| 0 | Fundação (este documento) | base para todos |
| 1 | Organização, equipes, espaços, projetos, compartilhamento, convites, arquivamento | AC-01, 02, 19 |
| 2 | Tarefas, subtarefas, checklists, status, campos, dependências, histórico | AC-03, 06, 11, 20, 21 |
| 3 | Backlog e sprints (planejamento, execução, encerramento) | AC-04, 05, 07, 08, 10 |
| 4 | Colaboração, documentos, aprovações, notificações | AC-09, 13, 18 |
| 5 | Visualizações, capacidade, horas, custos, metas, riscos, painéis | AC-12, 14, 22, 24 |
| 6 | Modelos, formulários, automações, recorrência, integrações, importação/exportação, backup | AC-15, 16, 17, 23, 25 |

## Objetivo

Criar a base técnica e visual sobre a qual todos os módulos serão construídos: projeto Next.js
configurado, banco local, autenticação por matrícula e senha, cadastro de usuários por convite,
camada central de permissões, auditoria, design system e verificação automatizada.

## Decisões

| Tema | Decisão | Motivo |
|---|---|---|
| Autenticação | Better Auth 1.7 com plugin de username | Open source, roda no Next.js, adapter Prisma, sessões no nosso Postgres, sem SaaS. |
| Login | Matrícula + senha; sem autocadastro | Pedido da empresa. Master e adm cadastram e enviam link de convite. |
| Entrega do link | Link copiável; e-mail depois | Envio por e-mail fica "não configurado" até haver provedor; nada é simulado. |
| Organização | Uma organização (a empresa); `organizationId` mantido no modelo | Isolamento previsto pelo prompt sem custo de UI multi-organização. |
| Master | Administrador principal, único e protegido | Nomeia e remove adms; não pode ser alterado nem desativado. |
| Permissões | Autorização na aplicação com escopo centralizado (abordagem A) | Testável, compatível com PgBouncer; pode evoluir para RLS sem reescrever regras. |
| UI | Tailwind CSS 4 + shadcn/ui; temas claro e escuro | Componentes acessíveis (Radix) e personalizáveis por tokens. |
| Identidade | Derivada de `Logo_eletra.png` | Não há Figma nem guia de marca. |
| Ambiente | PostgreSQL local como padrão; Docker opcional; código e CI no GitHub | Vercel, VPS e homologação ainda dependem de configuração. |

### Versões (conferidas no npm em 2026-11-07)

Next.js 16.4, React 19.3, Prisma 7.10 (estável; o 8 está em RC e o Better Auth suporta até o 7),
`@prisma/adapter-pg` 7.10, Better Auth 1.7, Tailwind 4.3, shadcn 4, Zod 4.6, Vitest 5.1,
Playwright 1.65. Versões efetivas: ESLint 9.39.5 e TypeScript 5.9.3 (compatíveis com a configuração do
Next e `typescript-eslint` instalada). Node 24 (local e CI).

## Requisitos

### R1. Estrutura e ambiente

- Next.js App Router, TypeScript `strict`, npm.
- Estrutura:

  ```
  src/app/(auth)/            login, aceitar convite / definir senha
  src/app/(app)/             área logada: layout, Início, Meu perfil, Administração > Usuários
  src/app/api/auth/[...all]/ handler do Better Auth
  src/server/db.ts           PrismaClient singleton (server-only)
  src/server/auth/           config Better Auth, getSession(), requireUser()
  src/server/authz/          política central e escopos de consulta
  src/server/users/          serviços e Server Actions de usuários e links
  src/server/audit/          registro de auditoria
  src/lib/env.ts             validação Zod das variáveis de ambiente
  src/lib/dates.ts           formatação no fuso da organização
  src/components/ui/         componentes shadcn
  src/components/            componentes do design system
  prisma/                    schema, migrations, seed
  tests/  e2e/  docs/
  ```

- Prisma 7 com `prisma.config.ts` e `@prisma/adapter-pg`. A aplicação usa `DATABASE_URL`; as
  migrations usam `DIRECT_URL`. Uma única instância de `PrismaClient` por processo.
- PostgreSQL local com `eletra_dev` e `eletra_test`; Docker é uma alternativa opcional via
  `docker-compose.yml`, com `db-dev` (porta 54320, volume persistente) e `db-test` (porta 54330, tmpfs,
  descartável). Testes só aceitam host local e nome terminado em `_test`, sem parâmetros na URL;
  o E2E exige o nome exato `eletra_test` e confirma `current_database()` antes de escrever.
- `.env.example` com todas as variáveis e valores fictícios: `DATABASE_URL`, `DIRECT_URL`,
  `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SEED_MASTER_MATRICULA`, `SEED_MASTER_NAME`,
  `ORG_NAME`, `ORG_TIMEZONE`, `TEST_DATABASE_URL` e `DATABASE_POOL_MAX`. Variáveis da aplicação são
  declaradas e validadas em `src/lib/env.ts`; `DIRECT_URL`, `TEST_DATABASE_URL` e `SEED_*` são validadas
  nas ferramentas que as consomem. `AUTH_RATE_LIMIT_DISABLED` é exclusiva dos testes locais/E2E e
  recusada com `NODE_ENV=production`; nunca deve ser configurada na hospedagem.
- Seed idempotente: cria a organização e o master a partir das variáveis de seed. Não define senha:
  gera um link de definição de senha e o imprime no terminal. Se o master já existir e estiver ativo,
  não faz nada; se estiver pendente, gera um link novo e revoga o anterior.
- Arquivos em `src/server/` importam `server-only`. Regra `no-restricted-imports` do ESLint proíbe
  importar `@/server/db` fora de `src/server/`.

### R2. Modelo de dados

- **Organization**: `id`, `name`, `timezone` (padrão `America/Sao_Paulo`), `createdAt`, `updatedAt`.
- **User** (tabela do Better Auth, estendida):
  - `name`, `username` (matrícula normalizada: sem espaços nas pontas, minúsculas no Better Auth),
    `displayUsername` (exibida em maiúsculas);
  - `email`: valor interno obrigatório do Better Auth, `<matrícula>@usuarios.invalid`; nunca exibido;
  - `contactEmail` (opcional), `role` (`MASTER | ADMIN | MEMBER | GUEST`),
    `status` (`PENDING | ACTIVE | DISABLED`), `organizationId`, `createdById`, `version` (inteiro,
    começa em 1), `disabledAt`, `createdAt`, `updatedAt`.
  - Restrição: no máximo um `MASTER` por organização (índice único parcial via preview `partialIndexes` do Prisma).
- **Session, Account, Verification**: tabelas padrão do Better Auth.
- **AccessLink**: `id`, `userId`, `purpose` (`INVITE | PASSWORD_RESET`), `tokenHash` (SHA-256, único),
  `status` (`PENDING | ACCEPTED | REVOKED`), `expiresAt`, `createdById`, `createdAt`, `acceptedAt`,
  `revokedAt`, `revokedById`. "Expirado" é calculado na leitura (`PENDING` e `expiresAt` no passado).
- **AuditLog**: `id`, `organizationId`, `actorId` (opcional, para ações do sistema como o seed),
  `action`, `entityType`, `entityId`, `before` (JSON), `after` (JSON), `createdAt`. Nunca guarda senha,
  hash nem token.

### R3. Fluxos de autenticação e usuários

1. **Cadastro**: master ou adm informa matrícula, nome, papel e e-mail de contato opcional. O usuário
   nasce `PENDING`, sem senha. Um link de convite (validade 7 dias, uso único) é gerado e o token em
   claro é exibido uma única vez com botão "Copiar". Matrícula duplicada gera erro no campo.
2. **Aceite**: `/convite/[token]` mostra nome e matrícula e pede a senha (com confirmação). Ao concluir,
   o usuário passa a `ACTIVE`, o link a `ACCEPTED`, e a sessão é aberta. Link inválido, usado, revogado ou
   expirado mostra a mesma mensagem genérica, sem revelar se a matrícula existe.
3. **Login**: matrícula + senha. Erro genérico "Matrícula ou senha inválidas". Rate limit do Better Auth
   com armazenamento no banco. Usuários `PENDING` ou `DISABLED` não entram (mesma mensagem genérica).
4. **Redefinição de senha**: master ou adm gera um link de redefinição (validade 24 h) para os
   usuários que pode administrar (ver R4). Gerar um link novo revoga os links pendentes anteriores do usuário. Ao usar,
   o usuário define nova senha e todas as suas sessões são encerradas.
5. **Revogar link**: master ou adm revoga um link pendente; ele deixa de funcionar imediatamente.
6. **Desativar / reativar**: desativar define `DISABLED`, preenche `disabledAt` e encerra todas as
   sessões. Reativar volta a `ACTIVE` se o usuário já tinha senha, ou a `PENDING` caso contrário.
   Nada é apagado; o nome continua visível na autoria e na auditoria.
7. **Meu perfil**: qualquer usuário ativo edita o próprio nome e troca a própria senha (exige a senha
   atual; encerra as outras sessões).
8. **Senha**: mínimo 10 e máximo 128 caracteres, sem regras de composição. Hash pelo Better Auth.

Páginas de convite e redefinição usam `Referrer-Policy: strict-origin` no cabeçalho e metadata para
não enviar o caminho com token a outros destinos e preservar o POST nativo sem JavaScript. O caminho
ainda pode aparecer nos logs de acesso da Vercel (risco aceito; validade limitada, uso único e só hash no banco).

### R4. Permissões

Função pura `can(ator, ação, alvo)` em `src/server/authz/policy.ts`.

| Ação | Master | Adm | Integrante / Convidado |
|---|---|---|---|
| Ver Administração > Usuários | ✓ | ✓ | ✗ |
| Criar, editar, gerar ou revogar link, desativar e reativar integrante ou convidado | ✓ | ✓ | ✗ |
| Criar, editar, gerar ou revogar link, desativar e reativar adm | ✓ | ✗ | ✗ |
| Alterar ou desativar o master | ✗ | ✗ | ✗ |
| Atribuir o papel `MASTER` | ✗ | ✗ | ✗ |
| Editar o próprio nome e trocar a própria senha | ✓ | ✓ | ✓ |

- Toda Server Action segue: `requireUser()` → validação Zod → `authorize()` → execução em transação
  com `AuditLog` na mesma transação. O retorno é um resultado tipado
  (`{ ok: true, data } | { ok: false, error }`) com erros por campo quando houver.
- Exceção conhecida: a auditoria da troca de senha acontece após o sucesso, fora da transação do
  Better Auth (seu adaptador Prisma não usa transação); falha de auditoria é registrada e não desfaz
  a senha. A troca é limitada a 5 tentativas por 15 minutos por usuário, reservadas atomicamente.
- `requireUser()` lê a sessão e o usuário do banco a cada requisição e rejeita `DISABLED` e `PENDING`,
  mesmo com sessão válida.
- Páginas da Administração verificam a permissão no servidor e mostram o estado "sem permissão";
  a verificação também ocorre dentro de cada ação, não só no layout.
- O tipo `PermissionLevel` (`VIEW < COMMENT < EDIT < ADMIN`, mais o sinalizador `FINANCE`) fica
  definido para uso a partir do subprojeto 1.

### R5. Concorrência

Edições de usuário enviam a `version` vista pelo usuário. A atualização usa
`where: { id, version }` e incrementa a versão. Se nada for atualizado, a ação devolve um conflito com
quem alterou e quando (a partir da auditoria), e o formulário mantém o que foi digitado. Essa convenção
vale para as entidades dos próximos subprojetos.

### R6. Design system

- **Cores** a partir da logo: primária azul (ações, links, foco, navegação ativa); acento verde-limão
  usado com moderação e nunca como texto sobre fundo claro; neutros levemente azulados; cores
  semânticas (sucesso, aviso, perigo, informação) sempre com ícone e texto. Escalas em OKLCH, contraste
  AA verificado nos dois temas.
- **Tipografia** via `next/font`: sans geométrica arredondada para títulos e marca (candidata:
  Quicksand) e sans de alta legibilidade para interface e dados (candidata: Inter), com números
  tabulares em tabelas e datas.
- **Tokens** como variáveis CSS do Tailwind 4 e do shadcn em `globals.css`, uma vez por tema. Sem cores
  hexadecimais nem tamanhos arbitrários nos componentes.
- **Tema** com `next-themes`: claro, escuro e sistema.
- **Logo**: um PNG transparente para ambos os temas e um símbolo em `public/brand/`.
  Substituir pelo SVG oficial quando disponível.
- Guia curto em `docs/design/README.md` com tokens, escalas e regras de uso.

### R7. Interface

- Área logada mobile-first. Desktop: barra lateral recolhível com logo e seções disponíveis; barra
  superior com alternância de tema e menu do usuário (perfil, trocar senha, sair). Celular: barra
  lateral em menu deslizante com botão rotulado.
- Seções que ainda não existem não aparecem (nada de botões que não funcionam). A busca entra quando
  houver conteúdo para buscar.
- Telas: Login; Aceitar convite / definir senha; Redefinir senha; Início (boas-vindas e atalhos para o
  que existe); Meu perfil; Administração > Usuários (tabela com busca por nome ou matrícula, filtro por
  papel e status, estado do convite, ações criar, editar, gerar link, revogar link, desativar, reativar;
  no celular, lista de cartões).
- Estados: carregamento (`loading.tsx` com skeleton), vazio, erro (`error.tsx` sem detalhes internos),
  sem permissão e `not-found.tsx`.
- Formulários: rótulos visíveis, erro por campo, foco no primeiro erro, botão com estado "Salvando…",
  dados preservados em erro recuperável.
- Acessibilidade WCAG 2.2 AA: `lang="pt-BR"`, link "Pular para o conteúdo", foco visível, navegação
  completa por teclado, `prefers-reduced-motion`, alvos de toque de pelo menos 24 px.
- Cada página tem título próprio no formato "Usuários · Eletra Task Manager".
- Datas formatadas no fuso da organização; aviso discreto quando o fuso do navegador for diferente.

### R8. Qualidade e repositório

- Scripts: `dev`, `build`, `start`, `lint`, `format`, `format:check`, `typecheck`, `test`, `test:e2e`, `postinstall`
  (`prisma generate`), além de scripts auxiliares para banco (subir containers, migrar e semear).
- CI do GitHub Actions (`.github/workflows/ci.yml`) com Node 24, lint, `format:check`, typecheck, Vitest
  (PostgreSQL 17 como serviço), Chromium/E2E e build, em pushes e PRs para `homologacao` e `main`.
  Sem segredos externos nem deploy; credenciais fictícias exclusivas do banco descartável do job.
- Git local com a branch `homologacao`, Conventional Commits, um commit por etapa verde.
- `.gitignore` cobre `.env*` (exceto `.env.example`), `.local-keys/`, `node_modules/`, `.next/`,
  relatórios de teste.

## Restrições

- Seguir o AGENTS.md: Server Components por padrão, `"use client"` no menor componente, Zod em toda
  entrada, autorização dentro de cada ação, nada de segredos no código ou em logs.
- Não usar banco de homologação nem de produção; testes só no banco local descartável de teste.
- Não instalar dependências sem confirmar nome exato, existência e manutenção.
- Não desativar regras de lint ou do type-check para fazer passar.

## Critérios de aceite

| ID | Critério | Coberto por |
|---|---|---|
| F-01 | `npm ci` (com `DIRECT_URL` definida), PostgreSQL local, migrations e seed deixam a aplicação rodando localmente, com o link de definição de senha do master impresso no terminal; Docker é opcional. | Execução manual documentada + teste de integração do seed |
| F-02 | O master cria adm, integrante e convidado; cada um ativa a conta pelo link e entra com matrícula e senha. | Integração + E2E |
| F-03 | Link de convite ou redefinição é de uso único, expira, pode ser revogado, e o estado aparece na lista. | Unitário (estado) + integração + E2E |
| F-04 | Adm não cria nem altera adm ou master; integrante e convidado não acessam a Administração por página, ação ou link direto. | Unitário (política em tabela) + integração + E2E |
| F-05 | Usuário desativado perde a sessão imediatamente e não consegue entrar; sua autoria continua legível. | Integração + E2E |
| F-06 | Edição concorrente de usuário mostra o conflito sem perder o que foi digitado. | Integração + componente |
| F-07 | Toda mudança de usuário, papel, status ou link gera auditoria com antes e depois, sem dados sensíveis. | Integração |
| F-08 | Temas claro e escuro, layouts de celular e desktop sem rolagem horizontal, axe sem violações sérias ou críticas. | E2E com `@axe-core/playwright` |
| F-09 | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:e2e` e `npm run build` passam. | Loop local + CI |

## Testes

- **Unitários (Vitest)**: política `can()` em tabela (todos os papéis contra todas as ações); schemas
  Zod; normalização da matrícula; geração e hash de token; cálculo de expiração; formatação de datas e
  fusos.
- **Integração (Vitest + banco local de teste)**: cada Server Action com entrada válida, inválida, sem permissão e,
  quando aplicável, conflito de versão; casos de link usado duas vezes, revogado e expirado; usuário
  desativado com sessão; auditoria gerada. Dados limpos a cada teste.
- **Componentes (Testing Library)**: formulários com erro por campo, preservação dos dados e estado de
  salvamento.
- **E2E (Playwright, contra `eletra_test`)**: fluxo completo de convite; login inválido; acesso direto à
  Administração por integrante; desativação com logout; navegação por teclado no login; viewport de
  celular; axe nos dois temas, conferindo a classe `dark` do `<html>` antes da análise.

## Fora do escopo

- Equipes, espaços, projetos e todo o restante dos subprojetos 1 a 6.
- Transferência do papel de master.
- Envio de e-mail, login com Google ou SSO, autenticação em dois fatores.
- Deploy na Vercel, VPS, PgBouncer e bancos de homologação e produção. Ficam como
  pendência bloqueada em `docs/tarefas/00-fundacao.md` até a infraestrutura existir.

## Pendências de informação (AGENTS.md)

URL de homologação, nomes dos bancos e usuários, alias SSH e documento de infraestrutura serão
definidos quando a VPS e a Vercel forem configuradas.

## Plano

O plano detalhado será escrito em documento próprio após a aprovação desta especificação. Etapas
previstas, cada uma com commit próprio:

1. Repositório, scaffold do Next.js, ESLint, Prettier, TypeScript e scripts.
2. Docker Compose, Prisma, `env.ts`, schema inicial, migration e singleton.
3. Infraestrutura de testes (Vitest com `db-test`, Playwright).
4. Política de permissões e utilitários puros (testes primeiro).
5. Better Auth com username, sessão, `requireUser()` e seed do master.
6. Serviços e Server Actions de usuários, links e auditoria (testes de integração primeiro).
7. Design system: tokens, temas, fontes, logo e guia.
8. Telas de autenticação (login, convite, redefinição).
9. Área logada: layout, Início, Meu perfil, Administração > Usuários.
10. E2E, acessibilidade, CI e revisão final do diff.
