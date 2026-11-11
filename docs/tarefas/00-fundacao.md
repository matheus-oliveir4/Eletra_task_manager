# Tarefa 00 — Fundação

- Especificação: `docs/superpowers/specs/2026-11-07-fundacao-design.md`
- Plano: `docs/superpowers/plans/2026-11-07-fundacao.md`
- Execução: subagentes por tarefa, com revisão de especificação e de qualidade antes do push.
- Branch: `homologacao` (remoto `matheus-oliveir4/Eletra_task_manager`).

## Estado em 2026-11-09

| Tarefa | Situação | Commits |
|---|---|---|
| 1. Scaffold, Prettier, scripts | Concluída, revisada e publicada | `b4be759`, `cb01a3c` |
| 2. Banco, Prisma, env, schema | Concluída, revisada e publicada | `f16ace4`, `626ed7b` |
| 3. Infraestrutura de testes | Concluída, revisada e publicada | `a2e0bde`, `f7c6b1e` |
| 4. Utilitários puros | Concluída, revisada e publicada | `d517326`, `1127217` |
| 5. Política de permissões | Concluída, revisada e publicada | `a1270fe`, `1127217` |
| 6. Better Auth, sessão, auditoria | Concluída, revisada e publicada | `ccb853a`, `94f862e`, `3455fea` |
| 7. Seed do master | Concluída, revisada e publicada | `543ebff`, `9867a03`, `6074771` |
| 8. Serviços de usuário | Concluída, revisada e publicada | `c037471`, `de50386`, `0b0ce58` |
| 9. Links de convite e redefinição | Concluída, revisada e publicada | `3484fc3`, `b4bd941`, `4d74165` |
| 10. Perfil e listagem de usuários | Concluída, revisada e publicada | `41032b1`, `8cef0c5` |
| 11. Server Actions | Concluída, revisada e publicada (275 testes) | `87c0c3a`, `3e236cb`, `3c6e3af` |
| 12. Design system | Concluída, revisada e publicada (281 testes) | `22e7509`, `2c774e3`, `0247191` |
| 13. Formulários e telas de autenticação | Concluída, revisada e publicada (310 testes) | `94f6b88`, `7bc093f`, `4cc0c47` |
| 14. Área logada, Início e Meu perfil | Concluída, revisada e publicada (360 testes) | `ab94d3d`, `0ed25ac`, `b9ac838`, `6f866a0`, `1edb96d` |
| 15. Administração > Usuários | Concluída, revisada, publicada e com conferência visual aprovada (388 testes) | `d276d0c`, `13cc45f`, `9b98bd4` |
| 16. Testes E2E e acessibilidade | Concluída, revisada e publicada (389 Vitest; 25 E2E) | `59f6d07`, `fe2a57f`, `c525033` |
| 17. CI, documentação e entrega | Concluída, revisada e publicada; CI verde (389 Vitest; 25 E2E) | `400a69f`, `8720d47`, `87c296b`, `9f9eb8c` |

## Como retomar (fluxo de trabalho)

- Execução por subagentes conforme `AGENTS.md` ("Execução com agentes") e os roteiros em `docs/agentes/`: um
  implementador por tarefa que lê só a seção da tarefa no plano; depois revisão de conformidade e de qualidade
  (modelo mais capaz nas tarefas de segurança ou interface). Correções da revisão vão em commit novo, nunca `--amend`.
- Todo implementador: TDD (vermelho antes do verde), `npm run format` antes do commit, verificação
  `npm test`, `lint`, `typecheck`, `build`, `format:check`; nunca ler/exibir `.env.local`; não faz push.
- O controlador (sessão principal) publica após aprovação:
  `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin homologacao`
  (PowerShell, com sessão `gh auth status` válida).
- Ao mudar comportamento já descrito no plano, o implementador sincroniza o bloco de código do plano.
- Próximo passo: Fundação concluída, com CI verde em `homologacao`. A próxima tarefa é a **Tarefa 01 —
  Homologação**, com briefing e estado em `docs/tarefas/01-homologacao.md` (começa pela Etapa 0, herdada da
  auditoria abaixo). Nenhum PR para `main` foi aberto. A conta do master no `eletra_dev` permanece reservada
  à pessoa responsável.
