# Retomar o trabalho e executar a próxima tarefa

Roteiro do **orquestrador** (a sessão principal do agente), independente de ferramenta. No Claude Code ele é
chamado por `/retomar`; no Codex ou em outra ferramenta, peça: "siga `docs/agentes/retomar.md`".

Siga na ordem, sem pular etapas. O `AGENTS.md` prevalece sobre este roteiro.

## 1. Contexto

1. Leia `AGENTS.md` inteiro.
2. Leia o documento da tarefa longa em andamento em `docs/tarefas/` (hoje `docs/tarefas/00-fundacao.md`):
   tabela de tarefas, "Como retomar" (próximo passo, comando de push, lições das revisões), decisões e
   pendências.
3. Confirme o estado real, sem presumir que nada mudou:
   - `git status --short --branch` e `git log --oneline -5`;
   - o último commit listado no documento deve ser o `HEAD` ou um ancestral dele;
   - árvore limpa: `git pull --ff-only origin homologacao` (com o helper de credencial do documento, se preciso);
   - alterações locais: não as descarte; mostre-as à pessoa e pergunte.
4. Localize a próxima tarefa com `grep -n "### Tarefa" docs/superpowers/plans/*.md` e anote o intervalo de
   linhas da seção dela (do título até o título da tarefa seguinte). Leia só essa seção.
5. Confira no código que as dependências citadas na seção existem (arquivos, funções, assinaturas). Anote
   ajustes obrigatórios que o plano não traz: regras do `AGENTS.md` que ele omite (validação Zod, testes de
   contrato, `<h1>`, estados de erro etc.) e lições das revisões que se aplicam.
6. Avise a pessoa em poucas linhas, em português: onde parou, qual é a próxima tarefa e o que ela entrega.

## 2. Execução com agentes

Uma tarefa por vez. Cada papel roda num **subagente novo, com contexto limpo**, e recebe o roteiro do
papel preenchido (não a conversa do orquestrador). Se a ferramenta não tiver subagentes, rode cada papel numa
sessão separada.

| Papel | Roteiro | Modelo |
|---|---|---|
| Implementador | `docs/agentes/implementador.md` | padrão (ex.: Claude Sonnet) |
| Revisor de conformidade | `docs/agentes/revisor-conformidade.md` | o mais capaz (ex.: Claude Opus) |
| Revisor de qualidade | `docs/agentes/revisor-qualidade.md` | o mais capaz (ex.: Claude Opus) |

Fluxo:

1. **Implementador** recebe a tarefa e devolve status, commit e resultados. Se pedir contexto, responda e
   deixe-o seguir. Nunca rode dois implementadores ao mesmo tempo.
2. **Revisor de conformidade** compara o diff com a seção do plano e os ajustes obrigatórios.
   Pendências → volte ao **mesmo** implementador (mantém o contexto) → nova revisão até ✅.
3. **Revisor de qualidade** só depois do ✅ de conformidade. Problemas → mesmo implementador → re-revisão
   (pelo mesmo revisor) até aprovar.
4. **Antes de repassar uma correção**, confirme no código (do projeto ou das dependências em
   `node_modules`) as alegações do revisor que mudam comportamento. Revisores erram.
5. **Pare e pergunte à pessoa** se a correção mexer em autenticação, autorização, schema do banco ou dados de
   usuários (`AGENTS.md`, Parte 1, seção 5). Apresente as opções e recomende uma.
6. Itens menores: corrija os baratos na mesma rodada; os demais vão para as pendências do documento de estado
   com o motivo.
7. Correções sempre em **commit novo** (nunca `--amend`), com TDD.

## 3. Fechamento da tarefa (pelo orquestrador)

1. Rode você mesmo a verificação completa e leia a saída:
   `npm run lint && npm run typecheck && npm test && npm run build && npm run format:check`.
   Teste que falhar só às vezes: rode de novo isolado e na suíte inteira, ache a causa (em geral corrida no
   teste) e corrija; não ignore.
2. Revise o diff final por cima (`git diff <base>..HEAD --stat` e os arquivos sensíveis).
3. Publique: `git push origin homologacao`.
4. Atualize o documento de estado: linha da tabela (situação, contagem de testes, commits), "Próximo passo",
   lições novas das revisões, decisões e pendências. Commit `docs:` e push.
5. Entregue à pessoa: o que mudou, o que a revisão encontrou de mais sério, a verificação feita, o que ela deve
   conferir no navegador (telas) e as pendências.
6. **Pare** e pergunte se deve seguir para a próxima tarefa.

Nunca leia nem exiba `.env.local` ou outros `.env` reais.
