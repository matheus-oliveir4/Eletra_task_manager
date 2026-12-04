# Tarefa 04 — Layout de produtividade (lista, quadro, tarefa em painel e Ctrl+K)

Documento de estado. Contrato: `docs/superpowers/specs/2026-12-01-layout-produtividade-design.md`. Plano:
`docs/superpowers/plans/2026-12-01-layout-produtividade.md` (leia só o cabeçalho, o mapa de arquivos e a seção
da etapa atual). Regras L1 a L9 no `AGENTS.md` ("Front-end e design" → "Layout das telas de trabalho"); checklist
visual em `docs/design/layout.md`; referência visual em `docs/design/prototipos/` (leia o README, com as
diferenças intencionais).

## Objetivo

Deixar as tarefas no primeiro quadro da tela, abrir a tarefa num painel lateral com abas, adicionar o quadro
(Kanban) e a paleta Ctrl+K, sem mudar o schema do banco.

## Como executar (pedido da pessoa em 2026-12-01)

- Fluxo completo do `AGENTS.md` ("Execução com agentes"): a sessão principal orquestra; para cada etapa, um
  implementador novo (`docs/agentes/implementador.md`), depois o revisor de conformidade e, com ela aprovada, o
  revisor de qualidade. Toda etapa mexe em interface, então tem as duas revisões, com o modelo mais capaz.
- Uma etapa por sessão. TDD e `frontend-design`. Sem migration, sem schema, sem action nova de escrita (toda
  escrita com `version`); a única rota nova de servidor é `GET /api/busca` (Etapa 7).
- Consultar a documentação do Next.js 16 (em `node_modules/next/dist/docs/`) sobre parallel e intercepting
  routes antes da Etapa 5, e a do shadcn Tabs antes da Etapa 4.
- Fechamento de cada etapa pelo orquestrador: verificação completa (e `test:e2e` quando muda fluxo de tela),
  checklist de `docs/design/layout.md` com capturas comparadas ao protótipo (desktop e celular, claro e
  escuro), push em `homologacao`, Preview `Ready`, validação na URL da branch, este arquivo atualizado. Depois
  parar e perguntar se segue.
- Parar e perguntar se algo exigir mudar schema, autenticação, autorização ou uma regra L1 a L9; se o plano
  divergir do código; se o mesmo erro persistir após 3 tentativas; se `/tarefas/nova` for interceptada pelo
  painel na Etapa 5.

## Decisões

- 2026-12-02 (pessoa): **D-L1** fechar a 03b antes de começar esta tarefa (a pessoa trabalha em duas máquinas e
  as duas frentes mexem nos mesmos arquivos). **D-L2** busca do Ctrl+K por Route Handler `GET /api/busca`.
  **D-L3** arrastar e "Mover para…" só entre colunas de status; `moveTaskToListAction` fica para a Fase 2.
- 2026-12-03 (pessoa): exceção à D-L1. A Etapa 1, feita numa máquina que ainda não tinha a resposta de 2026-12-02,
  foi rebaseada sobre a 03b (Etapas 5 e 6) e fica na `homologacao`. As Etapas 2 em diante seguem a D-L1: esperam
  fechar a 03b, salvo nova decisão.

## Estado

- 2026-12-01: especificação aprovada pela pessoa com D-L1 a D-L3. D-L1 conferida: nenhuma etapa da 03b em
  andamento. Próximo passo: Etapa 1 (largura, `PageContainer` e barra recolhível).
- 2026-12-03: **Etapa 1 implementada e publicada** (`f621bd5` testes, `d8cefb5` feat, correções `2337492`,
  `3733d10`, `59842de`, `00c291a`, `5f4b812`; rebaseada sobre a 03b). Correção do Início sem JavaScript em
  `ab35ef2`/`bd8cce2` (ver lições). Verificação completa local verde (1647 testes, 70 E2E, build); push
  `ce32513..bd8cce2`, Vercel `success` e CI `verificar` verde (22 min, perto do limite de 30).
  - **Revisões de conformidade e de qualidade: não confirmadas.** Os commits de correção depois do feat indicam
    que houve revisão, mas não há registro da aprovação. Decidir com a pessoa se roda as duas revisões (ou uma
    única) antes de dar a etapa por fechada.
  - **Revisão visual (2026-12-03):** capturas locais de Início, Projetos, Tarefas e Perfil em 1366×768 (barra
    aberta e recolhida) e 390×844, claro e escuro. Medidas: barra 256 px aberta e 56 px recolhida; `main` com a
    largura restante; nenhuma rolagem horizontal; Perfil centralizado em `max-w-6xl`. Comparada com
    `capturas/07-lista-compacta-barra-recolhida.png`: largura e barra conferem; cabeçalho em uma linha, filtros
    recolhidos e linha única são das Etapas 2 e 3. No celular a lista ainda não aparece no primeiro quadro
    (filtros abertos), esperado até a Etapa 3.
  - **Pendente:** validação da pessoa no Preview (Deployment Protection). Etapas 2 em diante esperam fechar a 03b
    (D-L1).
- 2026-12-04: a 03b foi concluída e validada pela pessoa (`docs/tarefas/03-tarefas.md`); a D-L1 está
  cumprida e as Etapas 2 em diante podem começar. Ainda pendente da Etapa 1: decidir com a pessoa se rodam as
  revisões de conformidade e de qualidade (ou uma única) e a validação dela no Preview. Na revisão da Etapa 7
  da 03b, `block-panel.tsx`, `checklist.tsx`, `duplicate-dialog.tsx` e `dependency-section.tsx` passaram a
  devolver o foco ao botão ao fechar o diálogo (lição em `docs/tarefas/03-tarefas.md`); o painel lateral
  (Etapa 5) e o `TaskDetail` (Etapa 4) devem seguir o mesmo padrão. Próximo passo: Etapa 2, numa sessão nova.
- 2026-12-04: a pessoa deu por aprovadas as duas pendências da Etapa 1 ("etapa 1 ambas aprovadas"): as
  revisões e a validação no Preview. **Etapa 1 concluída.** Próximo passo: Etapa 2 (cabeçalho de uma linha,
  barra de ferramentas e chips de filtro), numa sessão nova, com `/retomar_produtividade`.

## Lições e pendências

(as lições de `docs/tarefas/03-tarefas.md` continuam valendo: foco ao trocar de modo, `useFormReset` nos campos
com action, ids estáveis e pessoa pela matrícula nos E2E, `aria-label` só em elementos com papel, nome acessível
com separador em `sr-only`)

- 2026-12-03: a barra recolhível aumentou a casca e o `(app)/loading.tsx` genérico fez o Início sair no fallback
  sem JavaScript. Quando o HTML antes da página passa de ~12,8 KB (`progressiveChunkSize` do React), a página
  fora de um `loading.tsx` vai escondida e só aparece com JS, o que quebrava o E2E do convite sem JS. Correção
  aprovada pela pessoa: remover o `(app)/loading.tsx` (só o Início dependia dele). O Início não pode ficar dentro
  de nenhum `loading.tsx` (`tests/unit/home-loading-boundary.test.ts`). As próximas etapas aumentam a casca
  (Ctrl+K, painel): rodar o E2E sem JS a cada etapa.
- No Windows, `npm test` a partir de `c:\` (drive minúsculo) falha com "Vitest failed to find the runner";
  rodar de `C:\`.