- A Tarefa 15 foi conferida localmente com `npm run dev` + `curl` sem sessão (`307` para `/login`). A pessoa
  responsável aprovou a conferência visual da Tarefa 15 em 2026-11-08. Não promover `homologacao` para `main`
  antes da homologação configurada e validada e da aprovação da pessoa responsável para a promoção.
- Para retomar em outra sessão: no Claude Code, `/retomar`; no Codex ou em outra ferramenta, peça para seguir
  `docs/agentes/retomar.md`.
- Lições das revisões a repassar aos implementadores: toda action exportada chama `requireUser` (fora do
  try) e valida com Zod, inclusive argumentos ligados por `.bind`; versões enviadas pelo cliente devem
  coincidir com a lida na autorização; checagens de autorização sensíveis a corrida são refeitas dentro da
  transação; contadores de limite são reservados de forma atômica antes da operação cara.
- Interface (lições da Tarefa 12): textos visíveis e acessíveis em português (inclusive `sr-only` dos
  componentes shadcn); usar só tokens do design system (`docs/design/README.md`); contraste AA conferido por
  cálculo (texto ≥ 4.5:1, bordas de campo e foco ≥ 3:1) e ajustado no token, nunca no componente; polyfills do
  Radix para jsdom já estão em `tests/support/setup-dom.ts`; `next/image` usa `preload` (não `priority`).
- Formulários (lições da Tarefa 13): todo título de tela é `<h1>` (o `CardTitle` do shadcn é `<div>`; envolver
  o texto); erro só com mensagem geral foca o `FormMessage` (`data-form-message`) via `useFocusFirstError`;
  chamadas de cliente (`authClient`) em `try/catch`, separando 4xx de 5xx/rede e sem travar o `pending`;
  `Field`/`SelectField` juntam o `aria-describedby` recebido; `SubmitButton` aceita `pending` explícito;
  parâmetros de rota validados com Zod antes de consultar. React 19 limpa campos não controlados após cada
  action: formulários de edição (Tarefas 14 e 15) devem repor `state.values` via `defaultValue`.
- Área logada (lições da Tarefa 14): `getCurrentUser` monta o cabeçalho `cookie` a partir de
  `cookies().getAll()` (não `headers()` nem `cookies().toString()`), para enxergar o cookie trocado por uma action
  no re-render da mesma resposta; boundaries de erro usam `retry` (Next 16.3+) e o `ErrorFallback` compartilhado;
  formulários de edição preservam o digitado com `defaultValue` vindo de `state.values` (+ `key`); conflito de
  versão chama `revalidatePath` para atualizar a versão oculta; itens de menu que enviam form usam
  `onSelect={(e) => e.preventDefault()}`; testes de form que digitam e reenviam esperam a chamada da action e o
  foco antes de conferir o valor (evita corrida sob carga).
- Administração de usuários (lições da Tarefa 15): valide os filtros de URL com Zod, inclusive arrays de
  parâmetros repetidos, e limite o tamanho da busca; formulários e ações de linha precisam de testes de
  contrato, erro de rede, estado pendente e nova tentativa. Diálogos controlados sem `DialogTrigger` devem
  restaurar o foco ao botão que abriu o menu; formulários em diálogo precisam de altura máxima em `dvh` e
  rolagem. `router.refresh()` preserva o estado do Client Component: após conflito, remonte o formulário
  quando a versão recebida do servidor mudar para exibir os dados atuais. A skill `frontend-design:frontend-design`
  citada no plano não está instalada neste ambiente; nenhum pacote ou skill foi instalado na Tarefa 15.
- E2E (lições da Tarefa 16): o setup confirma host local, nome exato `eletra_test` e `current_database()` antes
  de migrations, limpeza e seed; o link do seed é capturado sem aparecer nos logs. Como o Playwright repete
  casos no CI sem repetir o setup global, cada tentativa que cadastra usuário usa matrícula distinta.
  Se houver homônimos, selecione a linha pela matrícula exata. O próprio Playwright limpa `test-results/`
  ao iniciar; capturas persistentes ficam em `output/playwright/task16/` (ignorado pelo Git).
- Páginas com token na URL usam `Referrer-Policy: strict-origin` (cabeçalho no `next.config.ts` + metadata).
  Não usar `no-referrer`: o POST nativo sem JS sairia com `Origin: null` e o Next rejeita a Server Action.
