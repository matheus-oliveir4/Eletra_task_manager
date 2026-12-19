# Tarefa 06a — Backlog e sprints (núcleo)

Documento de estado, **compartilhado entre as máquinas pelo repositório**: leia-o ao retomar e atualize-o ao fim de
cada etapa, antes do push. Contrato: `docs/superpowers/specs/2026-12-19-sprints-backlog-design.md`. Plano, com o
código das Etapas 1 a 3: `docs/superpowers/plans/2026-12-19-sprints-backlog.md` (leia só o cabeçalho, o mapa de
arquivos e a seção da etapa atual). Regras de layout L1 a L9 no `AGENTS.md`; checklist visual em
`docs/design/layout.md`; referência em `docs/design/prototipos/`.

## Como executar

- Uma etapa por sessão e **sem subagentes** (pedido da pessoa em 2026-12-19): a própria sessão implementa e revisa o
  diff. Isso vale para esta tarefa e substitui, nela, a delegação a implementador e revisores da seção "Execução
  com agentes" do `AGENTS.md`.
- TDD; durante a implementação, testar só o que mudou; verificação do fechamento (lint, typecheck, format:check,
  build e os testes da implementação) antes do push; a suíte inteira fica com o CI.
- A pessoa valida cada etapa no Preview; depois, parar e perguntar se segue.
- Migration só local até a pessoa aprovar a aplicação em `eletra_hml` (backup antes; ver `docs/infra.md`).
- Push: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin homologacao`
  (no Windows, `gh` em `/c/Program Files/GitHub CLI/gh.exe`; ver `docs/tarefas/00-fundacao.md`). As duas máquinas
  divergem: sempre `git pull --ff-only origin homologacao` antes de começar.

## Decisões

- 2026-12-19 (pessoa): **D1** Sprint é entidade nova, separada da Lista. **D2** a sprint pertence a um projeto e
  pode haver sprints paralelas. **D3** criar e planejar com Editar; editar a configuração, iniciar, encerrar e
  cancelar com a pessoa responsável, o gerente ou Admin. **D4** a tarefa principal entra na sprint e as
  subtarefas acompanham. **D5** Sprint nova, não "tipo de Lista".
- 2026-12-19 (assumidas, a pessoa pode trocar): **A1** o backlog não inclui tarefa Concluída ou Cancelada.
  **A2** "sem descrição" é descrição vazia. **A3** "sem estimativa" é `estimateMinutes` nulo. **A4** tarefa em
  sprint Planejada já sai do backlog.
- 2026-12-19 (pessoa): a Tarefa 06 foi dividida em **06a** (esta) e **06b** (capacidade, dias úteis e feriados,
  sobreposição entre pessoas, retrospectiva, pontos, subtarefa em outro ciclo, progresso por esforço, reabrir
  sprint). Escopo e fora do escopo na especificação.

## Estado

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Schema, migration local, política `sprint.*`, varredura, fixtures | em andamento |
| 2 | Servidor: sprints, planejamento e backlog | a fazer |
| 3 | Servidor: iniciar, encerrar e cancelar | a fazer |
| 4 | Telas Backlog e Sprints | a fazer |
| 5 | Página da sprint, Encerrar, campo na tarefa, filtro e agrupamento | a fazer |
| 6 | Fechamento | a fazer |

- 2026-12-19: especificação e plano aprovados e publicados. Etapa 1 iniciada.
- **Próximo passo:** concluir a Etapa 1 (Tasks 1.2 a 1.4 do plano) e validar com a pessoa.

## Pendências e lições

(vazio; registrar aqui o que surgir em cada etapa)
