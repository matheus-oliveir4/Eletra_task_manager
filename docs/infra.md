# Infraestrutura — banco de dados na VPS

Documento de referência da infraestrutura de banco do Eletra Task Manager. **Não contém host, IP, senha nem
chave.** O endereço da VPS fica só no `~/.ssh/config` de cada máquina; as senhas ficam só na VPS.

## Topologia

```text
Vercel (Preview = homologação, Production = produção)
  │  TLS verificado pela CA própria (variável DATABASE_SSL_CA)
  ▼
PgBouncer 1.26 da Eletra ── porta pública 6544 (Swarm, rede "publica")
  │  rede overlay interna "eletra_interna" (sem saída, sem porta publicada)
  ▼
PostgreSQL 17 da Eletra ── bancos eletra_hml e eletra_prod
```

- A VPS é **compartilhada** com outros sistemas (n8n, Evolution, Typebot, Airflow, ERP etc.), em Docker Swarm
  de um nó. A Eletra tem um stack próprio, `eletra`, com os serviços `eletra_db` e `eletra_pgbouncer`. Nenhum
  serviço de outro stack é usado ou alterado. Não use o PostgreSQL nem o PgBouncer compartilhados.
- Decisão da pessoa responsável (2026-11-10): **uma instância** para homologação e produção, com bancos,
  usuários e senhas separados. É exceção à preferência do `AGENTS.md` por instâncias separadas, por causa da
  memória livre da VPS (cerca de 2 GB). Reavaliar se a VPS crescer ou se a produção ganhar carga.
- Arquivos do stack versionados em `deploy/vps/` (`stack.yml` e `pgbouncer.ini`, sem segredos). Na VPS, ficam
  em `/opt/eletra-db/`; segredos em `/opt/eletra-db/secrets/` e chaves em `/opt/eletra-db/tls/` (modo `600`).

## Bancos e usuários

| Usuário | Banco | Privilégios | Uso |
|---|---|---|---|
| `eletra_owner_hml` | `eletra_hml` | dono do banco e do schema `public` | migrations e seed de homologação (o `<usuario_escrita_hml>` do `AGENTS.md`) |
| `eletra_app_hml` | `eletra_hml` | `SELECT/INSERT/UPDATE/DELETE` nas tabelas, uso das sequences | aplicação no Preview da Vercel |
| `eletra_leitura_hml` | `eletra_hml` | `SELECT`, transações somente leitura por padrão | diagnóstico pelo agente |
| `eletra_owner_prod` | `eletra_prod` | dono do banco | migrations de produção (tarefa de promoção) |
| `eletra_app_prod` | `eletra_prod` | igual ao `eletra_app_hml` | aplicação em Production na Vercel |

- Nenhum usuário é superusuário nem cria bancos ou papéis. `CONNECT` foi revogado de `PUBLIC`: cada usuário só
  conecta no próprio banco (conferido: os usuários de homologação recebem `permission denied` em `eletra_prod`).
- Os privilégios da aplicação vêm de `ALTER DEFAULT PRIVILEGES FOR ROLE eletra_owner_*`: valem para tabelas
  criadas pelas migrations rodadas com o usuário dono. **Nunca rode migration com outro usuário.**
- O agente não usa os usuários de produção (`AGENTS.md`).

## PgBouncer e TLS

- Entradas: `eletra_hml` e `eletra_prod` em `pool_mode=transaction` (aplicação);
  `eletra_hml_migrate` e `eletra_prod_migrate` em `pool_mode=session` (Prisma CLI: migrations e seed).
- `max_prepared_statements = 200` (prepared statements no modo transaction), `default_pool_size = 10`,
  `max_client_conn = 300`. O PostgreSQL aceita até 60 conexões. Na Vercel, mantenha `DATABASE_POOL_MAX` baixo (5).
- Autenticação SCRAM-SHA-256. A lista de usuários do PgBouncer guarda só os hashes SCRAM (secret do Swarm
  `eletra_pgb_userlist_v1`).
- TLS obrigatório entre cliente e PgBouncer (`client_tls_sslmode = require`, TLS 1.2+). O certificado é emitido
  por uma **CA própria** (`CN=Eletra Task Manager DB CA`, válida até 2036). O certificado do servidor vale até
  2031-11-10, para o IP público da VPS, `127.0.0.1` e `localhost`.
- Entre PgBouncer e PostgreSQL não há TLS: o tráfego fica na rede overlay interna do mesmo nó.
- **Por que CA própria:** o `pg` 8.23 trata `sslmode=require` como `verify-full`, e o PgBouncer compartilhado usa
  certificado autoassinado sem SAN. Com a CA fixada, a aplicação autentica o servidor sem depender de domínio
  nem de renovação a cada 90 dias.
- O certificado público da CA (não é segredo) fica em `/opt/eletra-db/tls/ca.crt`. A chave da CA
  (`ca.key`) fica só na VPS, com modo `600`.

## Variáveis na Vercel

A URL de conexão **não leva `sslmode`**: no `pg`, os parâmetros da URL sobrescrevem a opção `ssl` do código, e a
CA vem de `DATABASE_SSL_CA`.