- E2E (lição da Tarefa 17): feche qualquer `npm run dev` desta pasta antes de rodar o Playwright. O Next
  recusa dois `next dev` no mesmo diretório, mesmo em portas diferentes ("Another next dev server is
  already running"). Antes do axe, confira a classe `dark` do `<html>` para garantir o tema auditado.
- Instalação inicial (Tarefa 17): `npm ci` executa `prisma generate` e já exige `DIRECT_URL`; o README
  documenta um valor fictício temporário para o bootstrap, antes da cópia e configuração de `.env.local`.
- Na Tarefa 13 em diante: gerar de novo o link do master com `npm run db:seed` e entregá-lo à pessoa
  responsável para o primeiro acesso (matrícula 5611).

### Banco local

O Docker não roda nesta máquina (hipervisor do Windows desligado por escolha da pessoa responsável).
Desenvolvimento e testes usam o PostgreSQL 17 nativo (porta 5432), usuário `eletra`, bancos `eletra_dev` e
`eletra_test`; URLs no `.env.local`. `docker-compose.yml` fica como alternativa opcional.
Migrations aplicadas em `eletra_dev`: `20261107185012_init`, `20261107185408_restringe_exclusao_e_indice_links`.

## Decisões durante a execução

- `cacheComponents` e `partialPrefetching` desligados no `next.config.ts`: o projeto define cache por rota
  (`dynamic = "force-dynamic"` nas rotas com sessão).
- Tailwind 4 compilado pelo loader `@tailwindcss/turbopack` gerado pelo create-next-app (sem `postcss.config.mjs`).
- Versões efetivas: next 16.4.5, react 19.3.0, typescript 5.9.3, eslint 9.39.5, prisma 7.10.1, zod 4.6.7.
- Relações de autoria (`createdBy`, `revokedBy`, `AuditLog.actor`, `AccessLink.user`) com `onDelete: Restrict`:
  usuários nunca são excluídos, só desativados.
- Pool de conexões por instância configurável em `DATABASE_POOL_MAX` (padrão 5).
- `npm audit`: 8 alertas moderados só na cadeia de lint (`typescript-eslint` via `eslint-config-next`);
  dependências de produção sem alertas. Correção exige `--force` com quebra; reavaliar quando o Next atualizar.
- Superfície HTTP do Better Auth reduzida a `/sign-in/username`, `/sign-out` e `/get-session` (`disabledPaths` e
  allowlist no route handler); demais operações só via `auth.api` no servidor.
- Conta bloqueada (pendente/desativada) recebe o mesmo 401 genérico de senha errada.
- Rate limit do login: 5 tentativas por minuto por IP (`x-forwarded-for`, confiável atrás da Vercel).
- Mutations de usuário exigem que a versão enviada coincida com a lida na autorização (corrida coberta por teste).
- Risco aceito pelo desenho: quem gera o link de convite/redefinição o recebe em claro; master/adm podem, portanto,
  definir a senha de quem administram. Mitigação futura: envio por e-mail direto ao usuário.
- Seed já executado em `eletra_dev` (master pendente); o link válido é gerado de novo com `npm run db:seed`.
- Troca de senha limitada a 5 tentativas por 15 minutos por usuário (tabela `rate_limit`, chave
  `change-password:<id>`), reservadas atomicamente antes da verificação.
- Auditoria da troca de senha é feita após o sucesso, fora da transação do Better Auth (o adaptador Prisma
  dele não usa transação); falha ao auditar é registrada em log e não desfaz a troca. Desvio conhecido de R4.

- Design system: shadcn CLI 4.23 com estilo `radix-nova` (`-p nova`); `cn` vem do pacote `cn` (mantido pelo
  shadcn, substitui clsx + tailwind-merge); `shadcn` fica em devDependencies (só o build usa
  `shadcn/tailwind.css`), deixando `npm audit --omit=dev` sem alertas.
- Ajustes de contraste sobre os tokens do plano: `--destructive` (claro `0.48 0.21 27`, escuro `0.84 0.15 25`) e
  `--input` (claro `0.64 0.02 230`, escuro `0.52 0.035 245`); tabela de razões em `docs/design/README.md`.
- Fontes: variáveis do `next/font` no `<html>`; `font-sans` = Inter; `font-display` e `font-heading` = Quicksand.
- Tarefa 13: `AccessLinkPage` (`src/components/auth/`) compartilhado por `/convite/[token]` e
  `/redefinir-senha/[token]`; classes de campo em `src/components/ui/control-styles.ts` (usadas por `Input` e
  `SelectField`); `SelectField` ainda sem uso (entra na Tarefa 15).
- `agentRules: false` no `next.config.ts`: impede o `next dev` de reescrever o `AGENTS.md`.
- Tarefa 16: 25 E2E cobrem convite sem JavaScript e uso único, cópia do link, login, troca de senha em
  `/perfil`, saída por clique e teclado, desativação, permissões, páginas de erro, auditoria axe nos temas
  claro e escuro e navegação mobile. O axe revelou um nome acessível incompleto no menu de usuário, corrigido.
  Revisões de conformidade e qualidade aprovaram após correções de retry e de homônimos. O orquestrador rodou
  `npm run lint`, `npm run typecheck`, `npm test` (389/389), `npm run build`, `npm run format:check` e
  `npm run test:e2e` (25/25, código 0). A conferência visual de login e link inválido foi feita em desktop e
  celular, nos dois temas; capturas locais em `output/playwright/task16/`.

## Tarefa 17 — CI, documentação e entrega

- Contrato aprovado: `docs/tarefas/tarefa-17-briefing.md`, que complementa e prevalece sobre a seção 17
  do plano. Só CI, documentação e teste; nenhum arquivo de `src/` ou `prisma/` alterado.
- Workflow `CI`: Node 24, PostgreSQL 17 descartável em `eletra_test`, instalação, lint, formatação,
  typecheck, Vitest, Chromium/E2E e build. Permissão somente `contents: read`, cancelamento por branch
  e artefatos de falhas retidos por três dias. Actions verificadas via `gh release list`:
  checkout `v7.0.1`, setup-node `v7.1.0`, upload-artifact `v7.0.2`. Não publica nem usa segredos externos.
- README com PostgreSQL local como padrão, Docker opcional, instalação, variáveis por nome, comandos,
  documentação e isolamento do banco de teste. Markdown permanece ignorado pelo `format:check` existente.
- Primeiro CI (`42723811236`) falhou no typecheck com TS2307 nos imports PNG: o checkout limpo não
  contém `next-env.d.ts`, arquivo gerado e ignorado pelo Git. A reprodução local sem esse arquivo
  retornou código 2 com os mesmos dois erros; o arquivo original foi restaurado em `finally`.
  Na Tarefa 17, o workflow passou a executar `npx next typegen` antes do typecheck, conforme a documentação instalada
  do Next 16.4.5 (`next-env.d.ts` em `node_modules/next/dist/docs/01-app/03-api-reference/05-config/02-typescript.md`).
  README e YAML da Tarefa 17 no plano foram sincronizados; nenhuma alteração em produção é necessária.
  No controle positivo, também sem o arquivo inicialmente, `next typegen` e typecheck retornaram 0.
- TDD no axe: a nova asserção verifica `dark` antes da análise. Controle negativo temporário inverteu o
  tema salvo no teste e fez o caso `tema light › login sem violações sérias` falhar em
  `expect(locator).not.toHaveClass`, recebendo a classe `dark`. O controle foi removido; não houve
  alteração em produção. A execução restrita travou ao encerrar o servidor no Windows após a falha;
  somente sua árvore de processos foi encerrada para prosseguir com a validação.
- No Windows, usamos `npm.cmd` devido à política de execução do PowerShell; a verificação
  usou banco e navegador locais. O Vitest passou com 48 arquivos; o README foi formatado explicitamente.
- O orquestrador repetiu o loop completo com código 0 (389 Vitest e 25 E2E). Revisão única independente
  de conformidade e qualidade aprovada sem apontamentos; o revisor também executou lint e oito E2E axe
  com código 0. O primeiro run falhou pela geração de tipos descrita acima; a correção passou no loop
  local completo, foi novamente aprovada pelo mesmo revisor sem apontamentos e publicada. O orquestrador
  repetiu o loop completo após a correção (389 Vitest, 25 E2E, código 0).
- CI verde confirmado: [run 42724967973](https://github.com/matheus-oliveir4/Eletra_task_manager/actions/runs/42724967973),
  branch `homologacao`, commit `9f9eb8c12f4ff114f29a4eb94d9ace517d27e1ed`, status `completed`, conclusão
  `success`. Instalação, lint, formatação, geração de tipos, typecheck, Vitest, E2E (25 testes) e build
  passaram. O primeiro run falhou e foi corrigido conforme evidência acima; não houve reexecução sem mudança.
- Publicação de workflows exige o escopo `workflow` no GitHub CLI. O primeiro push foi recusado sem
  esse escopo; a pessoa concluiu a autorização pelo navegador antes do push bem-sucedido.
- Capturas de login e link inválido em desktop/celular e ambos os temas já estão em
  `output/playwright/task16/` (não versionadas). Capturas adicionais de convite e área logada ficam com
  a pessoa responsável; nenhum uso do master de desenvolvimento nesta tarefa.

### Critérios F-01 a F-09 — resultados e evidências

| ID | Resultado observado | Evidência |
|---|---|---|
| F-01 | Aplicação executada com PostgreSQL 17 local (`eletra_dev` / `eletra_test`), migrations e seed idempotente; Docker opcional. O master de desenvolvimento foi preservado nesta tarefa. | Banco local documentado acima; `tests/integration/seed.test.ts` cobre criação, link, revogação e master ativo; setup E2E aplica migrations e ativa o master só em `eletra_test`. |
| F-02 | Master cadastra os papéis permitidos; convite ativa a conta e permite login por matrícula/senha. | `tests/integration/users-mutations.test.ts`, `tests/integration/access-links.test.ts` e `e2e/auth-flow.spec.ts` (convite, cópia e login). |
| F-03 | Links de uso único, expirados e revogados são rejeitados; lista mostra o estado. | `tests/unit/lib/access-links.test.ts`, `tests/integration/access-links.test.ts`, `tests/integration/users-queries.test.ts` e E2E de convite reutilizado. |
| F-04 | Política central restringe adm, integrante e convidado por página, serviço e action. | `tests/unit/server/policy.test.ts`, `tests/integration/users-actions.test.ts`, `tests/integration/users-mutations.test.ts` e `e2e/permissions.spec.ts`. |
| F-05 | Desativação encerra sessões e bloqueia login, preservando usuário e autoria. | `tests/integration/auth.test.ts`, `tests/integration/users-mutations.test.ts` e E2E de desativação em `e2e/auth-flow.spec.ts`. |
| F-06 | Versões conflitantes são recusadas; formulários preservam os valores digitados e permitem nova tentativa. | `tests/integration/users-mutations.test.ts`, `tests/integration/users-actions.test.ts`, `tests/unit/components/profile-forms.test.tsx` e `tests/unit/components/user-form.test.tsx`. |
| F-07 | Mutações e links geram auditoria; campos sensíveis são recusados. Exceção conhecida da troca de senha registrada em Decisões. | `tests/integration/audit.test.ts`, `tests/integration/users-mutations.test.ts`, `tests/integration/access-links.test.ts` e `tests/integration/auth.test.ts`. |
| F-08 | Axe sem violações sérias/críticas nos dois temas; rotas conferidas no viewport mobile sem rolagem horizontal. Nova asserção de tema detectou o controle negativo. | `e2e/a11y.spec.ts` verifica a classe no `<html>` antes do axe em login/início/perfil/usuários; `e2e/responsive.spec.ts` cobre mobile; 25 E2E verdes na Tarefa 17. |
| F-09 | Loop completo local e CI remoto verdes na Tarefa 17 (389 Vitest, 25 E2E, lint, formatação, tipos e build). | `npm run lint`, `npm run format:check`, `npx next typegen`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`; [CI 42724967973](https://github.com/matheus-oliveir4/Eletra_task_manager/actions/runs/42724967973), commit `9f9eb8c`. |

## Auditoria da Tarefa 17 (Claude Code, 2026-11-09)

Execução feita no Codex e auditada contra `docs/tarefas/tarefa-17-briefing.md`. Resultado: **aprovada**. Os
sete critérios de aceite foram atendidos; o CI ficou verde nos runs `42724967973` e `42725842231`. As afirmações
novas da spec foram conferidas no código (portas do Compose, `partialIndexes`, arquivos da logo, caixa da
matrícula). Nenhum arquivo de `src/` ou `prisma/` foi alterado e nenhum segredo foi versionado.

Achados, com a ação correspondente (aplicar na Tarefa 01, Etapa 0):

| # | Achado | Ação |
|---|---|---|
| A1 | `npm run typecheck` depende do `next-env.d.ts` gerado: passa na máquina local e falha em checkout limpo. O CI contorna com um passo extra; o loop local não detecta a falha. | `typecheck` passa a ser `next typegen && tsc --noEmit`; retirar o passo extra do CI, do README e do plano. |
| A2 | Este documento passou de 35 KB; a seção da Tarefa 17 repete a mesma verificação várias vezes, contra a economia de contexto (toda retomada o lê). | Compactar a seção da Tarefa 17 sem perder evidências (runs, commits, F-01 a F-09) nem lições. |
| A3 | Mensagens de commit do Codex sem acento ("conclusao", "evidencias"), fora do padrão do histórico. | Conferir a codificação UTF-8 do terminal do Codex no Windows; não reescrever o histórico. |
| A4 | A revisão independente consta só como relato; o repositório não guarda rastro verificável dela. | Registrar no estado o modelo do revisor e o resumo do veredito (aprovado / apontamentos) em uma linha. |

Lição para os próximos briefings: todo comando do loop oficial deve funcionar em checkout limpo, sem
depender de arquivos gerados ou ignorados pelo Git; o CI usa os mesmos comandos do `AGENTS.md`, sem passos extras.

- Tarefa 01, Etapa 0 — revisão única `gpt-6-astra`: conformidade e qualidade aprovadas; uma observação menor
  foi corrigida no commit `043cd04` e a nova revisão foi aprovada sem pendências.

## Auditoria da Tarefa 01, Etapa 0 (Claude Code, 2026-11-10)

Execução feita no Codex (`c151110`..`05c1b51`). Resultado: **aprovada com apontamentos**. Sem `next-env.d.ts`,
`npm run typecheck` saiu com código 0 e recriou o arquivo idêntico; CI verde em `567fea3` (run `42920622925`) e
em `05c1b51` (run `42921627506`). A3 e A4 atendidos. A2 teve efeito mínimo (22,3 → 22,1 KB), mas o "35 KB" da
auditoria anterior estava errado (o documento tinha 22 KB); A2 encerrado sem nova compactação.

- B1. O E2E `senha incorreta recebe mensagem genérica` falhou uma vez no run `42920622925` e passou no retry; foi
  registrado como "investigar se reaparecer", contra o roteiro. Causa provável: clique antes da hidratação. O
  `<form>` do login não tem `method` e os campos têm `name`, então o envio nativo vira
  `GET /login?matricula=…&password=…` e a senha vai para a URL (logs de acesso da Vercel e histórico). A pessoa
  aprovou a correção: Etapa 0.1 de `docs/tarefas/01-homologacao.md`.
- Menores: os commits `567fea3` e `05c1b51` estão sem o rodapé de coautoria, e as linhas novas do documento de
  estado não seguem a quebra de linha usada no resto do texto.

Lição: teste intermitente é defeito a investigar na mesma tarefa, nunca pendência "se reaparecer".
Lição (Etapa 0.1): E2E, build e dev disputam `.next` e CPU; nunca rode `npm run build` (nem o loop completo)
em paralelo com `npm run test:e2e`, nem dois papéis rodando E2E ao mesmo tempo. Formulário com `onSubmit` e
campos `name` precisa de `method="post"`: antes da hidratação, o navegador envia por GET e os campos vão para a URL.

## Pendências fora da Fundação

- Apagar o repositório antigo `matheus-oliveir4/eletra-task-manager` (a autorização `delete_repo` expirou).
- Confirmar a razão social no `LICENSE` (hoje "Eletra Energy Solutions").
- Homologação (Vercel, VPS, PgBouncer, bancos) ainda não configurada. Variáveis a criar na Vercel (Preview e
  Production): `DATABASE_URL`, `DIRECT_URL` (também exigida pelo `prisma generate` do postinstall),
  `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ORG_NAME`, `ORG_TIMEZONE`; opcional `DATABASE_POOL_MAX`.
- Conferência visual logada da Tarefa 14 pela pessoa responsável (menu, celular, temas, perfil, troca de senha).
- Risco aceito: o caminho com o token aparece nos logs de acesso da Vercel (token de uso único, com validade,
  só o hash no banco).
- Trocar a senha local do usuário `postgres` (ficou registrada na conversa).
