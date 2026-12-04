---
name: retomar_produtividade
description: Retoma a Tarefa 04 (layout de produtividade — lista, quadro, tarefa em painel e Ctrl+K) do Eletra Task Manager de onde a sessão anterior parou. Use quando a pessoa pedir para continuar ou retomar o layout de produtividade.
---

# Retomar o layout de produtividade (Tarefa 04)

O `AGENTS.md` prevalece sobre este roteiro. Uma etapa do plano por sessão. Nunca leia nem exiba `.env.local` ou
outros `.env` reais.

## 1. Descobrir onde parou

1. Vá à raiz do repositório (o caminho muda por máquina: `C:/eletra/Task_maganer` numa,
   `C:/08_task_manages/Eletra_task_manager` na outra; sempre com `C:` maiúsculo) e rode
   `git status --short --branch`. Preserve alterações locais. Se o editor estiver aberto na pasta acima do
   repositório, esta skill só aparece pelo atalho de `docs/agentes/atalhos/` (ver o `README.md` de lá).
2. Árvore limpa: `git pull --ff-only origin homologacao`. Onde houver `gh`, com o helper de credencial
   registrado em `docs/tarefas/00-fundacao.md` (sem ele o `git pull` fica esperando credencial); onde não houver
   `gh`, o `git pull` simples funciona pelo Git Credential Manager.
3. Leia `docs/tarefas/04-layout-produtividade.md` inteiro (decisões D-L1 a D-L3, estado, lições). O último item
   de "Estado" diz a etapa atual e o próximo passo. Reconfirme com `git log --oneline -15`; não presuma que nada
   mudou.
4. Se a etapa ficou no meio (commits sem revisão, revisão sem correção, fechamento sem push), retome desse ponto,
   não do começo da etapa.

## 2. Ler o contexto (só o necessário)

- `AGENTS.md` inteiro; as regras L1 a L9 ficam em "Front-end e design" → "Layout das telas de trabalho".
- `docs/superpowers/specs/2026-12-01-layout-produtividade-design.md` (contrato).
- `docs/superpowers/plans/2026-12-01-layout-produtividade.md`: **só** o cabeçalho, o mapa de arquivos e a seção
  da etapa atual (`grep -n "^###" ` para achar as linhas).
- `docs/design/prototipos/README.md` (diferenças intencionais) e as capturas da etapa em
  `docs/design/prototipos/capturas/`.
- `docs/design/layout.md` (checklist visual).
- Antes da Etapa 4: documentação do shadcn Tabs. Antes da Etapa 5: documentação do Next.js 16 sobre parallel e
  intercepting routes em `node_modules/next/dist/docs/`. Não confie na memória.

## 3. Executar a etapa (você é o orquestrador)

Siga "Execução com agentes" do `AGENTS.md`, com os roteiros de `docs/agentes/`:

1. **Implementador** novo (`Agent`, modelo `sonnet`, esforço médio) com `docs/agentes/implementador.md`
   preenchido: linhas da seção da etapa no plano, arquivos relevantes, ajustes obrigatórios (decisões D-L1 a
   D-L3, lições do documento de estado, regras abaixo). TDD (`superpowers:test-driven-development`) e
   `frontend-design:frontend-design`.
2. **Revisor de conformidade** novo (modelo `opus`) com `docs/agentes/revisor-conformidade.md`.
3. Com a conformidade aprovada, **revisor de qualidade** novo (modelo `opus`) com
   `docs/agentes/revisor-qualidade.md`. Toda etapa mexe em interface: as duas revisões são obrigatórias.
4. Correções voltam ao **mesmo** implementador por `SendMessage`, em commit novo (nunca `--amend`); o mesmo
   revisor revê até aprovar. Antes de repassar, confira no código as alegações do revisor.

Regras da tarefa para repetir nos roteiros:

- Sem migration e sem mudança de schema. Sem action nova de escrita: use as existentes, sempre com `version`. A
  única rota nova de servidor é `GET /api/busca` (Etapa 7, D-L2).
- O quadro arrasta só entre colunas de status; agrupado por lista, sem arrastar e sem "Mover para…" (D-L3).
- Só componentes e tokens do projeto (`SelectField`, `PersonField`, `Checkbox`, `Sheet`, `Popover`, `Tabs`,
  `Command`); o teste `native-controls-scan` recusa controles nativos em `src/`. O protótipo é referência de
  comportamento e densidade, não código para copiar.
- Preferências de interface em cookie (`src/lib/ui-prefs.ts`, `src/server/ui-prefs.ts`), nunca no banco.

## 4. Pare e pergunte à pessoa se

- algo exigir mudar schema, autenticação, autorização ou uma regra L1 a L9;
- o plano divergir do código real (siga o código, registre o desvio e avise antes de seguir);
- o mesmo erro persistir depois de 3 tentativas;
- `/tarefas/nova` for interceptada pelo painel na Etapa 5.

## 5. Fechar a etapa (você mesmo)

1. Verificação completa (a única da etapa: implementador e revisores testam só o que mudou, sem `npm test`
   inteiro, build nem E2E inteiro): `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run format:check`;
   `npm run test:e2e` quando a etapa muda fluxo de tela (precisa do `npm run dev` da pessoa fechado; não mate o
   processo dela, pergunte). Saída longa em arquivo; leia o resumo e o trecho completo de cada erro.
2. Checklist de `docs/design/layout.md` e capturas da tela comparadas com o protótipo: desktop e celular, claro
   e escuro.
3. Push em `homologacao` (helper de credencial), Preview `Ready` na Vercel e validação na URL da branch
   (`AGENTS.md`, "Branches e homologação").
4. Atualize `docs/tarefas/04-layout-produtividade.md`: estado, commits, contagem de testes, lições das revisões e
   próximo passo.
5. Entregue um resumo curto (o que mudou, capturas, riscos, o que ficou de fora) e **pare**: pergunte se segue
   para a próxima etapa.
