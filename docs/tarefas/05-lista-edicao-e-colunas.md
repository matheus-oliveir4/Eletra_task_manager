# Tarefa 05 — Edição na lista e colunas de campos personalizados

Documento de estado. Contrato e plano:
`docs/superpowers/specs/2026-12-10-lista-edicao-e-colunas-design.md`. Regras de layout L1 a L9 no `AGENTS.md`;
checklist visual em `docs/design/layout.md`; referência em `docs/design/prototipos/`.

## Como executar

- Uma etapa por sessão, **sem subagentes** (pedido da pessoa), com revisão própria do diff.
- TDD; durante a implementação, testar só o que mudou; verificação completa no fechamento da etapa.
- Não inventar: o que especificação, protótipo e código não definirem, perguntar.

## Decisões

- 2026-12-10 (pessoa): especificação aprovada com as recomendações. **D1** cartões do celular continuam só de
  leitura e sem campos personalizados (edição pelo painel). **D2** no painel, status e responsável gravam ao
  escolher, sem os botões "Mudar status" e "Atribuir". **D3** na Etapa 3, "+ Nova tarefa" vira linha da própria
  tabela, ao lado das somas.
- 2026-12-10 (pessoa): **D4** etiquetas editáveis na linha, ao lado do título, na Etapa 2.

## Estado

- 2026-12-10: **Etapa 1 implementada** (status e responsável editáveis na linha). Sem migration, sem schema, sem
  action nova.
  - `listTasks` e `getTaskDetail`: cada linha traz `can: { progress, update }`, calculado pela política central
    (`can`), com o envolvimento (responsável ou colaborador).
  - Lista: `StatusCell` e `AssigneeCell` (`cell-editors.tsx`), contexto `ListEditingProvider`
    (`list-editing.tsx`), avatar com iniciais (`person-avatar.tsx`) e ícones nos cabeçalhos. Sem permissão, a
    célula é só texto.
  - Painel e página: status e responsável gravam ao escolher (D2); o rótulo "Status" aparece uma vez só
    (resolve a pendência da Etapa 5 da Tarefa 04).
  - Reuso: `useToastAction` (também no quadro), `PersonCommand`, `blockTypeahead`, `initialsOf`.
  - E2E: novo teste de edição pela célula em `tasks.spec.ts`; esperas de preparo em `helpers.ts` (cadastro pelo
    convite, link de convite e criação de projeto) passaram a 20 s.
  - Capturas (1366×768 e 390×844, claro e escuro) comparadas com `01-lista`, `02-lista-painel-detalhes` e
    `10-celular-lista`: ícones, avatar e edição na célula conferem. Ficam fora do repositório. Os selos de status
    continuam sem o ponto colorido do protótipo (já era assim; fora desta etapa).
  - Verificação de fechamento: lint, typecheck, format e build verdes. 1809 testes (135 arquivos): 1802 na suíte
    inteira e 7 que estouraram a espera com a máquina carregada (31 min de suíte, 1,2 GB livres) passaram
    isolados (56/56 nos 5 arquivos). E2E 98/101 na suíte inteira; os 3 restantes falharam no preparo (link de
    convite do master, mais de 20 s) e passaram isolados.
  - 2026-12-10: push `71d3fbc..ab790c0`; CI `verificar` verde. **Deploy Preview falhou** na Vercel
    (`dpl_2aCtX4xqGFTpVpJvaRgG6mJPgAwW`) com "internal Vercel error" (tela do deploy, vista pela pessoa), sem
    duração nem log de build: falha da Vercel, não do código.
  - 2026-12-10: Redeploy do mesmo commit pela pessoa, sem cache: `Deployment completed` (log colado por ela). O
    status no GitHub continuou mostrando a falha antiga.
- 2026-12-10: **Etapa 1 validada pela pessoa no Preview. Concluída.** A pessoa aprovou também a inclusão das
  etiquetas na Etapa 2 (D4).
- **Próximo passo:** Etapa 2 (prioridade e vencimento na célula e no painel, e etiquetas na linha), numa sessão
  nova.

## Pendências da Etapa 1

- Enquanto uma célula grava, abrir a mesma célula é ignorado.
- Se a edição tira a linha da lista filtrada, o foco não volta para ela.
- Se uma tarefa principal muda de grupo, as subtarefas abertas nela se recolhem.
- Na Etapa 2, conferir o foco quando a linha muda de posição por causa do novo vencimento.
- E2E AC-03 passa perto do limite de 90 s nesta máquina (sem as mudanças: 1,1 min; com elas: 1,3 min).
- O aviso "1 Issue" do `next dev` apareceu numa rodada de capturas e não se repetiu em outras quatro com o
  console registrado (inclusive com o cache de desenvolvimento limpo). Sem causa identificada.

## Lições da Etapa 1

- O `Select` e o `Popover` do Radix renderizam vazios antes da hidratação e abrem com animação: captura de tela
  precisa esperar a página hidratar e a animação terminar.
- O `Select` do Radix grava ao digitar uma letra com o gatilho focado (typeahead); onde escolher já grava, bloquear
  (`blockTypeahead`).
- Quando a linha muda de grupo, a célula é remontada: o foco a devolver precisa viver fora dela
  (`ListEditingProvider`).
- No E2E, depois de editar pela célula, esperar a linha chegar ao grupo novo antes da próxima tecla.
