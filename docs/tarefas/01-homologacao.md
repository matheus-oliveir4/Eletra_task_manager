# Tarefa 01 — Homologação (Vercel + PostgreSQL na VPS)

Briefing e documento de estado desta tarefa. Leia antes `AGENTS.md` (Parte 2: "Branches e homologação",
"Banco de dados PostgreSQL na VPS", "Segredos e configuração", "Acesso à VPS") e o "Como retomar" de
`docs/tarefas/00-fundacao.md`. Não há seção no plano da Fundação: **este arquivo é o contrato**.

## Objetivo

Colocar a Fundação no ar no ambiente de homologação: deploy Preview da branch `homologacao` na Vercel,
conectado a um banco de homologação na VPS por um pooler com SSL, com migrations aplicadas, master de
homologação ativo e os fluxos principais validados na URL estável da branch. Produção fica fora.

## Divisão de responsabilidades

A maior parte da infraestrutura é configurada **pela pessoa responsável**. O agente não altera VPS,
firewall nem variáveis da Vercel (`AGENTS.md`); ele prepara, confere e valida.

| Quem | O quê |
|---|---|
| Pessoa | PostgreSQL e pooler na VPS, TLS, firewall, usuários do banco, projeto e variáveis na Vercel, alias SSH local, autorização do MCP da Vercel (`/mcp`) |
| Agente | Etapa 0, `docs/infra.md`, checklist para a pessoa, conferências, backup, `migrate deploy`, seed de homologação, validação na URL e registro das evidências |

## Entradas da pessoa (pedir numa única pergunta, antes da Etapa 1)

Campos `< >` do `AGENTS.md` que esta tarefa preenche (só nomes, nunca senhas ou URLs de conexão):

1. `<url-preview-homologacao>`: URL estável da branch na Vercel (ou domínio próprio).
2. `<nome_db_hml>` e `<nome_db_prod>`.
3. `<usuario_leitura_hml>` e `<usuario_escrita_hml>`.
4. `<alias-ssh-hml>`.
5. `<caminho-doc-infra>`: proposta `docs/infra.md`.

Estado da infraestrutura (perguntar, não presumir):