| Variável | Preview (homologação) | Production |
|---|---|---|
| `DATABASE_URL` | `postgresql://eletra_app_hml:<senha>@<ip-da-vps>:6544/eletra_hml` | `postgresql://eletra_app_prod:<senha>@<ip-da-vps>:6544/eletra_prod` |
| `DIRECT_URL` | igual à `DATABASE_URL` (só o `prisma generate` do build a exige; migrations não rodam na Vercel) | idem |
| `DATABASE_SSL_CA` | conteúdo PEM de `/opt/eletra-db/tls/ca.crt` | o mesmo |
| `DATABASE_POOL_MAX` | `5` | `5` |
| `BETTER_AUTH_SECRET` | valor próprio, diferente do local e da produção | valor próprio |
| `BETTER_AUTH_URL` | URL estável da branch `homologacao`, com `https://` | domínio de produção |
| `ORG_NAME`, `ORG_TIMEZONE` | `Eletra`, `America/Sao_Paulo` | idem |

`AUTH_RATE_LIMIT_DISABLED` não pode existir em nenhum ambiente da Vercel. A pessoa responsável obtém cada
senha na VPS (`cat /opt/eletra-db/secrets/<usuario>`) e a grava direto na Vercel, sem colar em chat, commit ou
documento.

## Procedimentos

### Túnel do agente

```sh
ssh -o ExitOnForwardFailure=yes -N -L 16544:127.0.0.1:6544 airflow-vps
```

Use `127.0.0.1` (não `localhost`) no destino. A porta local 16544 evita conflito com o PostgreSQL local. A CA
fica fora do repositório, em `~/.eletra/eletra-db-ca.crt` (cópia do `ca.crt` da VPS).

### Conferir o alvo antes de ler ou escrever

```sql
SELECT current_database(), current_user;
```

Pare se o banco não for `eletra_hml`. Pelo PgBouncer, `current_database()` mostra o banco real (`eletra_hml`)
mesmo na entrada `eletra_hml_migrate`.

### Backup antes de migration

```sh
ssh airflow-vps 'mkdir -p /opt/eletra-db/backups && c=$(docker ps -q -f name=eletra_db) && \
  docker exec $c pg_dump -U postgres -Fc eletra_hml > /opt/eletra-db/backups/eletra_hml_$(date -u +%Y%m%dT%H%M%SZ).dump'
```

Registre no documento da tarefa o nome e a data do arquivo, nunca o conteúdo.

### Migrations em homologação

Com o túnel aberto, a URL só no ambiente do comando (nunca no `.env.local`), usuário dono e entrada `_migrate`:

```sh
DIRECT_URL="postgresql://eletra_owner_hml:<senha>@127.0.0.1:16544/eletra_hml_migrate?sslmode=verify-full&sslrootcert=$HOME/.eletra/eletra-db-ca.crt" \
  npx prisma migrate deploy
```

Para a senha não aparecer no terminal, leia-a da VPS dentro da substituição de comando:
`PW="$(ssh airflow-vps cat /opt/eletra-db/secrets/eletra_owner_hml)"`. Nunca rode `migrate dev`, `reset` ou
`db push` fora do banco local.

### Trocar uma senha

1. `ALTER ROLE <usuario> PASSWORD '<nova>'` dentro do `eletra_db` (por `stdin`, sem a senha no comando).
2. Regere a lista de usuários a partir de `pg_authid`, crie o secret `eletra_pgb_userlist_v<N+1>`, aponte o
   `stack.yml` para ele e rode `docker stack deploy -c /opt/eletra-db/stack.yml eletra`.
3. Atualize a variável na Vercel e publique de novo.

### Renovar o certificado do servidor (antes de 2031-11-10)

Assine um novo `server.crt` com a mesma CA (`/opt/eletra-db/tls/server.ext` tem os SANs), crie
`eletra_pgb_server_crt_v<N+1>` e `eletra_pgb_server_key_v<N+1>`, atualize o `stack.yml` e redeploy. A
`DATABASE_SSL_CA` não muda enquanto a CA for a mesma.

## Riscos e pendências

- **Firewall do provedor (Hostinger):** só libera TCP 22, 80, 443 e 6544, nessa ordem, antes de um `Drop` geral.
  A regra da 6544 (`Accept`, TCP, origem `Any`) foi acrescentada pela pessoa responsável em 2026-11-12. Mudanças
  nesse firewall só valem depois de **Sincronizar** no painel. As portas 5432 e 6543 dos serviços compartilhados
  continuam fechadas para fora; não as libere.
- A VPS não tem `ufw` ativo. Sem IPs fixos de saída na Vercel, a 6544 fica aberta à internet, protegida por TLS
  e SCRAM, com senhas aleatórias de 256 bits. Se o plano da Vercel oferecer IPs fixos, restrinja a porta a eles.
- Fora do escopo da Eletra, mas registrado: o PostgreSQL compartilhado da VPS está publicado na porta 5432 em
  todas as interfaces e aceita login de qualquer origem por TLS.
- Backups agendados de `eletra_prod` ainda não existem; precisam estar prontos antes da promoção para produção.