6. A VPS já tem PostgreSQL? Qual versão? Qual pooler (PgBouncer?) e em qual modo (`transaction`)?
7. O pooler terá certificado TLS válido para um hostname (ex.: Let's Encrypt) ou autoassinado? (ver Riscos)
8. O projeto da Vercel já existe e está ligado ao repositório? Qual plano (IPs fixos de saída)?
   A proteção de deployment (Vercel Authentication) fica ligada no Preview?
9. Região das funções na Vercel (o padrão costuma ficar nos EUA; a VPS fica onde?).
10. Matrícula e nome do master de homologação (variáveis `SEED_*` usadas só na execução local do seed).

Depois das respostas, substitua os campos no `AGENTS.md` e inclua essa mudança no commit da etapa.

## Requisitos

- R1. A branch `homologacao` gera deploy Preview `Ready` com o commit esperado.
- R2. As variáveis do Preview apontam **só** para o banco de homologação, de preferência limitadas à branch
  `homologacao`: `DATABASE_URL` (pooler, SSL), `DIRECT_URL` (exigida também pelo `prisma generate` do
  build), `BETTER_AUTH_SECRET` (diferente do local), `BETTER_AUTH_URL` (a URL estável com `https://`),
  `ORG_NAME`, `ORG_TIMEZONE` e, se quiser, `DATABASE_POOL_MAX`. `AUTH_RATE_LIMIT_DISABLED` **não** pode existir.
- R3. Migrations aplicadas em `<nome_db_hml>` com `npx prisma migrate deploy`, pelo túnel SSH, após
  `SELECT current_database(), current_user;` e backup `pg_dump`.
- R4. Seed executado uma vez em homologação. O link do master vai direto para a pessoa e não aparece em
  logs, commits nem no documento.
- R5. Validação na URL estável: login, ativação do master pelo link, Início, Perfil, Administração >
  Usuários, convite de um usuário de teste, saída. Capturas em desktop e celular, nos dois temas.
- R6. `docs/infra.md` descreve a topologia (Vercel → pooler com TLS → PostgreSQL), nomes de bancos e
  usuários, alias SSH, procedimento de túnel, backup e migration, **sem host, IP, senha ou chave**.

## Etapas

### Etapa 0 — Ajuste herdado da auditoria da Tarefa 17 (pode começar já)

O comando oficial `npm run typecheck` passa localmente e falha em checkout limpo, porque depende do
`next-env.d.ts` gerado. O CI contorna com um passo extra, e o loop local não detectaria a mesma falha.

- `package.json`: `"typecheck": "next typegen && tsc --noEmit"`.
- Retire o passo `npx next typegen` do `ci.yml` e a instrução equivalente do README (linha da tabela e
  parágrafo "Em um checkout limpo..."). Sincronize o bloco YAML da Tarefa 17 no plano.
- Verificação: apague temporariamente o `next-env.d.ts`, rode `npm run typecheck` (código 0) e confira
  que ele foi recriado. Depois rode o loop completo e confirme o CI verde após o push.
- Commit `chore:` próprio. Revisão única.
- Na mesma etapa, os demais achados da auditoria (`docs/tarefas/00-fundacao.md`, "Auditoria da Tarefa 17"):
  A2 compactar a seção da Tarefa 17 daquele documento (commit `docs:` separado); A3 conferir que as
  mensagens de commit saem com acentos; A4 registrar em uma linha o modelo e o veredito de cada revisão.

### Etapa 0.1 — Login sem envio nativo da senha (achado B1 da auditoria da Etapa 0)

Antes da hidratação, o `<form>` do login ([login-form.tsx](../../src/app/(auth)/login/login-form.tsx)) é
enviado pelo navegador como `GET /login?matricula=…&password=…`: a senha vai para a URL e a tela recarrega
sem mensagem (causa provável do E2E intermitente do run `42920622925`). Só o login usa `onSubmit`; os demais
formulários usam Server Actions, que já enviam por POST.

- R0.1-1. O `<form>` do login declara `method="post"`: um envio nativo nunca coloca credenciais na URL.
- R0.1-2. O botão "Entrar" é renderizado desativado no HTML do servidor e só fica ativo depois da hidratação
  (sem `setState` em efeito; preferir `useSyncExternalStore` com snapshot de servidor `false`). Com o botão
  padrão desativado, Enter num campo também não envia.
- R0.1-3. Nada muda no fluxo hidratado: validação Zod, mensagens 429/4xx/5xx, foco no erro, `pending`.
- Testes (TDD): unitário de `method="post"`; unitário com `renderToString` provando o botão desativado no
  HTML do servidor e ativo após `render`; E2E com JavaScript desativado (`javaScriptEnabled: false`)
  preenchendo os campos e apertando Enter, conferindo que a URL não contém `password` nem a matrícula; o E2E
  de senha incorreta passa a depender do botão ativo (o `click` do Playwright já espera `enabled`).
- Critérios: testes acima vistos falhar antes; loop completo e `npm run test:e2e` verdes; CI verde sem
  `flaky` no relatório do Playwright.
- Revisão **completa** (toca autenticação e interface). Fora do escopo: outros formulários, mudanças no
  Better Auth e no rate limit.

### Etapa 0.2 — CA própria do banco na conexão da aplicação (`DATABASE_SSL_CA`)

Decisão da pessoa (2026-11-10): o PgBouncer da Eletra usa certificado de uma CA própria (`docs/infra.md`). No
`pg` 8.23.1, os parâmetros da URL sobrescrevem a opção `ssl` do código (`connection-parameters.js`, linha 60), e
uma URL sem `sslmode` não cria a chave `ssl`. O `PrismaPg` repassa a configuração ao `pg.Pool`.

- R0.2-1. `src/lib/env.ts`: `DATABASE_SSL_CA` opcional. Aceita o PEM com quebras reais ou com `\n` literais
  (normalizar). Se definida: precisa conter `-----BEGIN CERTIFICATE-----`, e a `DATABASE_URL` não pode ter
  `sslmode`, `sslrootcert`, `sslcert`, `sslkey` nem `ssl` (mensagem explicando que a URL anularia a CA).
- R0.2-2. Com `VERCEL_ENV` igual a `preview` ou `production`, `DATABASE_SSL_CA` é obrigatória (falha fechada:
  nada de conexão sem TLS verificado na Vercel). Local, CI e testes seguem sem ela.
- R0.2-3. `src/server/db.ts`: com a CA definida, o `PrismaPg` recebe `ssl: { ca }`; sem ela, nada muda. Extraia
  a montagem da configuração para uma função pura testável.
- R0.2-4. `.env.example` (comentada, com a explicação), README (tabela de variáveis) e `docs/infra.md` coerentes.
- Testes (TDD): unitários do schema (válida, sem `BEGIN CERTIFICATE`, com `sslmode` na URL, `\n` literal
  normalizado, obrigatória em `preview` e `production`, opcional sem `VERCEL_ENV`) e da função de configuração
  (com e sem CA). Teste manual pelo orquestrador: conexão pelo túnel com a função real e a CA.
- Revisão **completa** (toca `src/` e a segurança da conexão). Fora do escopo: seed (usa
  `sslmode=verify-full&sslrootcert=` na URL do comando), Better Auth, outros parâmetros do pool.

### Etapa 1 — Preparação (sem infraestrutura)

- Faça a pergunta das "Entradas da pessoa" e preencha o `AGENTS.md`.
- Crie `docs/infra.md` e um checklist curto para a pessoa, com variáveis por ambiente, regra do firewall,
  TLS, `pool_mode`, usuário da aplicação sem superusuário e usuários de leitura e escrita separados.
- Confira na documentação instalada (`node_modules`) os pontos dos Riscos 1 a 3 antes de recomendar valores.

### Etapa 2 — Infraestrutura (pessoa)

O agente espera, sem executar nada na VPS nem na Vercel. Quando a pessoa avisar, ele confere sem expor
segredos: túnel aberto, `current_database()` e `current_user` corretos, e o pooler aceitando TLS.

### Etapa 3 — Banco de homologação (agente, com aprovação explícita antes de escrever)

1. Túnel: `ssh -L <porta-local>:localhost:5432 <alias-ssh-hml>`. Use uma porta local diferente da 5432,
   onde já roda o PostgreSQL local.
2. Leitura antes de escrita: `current_database()`, `current_user`, `_prisma_migrations` (se existir).
3. `pg_dump` antes da migration, mesmo com o banco vazio. Guarde o dump fora do repositório.
4. `npx prisma migrate deploy` com `DIRECT_URL` de homologação **só no ambiente do comando**. Nunca edite o
   `.env.local` para isso e nunca rode `migrate dev`, `reset` ou `db push`.
5. `npm run db:seed` com as variáveis de homologação no ambiente do comando. Entregue o link à pessoa.

### Etapa 4 — Deploy e validação

- Push em `homologacao` (pode ser o commit da Etapa 1). Acompanhe o deploy: com o MCP da Vercel autorizado,
  leia status e logs; sem ele, peça à pessoa o status e o commit. Confira se o CI também ficou verde.
- Smoke sem login: `curl -sI` na URL (200 em `/login`, `Referrer-Policy: strict-origin` em `/convite/x`,
  307 de `/` para `/login`).
- Fluxos do R5 no navegador. Use **só a URL estável**: a origem precisa coincidir com `BETTER_AUTH_URL` (Risco 4).
- Registre as evidências neste arquivo, na seção "Estado".

### Etapa 5 — Fechamento

Loop completo, atualização deste arquivo e do `00-fundacao.md` (pendências de homologação resolvidas),
entrega à pessoa e pergunta sobre a promoção. O PR `homologacao` → `main` só é aberto com aprovação explícita
e com a produção configurada. Isso é outra tarefa.

## Riscos e pontos a confirmar

1. **SSL no `pg` 8.23.1 instalado:** `sslmode=require` é tratado como `verify-full` (conferido em
   `node_modules/pg-connection-string/index.js`, aviso `deprecatedSslModeWarning`). Com certificado
   autoassinado, a conexão da Vercel falha. Prefira certificado válido para o hostname do pooler com
   `sslmode=verify-full`. A alternativa (`uselibpqcompat=true&sslmode=require`) cifra, mas não autentica o
   servidor; só com aprovação.
2. **PgBouncer em modo `transaction` com `@prisma/adapter-pg`:** confira na documentação do Prisma 7 e do
   PgBouncer instalado se precisa de algum parâmetro (prepared statements, `max_prepared_statements`). Não presuma.
3. **Conexões serverless:** mantenha `DATABASE_POOL_MAX` baixo (padrão 5). O limite real fica no pooler.
4. **Origem do Better Auth:** só a origem de `BETTER_AUTH_URL` é confiável. Login pela URL de um deployment
   específico (hash) será recusado. Não adicione `trustedOrigins` com curinga para contornar.
5. **Proteção de deployment da Vercel:** se estiver ligada, o `curl` recebe 401/302 da Vercel e não da
   aplicação. Combine com a pessoa antes do smoke.
6. **Links de convite** usam `BETTER_AUTH_URL`. Se a URL estiver errada, o link aponta para outro lugar.
7. **Rate limit do login** usa `x-forwarded-for`, que é confiável atrás da Vercel. Não desative em homologação.

## Critérios de aceite

1. `npm run typecheck` passa em checkout limpo, e o CI fica verde sem o passo extra de typegen.
2. Campos `< >` da tarefa preenchidos no `AGENTS.md`; `docs/infra.md` sem nenhum segredo, host ou IP.
3. Deploy Preview `Ready` com o commit esperado, conectado a `<nome_db_hml>` (conferido no banco, não só no código).
4. Migrations de homologação iguais às de `prisma/migrations`, com backup anterior registrado (nome e data,
   não o conteúdo).
5. Fluxos do R5 validados na URL estável, com capturas fora do Git.
6. Nenhum segredo, URL de conexão ou link de convite em arquivo versionado, log de commit ou captura.

## Fora do escopo

Produção (banco, variáveis, domínio), PR para `main`, mudanças de schema, novas funcionalidades, branch
protection, envio de e-mail e a skill `deploy-homologacao`. A skill pode ser proposta no fechamento, se o fluxo
se repetir.

## Execução e revisão

- **Nível de revisão:** única para a Etapa 0 e para a documentação. Se alguma correção tocar `src/` (ex.:
  configuração de SSL no `db.ts` ou origem no Better Auth), passa a ser **completa** e a pessoa é avisada
  antes (`AGENTS.md`, seção 5: autenticação).
- **Modelos no Codex:** implementador com esforço Médio. Revisor: o mais capaz.
- Saída de comandos em arquivo (`> /tmp/<nome>.log 2>&1; echo "EXIT=$?"`, depois `tail -40`).
- Nunca leia nem exiba `.env.local`. Variáveis de homologação só no ambiente do comando, digitadas pela
  pessoa ou carregadas de um arquivo fora do repositório que o agente não lê.

## Estado

- 2026-11-09: briefing criado após a auditoria da Tarefa 17. Nenhuma etapa iniciada. Execução combinada para
  2026-11-10, começando pela Etapa 0; a pergunta das "Entradas da pessoa" é feita no início da Etapa 1.
- 2026-11-10: Etapa 0 concluída em `homologacao` (`c151110`, `4983102`, `043cd04`, `567fea3`). Sem `next-env.d.ts`, `npm run typecheck` recriou o arquivo e saiu com código 0. Loop local: lint, typecheck, Vitest (389/389), build e format:check verdes. Revisão única `gpt-6-astra`: conformidade e qualidade aprovadas após uma correção documental. `git log -1 --format=%B` preservou os acentos; nenhuma reescrita de histórico ou mudança em `src/` ou `prisma/`.
- CI [42920622925](https://github.com/matheus-oliveir4/Eletra_task_manager/actions/runs/42920622925) da branch `homologacao`, commit `567fea3`, concluído com sucesso. O E2E registrou uma tentativa intermitente no caso de senha incorreta e passou no retry; investigar se reaparecer. Próximo passo: pedir as dez entradas da pessoa e só então iniciar a Etapa 1 em outra sessão.
- 2026-11-10 (Claude Code): auditoria da Etapa 0 em `00-fundacao.md`; Etapa 0.1 especificada.
- 2026-11-10: a pessoa autorizou o agente a configurar a VPS pelo alias `airflow-vps` (chave já existente na
  máquina) e pediu uma instância própria para a aplicação, com os bancos de homologação **e** produção. Decisões:
  CA própria fixada para o TLS (variável `DATABASE_SSL_CA`, exige ajuste em `src/server/db.ts` e `env.ts`) e uma
  instância com dois bancos. A VPS é compartilhada (Docker Swarm com n8n, Evolution, Typebot, Airflow, ERP);
  nenhum serviço existente foi alterado ou reiniciado. Criado o stack `eletra`: PostgreSQL 17.11 sem porta
  publicada, PgBouncer 1.26.1 na 6544 com TLS, bancos `eletra_hml` e `eletra_prod` vazios (sem migrations nem
  dados) e cinco usuários (`docs/infra.md`). Conferido: TLS `verify-full` com a CA, isolamento entre bancos, recusa
  sem TLS, sem CA e com senha errada; túnel e `prisma migrate status` (2 migrations pendentes) pela máquina local.
  Pendente: alcance externo da 6544 (desta máquina nem as portas compartilhadas respondem).
- 2026-11-10: Etapa 0.1 concluída (`f212517`, `de32909`): `method="post"` e botão "Entrar" desativado até a
  hidratação (`useHydrated`). Revisão completa: conformidade (Opus 5.5) ✅ com observações; qualidade (Opus 5.5)
  pediu 2 ajustes importantes e 1 menor nos testes (espera da hidratação no E2E de teclado, E2E sem JavaScript
  determinístico, unitário com hidratação real), corrigidos e aprovados na re-revisão. Verificação do
  orquestrador: loop completo (392 Vitest) e E2E (26, 0 flaky). Uma falha do `globalSetup` na re-revisão
  coincidiu com o `npm run build` do orquestrador rodando em paralelo; repetido sem concorrência, passou.
- Pendências da Etapa 0.1: aviso em `<noscript>` no login ("Ative o JavaScript para entrar"); em
  `e2e/helpers.ts:30`, afirmar o título esperado em vez de qualquer `h1`, para diagnosticar falhas do setup.
- 2026-11-10: Etapa 0.2 implementada em `874ba5f` (só local, sem revisões registradas).
- 2026-11-12 (Claude Code): teste manual da Etapa 0.2 pelo túnel (`airflow-vps`, porta local 16544), pelo
  caminho real `env` → `buildPoolConfig` → `PrismaPg` (script fora do repositório importando `src/server/db.ts`),
  com `NODE_ENV=production`, `VERCEL_ENV=preview`, usuário `eletra_leitura_hml`, entrada `eletra_hml`
  (`pool_mode=transaction`) e a CA em PEM com `\n` literais. Resultado: `current_database()` = `eletra_hml`,
  `current_user` = `eletra_leitura_hml`. Negativo: com uma CA descartável diferente, a conexão foi recusada
  (`unable to verify the first certificate`). Senha lida da VPS só no ambiente do comando; nada gravado.
- 2026-11-12: projeto `eletra-task-manager` criado pela pessoa na Vercel (Hobby, preset Next.js). O deploy
  inicial de `main` falhou como esperado (`main` só tem o commit inicial). Variáveis criadas só em Preview,
  branch `homologacao`; a Vercel criou cópias em Production com os mesmos valores, e a pessoa foi orientada a
  apagá-las (confirmar). URL estável:
  `https://eletra-task-manager-git-homologacao-matheus-oliveir4s-projects.vercel.app`, com Deployment
  Protection (Vercel Authentication) ligada: o `curl` recebe 302 para o SSO da Vercel. Deploy manual de
  `199ea8c` `Ready`; o primeiro build falhou por `DATABASE_URL` mal colada (corrigida pela pessoa).
- 2026-11-12: login no Preview falha com "Não foi possível entrar agora". Diagnóstico: nenhuma conexão chegou
  ao PgBouncer (só linhas de `stats` no log), a VPS escuta em `*:6544`, `ufw` inativo e `iptables` INPUT
  ACCEPT; desta máquina a 6544 não responde. Conclusão: bloqueio no firewall do **provedor** da VPS. Além
  disso, `199ea8c` ainda não usa a `DATABASE_SSL_CA`, e o `eletra_hml` não tem migrations nem usuários.
- 2026-11-12: a pessoa acrescentou no firewall da Hostinger a regra `Accept` TCP 6544 de qualquer origem,
  acima do `Drop`, e sincronizou. Conferido desta máquina: 22, 80, 443 e 6544 abertas; 5432 e 6543 continuam
  fechadas. Conexão direta pela internet (sem túnel) com `eletra_leitura_hml`: TLS com a CA → `eletra_hml`;
  sem TLS → `SSL required`.
- 2026-11-12: Etapa 3 concluída com aprovação da pessoa ("complete toda essa task"), pelo túnel. Leitura antes:
  `eletra_hml` / `eletra_leitura_hml`, nenhuma tabela, sem `_prisma_migrations`. Backup
  `/opt/eletra-db/backups/eletra_hml_20261112T231050Z.dump` (2244 bytes, banco vazio). `prisma migrate deploy`
  com `eletra_owner_hml` na entrada `eletra_hml_migrate`: `20261107185012_init` e
  `20261107185408_restringe_exclusao_e_indice_links` aplicadas; 9 tabelas; `eletra_app_hml` com CRUD nas 8
  tabelas da aplicação (privilégios padrão funcionando). Seed com todas as variáveis no ambiente do comando
  (nenhuma herdada do `.env.local`): organização `Eletra` (`America/Sao_Paulo`) e master `5611` em `PENDING`. O
  link do master foi gravado só em arquivo fora do repositório, com modo `600`, e entregue à pessoa.
- 2026-11-12: Etapa 0.2 revisada e fechada (orquestrador Claude Code; subagentes):
  - conformidade (Claude Opus 5.5): ❌ o teste de `\n` literal não exercitava a normalização
    (`replaceAll("\n", "\n")`) → corrigido em `e7025d7` (visto falhar sem o `.transform`), README com os cinco
    parâmetros → re-revisão ✅;
  - qualidade (Claude Opus 5.5): validação do PEM fraca e sem `trim` (espaço inicial, aspas, `\r\n` literal,
    `PRIVATE KEY` passavam na env e o OpenSSL ignorava a CA) → `9b4333d`: `normalizePem`, regex ancorada com
    um ou mais blocos, `sslnegotiation` recusado, CA vazia tratada como ausente, helper `errorMessage` nos testes
    de vazamento (12 testes novos vistos falhar) → re-revisão aprovada;
  - implementador: Claude Sonnet. Verificação do orquestrador: lint, typecheck, Vitest (50 arquivos, 419
    testes), build e format:check verdes. Push `199ea8c..9b4333d`.
- Pendências da Etapa 0.2: o seed (`prisma/seed.ts`) cria o `PrismaPg` só com a `DATABASE_URL`, sem
  `buildPoolConfig` (contra o PgBouncer depende de `sslmode` na URL, que o `env` recusa com CA); mensagem da CA
  poderia citar cabeçalhos (`subject=`, `Bag Attributes`); faltam testes de linha em branco entre blocos e `\n`
  final duplo (funcionam hoje).
- Lições: (1) separar commits `test:` e `feat:` para o TDD ficar comprovável pelo histórico; (2) no Windows,
  rode o Vitest com o diretório atual em `C:\` maiúsculo: com `c:\` (como o VS Code às vezes abre o terminal),
  todas as suítes falham com "Vitest failed to find the runner" (`cd "C:/eletra/Task_maganer"` resolve);
  (3) o seed lê o `.env.local` para o que faltar: em homologação, passe todas as variáveis dele no comando.
- 2026-11-12: Preview de `9b4333d` com status `success` na Vercel (o build valida a `DATABASE_SSL_CA` de Preview
  com a regra nova, obrigatória com `VERCEL_ENV=preview`) e CI
  [43328988489](https://github.com/matheus-oliveir4/Eletra_task_manager/actions/runs/43328988489) verde.
- 2026-11-20 (Claude Code): leitura em `eletra_hml` com `eletra_leitura_hml`: master `5611` ainda `PENDING`,
  nenhuma sessão, e o link de 2026-11-12 vencido em 2026-11-19 sem uso. Seed reexecutado pelo túnel
  (`eletra_owner_hml`, entrada `eletra_hml_migrate`, todas as variáveis no ambiente do comando): o link vencido
  ficou `REVOKED` e um novo `INVITE` válido até 2026-11-27 foi emitido; continua 1 usuário. Link gravado só em
  `~/.eletra/link-master-hml.txt` (modo `600`), fora do repositório.
- Lição: no Git Bash, `sslrootcert` precisa do caminho no formato Windows (`C:/Users/...`); com `$HOME`
  (`/c/Users/...`) o Node procura `C:\c\Users\...` e o seed falha com `ENOENT`.
- 2026-11-20: master ativado pelo link (`accessLink.acceptInvite` e `user.activate`), tela de Usuários e
  cadastro de um usuário de teste (`6733`, `MEMBER`, convite pendente) validados pela pessoa. A saída
  funcionou (sessão apagada), mas o login seguinte voltou "Matrícula ou senha inválidas": a resposta era 403
  `INVALID_ORIGIN`, e o log da Vercel mostrava
  `Invalid origin: https://eletra-task-manager-git-homologacao-matheus-oliveir4s-projects.vercel.app`. Causa:
  `BETTER_AUTH_URL` do Preview diferente da URL estável. A pessoa corrigiu a variável na Vercel; o deploy novo
  vem do push deste registro.
- Lições: (1) o Better Auth 1.7 só confere a origem quando o pedido traz cookie
  (`origin-check.mjs`, `validateOrigin`). No Preview, o cookie da Deployment Protection faz a conferência rodar
  já no primeiro login; local e no E2E ela é pulada, e o login automático após a ativação (`auth.api`, sem
  `request`) também. (2) A tela de login mostra qualquer 4xx como senha inválida: em falha no Preview, olhe o
  status e o `code` na aba Network ou o log da função na Vercel. (3) Alterar uma variável na Vercel exige deploy
  novo da branch `homologacao`; o "Redeploy" de um deploy da `main` não serve.
- 2026-11-20: Preview de `f09e6ff` com status `success` e a variável corrigida. Login no navegador pela URL
  estável funcionou (sessão criada às 21:05 UTC em `eletra_hml`). A pessoa validou Início, Perfil e Usuários
  em celular, nos temas claro e escuro, além do desktop no tema escuro; capturas ficam fora do Git. A saída já
  tinha sido validada (sessão apagada no banco). Etapa 4 concluída.
- 2026-11-20: Etapa 5 — tarefa **concluída**. Critérios de aceite: (1) Etapa 0; (2) `AGENTS.md` e
  `docs/infra.md` preenchidos, sem segredo, host nem IP; (3) Preview `success` conectado a `eletra_hml`,
  conferido no banco (sessões e auditoria das ações feitas na tela), CI [44817079638](https://github.com/matheus-oliveir4/Eletra_task_manager/actions/runs/44817079638) verde; (4) 2 migrations aplicadas, backup
  `eletra_hml_20261112T231050Z.dump` anterior; (5) R5 validado pela pessoa; (6) links de convite só em arquivo
  fora do repositório e na conversa com a pessoa. Sessão sem subagentes, a pedido da pessoa (economia): só
  operação e documentação, sem mudança em `src/` ou `prisma/`.
- Pendências que ficam para outras tarefas: produção (variáveis de Production, `eletra_prod` sem migrations,
  domínio) e PR `homologacao` → `main`, só com aprovação explícita; seed sem `buildPoolConfig` (Etapa 0.2);
  `<noscript>` no login e título esperado em `e2e/helpers.ts` (Etapa 0.1); a tela de login mostra 403 como
  senha inválida, o que dificulta diagnosticar origem errada (avaliar uma mensagem própria para 403 sem
  revelar se a conta existe); usuário de teste `6733` pendente em `eletra_hml` (pode ser desativado).
- Próximo passo: Tarefa 02 (subprojeto 1), briefing em `docs/tarefas/02-projetos-e-acesso.md`. Antes, a pessoa decidia entre produção e o primeiro módulo de projetos e tarefas,
  conforme `prompt_implementacao_gestao_projetos.md`).
